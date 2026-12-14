import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from './game'
import { landmarks } from './landmarks'
import { fogGlsl, leafTexture, paintUniforms, paintedLight, strandTexture } from './paint'
import { LAND_RADIUS, POND, bridge, clearGround, heightAt, nearWater } from './terrain'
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
  // Card shape (width, height) and how flat each puff is (pine tiers)
  aspect?: [number, number]
  squash?: number
  // Willow strands hang from the crown's rim instead of covering it
  hang?: boolean
  texture?: 'leaf' | 'strand'
  sway?: number
  trunk: { height: number; radius: number; gnarl: number; branches: number; color: string } | null
  tones: { light: string; mid: string; shadow: string; rim?: string }
  collider: number
}

const OAK: Species = {
  // Billowy sunlit oak on a knotted trunk
  name: 'oak',
  crown: { x: 0, y: 4.4, z: 0 },
  puffs: [
    { x: 0, y: 4.9, z: 0, r: 1.9 },
    { x: 1.3, y: 4.2, z: 0.3, r: 1.5 },
    { x: -1.2, y: 4.3, z: -0.4, r: 1.6 },
    { x: 0.2, y: 4.0, z: 1.3, r: 1.4 },
    { x: -0.3, y: 4.1, z: -1.3, r: 1.4 },
    { x: 0.4, y: 5.9, z: -0.2, r: 1.2 },
    { x: -0.9, y: 5.5, z: 0.8, r: 1.0 },
  ],
  cards: 22,
  cardSize: 1.35,
  trunk: { height: 4.2, radius: 0.3, gnarl: 1, branches: 3, color: '#7a5136' },
  tones: { light: '#bfd765', mid: '#64a046', shadow: '#2a5c50' },
  collider: 0.4,
}

const PINE: Species = {
  // Slender pine: stacked tiers of needle clumps, cooler and darker
  name: 'pine',
  crown: { x: 0, y: 4.6, z: 0 },
  puffs: [
    { x: 0, y: 2.3, z: 0, r: 1.75 },
    { x: 0, y: 3.5, z: 0, r: 1.45 },
    { x: 0, y: 4.6, z: 0, r: 1.15 },
    { x: 0, y: 5.6, z: 0, r: 0.85 },
    { x: 0, y: 6.5, z: 0, r: 0.55 },
    { x: 0, y: 7.2, z: 0, r: 0.3 },
  ],
  cards: 18,
  cardSize: 0.85,
  aspect: [1.35, 0.6],
  squash: 0.42,
  trunk: { height: 6.8, radius: 0.22, gnarl: 0.15, branches: 0, color: '#6b4a33' },
  tones: { light: '#8fb85a', mid: '#3f7a45', shadow: '#1d4646', rim: '#ffcf86' },
  collider: 0.3,
}

const BUSH: Species = {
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
}

const WILLOW: Species = {
  // Weeping willow by the pond: a soft dome with long strands that sway
  name: 'willow',
  crown: { x: 0, y: 4.2, z: 0 },
  puffs: [
    { x: 0, y: 4.6, z: 0, r: 2.4 },
    { x: 1.2, y: 4.1, z: 0.6, r: 1.8 },
    { x: -1.1, y: 4.2, z: -0.7, r: 1.8 },
  ],
  cards: 24,
  cardSize: 0.8,
  aspect: [0.8, 1.9],
  hang: true,
  texture: 'strand',
  sway: 2.2,
  trunk: { height: 4.0, radius: 0.36, gnarl: 1.3, branches: 3, color: '#6e5a40' },
  tones: { light: '#a4c45c', mid: '#5f8f45', shadow: '#2d5546', rim: '#f2d48a' },
  collider: 0.45,
}

const BLOSSOM: Species = {
  // A few pastel blossom trees around the Tea House
  name: 'blossom',
  crown: { x: 0, y: 3.6, z: 0 },
  puffs: [
    { x: 0, y: 3.9, z: 0, r: 1.5 },
    { x: 1.1, y: 3.4, z: 0.2, r: 1.15 },
    { x: -1.0, y: 3.5, z: -0.3, r: 1.2 },
    { x: 0.1, y: 3.3, z: 1.0, r: 1.05 },
    { x: 0.2, y: 4.7, z: -0.3, r: 0.95 },
  ],
  cards: 20,
  cardSize: 1.1,
  trunk: { height: 3.3, radius: 0.2, gnarl: 0.8, branches: 3, color: '#5e4038' },
  tones: { light: '#ffe1ea', mid: '#f2a9c2', shadow: '#a86f8e', rim: '#ffe6c8' },
  collider: 0.3,
}

