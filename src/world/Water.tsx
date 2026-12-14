import { RigidBody } from '@react-three/rapier'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from './game'
import { FOG, fogFactor, TINT } from './paint'
import { POND, STREAM_HALF, bridge, heightAt, nearStream, stream } from './terrain'
import { windTime } from './wind'

// The stream, its pond, reeds along the banks and a mossy stone footbridge.
// Water is a soft painted shader: blue-green, slow light ripples drifting
// downstream and a pale line where it meets the bank.

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

const waterVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vDist;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vec4 mv = viewMatrix * w;
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const waterFragment = /* glsl */ `
  uniform float uTime;
  uniform float uFlow;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uTint;
  ${fogFactor}
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vDist;
  void main() {
    // uv.x: 0..1 across (0.5 = middle), uv.y: distance downstream
    float edge = abs(vUv.x - 0.5) * 2.0;
    vec3 col = mix(uDeep, uShallow, smoothstep(0.2, 1.0, edge));
    // Slow ripples drifting along the flow
    float r1 = sin(vUv.y * 1.7 - uTime * 1.6 * uFlow + sin(vWorld.x * 0.7) * 1.3);
    float r2 = sin(vUv.y * 3.1 + vWorld.z * 0.9 - uTime * 2.3 * uFlow);
    float glint = smoothstep(0.78, 1.0, r1 * 0.6 + r2 * 0.4);
    col += vec3(0.85, 0.95, 0.9) * glint * 0.22;
    // Pale foam where it meets the bank
    col = mix(col, vec3(0.93, 0.96, 0.9), smoothstep(0.82, 0.98, edge) * 0.55);
    col *= uTint;
    col = mix(col, uFogColor, fogAmount(vDist, uFogDensity));
    gl_FragColor = vec4(col, 0.9);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function waterMaterial(flow: number) {
  return new THREE.ShaderMaterial({
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: windTime,
      uFlow: { value: flow },
      uDeep: { value: new THREE.Color('#4f8f93') },
      uShallow: { value: new THREE.Color('#8cc3b4') },
      uFogColor: { value: FOG.color },
      uFogDensity: { value: FOG.density },
      uTint: { value: TINT },
    },
  })
}

// A ribbon along the stream at its water level, a bit wider than the
// channel so the banks hide its edges
function streamGeometry() {
  // Stops at the pond's edge so the two see-through surfaces don't overlap
  const p = stream.pts.filter((q) => Math.hypot(q.x - POND.x, q.z - POND.z) > POND.r)
  const half = STREAM_HALF + 0.15
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  p.forEach((q, i) => {
    const a = p[Math.max(0, i - 1)]
    const b = p[Math.min(p.length - 1, i + 1)]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const len = Math.hypot(dx, dz) || 1
    const nx = -dz / len
    const nz = dx / len
    for (const side of [-1, 1]) {
      pos.push(q.x + nx * half * side, q.level, q.z + nz * half * side)
      uv.push(side < 0 ? 0 : 1, q.s * 0.5)
    }
    if (i > 0) {
      const v = i * 2
      index.push(v - 2, v - 1, v, v - 1, v + 1, v)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

// The pond: a disc whose uv.x runs from the middle (0.5) to the rim (0/1)
function pondGeometry() {
  const seg = 40
  const R = POND.r + 1.6
  const pos: number[] = [POND.x, stream.pondLevel, POND.z]
  const uv: number[] = [0.5, 0]
  const index: number[] = []
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2
    pos.push(POND.x + Math.cos(a) * R, stream.pondLevel, POND.z + Math.sin(a) * R)
    uv.push(0, i * 0.8)
    if (i > 0) index.push(0, i + 1, i)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

// Cattails along the banks: thin stems with a brown head, swaying a little
function Reeds({ count }: { count: number }) {
  const stems = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const spots = useMemo(() => {
    const rand = seeded(31)
    const out: { x: number; y: number; z: number; s: number; lean: number; yaw: number }[] = []
    const p = stream.pts
    for (let i = 0; i < count; i++) {
      let x: number
      let z: number
      if (rand() < 0.45) {
        // Round the pond's rim
        const a = rand() * Math.PI * 2
        const r = POND.r + 0.3 + rand() * 1.6
        x = POND.x + Math.cos(a) * r
        z = POND.z + Math.sin(a) * r
      } else {
        const k = Math.floor(rand() * (p.length - 1))
        const a = p[k]
        const b = p[k + 1]
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
        const side = rand() > 0.5 ? 1 : -1
        const off = (1.6 + rand() * 1.1) * side
        x = a.x - ((b.z - a.z) / len) * off
        z = a.z + ((b.x - a.x) / len) * off
      }
      out.push({ x, y: heightAt(x, z), z, s: 0.7 + rand() * 0.6, lean: (rand() - 0.5) * 0.3, yaw: rand() * Math.PI })
    }
    return out
  }, [count])

  const material = useMemo(() => {
    const make = (color: string) => {
      const m = new THREE.MeshLambertMaterial({ color })
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = windTime
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            float k = max(position.y, 0.0) * 0.12;
            transformed.x += sin(uTime * 1.4 + root.x * 0.5 + root.z * 0.3) * k;
            transformed.z += cos(uTime * 1.1 + root.z * 0.4) * k * 0.6;`,
          )
      }
      return m
    }
    return { stem: make('#7f9d4e'), head: make('#7a4f2e') }
  }, [])

  const geo = useMemo(() => {
    const stem = new THREE.CylinderGeometry(0.025, 0.04, 1.4, 4)
    stem.translate(0, 0.7, 0)
    const head = new THREE.CapsuleGeometry(0.06, 0.22, 2, 6)
    head.translate(0, 1.25, 0)
    return { stem, head }
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    spots.forEach((s, i) => {
      e.set(s.lean, s.yaw, s.lean * 0.5)
      q.setFromEuler(e)
      m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.s, s.s, s.s))
      stems.current?.setMatrixAt(i, m)
      // Only some reeds carry a cattail head
      if (i % 3 !== 0) heads.current?.setMatrixAt(i, m)
      else heads.current?.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
    })
    for (const r of [stems, heads]) {
      if (!r.current) continue
      r.current.instanceMatrix.needsUpdate = true
      r.current.computeBoundingSphere()
    }
  }, [spots])

  return (
    <>
      <instancedMesh ref={stems} args={[geo.stem, material.stem, spots.length]} />
      <instancedMesh ref={heads} args={[geo.head, material.head, spots.length]} />
    </>
  )
}

