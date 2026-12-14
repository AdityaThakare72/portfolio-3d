import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from './game'
import { fogGlsl, leafTexture, paintUniforms, paintedLight } from './paint'
import { LAND_RADIUS, bridge, clearGround, heightAt, nearWater } from './terrain'
import { crowns } from './store'
import { windTime } from './wind'

// Painted trees: each crown is a few overlapping puffs made of many small
// leaf cards that always face the camera. The cards borrow their normals
// from the crown's centre, so the whole crown shades like one soft cloud,
// warm where the sun hits it and cool blue-green in shadow.

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

interface Species {
  name: string
  // Puffs: centre and radius, in metres for a scale-1 tree
  puffs: { x: number; y: number; z: number; r: number }[]
  crown: { x: number; y: number; z: number }
  cards: number
  cardSize: number
  trunk: { height: number; radius: number } | null
  tones: { light: string; mid: string; shadow: string }
  collider: number
}

const SPECIES: Species[] = [
  {
    // Round broadleaf, like a camphor or oak in a summer meadow
    name: 'broadleaf',
    crown: { x: 0, y: 4.4, z: 0 },
    puffs: [
      { x: 0, y: 4.9, z: 0, r: 1.9 },
      { x: 1.3, y: 4.2, z: 0.3, r: 1.5 },
      { x: -1.2, y: 4.3, z: -0.4, r: 1.6 },
      { x: 0.2, y: 4.0, z: 1.3, r: 1.4 },
      { x: -0.3, y: 4.1, z: -1.3, r: 1.4 },
      { x: 0.4, y: 5.9, z: -0.2, r: 1.2 },
    ],
    cards: 22,
    cardSize: 1.35,
    trunk: { height: 4.2, radius: 0.28 },
    tones: { light: '#b4cf5e', mid: '#5f9c45', shadow: '#2a5c50' },
    collider: 0.4,
  },
  {
    // Tall, narrow poplar / cypress
    name: 'poplar',
    crown: { x: 0, y: 5.2, z: 0 },
    puffs: [
      { x: 0, y: 3.0, z: 0, r: 1.15 },
      { x: 0.1, y: 4.3, z: 0, r: 1.25 },
      { x: -0.1, y: 5.6, z: 0.1, r: 1.15 },
      { x: 0, y: 6.8, z: 0, r: 0.95 },
      { x: 0, y: 7.8, z: 0, r: 0.7 },
    ],
    cards: 19,
    cardSize: 1.05,
    trunk: { height: 3.2, radius: 0.2 },
    tones: { light: '#9fc257', mid: '#4f8a40', shadow: '#214f48' },
    collider: 0.3,
  },
  {
    // Low round bushes along the meadows
    name: 'bush',
    crown: { x: 0, y: 0.7, z: 0 },
    puffs: [
      { x: 0, y: 0.8, z: 0, r: 0.95 },
      { x: 0.7, y: 0.6, z: 0.2, r: 0.7 },
      { x: -0.6, y: 0.6, z: -0.2, r: 0.75 },
    ],
    cards: 14,
    cardSize: 0.95,
    trunk: null,
    tones: { light: '#b8d262', mid: '#64a248', shadow: '#2c6050' },
    collider: 0,
  },
]

// One geometry holding every leaf card of a crown. Each card stores its
// centre (aCenter), which corner it is (aCorner) and a soft normal.
function crownGeometry(sp: Species, rand: () => number) {
  const centers: number[] = []
  const corners: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const seeds: number[] = []
  const index: number[] = []
  let v = 0
  const crownC = new THREE.Vector3(sp.crown.x, sp.crown.y, sp.crown.z)
  for (const p of sp.puffs) {
    const puffC = new THREE.Vector3(p.x, p.y, p.z)
    for (let i = 0; i < sp.cards; i++) {
      // Mostly on the surface, a few inside to fill gaps
      const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize()
      const c = puffC.clone().addScaledVector(dir, p.r * (0.55 + rand() * 0.45))
      const n = c.clone().sub(crownC).normalize().lerp(dir, 0.45).normalize()
      const s = rand()
      const size = sp.cardSize * (0.75 + rand() * 0.5)
      for (const [cx, cy, u, w] of [
        [-1, -1, 0, 0],
        [1, -1, 1, 0],
        [1, 1, 1, 1],
        [-1, 1, 0, 1],
      ]) {
        centers.push(c.x, c.y, c.z)
        corners.push(cx * size, cy * size)
        normals.push(n.x, n.y, n.z)
        uvs.push(u, w)
        seeds.push(s)
      }
      index.push(v, v + 1, v + 2, v, v + 2, v + 3)
      v += 4
    }
  }
  const g = new THREE.BufferGeometry()
  // `position` is the card centre, so bounding boxes and culling are sensible
  g.setAttribute('position', new THREE.Float32BufferAttribute(centers, 3))
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corners, 2))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1))
  g.setIndex(index)
  g.computeBoundingSphere()
  if (g.boundingSphere) g.boundingSphere.radius += 2
  return g
}

