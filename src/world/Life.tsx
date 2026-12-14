import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { day } from './daylight'
import { useGame } from './game'
import Meadow from './Meadow'
import { landmarks } from './landmarks'
import { POND, clearGround, heightAt, stream } from './terrain'
import { roverPose } from './store'
import { windTime } from './wind'

// Small living details that make the island feel calm: the meadow
// (Meadow.tsx), drifting pollen and dandelion seeds, butterflies, fireflies
// and a dragonfly at the pond, bees by the Tea House and distant birds. All
// procedural and cheap; "low quality" draws less.

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

// Keep decorations on dry land, off the road and the places
const clearSpot = (x: number, z: number) => clearGround(x, z, 5)

// ---------------------------------------------------------------------------
// Pollen: warm glints drifting around wherever the rover is
// ---------------------------------------------------------------------------

function Pollen({
  count,
  seed = 5,
  color = '#ffe7a8',
  size = 0.35,
  speed = 1,
  rise = 0,
}: {
  count: number
  seed?: number
  color?: string
  size?: number
  speed?: number
  rise?: number
}) {
  const points = useRef<THREE.Points>(null)
  const seeds = useMemo(() => {
    const rand = seeded(seed)
    return Array.from({ length: count }, () => ({
      x: (rand() - 0.5) * 60,
      y: 0.6 + rand() * 5,
      z: (rand() - 0.5) * 60,
      p: rand() * 10,
      s: 0.3 + rand() * 0.5,
    }))
  }, [count, seed])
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
      const wx = ((s.x + t * s.s * 0.8 * speed - roverPose.x + 30) % 60 + 60) % 60 - 30 + roverPose.x
      const wz = ((s.z + Math.sin(t * 0.2 + s.p) * 2 - roverPose.z + 30) % 60 + 60) % 60 - 30 + roverPose.z
      positions[i * 3] = wx
      const lift = rise > 0 ? ((t * s.s * rise + s.p) % 6) : 0
      positions[i * 3 + 1] = roverPose.y + s.y + lift + Math.sin(t * s.s * speed + s.p) * 0.6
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
        color={color}
        size={size}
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
// Butterflies: one instanced mesh of wing pairs; the wings flap in the
// vertex shader, so each butterfly is only a matrix update per frame
// ---------------------------------------------------------------------------

const BUTTERFLY_COLORS = ['#a78bfa', '#fbbf24', '#f9a8d4', '#7dd3fc', '#fde68a', '#c4b5fd', '#fb923c', '#f4f1e8']

function wingGeometry() {
  // Two rounded wings hinged on the body line (x = 0), plus a side flag
  const pos: number[] = []
  const side: number[] = []
  const uv: number[] = []
  for (const sd of [-1, 1]) {
    const pts = [
      [0, 0.02],
      [0.32, 0.2],
      [0.42, 0.02],
      [0.3, -0.14],
      [0.1, -0.2],
      [0, -0.06],
    ]
    for (let i = 1; i < pts.length - 1; i++) {
      for (const k of [0, i, i + 1]) {
        pos.push(pts[k][0] * sd, 0, pts[k][1])
        side.push(sd)
        uv.push(pts[k][0] / 0.42, (pts[k][1] + 0.2) / 0.4)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

const wingVertex = /* glsl */ `
  attribute float aSide;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vTint;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING_COLOR
      vTint = instanceColor;
    #else
      vTint = vec3(1.0);
    #endif
    // Each butterfly flaps at its own phase (from its position)
    vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float flap = sin(uTime * 14.0 + root.x * 3.1 + root.z * 1.7) * 0.9 + 0.25;
    float c = cos(flap), s = sin(flap);
    vec3 p = position;
    p = vec3(p.x * c, abs(p.x) * s, p.z);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
  }
`

const wingFragment = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vTint;
  void main() {
    // Darker wing edges and a pale spot, like painted wing markings
    float edge = smoothstep(0.6, 1.0, vUv.x);
    vec3 col = mix(vTint, vTint * 0.35, edge * 0.8);
    col = mix(col, vec3(1.0), smoothstep(0.12, 0.0, distance(vUv, vec2(0.55, 0.6))) * 0.6);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function Butterflies({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const homes = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const rand = seeded(100 + i * 7)
      for (let k = 0; k < 50; k++) {
        const r = 12 + rand() * 60
        const a = rand() * Math.PI * 2
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        if (clearSpot(x, z)) return { x, z, r: 3 + rand() * 4, speed: 0.25 + rand() * 0.3, p: rand() * 10 }
      }
      return { x: 10, z: 10, r: 4, speed: 0.3, p: 0 }
    })
  }, [count])
  const { geometry, material } = useMemo(
    () => ({
      geometry: wingGeometry(),
      material: new THREE.ShaderMaterial({
        vertexShader: wingVertex,
        fragmentShader: wingFragment,
        uniforms: { uTime: windTime },
        side: THREE.DoubleSide,
      }),
    }),
    [],
  )
  useLayoutEffect(() => {
    const c = new THREE.Color()
    for (let i = 0; i < count; i++) ref.current?.setColorAt(i, c.set(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]))
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [count])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const e = useMemo(() => new THREE.Euler(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const one = useMemo(() => new THREE.Vector3(0.75, 0.75, 0.75), [])
  useFrame(({ clock }) => {
    if (!ref.current) return
    homes.forEach((h, i) => {
      const t = clock.elapsedTime * h.speed + h.p
      const x = h.x + Math.cos(t) * h.r + Math.sin(t * 2.3) * 0.8
      const z = h.z + Math.sin(t * 0.8) * h.r
      v.set(x, heightAt(x, z) + 1.4 + Math.sin(t * 3.1) * 0.5, z)
      e.set(0, Math.atan2(-Math.sin(t) * h.r, Math.cos(t * 0.8) * h.r * 0.8), 0)
      q.setFromEuler(e)
      ref.current!.setMatrixAt(i, m.compose(v, q, one))
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

// ---------------------------------------------------------------------------
// Fireflies: soft green-gold glows drifting low over the pond and stream,
// each pulsing on its own
// ---------------------------------------------------------------------------

const fireflyVertex = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  varying float vGlow;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.4 + aPhase * 6.0) * 1.2;
    p.y += sin(uTime * 0.7 + aPhase * 9.0) * 0.35;
    p.z += cos(uTime * 0.35 + aPhase * 4.0) * 1.2;
    vGlow = pow(max(sin(uTime * 1.3 + aPhase * 20.0), 0.0), 3.0);
    vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
    gl_PointSize = (0.1 + vGlow * 0.25) * 300.0 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const fireflyFragment = /* glsl */ `
  uniform float uNight;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * (0.25 + vGlow * 0.75) * (0.7 + uNight * 1.3);
    gl_FragColor = vec4(vec3(0.85, 1.0, 0.45) * a, a);
  }
`

function Fireflies({ count }: { count: number }) {
  const { positions, phases } = useMemo(() => {
    const rand = seeded(41)
    const positions: number[] = []
    const phases: number[] = []
    const pts = stream.pts
    for (let i = 0; i < count; i++) {
      // Most around the pond, the rest along the stream
      let x: number
      let z: number
      let y: number
      if (i % 3 !== 0) {
        const a = rand() * Math.PI * 2
        const r = POND.r * (0.3 + rand() * 1.1)
        x = POND.x + Math.cos(a) * r
        z = POND.z + Math.sin(a) * r
        y = stream.pondLevel
      } else {
        const p = pts[Math.floor(rand() * pts.length)]
        x = p.x + (rand() - 0.5) * 5
        z = p.z + (rand() - 0.5) * 5
        y = p.level
      }
      positions.push(x, Math.max(y, heightAt(x, z)) + 0.4 + rand() * 1.4, z)
      phases.push(rand())
    }
    return { positions: new Float32Array(positions), phases: new Float32Array(phases) }
  }, [count])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: fireflyVertex,
        fragmentShader: fireflyFragment,
        uniforms: { uTime: windTime, uNight: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  useFrame(() => {
    material.uniforms.uNight.value = day.night
  })
  return (
    <points material={material} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aPhase" args={[phases, 1]} />
      </bufferGeometry>
    </points>
  )
}

// ---------------------------------------------------------------------------
// A dragonfly over the pond: hovers, then darts somewhere new
// ---------------------------------------------------------------------------

function Dragonfly() {
  const g = useRef<THREE.Group>(null)
  const wings = useRef<THREE.Group>(null)
  const st = useMemo(() => {
    const y = stream.pondLevel + 0.7
    return { from: new THREE.Vector3(POND.x, y, POND.z), to: new THREE.Vector3(POND.x + 2, y, POND.z), k: 1, wait: 0, rand: seeded(53) }
  }, [])
  const pos = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }, rawDt) => {
    if (!g.current) return
    g.current.visible = Math.hypot(roverPose.x - POND.x, roverPose.z - POND.z) < 50
    if (!g.current.visible) return
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    if (st.k >= 1) {
      st.wait -= dt
      if (st.wait <= 0) {
        st.from.copy(st.to)
        const a = st.rand() * Math.PI * 2
        const r = st.rand() * POND.r * 0.9
        st.to.set(POND.x + Math.cos(a) * r, stream.pondLevel + 0.4 + st.rand() * 1.2, POND.z + Math.sin(a) * r)
        st.k = 0
        st.wait = 0.8 + st.rand() * 2.5
      }
    } else {
      st.k = Math.min(1, st.k + dt * 2.2)
    }
    const k = st.k * st.k * (3 - 2 * st.k)
    pos.lerpVectors(st.from, st.to, k)
    pos.y += Math.sin(t * 9) * 0.03
    g.current.position.copy(pos)
    g.current.rotation.y = Math.atan2(st.to.x - st.from.x, st.to.z - st.from.z)
    if (wings.current) wings.current.rotation.z = Math.sin(t * 60) * 0.3
  })
  return (
    <group ref={g}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.08]}>
        <cylinderGeometry args={[0.018, 0.01, 0.42, 5]} />
        <meshStandardMaterial color="#2f8f9a" emissive="#1c5f68" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.14]}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshStandardMaterial color="#2f6f7a" />
      </mesh>
      <group ref={wings} position={[0, 0.02, 0.06]}>
        {[0.04, -0.04].map((z) =>
          [-1, 1].map((sd) => (
            <mesh key={`${z}${sd}`} position={[0.13 * sd, 0, z]} rotation={[-Math.PI / 2, 0, sd * (z > 0 ? -0.15 : 0.15)]}>
              <planeGeometry args={[0.24, 0.05]} />
              <meshBasicMaterial color="#e6f4f6" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          )),
        )}
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Bumblebees bobbing round the flowers by the Tea House
// ---------------------------------------------------------------------------

const teaHouse = landmarks.find((l) => l.id === 'home')!

function Bee({ i }: { i: number }) {
  const g = useRef<THREE.Group>(null)
  const wings = useRef<THREE.Group>(null)
  // The flower boxes and plants along the front of the house
  const centre = useMemo(() => {
    const lx = [-3.2, 0, 3.2][i % 3]
    const lz = 0.6
    const s = Math.sin(teaHouse.yaw)
    const c = Math.cos(teaHouse.yaw)
    const x = teaHouse.position[0] + lx * c + lz * s
    const z = teaHouse.position[1] - lx * s + lz * c
    return { x, z, y: heightAt(x, z) + 1.1, p: i * 2.1 }
  }, [i])
  useFrame(({ clock }) => {
    if (!g.current) return
    g.current.visible = Math.hypot(roverPose.x - centre.x, roverPose.z - centre.z) < 40
    if (!g.current.visible) return
    const t = clock.elapsedTime * 1.3 + centre.p
    {
      g.current.position.set(
        centre.x + Math.sin(t) * 0.9 + Math.sin(t * 3.7) * 0.15,
        centre.y + Math.sin(t * 2.3) * 0.3,
        centre.z + Math.cos(t * 0.8) * 0.7,
      )
      g.current.rotation.y = t + Math.PI / 2
    }
    if (wings.current) wings.current.rotation.z = Math.sin(clock.elapsedTime * 70) * 0.5
  })
  return (
    <group ref={g} scale={0.7}>
      <mesh scale={[0.07, 0.065, 0.1]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#f2c230" />
      </mesh>
      {[-0.03, 0.03].map((z) => (
        <mesh key={z} position={[0, 0, z]} scale={[0.072, 0.067, 0.018]}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshStandardMaterial color="#2a2320" />
        </mesh>
      ))}
      <group ref={wings} position={[0, 0.06, 0]}>
        {[-1, 1].map((sd) => (
          <mesh key={sd} position={[0.05 * sd, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.045, 8]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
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

export default function Life() {
  const high = useGame((s) => s.quality === 'high')
  // Day creatures head home after dusk
  const dayLife = useRef<THREE.Group>(null)
  // One shared clock for every swaying shader (grass, tree tops)
  useFrame(({ clock }) => {
    windTime.value = clock.elapsedTime
    if (dayLife.current) dayLife.current.visible = day.night < 0.55
  })
  return (
    <>
      <Meadow />
      <Pollen count={high ? 140 : 60} />
      {/* Dandelion seeds: pale fluff drifting slowly up and away */}
      <Pollen count={high ? 40 : 15} seed={13} color="#fbfaf2" size={0.22} speed={0.5} rise={0.25} />
      <group ref={dayLife}>
        <Butterflies count={high ? 14 : 6} />
        <Dragonfly />
        {Array.from({ length: high ? 3 : 1 }, (_, i) => (
          <Bee key={i} i={i} />
        ))}
        <Birds />
      </group>
      <Fireflies key={high ? 'h' : 'l'} count={high ? 70 : 30} />
    </>
  )
}
