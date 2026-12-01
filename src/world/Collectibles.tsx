import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BUG_COUNT, TOKEN_COUNT, useGame } from './game'
import { ISLAND_RADIUS, landmarks } from './landmarks'
import { P } from './palette'
import { useHideBehindCamera } from './hideBehindCamera'
import { sfx } from './sound'
import { roverPose } from './store'

// Deterministic random so tokens are always in the same spots
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

const clearOfPlaces = (x: number, z: number, pad: number) =>
  landmarks.every((l) => Math.hypot(x - l.position[0], z - l.position[1]) > l.zone * 0.75 + pad)

const near = (x: number, z: number, r: number) => Math.hypot(roverPose.x - x, roverPose.z - z) < r

// ---------------------------------------------------------------------------
// Tokens: half along the paths (easy), half hidden around the island
// ---------------------------------------------------------------------------

function tokenSpots(): [number, number][] {
  const spots: [number, number][] = []
  for (const l of landmarks) {
    if (l.id === 'home') continue
    for (const t of [0.45, 0.58]) spots.push([l.position[0] * t, l.position[1] * t])
  }
  const rand = seeded(42)
  let tries = 0
  while (spots.length < TOKEN_COUNT && tries++ < 3000) {
    const r = 14 + rand() * (ISLAND_RADIUS - 20)
    const a = rand() * Math.PI * 2
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (clearOfPlaces(x, z, 3) && spots.every(([sx, sz]) => Math.hypot(sx - x, sz - z) > 8)) spots.push([x, z])
  }
  return spots.slice(0, TOKEN_COUNT)
}