const foliageVertex = /* glsl */ `
  attribute vec2 aCorner;
  attribute float aSeed;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vSeed;
  varying float vDist;
  varying vec3 vTint;
  void main() {
    vUv = uv;
    vSeed = aSeed;
    mat4 world = modelMatrix * instanceMatrix;
    vec3 root = (world * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    // Whole crown sways; higher leaves move more; each card flutters a little
    float h = max(position.y - 1.0, 0.0) * 0.08;
    vec3 sway = vec3(sin(uTime * 0.9 + root.x * 0.11 + root.z * 0.07), 0.0,
                     cos(uTime * 0.7 + root.z * 0.09)) * h;
    vec4 wc = world * vec4(position, 1.0);
    wc.xyz += sway;
    vec4 mv = viewMatrix * wc;
    float flutter = sin(uTime * 3.0 + aSeed * 40.0) * 0.12;
    float cs = cos(flutter), sn = sin(flutter);
    vec2 corner = vec2(aCorner.x * cs - aCorner.y * sn, aCorner.x * sn + aCorner.y * cs);
    // Scale the card with the tree's own scale
    float scale = length(world[0].xyz);
    mv.xy += corner * scale;
    gl_Position = projectionMatrix * mv;
    vNormal = normalize(mat3(world) * normal);
    vView = normalize(cameraPosition - wc.xyz);
    vDist = -mv.z;
    #ifdef USE_INSTANCING_COLOR
      vTint = instanceColor;
    #else
      vTint = vec3(1.0);
    #endif
  }
`

