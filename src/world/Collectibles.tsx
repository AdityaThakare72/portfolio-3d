import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BUG_COUNT, TOKEN_COUNT, useGame } from './game'
import { landmarks } from './landmarks'
import { roadAt } from './roadPath'
import { LAND_RADIUS, SEA_LEVEL, heightAt } from './terrain'
import { P } from './palette'
import { useHideBehindCamera } from './hideBehindCamera'
import { sfx } from './sound'
import { roverPose, useWorld } from './store'

const near = (x: number, z: number, r: number) => Math.hypot(roverPose.x - x, roverPose.z - z) < r

// ---------------------------------------------------------------------------
// Tokens: all on the road, three in each stretch between two places, so
// following the coins always leads to the next place
// ---------------------------------------------------------------------------

function tokenSpots(): [number, number][] {
  const order = [...landmarks].sort((a, b) => a.u - b.u)
  const spots: [number, number][] = []
  order.forEach((l, i) => {
    const next = order[(i + 1) % order.length]
    const gap = (next.u - l.u + 1) % 1
    for (const f of [0.4, 0.58, 0.76]) {
      const p = roadAt(l.u + gap * f)
      spots.push([p.x, p.z])
    }
  })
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
      g.position.y = heightAt(x, z) + 1.3 + Math.sin(t * 2.5 + i) * 0.2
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
          <group key={i} ref={(g) => { refs.current[i] = g }} position={[x, heightAt(x, z) + 1.3, z]}>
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
// Bugs: little ladybugs wandering near the places; drive into one to fix it
// ---------------------------------------------------------------------------

const LADYBUG_SPOTS: [number, number, number][] = [
  [0.17, 0.2, 0.15],
  [-0.17, 0.2, 0.15],
  [0.24, 0.17, -0.15],
  [-0.24, 0.17, -0.15],
  [0.12, 0.18, -0.32],
  [-0.12, 0.18, -0.32],
]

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
    g.current.position.set(s.x, heightAt(s.x, s.z) + 0.25, s.z)
    g.current.rotation.y = s.heading
    if (legs.current) legs.current.rotation.z = Math.sin(clock.elapsedTime * 25) * 0.25
    if (d < 1.9) {
      useGame.getState().fixBug(i)
      sfx.bug()
    }
  })
  if (fixed) return null
  return (
    <group ref={g} position={[home[0], heightAt(home[0], home[1]) + 0.25, home[1]]}>
      {/* A ladybug: red shell with black spots and a line down the back */}
      <mesh castShadow scale={[0.55, 0.35, 0.75]}>
        <sphereGeometry args={[0.7, 12, 8]} />
        <meshStandardMaterial color="#d8382e" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.245, -0.02]} scale={[0.02, 0.02, 0.5]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#1c1a1a" />
      </mesh>
      {LADYBUG_SPOTS.map(([x, y, z], k) => (
        <mesh key={k} position={[x, y, z]} scale={[1, 0.5, 1]}>
          <sphereGeometry args={[0.075, 8, 6]} />
          <meshStandardMaterial color="#1c1a1a" />
        </mesh>
      ))}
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
        // On the pad beside the place, just off the road
        const [x, z] = l.position
        return [(x + l.parking.x) / 2, (z + l.parking.z) / 2] as [number, number]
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
    // Stay over the meadows, away from the beach
    const r = Math.hypot(s.x, s.z)
    if (r > LAND_RADIUS - 22) {
      s.x *= (LAND_RADIUS - 22) / r
      s.z *= (LAND_RADIUS - 22) / r
      s.heading = Math.atan2(-s.x, -s.z)
    }
    gr.position.set(s.x, Math.max(heightAt(s.x, s.z), SEA_LEVEL) + 1.8 + Math.sin(t * 2) * 0.35, s.z)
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
    <group ref={g} position={[-20, heightAt(-20, 30) + 1.8, 30]}>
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
  // The little game steps aside while the van cruises
  const cruise = useWorld((s) => s.cruise)
  if (cruise) return null
  return (
    <>
      <Tokens />
      <Bugs />
      <Ghost />
    </>
  )
}