function Tokens() {
  const spots = useMemo(tokenSpots, [])
  const collected = useGame((s) => s.tokens)
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const game = useGame.getState()
    spots.forEach(([x, z], i) => {
      const g = refs.current[i]
      if (!g) return
      g.rotation.y = t * 2 + i
      g.position.y = 1.3 + Math.sin(t * 2.5 + i) * 0.2
      if (!game.tokens.includes(i) && near(x, z, 2.2)) {
        game.collectToken(i)
        if (useGame.getState().tokens.length === TOKEN_COUNT) sfx.done()
        else sfx.token(useGame.getState().tokens.length)
      }
    })
  })
  return (
    <>
      {spots.map(([x, z], i) =>
        collected.includes(i) ? null : (
          <group key={i} ref={(g) => { refs.current[i] = g }} position={[x, 1.3, z]}>
            <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.55, 0.55, 0.14, 12]} />
              <meshStandardMaterial color={P.amber} emissive={P.amber} emissiveIntensity={0.45} metalness={0.4} roughness={0.35} flatShading />
            </mesh>
            <mesh position={[0, 0, 0.08]}>
              <boxGeometry args={[0.18, 0.5, 0.02]} />
              <meshStandardMaterial color={P.white} />
            </mesh>
            <mesh position={[0, 0.19, 0.08]}>
              <boxGeometry args={[0.46, 0.13, 0.02]} />
              <meshStandardMaterial color={P.white} />
            </mesh>
          </group>
        ),
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Bugs: little beetles wandering near the places; drive into one to fix it
// ---------------------------------------------------------------------------

const BUG_HOMES = ['library', 'factory', 'lab', 'track', 'workshop', 'neon']

function Bug({ i, home }: { i: number; home: [number, number] }) {
  const g = useRef<THREE.Group>(null)
  const legs = useRef<THREE.Group>(null)
  const state = useRef({ x: home[0], z: home[1], heading: i * 1.3, turnIn: 0 })
  const fixed = useGame((s) => s.bugs.includes(i))
  useFrame(({ clock }, rawDt) => {
    if (fixed || !g.current) return
    const dt = Math.min(rawDt, 0.1)
    const s = state.current
    // Wander, turning now and then; scurry away a little when the rover is close
    s.turnIn -= dt
    if (s.turnIn <= 0) {
      s.heading += (Math.random() - 0.5) * 2.4
      s.turnIn = 0.8 + Math.random() * 1.6
    }
    const dx = s.x - roverPose.x
    const dz = s.z - roverPose.z
    const d = Math.hypot(dx, dz)
    const scared = d < 7
    if (scared) s.heading = Math.atan2(dx, dz) + Math.sin(clock.elapsedTime * 3) * 0.6
    const speed = scared ? 4.2 : 1.6
    s.x += Math.sin(s.heading) * speed * dt
    s.z += Math.cos(s.heading) * speed * dt
    // Stay around home
    const hx = s.x - home[0]
    const hz = s.z - home[1]
    if (Math.hypot(hx, hz) > 9) s.heading = Math.atan2(-hx, -hz)
    g.current.position.set(s.x, 0.25, s.z)
    g.current.rotation.y = s.heading
    if (legs.current) legs.current.rotation.z = Math.sin(clock.elapsedTime * 25) * 0.25
    if (d < 1.9) {
      useGame.getState().fixBug(i)
      sfx.bug()
    }
  })
  if (fixed) return null
  return (
    <group ref={g} position={[home[0], 0.25, home[1]]}>
      <mesh castShadow scale={[0.55, 0.35, 0.75]}>
        <sphereGeometry args={[0.7, 10, 8]} />
        <meshStandardMaterial color={P.rose} flatShading />
      </mesh>
      <mesh position={[0, 0.05, 0.55]} castShadow>
        <sphereGeometry args={[0.22, 8, 6]} />
        <meshStandardMaterial color={P.dark} flatShading />
      </mesh>
      {[-0.15, 0.15].map((x) => (
        <mesh key={x} position={[x, 0.12, 0.72]}>
          <sphereGeometry args={[0.05, 6, 4]} />
          <meshStandardMaterial color={P.white} emissive={P.white} emissiveIntensity={0.6} />
        </mesh>
      ))}
      <group ref={legs}>
        {[-0.3, 0, 0.3].map((z) => (
          <mesh key={z} position={[0, -0.12, z]}>
            <boxGeometry args={[0.95, 0.05, 0.05]} />
            <meshStandardMaterial color={P.dark} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Bugs() {
  const homes = useMemo(
    () =>
      BUG_HOMES.slice(0, BUG_COUNT).map((id) => {
        const l = landmarks.find((x) => x.id === id) ?? landmarks[0]
        // Out on the path in front of the place, between it and home base
        const [x, z] = l.position
        const d = Math.hypot(x, z) || 1
        const back = l.zone + 3
        return [x - (x / d) * back, z - (z / d) * back] as [number, number]
      }),
    [],
  )
  return (
    <>
      {homes.map((h, i) => (
        <Bug key={i} i={i} home={h} />
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// The hallucination ghost: very confident, no sources, runs when chased
// ---------------------------------------------------------------------------

const LINES = ['100% confident ✨', 'Source? Trust me.', 'I read it somewhere', 'Definitely true!']

function Ghost() {
  const g = useRef<THREE.Group>(null)
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const tag = useRef<HTMLDivElement>(null)
  const state = useRef({ x: -20, z: 30, heading: 0, turnIn: 0, hiddenUntil: 0, line: 0, lineIn: 4 })
  useHideBehindCamera(g, tag)
  useFrame(({ clock }, rawDt) => {
    const gr = g.current
    if (!gr) return
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    const s = state.current
    const hidden = t < s.hiddenUntil
    gr.visible = !hidden
    if (tag.current) tag.current.style.display = hidden ? 'none' : ''
    if (hidden) return
    s.turnIn -= dt
    if (s.turnIn <= 0) {
      s.heading += (Math.random() - 0.5) * 2
      s.turnIn = 1 + Math.random() * 2
    }
    const dx = s.x - roverPose.x
    const dz = s.z - roverPose.z
    const d = Math.hypot(dx, dz)
    const fleeing = d < 11
    if (fleeing) s.heading = Math.atan2(dx, dz) + Math.sin(t * 1.7) * 0.9
    const speed = fleeing ? 9 : 2.5
    s.x += Math.sin(s.heading) * speed * dt
    s.z += Math.cos(s.heading) * speed * dt
    // Stay on the island
    const r = Math.hypot(s.x, s.z)
    if (r > ISLAND_RADIUS - 8) {
      s.x *= (ISLAND_RADIUS - 8) / r
      s.z *= (ISLAND_RADIUS - 8) / r
      s.heading = Math.atan2(-s.x, -s.z)
    }
    gr.position.set(s.x, 1.8 + Math.sin(t * 2) * 0.35, s.z)
    gr.rotation.y = s.heading
    if (mat.current) mat.current.opacity = 0.55 + Math.sin(t * 3) * 0.15
    s.lineIn -= dt
    if (s.lineIn <= 0) {
      s.line = (s.line + 1) % LINES.length
      s.lineIn = 4
      if (tag.current) tag.current.textContent = LINES[s.line]
    }
    if (d < 2.3) {
      useGame.getState().catchGhost()
      sfx.ghost()
      // Respawn somewhere else after a while
      const a = Math.random() * Math.PI * 2
      s.x = Math.cos(a) * 35
      s.z = Math.sin(a) * 35
      s.hiddenUntil = t + 20
    }
  })
  return (
    <group ref={g} position={[-20, 1.8, 30]}>
      <mesh castShadow>
        <sphereGeometry args={[0.9, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
        <meshStandardMaterial ref={mat} color={P.white} transparent opacity={0.6} flatShading side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.55, 0]}>
        <cylinderGeometry args={[0.72, 0.9, 1.1, 12, 1, true]} />
        <meshStandardMaterial color={P.white} transparent opacity={0.45} flatShading side={THREE.DoubleSide} />
      </mesh>
      {[-0.3, 0.3].map((x) => (
        <mesh key={x} position={[x, 0.25, 0.75]}>
          <sphereGeometry args={[0.13, 8, 6]} />
          <meshStandardMaterial color={P.dark} />
        </mesh>
      ))}
      <Html position={[0, 1.6, 0]} center distanceFactor={14} zIndexRange={[8, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={tag} className="whitespace-nowrap rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-900 shadow">
          {LINES[0]}
        </div>
      </Html>
    </group>
  )
}

export default function Collectibles() {
  return (
    <>
      <Tokens />
      <Bugs />
      <Ghost />
    </>
  )
}