// Weathered stone blocks with moss creeping over them
function stoneTexture() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')!
  const rand = seeded(17)
  ctx.fillStyle = '#7d7a6c'
  ctx.fillRect(0, 0, S, S)
  const rows = 6
  const h = S / rows
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? h * 0.8 : 0
    for (let x = -h * 2; x < S + h; x += h * 1.6) {
      const l = 160 + rand() * 40
      ctx.fillStyle = `rgb(${l},${l - 6},${l - 22})`
      ctx.beginPath()
      ctx.roundRect(x + off + 3, r * h + 3, h * 1.6 - 6, h - 6, 8)
      ctx.fill()
    }
  }
  // Moss patches
  for (let i = 0; i < 40; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = 6 + rand() * 18
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(112,146,70,0.75)')
    g.addColorStop(1, 'rgba(112,146,70,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Side profile of the arch (along the bridge × up), extruded across it.
// The deck is a soft hump, level where it meets the ground at each end.
const SPAN = bridge.span // half-length
const WIDTH = 3.4
// Sits on the lower bank; the arch clears the water by 0.8 m and the deck
// rises just enough to cover it (gently, the van can't climb steep humps)
const ENDS = [1, -1].map((k) =>
  heightAt(bridge.x + Math.sin(bridge.yaw) * SPAN * k, bridge.z + Math.cos(bridge.yaw) * SPAN * k),
)
const BASE = Math.min(...ENDS) - 0.05
const ARCH_R = 2.2
const ARCH_Y = nearStream(bridge.x, bridge.z).level - BASE + 0.8 - ARCH_R
const RISE = Math.max(0.5, ARCH_Y + ARCH_R + 0.35)
const deckY = (u: number) => (RISE * (1 + Math.cos((Math.PI * u) / SPAN))) / 2

function archGeometry() {
  const shape = new THREE.Shape()
  // Footings run well down into the banks
  shape.moveTo(-SPAN, -3)
  shape.lineTo(-SPAN, 0)
  for (let i = 1; i <= 32; i++) {
    const u = -SPAN + (i / 32) * SPAN * 2
    shape.lineTo(u, deckY(u))
  }
  shape.lineTo(SPAN, -3)
  // The opening under the arch, where the water runs
  shape.lineTo(ARCH_R, -3)
  shape.lineTo(ARCH_R, ARCH_Y)
  shape.absarc(0, ARCH_Y, ARCH_R, 0, Math.PI, false)
  shape.lineTo(-ARCH_R, -3)
  shape.lineTo(-SPAN, -3)
  const g = new THREE.ExtrudeGeometry(shape, { depth: WIDTH, bevelEnabled: false, curveSegments: 16 })
  g.translate(0, 0, -WIDTH / 2)
  return g
}

// Low parapet walls along both edges, following the deck's curve
function parapetGeometry(z: number) {
  const shape = new THREE.Shape()
  shape.moveTo(-SPAN + 0.3, deckY(-SPAN + 0.3))
  for (let i = 1; i <= 20; i++) {
    const u = -SPAN + 0.3 + (i / 20) * (SPAN - 0.3) * 2
    shape.lineTo(u, deckY(u))
  }
  for (let i = 20; i >= 0; i--) {
    const u = -SPAN + 0.3 + (i / 20) * (SPAN - 0.3) * 2
    shape.lineTo(u, deckY(u) + 0.5 - (Math.abs(u) > SPAN - 1.2 ? 0.25 : 0))
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 })
  g.translate(0, 0, z - 0.16)
  return g
}

function Bridge() {
  const { position, yaw, geos, texture } = useMemo(() => {
    return {
      position: [bridge.x, BASE, bridge.z] as [number, number, number],
      // ExtrudeGeometry runs along x; turn it so x points across the stream
      yaw: bridge.yaw - Math.PI / 2,
      geos: { arch: archGeometry(), left: parapetGeometry(-WIDTH / 2 + 0.16), right: parapetGeometry(WIDTH / 2 - 0.16) },
      texture: stoneTexture(),
    }
  }, [])
  const stone = useMemo(() => {
    const t = texture.clone()
    t.repeat.set(0.35, 0.35)
    t.needsUpdate = true
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })
  }, [texture])
  // Timber handrail posts along one parapet
  const posts = useMemo(() => {
    const out: [number, number][] = []
    for (let u = -SPAN + 0.8; u <= SPAN - 0.8; u += 1.55) out.push([u, deckY(u) + 0.5])
    return out
  }, [])
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <RigidBody type="fixed" colliders="trimesh">
        <mesh geometry={geos.arch} material={stone} castShadow receiveShadow />
        <mesh geometry={geos.left} material={stone} castShadow />
        <mesh geometry={geos.right} material={stone} castShadow />
      </RigidBody>
      {posts.map(([u, y], i) => (
        <mesh key={i} position={[u, y + 0.3, WIDTH / 2 - 0.16]} castShadow>
          <boxGeometry args={[0.1, 0.6, 0.1]} />
          <meshStandardMaterial color="#8a5f3c" roughness={0.9} />
        </mesh>
      ))}
      {posts.slice(1).map(([u, y], i) => {
        const [pu, py] = posts[i]
        const len = Math.hypot(u - pu, y - py)
        return (
          <mesh
            key={i}
            position={[(u + pu) / 2, (y + py) / 2 + 0.6, WIDTH / 2 - 0.16]}
            rotation={[0, 0, Math.atan2(y - py, u - pu)]}
          >
            <boxGeometry args={[len + 0.06, 0.08, 0.1]} />
            <meshStandardMaterial color="#9a6b43" roughness={0.9} />
          </mesh>
        )
      })}
    </group>
  )
}

export default function Water() {
  const high = useGame((s) => s.quality === 'high')
  const { streamGeo, pondGeo, flowing, still } = useMemo(
    () => ({ streamGeo: streamGeometry(), pondGeo: pondGeometry(), flowing: waterMaterial(1), still: waterMaterial(0.25) }),
    [],
  )
  return (
    <>
      <mesh geometry={streamGeo} material={flowing} renderOrder={3} />
      <mesh geometry={pondGeo} material={still} renderOrder={3} />
      <Reeds count={high ? 220 : 90} />
      <Bridge />
    </>
  )
}