const foliageFragment = /* glsl */ `
  uniform sampler2D uLeaf;
  ${paintedLight}
  ${fogGlsl}
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vSeed;
  varying float vDist;
  varying vec3 vTint;
  void main() {
    vec4 leaf = texture2D(uLeaf, vUv);
    if (leaf.a < 0.5) discard;
    // Cards right in front of the camera thin out and vanish, so a crown
    // between the camera and the van never fills the screen
    if (vDist < 6.5 && vSeed > (vDist - 3.0) / 3.5) discard;
    vec3 col = paint(normalize(vNormal), normalize(vView), leaf.r) * vTint;
    // A touch of per-card variation, like brush strokes
    col *= 0.93 + vSeed * 0.12;
    gl_FragColor = vec4(applyFog(col, vDist), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

interface TreeInstance {
  x: number
  y: number
  z: number
  s: number
  rot: number
  lean: number
  tint: THREE.Color
}

// Groves rather than an even scatter: a soft noise field decides where
// trees like to grow, plus a few loners
function groveNoise(x: number, z: number) {
  return (
    Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05 - 0.7) * 0.6 +
    Math.sin((x + z) * 0.021 + 2.1) * 0.4
  )
}

function placeTrees(count: number, seed: number, minGap: number, groveBias: number) {
  const rand = seeded(seed)
  const out: TreeInstance[] = []
  let tries = 0
  while (out.length < count && tries++ < count * 60) {
    const r = Math.sqrt(rand()) * (LAND_RADIUS - 8)
    const a = rand() * Math.PI * 2
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (groveNoise(x, z) < groveBias && rand() > 0.12) continue
    if (!clearGround(x, z) || nearWater(x, z, 5)) continue
    // Keep the bridge approaches open
    if (Math.hypot(x - bridge.x, z - bridge.z) < bridge.span + 7) continue
    if (out.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < minGap * minGap)) continue
    const tint = new THREE.Color().setHSL(0.0, 0.0, 1)
    // Gentle per-tree colour drift: a little warmer or cooler, lighter or darker
    tint.setRGB(0.92 + rand() * 0.16, 0.92 + rand() * 0.14, 0.9 + rand() * 0.14)
    out.push({
      x,
      y: heightAt(x, z) - 0.15,
      z,
      s: 0.8 + rand() * 0.6,
      rot: rand() * Math.PI * 2,
      lean: (rand() - 0.5) * 0.08,
      tint,
    })
  }
  return out
}

function trunkGeometry(height: number, radius: number) {
  // Slightly bent, tapered trunk plus two short branches into the crown
  const main = new THREE.CylinderGeometry(radius * 0.55, radius, height, 7, 4)
  main.translate(0, height / 2, 0)
  const pos = main.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / height
    pos.setX(i, pos.getX(i) + Math.sin(y * 2.2) * radius * 0.6)
  }
  const branchA = new THREE.CylinderGeometry(radius * 0.25, radius * 0.4, height * 0.4, 5)
  branchA.rotateZ(0.7)
  branchA.translate(radius * 1.6, height * 0.78, 0)
  const branchB = new THREE.CylinderGeometry(radius * 0.22, radius * 0.38, height * 0.35, 5)
  branchB.rotateZ(-0.6)
  branchB.rotateY(2.2)
  branchB.translate(-radius * 1.2, height * 0.82, radius * 0.6)
  const g = mergeGeometries([main, branchA, branchB])!
  g.computeVertexNormals()
  return g
}

function SpeciesMesh({ sp, trees, shadows }: { sp: Species; trees: TreeInstance[]; shadows: boolean }) {
  const crown = useRef<THREE.InstancedMesh>(null)
  const trunk = useRef<THREE.InstancedMesh>(null)
  const shadow = useRef<THREE.InstancedMesh>(null)
  const seedBase = SPECIES.indexOf(sp) * 101 + 5

  const { geometry, material, trunkGeo, shadowGeo } = useMemo(() => {
    const geometry = crownGeometry(sp, seeded(seedBase))
    const material = new THREE.ShaderMaterial({
      vertexShader: foliageVertex,
      fragmentShader: foliageFragment,
      uniforms: { ...paintUniforms(sp.tones), uLeaf: { value: leafTexture() }, uTime: windTime },
    })
    const trunkGeo = sp.trunk ? trunkGeometry(sp.trunk.height, sp.trunk.radius) : null
    // Invisible puffs that only cast the crown's soft shadow
    const shadowGeo = mergeGeometries(
      sp.puffs.map((p) => new THREE.IcosahedronGeometry(p.r * 0.85, 0).translate(p.x, p.y, p.z)),
    )!
    return { geometry, material, trunkGeo, shadowGeo }
  }, [sp, seedBase])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    trees.forEach((t, i) => {
      e.set(t.lean, t.rot, t.lean * 0.6)
      q.setFromEuler(e)
      m.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.s, t.s, t.s))
      crown.current?.setMatrixAt(i, m)
      crown.current?.setColorAt(i, t.tint)
      trunk.current?.setMatrixAt(i, m)
      shadow.current?.setMatrixAt(i, m)
    })
    for (const r of [crown, trunk, shadow]) {
      if (!r.current) continue
      r.current.count = trees.length
      r.current.instanceMatrix.needsUpdate = true
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true
      r.current.computeBoundingSphere()
    }
  }, [trees])

  return (
    <>
      <instancedMesh ref={crown} args={[geometry, material, trees.length]} frustumCulled={false} />
      {trunkGeo && (
        <instancedMesh ref={trunk} args={[trunkGeo, undefined, trees.length]} castShadow receiveShadow>
          <meshStandardMaterial color="#7a5136" roughness={0.9} />
        </instancedMesh>
      )}
      {shadows && (
        <instancedMesh ref={shadow} args={[shadowGeo, undefined, trees.length]} castShadow>
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </instancedMesh>
      )}
    </>
  )
}

export default function Trees() {
  const high = useGame((s) => s.quality === 'high')
  const sets = useMemo(
    () => [
      placeTrees(high ? 150 : 60, 21, 6, -0.05),
      placeTrees(high ? 70 : 30, 33, 5, 0.15),
      placeTrees(high ? 120 : 40, 47, 3.5, -0.3),
    ],
    [high],
  )
  useEffect(() => {
    crowns.length = 0
    SPECIES.forEach((sp, i) => {
      const reach = Math.max(...sp.puffs.map((p) => Math.hypot(p.x - sp.crown.x, p.y - sp.crown.y, p.z - sp.crown.z) + p.r))
      for (const t of sets[i]) crowns.push({ x: t.x + sp.crown.x * t.s, y: t.y + sp.crown.y * t.s, z: t.z + sp.crown.z * t.s, r: reach * t.s })
    })
    return () => {
      crowns.length = 0
    }
  }, [sets])
  return (
    <>
      {SPECIES.map((sp, i) => (
        <SpeciesMesh key={sp.name} sp={sp} trees={sets[i]} shadows={high} />
      ))}
      {/* Trunks you can bump into (bushes are soft, you drive through them) */}
      <RigidBody type="fixed" colliders={false}>
        {SPECIES.flatMap((sp, i) =>
          sp.collider > 0
            ? sets[i].map((t, k) => (
                <CylinderCollider
                  key={`${sp.name}-${k}`}
                  args={[1.6 * t.s, sp.collider * t.s]}
                  position={[t.x, t.y + 1.6 * t.s, t.z]}
                />
              ))
            : [],
        )}
      </RigidBody>
    </>
  )
}