const SPECIES: Species[] = [OAK, PINE, BUSH, WILLOW, BLOSSOM]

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
  const [ax, ay] = sp.aspect ?? [1, 1]
  for (const p of sp.puffs) {
    const puffC = new THREE.Vector3(p.x, p.y, p.z)
    for (let i = 0; i < sp.cards; i++) {
      const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize()
      const size = sp.cardSize * (0.75 + rand() * 0.5)
      let c: THREE.Vector3
      if (sp.hang && rand() < 0.7) {
        // Around the rim, hanging down from it
        dir.y = rand() * 0.7 - 0.15
        dir.normalize()
        c = puffC.clone().addScaledVector(dir, p.r * (0.85 + rand() * 0.2))
        c.y -= size * ay * (0.6 + rand() * 0.5)
      } else {
        // Mostly on the surface, a few inside to fill gaps
        c = puffC.clone().addScaledVector(dir, p.r * (0.55 + rand() * 0.45))
        if (sp.squash) c.y = p.y + (c.y - p.y) * sp.squash
      }
      const n = c.clone().sub(crownC).normalize().lerp(dir, 0.45).normalize()
      const s = rand()
      for (const [cx, cy, u, w] of [
        [-1, -1, 0, 0],
        [1, -1, 1, 0],
        [1, 1, 1, 1],
        [-1, 1, 0, 1],
      ]) {
        centers.push(c.x, c.y, c.z)
        corners.push(cx * size * ax, cy * size * ay)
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
  uniform float uSway;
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
    float h = max(position.y - 1.0, 0.0) * 0.08 * uSway;
    vec3 sway = vec3(sin(uTime * 0.9 + root.x * 0.11 + root.z * 0.07), 0.0,
                     cos(uTime * 0.7 + root.z * 0.09)) * h;
    vec4 wc = world * vec4(position, 1.0);
    wc.xyz += sway;
    vec4 mv = viewMatrix * wc;
    float flutter = sin(uTime * 3.0 + aSeed * 40.0) * 0.12 / uSway;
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

function trunkGeometry(t: NonNullable<Species['trunk']>) {
  const { height, radius, gnarl, branches } = t
  // Tapered trunk, bent and knotted by `gnarl`, flaring into roots at the foot
  const main = new THREE.CylinderGeometry(radius * 0.55, radius, height, 8, 8)
  main.translate(0, height / 2, 0)
  const pos = main.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / height
    const x0 = pos.getX(i)
    const z0 = pos.getZ(i)
    const a = Math.atan2(z0, x0)
    const flare = 1 + Math.pow(1 - y, 5) * 0.7 * gnarl + Math.sin(a * 3 + y * 9) * 0.08 * gnarl
    pos.setX(i, x0 * flare + Math.sin(y * 2.2) * radius * 0.6 + Math.sin(y * 7.0) * radius * 0.2 * gnarl)
    pos.setZ(i, z0 * flare + Math.cos(y * 5.0) * radius * 0.25 * gnarl)
  }
  const parts = [main]
  for (let b = 0; b < branches; b++) {
    const len = height * (0.4 - b * 0.05)
    const br = new THREE.CylinderGeometry(radius * 0.22, radius * 0.4, len, 5)
    br.rotateZ(0.75 - b * 0.1)
    br.rotateY(b * 2.2)
    const ang = b * 2.2
    br.translate(Math.cos(ang) * radius * 1.6, height * (0.74 + b * 0.05), -Math.sin(ang) * radius * 1.6)
    parts.push(br)
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!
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
      uniforms: {
        ...paintUniforms(sp.tones),
        uLeaf: { value: sp.texture === 'strand' ? strandTexture() : leafTexture() },
        uTime: windTime,
        uSway: { value: sp.sway ?? 1 },
      },
    })
    const trunkGeo = sp.trunk ? trunkGeometry(sp.trunk) : null
    // Invisible puffs that only cast the crown's soft shadow
    const shadowGeo = mergeGeometries(
      sp.puffs.map((p) =>
        new THREE.IcosahedronGeometry(p.r * 0.85, 0).scale(1, sp.squash ? 0.7 : 1, 1).translate(p.x, p.y, p.z),
      ),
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

  if (trees.length === 0) return null
  return (
    <>
      <instancedMesh ref={crown} args={[geometry, material, trees.length]} frustumCulled={false} />
      {trunkGeo && sp.trunk && (
        <instancedMesh ref={trunk} args={[trunkGeo, undefined, trees.length]} castShadow receiveShadow>
          <meshStandardMaterial color={sp.trunk.color} roughness={0.9} />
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

// A few trees of one kind on a ring around a spot (willows round the pond,
// blossom round the Tea House)
function placeAround(
  cx: number,
  cz: number,
  inner: number,
  outer: number,
  count: number,
  seed: number,
  ok: (x: number, z: number) => boolean,
) {
  const rand = seeded(seed)
  const out: TreeInstance[] = []
  let tries = 0
  while (out.length < count && tries++ < 400) {
    const a = rand() * Math.PI * 2
    const r = inner + rand() * (outer - inner)
    const x = cx + Math.cos(a) * r
    const z = cz + Math.sin(a) * r
    if (!ok(x, z)) continue
    if (out.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 36)) continue
    out.push({
      x,
      y: heightAt(x, z) - 0.15,
      z,
      s: 0.9 + rand() * 0.3,
      rot: rand() * Math.PI * 2,
      lean: (rand() - 0.5) * 0.06,
      tint: new THREE.Color(0.95 + rand() * 0.1, 0.95 + rand() * 0.08, 0.95 + rand() * 0.08),
    })
  }
  return out
}

const HOME = landmarks.find((l) => l.id === 'home')!

// Pink petals drifting down from the blossom trees, round and round
function Petals({ trees }: { trees: TreeInstance[] }) {
  const points = useRef<THREE.Points>(null)
  const per = 14
  const count = trees.length * per
  const seeds = useMemo(() => {
    const rand = seeded(77)
    return Array.from({ length: count }, (_, i) => ({
      t: trees[Math.floor(i / per)],
      a: rand() * Math.PI * 2,
      r: 0.5 + rand() * 2,
      p: rand(),
      s: 0.25 + rand() * 0.2,
    }))
  }, [trees, count])
  const positions = useMemo(() => new Float32Array(count * 3), [count])
  const sprite = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 32
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(16, 16, 12, 7, 0.6, 0, Math.PI * 2)
    ctx.fill()
    return new THREE.CanvasTexture(c)
  }, [])
  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    seeds.forEach((s, i) => {
      const top = 4 * s.t.s
      const k = (time * s.s * 0.25 + s.p) % 1
      const a = s.a + k * 3
      positions[i * 3] = s.t.x + Math.cos(a) * (s.r + k * 2.5) + Math.sin(time * 1.3 + s.p * 9) * 0.3
      positions[i * 3 + 1] = s.t.y + top * (1 - k) + 0.1
      positions[i * 3 + 2] = s.t.z + Math.sin(a) * (s.r + k * 2.5)
    })
    const attr = points.current?.geometry.getAttribute('position')
    if (attr) attr.needsUpdate = true
  })
  if (count === 0) return null
  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial map={sprite} color="#f7b9cc" size={0.22} sizeAttenuation transparent alphaTest={0.3} />
    </points>
  )
}

