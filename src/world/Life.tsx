import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from './game'
import { ISLAND_RADIUS, landmarks } from './landmarks'
import { roverPose } from './store'
import { windTime } from './wind'

// Small living details that make the island feel calm: grass and trees
// swaying in the wind, drifting pollen, butterflies, distant birds and
// foam along the shore. All procedural and cheap; "low quality" draws less.

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

// Keep decorations off the places and the paths
function clearSpot(x: number, z: number) {
  return landmarks.every((l) => {
    const [lx, lz] = l.position
    if (Math.hypot(x - lx, z - lz) < l.zone * 0.8) return false
    if (l.id === 'home') return true
    const t = Math.max(0, Math.min(1, (x * lx + z * lz) / (lx * lx + lz * lz)))
    return Math.hypot(x - lx * t, z - lz * t) > 2.2
  })
}

// ---------------------------------------------------------------------------
// Grass: thousands of instanced blades, bent by a tiny vertex shader
// ---------------------------------------------------------------------------

function Grass({ count }: { count: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => {
    // A thin tapered blade, pivoting at its base
    const g = new THREE.BufferGeometry()
    const w = 0.09
    const h = 0.55
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, 0, h, 0], 3),
    )
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
    g.computeVertexNormals()
    return g
  }, [])
  const material = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windTime
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 base = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float bend = uv.y * uv.y;
          transformed.x += sin(uTime * 1.7 + base.x * 0.35 + base.z * 0.2) * 0.18 * bend;
          transformed.z += cos(uTime * 1.3 + base.z * 0.3) * 0.08 * bend;`,
        )
    }
    return m
  }, [])

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const rand = seeded(3)
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    // Close to the ground's own green, so blades read as texture, not spikes
    const greens = ['#9fd27f', '#a8d98a', '#b4dd8f', '#96cc77', '#c2e09c']
    let placed = 0
    let tries = 0
    while (placed < count && tries++ < count * 4) {
      const r = Math.sqrt(rand()) * (ISLAND_RADIUS - 3)
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (!clearSpot(x, z)) continue
      dummy.position.set(x, 0, z)
      dummy.rotation.set(0, rand() * Math.PI, 0)
      const s = 0.7 + rand() * 0.9
      dummy.scale.set(s, s * (0.8 + rand() * 0.6), s)
      dummy.updateMatrix()
      m.setMatrixAt(placed, dummy.matrix)
      m.setColorAt(placed, color.set(greens[Math.floor(rand() * greens.length)]))
      placed++
    }
    m.count = placed
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [count])

  return <instancedMesh ref={mesh} args={[geometry, material, count]} frustumCulled={false} receiveShadow />
}

// ---------------------------------------------------------------------------
// Pollen: warm glints drifting around wherever the rover is
// ---------------------------------------------------------------------------

function Pollen({ count }: { count: number }) {
  const points = useRef<THREE.Points>(null)
  const seeds = useMemo(() => {
    const rand = seeded(5)
    return Array.from({ length: count }, () => ({
      x: (rand() - 0.5) * 60,
      y: 0.6 + rand() * 5,
      z: (rand() - 0.5) * 60,
      p: rand() * 10,
      s: 0.3 + rand() * 0.5,
    }))
  }, [count])
  const positions = useMemo(() => new Float32Array(count * 3), [count])
  // A soft round glow instead of square points
  const sprite = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 32
    const ctx = c.getContext('2d')!
    const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.35, 'rgba(255,240,200,0.6)')
    grad.addColorStop(1, 'rgba(255,230,180,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 32, 32)
    return new THREE.CanvasTexture(c)
  }, [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    seeds.forEach((s, i) => {
      // Wrap around the rover so there is always some nearby
      const wx = ((s.x + t * s.s * 0.8 - roverPose.x + 30) % 60 + 60) % 60 - 30 + roverPose.x
      const wz = ((s.z + Math.sin(t * 0.2 + s.p) * 2 - roverPose.z + 30) % 60 + 60) % 60 - 30 + roverPose.z
      positions[i * 3] = wx
      positions[i * 3 + 1] = s.y + Math.sin(t * s.s + s.p) * 0.6
      positions[i * 3 + 2] = wz
    })
    const attr = points.current?.geometry.getAttribute('position')
    if (attr) attr.needsUpdate = true
  })
  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={sprite}
        color="#ffe7a8"
        size={0.35}
        sizeAttenuation
        transparent
        opacity={0.85}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

// ---------------------------------------------------------------------------
// Butterflies: two flapping wings each, fluttering over the meadows
// ---------------------------------------------------------------------------

const BUTTERFLY_COLORS = ['#a78bfa', '#fbbf24', '#f9a8d4', '#7dd3fc', '#fde68a', '#c4b5fd']

function Butterfly({ i }: { i: number }) {
  const g = useRef<THREE.Group>(null)
  const left = useRef<THREE.Group>(null)
  const right = useRef<THREE.Group>(null)
  const home = useMemo(() => {
    const rand = seeded(100 + i * 7)
    for (let k = 0; k < 50; k++) {
      const r = 12 + rand() * 38
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (clearSpot(x, z)) return { x, z, r: 3 + rand() * 4, speed: 0.25 + rand() * 0.3, p: rand() * 10 }
    }
    return { x: 10, z: 10, r: 4, speed: 0.3, p: 0 }
  }, [i])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * home.speed + home.p
    if (!g.current) return
    const x = home.x + Math.cos(t) * home.r + Math.sin(t * 2.3) * 0.8
    const z = home.z + Math.sin(t * 0.8) * home.r
    g.current.position.set(x, 1.4 + Math.sin(t * 3.1) * 0.5, z)
    g.current.rotation.y = Math.atan2(-Math.sin(t) * home.r, Math.cos(t * 0.8) * home.r * 0.8)
    const flap = Math.sin(clock.elapsedTime * 14 + home.p) * 0.9
    if (left.current) left.current.rotation.z = 0.2 + flap
    if (right.current) right.current.rotation.z = -0.2 - flap
  })
  const color = BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]
  return (
    <group ref={g} scale={0.6}>
      {/* each wing hinges at the body and lies flat */}
      <group ref={left}>
        <mesh position={[-0.2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.4, 0.3]} />
          <meshLambertMaterial color={color} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={right}>
        <mesh position={[0.2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.4, 0.3]} />
          <meshLambertMaterial color={color} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

function Butterflies({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Butterfly key={i} i={i} />
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Birds: a small flock gliding in a big slow circle far overhead
// ---------------------------------------------------------------------------

function Birds() {
  const flock = useRef<THREE.Group>(null)
  const wings = useRef<(THREE.Group | null)[]>([])
  const offsets = useMemo(
    () => [
      [0, 0, 0],
      [-2.2, -0.3, -1.6],
      [2.2, -0.3, -1.6],
      [-4.4, -0.6, -3.2],
      [4.4, -0.6, -3.2],
    ],
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.05
    if (flock.current) {
      flock.current.position.set(Math.cos(t) * 75, 38 + Math.sin(t * 3) * 2, Math.sin(t) * 75)
      flock.current.rotation.y = -t
    }
    wings.current.forEach((w, i) => {
      if (w) w.rotation.z = Math.sin(clock.elapsedTime * 4 + i) * 0.35
    })
  })
  return (
    <group ref={flock}>
      {offsets.map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]} rotation={[0, Math.PI / 2, 0]}>
          <group ref={(w) => { wings.current[i] = w }}>
            <mesh position={[-0.6, 0, 0]} rotation={[0, 0, 0.25]}>
              <boxGeometry args={[1.2, 0.06, 0.3]} />
              <meshBasicMaterial color="#5b4b5e" fog={false} />
            </mesh>
            <mesh position={[0.6, 0, 0]} rotation={[0, 0, -0.25]}>
              <boxGeometry args={[1.2, 0.06, 0.3]} />
              <meshBasicMaterial color="#5b4b5e" fog={false} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Shore foam: a soft white ring that breathes in and out with the waves
// ---------------------------------------------------------------------------

function ShoreFoam() {
  const inner = useRef<THREE.Mesh>(null)
  const outer = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const swell = (Math.sin(t * 0.7) + 1) / 2
    if (inner.current) {
      const m = inner.current.material as THREE.MeshBasicMaterial
      m.opacity = 0.35 + swell * 0.35
      inner.current.scale.setScalar(1 + swell * 0.012)
    }
    if (outer.current) {
      const m = outer.current.material as THREE.MeshBasicMaterial
      m.opacity = 0.25 * (1 - swell)
      outer.current.scale.setScalar(1.01 + swell * 0.03)
    }
  })
  const R = ISLAND_RADIUS + 4.6
  return (
    <>
      <mesh ref={inner} position={[0, -0.86, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[R, R + 2.2, 64]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.5} depthWrite={false} />
      </mesh>
      <mesh ref={outer} position={[0, -0.87, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[R + 2.6, R + 3.8, 64]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </>
  )
}

export default function Life() {
  const high = useGame((s) => s.quality === 'high')
  // One shared clock for every swaying shader (grass, tree tops)
  useFrame(({ clock }) => {
    windTime.value = clock.elapsedTime
  })
  return (
    <>
      <Grass count={high ? 4500 : 1500} />
      <Pollen count={high ? 140 : 60} />
      <Butterflies count={high ? 8 : 4} />
      <Birds />
      <ShoreFoam />
    </>
  )
}