// A rope swing hanging from the oak nearest the Tea House
function Swing({ tree }: { tree: TreeInstance }) {
  const g = useRef<THREE.Group>(null)
  const reduced = useGame((s) => s.reducedMotion)
  const hang = 3.3 * tree.s
  // Under the first branch, which reaches out along the tree's local +x
  const bx = tree.x + Math.cos(tree.rot) * 1.5 * tree.s
  const bz = tree.z - Math.sin(tree.rot) * 1.5 * tree.s
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.x = reduced ? 0 : Math.sin(clock.elapsedTime * 1.1) * 0.12
  })
  const len = hang - 0.55
  return (
    <group position={[bx, tree.y + hang, bz]} rotation={[0, tree.rot, 0]}>
      <group ref={g}>
        {[-0.32, 0.32].map((x) => (
          <mesh key={x} position={[0, -len / 2, x]}>
            <cylinderGeometry args={[0.025, 0.025, len, 4]} />
            <meshStandardMaterial color="#c9b07c" roughness={1} />
          </mesh>
        ))}
        <mesh position={[0, -len, 0]} castShadow>
          <boxGeometry args={[0.32, 0.06, 0.8]} />
          <meshStandardMaterial color="#8a5a3b" roughness={0.9} />
        </mesh>
      </group>
    </group>
  )
}

export default function Trees() {
  const high = useGame((s) => s.quality === 'high')
  const sets = useMemo(() => {
    const [hx, hz] = HOME.position
    const oaks = placeTrees(high ? 150 : 60, 21, 6, -0.05)
    const pines = placeTrees(high ? 70 : 30, 33, 5, 0.15)
    const bushes = placeTrees(high ? 120 : 40, 47, 3.5, -0.3)
    const willows = placeAround(POND.x, POND.z, POND.r + 3.5, POND.r + 8, high ? 4 : 2, 61, (x, z) =>
      clearGround(x, z) && !nearWater(x, z, 2),
    )
    const blossoms = placeAround(hx, hz, HOME.zone + 3, HOME.zone + 16, high ? 5 : 3, 67, (x, z) =>
      clearGround(x, z) && !nearWater(x, z, 4),
    )
    // Keep the ordinary trees off the willows and blossoms
    const special = [...willows, ...blossoms]
    const apart = (list: TreeInstance[]) =>
      list.filter((t) => !special.some((o) => (o.x - t.x) ** 2 + (o.z - t.z) ** 2 < 30))
    return [apart(oaks), apart(pines), apart(bushes), willows, blossoms]
  }, [high])
  const swingTree = useMemo(() => {
    const [hx, hz] = HOME.position
    let best: TreeInstance | null = null
    let bestD = 45 * 45
    for (const t of sets[0]) {
      const d = (t.x - hx) ** 2 + (t.z - hz) ** 2
      if (d > (HOME.zone + 4) ** 2 && d < bestD) {
        bestD = d
        best = t
      }
    }
    return best
  }, [sets])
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
      <Petals trees={sets[4]} />
      {swingTree && <Swing tree={swingTree} />}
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
