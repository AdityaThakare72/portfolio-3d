import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from './game'
import { landmarks } from './landmarks'
import { fences } from './propsLayout'
import { placeBeside } from './roadPath'
import { roverPose } from './store'
import { POND, clearGround, heightAt, nearWater, stream } from './terrain'

// A few animals going about their day: a cat asleep on a warm rock by the
// Tea House, a fox at the edge of the woods, rabbits in the meadow, a
// turtle on a log in the pond and songbirds on a fence that take off when
// the van comes close. Each is a handful of simple shapes with a small idle
// movement, so they cost almost nothing.

type V3 = [number, number, number]

const mats = new Map<string, THREE.MeshStandardMaterial>()
function mat(color: string) {
  let m = mats.get(color)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true })
    mats.set(color, m)
  }
  return m
}

const sphere = new THREE.SphereGeometry(1, 10, 8)
const cone = new THREE.ConeGeometry(1, 1, 6)
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8)

// An ellipsoid: a unit sphere scaled
function Blob({ p, s, c, r }: { p: V3; s: V3; c: string; r?: V3 }) {
  return <mesh geometry={sphere} material={mat(c)} position={p} scale={s} rotation={r} />
}

function Cone({ p, s, c, r }: { p: V3; s: V3; c: string; r?: V3 }) {
  return <mesh geometry={cone} material={mat(c)} position={p} scale={s} rotation={r} />
}

// Animals are only drawn while the van is close enough to notice them;
// returns false (skip the animation too) when they are hidden
const SHOW_WITHIN = 45
function showIfNear(g: THREE.Object3D | null, x: number, z: number) {
  if (!g) return false
  g.visible = Math.hypot(roverPose.x - x, roverPose.z - z) < SHOW_WITHIN
  return g.visible
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

const home = landmarks.find((l) => l.id === 'home')!

// A local spot beside a place, turned with it, in world space
function nearPlace(l: (typeof landmarks)[number], lx: number, lz: number) {
  const s = Math.sin(l.yaw)
  const c = Math.cos(l.yaw)
  const x = l.position[0] + lx * c + lz * s
  const z = l.position[1] - lx * s + lz * c
  return { x, z, y: heightAt(x, z) }
}

// ---------------------------------------------------------------------------
// Sleepy tabby cat, curled up on a warm rock beside the Tea House
// ---------------------------------------------------------------------------

function Cat() {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const spot = useMemo(() => nearPlace(home, 5.2, -1.6), [])
  useFrame(({ clock }) => {
    if (!showIfNear(root.current, spot.x, spot.z)) return
    const t = clock.elapsedTime
    // Slow breathing, and the tail tip flicks now and then
    if (body.current) body.current.scale.y = 1 + Math.sin(t * 1.7) * 0.035
    if (tail.current) tail.current.rotation.y = Math.max(0, Math.sin(t * 0.7)) ** 8 * 0.5
  })
  const fur = '#d29a5c'
  const stripe = '#9a6236'
  return (
    <group ref={root} position={[spot.x, spot.y, spot.z]} rotation={[0, home.yaw + 0.6, 0]}>
      {/* The warm rock */}
      <mesh geometry={sphere} material={mat('#a39d90')} position={[0, 0.18, 0]} scale={[0.75, 0.32, 0.6]} castShadow receiveShadow />
      <group position={[0, 0.5, 0]}>
        <group ref={body}>
          <Blob p={[0, 0, 0]} s={[0.32, 0.17, 0.24]} c={fur} />
          {[-0.14, 0, 0.14].map((x) => (
            <Blob key={x} p={[x, 0.1, 0]} s={[0.035, 0.07, 0.2]} c={stripe} />
          ))}
        </group>
        {/* Head tucked against the body, ears up, eyes shut */}
        <group position={[0.27, 0.02, 0.14]} rotation={[0, -0.5, 0.15]}>
          <Blob p={[0, 0, 0]} s={[0.13, 0.11, 0.12]} c={fur} />
          <Cone p={[0.02, 0.12, 0.06]} s={[0.045, 0.09, 0.045]} c={fur} />
          <Cone p={[0.02, 0.12, -0.06]} s={[0.045, 0.09, 0.045]} c={fur} />
          <Blob p={[0.11, 0.0, 0]} s={[0.04, 0.035, 0.05]} c="#f1d9b8" />
          <Blob p={[0.1, 0.04, 0.045]} s={[0.012, 0.006, 0.025]} c="#3a2a22" />
          <Blob p={[0.1, 0.04, -0.045]} s={[0.012, 0.006, 0.025]} c="#3a2a22" />
        </group>
        {/* Tail wrapped round the front */}
        <group ref={tail} position={[-0.26, -0.06, 0.1]}>
          <mesh material={mat(fur)} rotation={[Math.PI / 2, 0, 0.3]}>
            <torusGeometry args={[0.24, 0.045, 6, 12, Math.PI * 1.1]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Red fox sitting at the edge of the woods, ears twitching, tail swaying
// ---------------------------------------------------------------------------

const foxSpot = (() => {
  for (let u = 0.31; u < 1.3; u += 0.013) {
    const b = placeBeside(u % 1, 'in', 10)
    const [x, z] = b.position
    if (!clearGround(x, z, 8) || nearWater(x, z, 6)) continue
    if (landmarks.some((l) => Math.hypot(l.position[0] - x, l.position[1] - z) < l.zone + 12)) continue
    return { x, z, yaw: b.yaw }
  }
  return null
})()

function Fox() {
  const earL = useRef<THREE.Group>(null)
  const earR = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const root = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!foxSpot || !showIfNear(root.current, foxSpot.x, foxSpot.z)) return
    const t = clock.elapsedTime
    const twitch = (k: number) => (Math.sin(t * 0.9 + k) > 0.93 ? Math.sin(t * 30) * 0.25 : 0)
    if (earL.current) earL.current.rotation.x = twitch(0)
    if (earR.current) earR.current.rotation.x = twitch(2)
    if (tail.current) tail.current.rotation.y = Math.sin(t * 1.2) * 0.35
    // Glances towards the van when it is near
    if (head.current && foxSpot) {
      const d = Math.hypot(roverPose.x - foxSpot.x, roverPose.z - foxSpot.z)
      const look = d < 25 ? Math.atan2(roverPose.x - foxSpot.x, roverPose.z - foxSpot.z) - foxSpot.yaw : Math.sin(t * 0.3) * 0.4
      const want = Math.atan2(Math.sin(look), Math.cos(look))
      head.current.rotation.y += (THREE.MathUtils.clamp(want, -1, 1) - head.current.rotation.y) * 0.05
    }
  })
  if (!foxSpot) return null
  const orange = '#d4642a'
  const cream = '#f3e6d2'
  const dark = '#3b2a24'
  return (
    <group ref={root} position={[foxSpot.x, heightAt(foxSpot.x, foxSpot.z), foxSpot.z]} rotation={[0, foxSpot.yaw, 0]}>
      {/* Sitting: haunches low, chest up */}
      <Blob p={[0, 0.3, -0.12]} s={[0.24, 0.25, 0.3]} c={orange} />
      <Blob p={[0, 0.5, 0.08]} s={[0.17, 0.25, 0.16]} c={orange} r={[0.35, 0, 0]} />
      <Blob p={[0, 0.48, 0.18]} s={[0.1, 0.18, 0.07]} c={cream} r={[0.35, 0, 0]} />
      {[-0.08, 0.08].map((x) => (
        <mesh key={x} geometry={cyl} material={mat(dark)} position={[x, 0.18, 0.16]} scale={[0.035, 0.36, 0.035]} />
      ))}
      <group ref={head} position={[0, 0.78, 0.14]}>
        <Blob p={[0, 0, 0]} s={[0.15, 0.13, 0.14]} c={orange} />
        <Cone p={[0, -0.03, 0.17]} s={[0.07, 0.2, 0.07]} c={cream} r={[Math.PI / 2, 0, 0]} />
        <Blob p={[0, -0.01, 0.27]} s={[0.025, 0.022, 0.022]} c={dark} />
        <Blob p={[0.07, 0.04, 0.11]} s={[0.018, 0.02, 0.012]} c={dark} />
        <Blob p={[-0.07, 0.04, 0.11]} s={[0.018, 0.02, 0.012]} c={dark} />
        <group ref={earL} position={[0.07, 0.11, -0.02]}>
          <Cone p={[0, 0.06, 0]} s={[0.055, 0.13, 0.035]} c={dark} />
        </group>
        <group ref={earR} position={[-0.07, 0.11, -0.02]}>
          <Cone p={[0, 0.06, 0]} s={[0.055, 0.13, 0.035]} c={dark} />
        </group>
      </group>
      {/* Big bushy tail curled round to the side, white at the tip */}
      <group ref={tail} position={[0, 0.12, -0.38]}>
        <Blob p={[0.18, 0, -0.18]} s={[0.13, 0.12, 0.34]} c={orange} r={[0, 0.7, 0]} />
        <Blob p={[0.38, 0, -0.38]} s={[0.08, 0.08, 0.1]} c={cream} r={[0, 0.7, 0]} />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Rabbits nibbling in the meadow, hopping somewhere new every few seconds
// ---------------------------------------------------------------------------

function Rabbit({ seed }: { seed: number }) {
  const g = useRef<THREE.Group>(null)
  const ears = useRef<THREE.Group>(null)
  const state = useMemo(() => {
    const rand = seeded(seed * 97 + 3)
    for (let k = 0; k < 60; k++) {
      const b = placeBeside(rand(), rand() > 0.5 ? 'in' : 'out', 8 + rand() * 7)
      const [x, z] = b.position
      if (!clearGround(x, z, 7) || nearWater(x, z, 4)) continue
      if (landmarks.some((l) => Math.hypot(l.position[0] - x, l.position[1] - z) < l.zone + 4)) continue
      return { hx: x, hz: z, x, z, heading: rand() * 6.28, hopAt: 1 + rand() * 4, hop: -1, fx: x, fz: z, rand }
    }
    return null
  }, [seed])
  const reduced = useGame((s) => s.reducedMotion)
  useFrame(({ clock }, rawDt) => {
    if (!state || !g.current || !showIfNear(g.current, state.x, state.z)) return
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    const s = state
    const near = Math.hypot(roverPose.x - s.x, roverPose.z - s.z) < 7
    if (s.hop < 0 && !reduced && (t > s.hopAt || near)) {
      // Pick the next spot: away from the van if it is close, else nearby
      s.heading = near ? Math.atan2(s.x - roverPose.x, s.z - roverPose.z) : s.heading + (s.rand() - 0.5) * 2.5
      let fx = s.x + Math.sin(s.heading) * 0.9
      let fz = s.z + Math.cos(s.heading) * 0.9
      if (Math.hypot(fx - s.hx, fz - s.hz) > 4) {
        s.heading = Math.atan2(s.hx - s.x, s.hz - s.z)
        fx = s.x + Math.sin(s.heading) * 0.9
        fz = s.z + Math.cos(s.heading) * 0.9
      }
      s.fx = fx
      s.fz = fz
      s.hop = 0
    }
    let lift = 0
    if (s.hop >= 0) {
      s.hop += dt * 3.2
      const k = Math.min(s.hop, 1)
      lift = Math.sin(k * Math.PI) * 0.3
      const x = s.x + (s.fx - s.x) * k
      const z = s.z + (s.fz - s.z) * k
      g.current.position.set(x, heightAt(x, z) + lift, z)
      if (s.hop >= 1) {
        s.x = s.fx
        s.z = s.fz
        s.hop = -1
        s.hopAt = t + 2 + s.rand() * 4
      }
    } else {
      g.current.position.set(s.x, heightAt(s.x, s.z), s.z)
    }
    g.current.rotation.y = s.heading
    // Nibbling: the head dips; ears flick
    if (ears.current) ears.current.rotation.x = s.hop < 0 ? Math.max(0, Math.sin(t * 2 + seed)) * 0.35 : -0.3
  })
  if (!state) return null
  const fur = '#a88b70'
  return (
    <group ref={g} position={[state.x, heightAt(state.x, state.z), state.z]} scale={0.9}>
      <Blob p={[0, 0.16, -0.04]} s={[0.13, 0.13, 0.17]} c={fur} />
      <Blob p={[0, 0.17, -0.22]} s={[0.05, 0.05, 0.05]} c="#f4efe6" />
      <group ref={ears} position={[0, 0.25, 0.1]}>
        <Blob p={[0, 0, 0.04]} s={[0.08, 0.075, 0.09]} c={fur} />
        <Blob p={[0.035, 0.13, 0]} s={[0.022, 0.09, 0.012]} c={fur} r={[-0.2, 0, 0.15]} />
        <Blob p={[-0.035, 0.13, 0]} s={[0.022, 0.09, 0.012]} c={fur} r={[-0.2, 0, -0.15]} />
        <Blob p={[0.045, 0.02, 0.1]} s={[0.012, 0.014, 0.01]} c="#2c2320" />
        <Blob p={[-0.045, 0.02, 0.1]} s={[0.012, 0.014, 0.01]} c="#2c2320" />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Turtle on a mossy log in the pond, poking its head out and back in
// ---------------------------------------------------------------------------

function Turtle() {
  const head = useRef<THREE.Group>(null)
  const root = useRef<THREE.Group>(null)
  const x = POND.x + 2.6
  const z = POND.z - 1.8
  const y = stream.pondLevel
  useFrame(({ clock }) => {
    if (!showIfNear(root.current, x, z)) return
    const k = Math.sin(clock.elapsedTime * 0.35) * 0.5 + 0.5
    if (head.current) head.current.position.z = 0.16 + k * 0.1
  })
  return (
    <group ref={root} position={[x, y, z]} rotation={[0, 0.7, 0]}>
      {/* The log, half sunk, with moss along the top */}
      <mesh geometry={cyl} material={mat('#7a5a3e')} position={[0, 0.05, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.28, 2.4, 0.28]} castShadow />
      <mesh geometry={cyl} material={mat('#6f9a3e')} position={[0.2, 0.25, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.1, 1.5, 0.2]} />
      <mesh geometry={cyl} material={mat('#c9a77c')} position={[1.21, 0.05, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.25, 0.02, 0.25]} />
      <group position={[-0.5, 0.33, 0]}>
        {/* Shell, belly rim, head and feet */}
        <Blob p={[0, 0.05, 0]} s={[0.24, 0.12, 0.28]} c="#5c6b38" />
        <Blob p={[0, 0.1, 0]} s={[0.15, 0.08, 0.18]} c="#76854a" />
        <Blob p={[0, -0.01, 0]} s={[0.26, 0.035, 0.3]} c="#c3b27a" />
        <group ref={head} position={[0, 0.02, 0.2]}>
          <Blob p={[0, 0, 0.05]} s={[0.07, 0.06, 0.09]} c="#8a9a5a" />
          <Blob p={[0.035, 0.03, 0.1]} s={[0.012, 0.012, 0.012]} c="#1f1f1a" />
          <Blob p={[-0.035, 0.03, 0.1]} s={[0.012, 0.012, 0.012]} c="#1f1f1a" />
        </group>
        {[
          [0.2, 0.15],
          [-0.2, 0.15],
          [0.2, -0.18],
          [-0.2, -0.18],
        ].map(([fx, fz]) => (
          <Blob key={`${fx}${fz}`} p={[fx, -0.02, fz]} s={[0.07, 0.03, 0.06]} c="#8a9a5a" />
        ))}
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Songbirds on a fence: they flutter up and circle when the van comes near,
// and settle back once it has gone
// ---------------------------------------------------------------------------

const perch = (() => {
  // The fence run nearest the start, along its top rail
  let best: (typeof fences)[number] | null = null
  let bestD = Infinity
  for (const run of fences) {
    if (run.length < 4) continue
    const m = run[Math.floor(run.length / 2)]
    const d = Math.hypot(m.x - home.parking.x, m.z - home.parking.z)
    if (d < bestD) {
      bestD = d
      best = run
    }
  }
  if (!best) return []
  const run = best
  const mid = Math.floor(run.length / 2)
  return [0.3, 0.55, 1.4, 1.7].map((f, i) => {
    const a = run[Math.min(mid - 1 + Math.floor(f), run.length - 2)]
    const b = run[Math.min(mid + Math.floor(f), run.length - 1)]
    const k = f % 1
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k + 0.94,
      z: a.z + (b.z - a.z) * k,
      yaw: Math.atan2(b.x - a.x, b.z - a.z) + (i % 2 ? Math.PI / 2 : -Math.PI / 2),
      color: ['#5b86b8', '#c4663a', '#6d8f52', '#d8a23c'][i],
      p: i * 1.7,
    }
  })
})()

function Songbird({ b }: { b: (typeof perch)[number] }) {
  const g = useRef<THREE.Group>(null)
  const wl = useRef<THREE.Group>(null)
  const wr = useRef<THREE.Group>(null)
  const st = useRef({ away: 0, flying: false })
  useFrame(({ clock }, rawDt) => {
    if (!g.current) return
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    const s = st.current
    if (s.away === 0 && !showIfNear(g.current, b.x, b.z)) return
    const d = Math.hypot(roverPose.x - b.x, roverPose.z - b.z)
    if (d < 9) s.flying = true
    else if (d > 14) s.flying = false
    s.away = THREE.MathUtils.clamp(s.away + (s.flying ? dt * 1.5 : -dt * 0.5), 0, 1)
    const e = s.away * s.away * (3 - 2 * s.away)
    const a = t * 1.4 + b.p
    const cx = b.x + Math.cos(a) * 3.5
    const cz = b.z + Math.sin(a) * 3.5
    const cy = b.y + 4 + Math.sin(t * 2 + b.p) * 0.6
    g.current.position.set(b.x + (cx - b.x) * e, b.y + (cy - b.y) * e, b.z + (cz - b.z) * e)
    // On the rail: an occasional peck and hop round; in the air: facing the way it flies
    g.current.rotation.y = e > 0.05 ? a + Math.PI : b.yaw + (Math.sin(t * 0.5 + b.p) > 0.8 ? Math.PI : 0)
    g.current.rotation.x = e > 0.05 ? 0 : Math.max(0, Math.sin(t * 3 + b.p)) ** 12 * 0.6
    // Wings folded down at rest, beating in the air
    const wing = e > 0.05 ? 0.15 + Math.sin(t * 28 + b.p) * 0.9 : -1.3
    if (wl.current) wl.current.rotation.z = wing
    if (wr.current) wr.current.rotation.z = -wing
  })
  return (
    <group ref={g} position={[b.x, b.y, b.z]}>
      <Blob p={[0, 0.07, 0]} s={[0.06, 0.06, 0.09]} c={b.color} />
      <Blob p={[0, 0.06, 0.04]} s={[0.045, 0.045, 0.05]} c="#f1e3c8" />
      <Blob p={[0, 0.13, 0.06]} s={[0.045, 0.045, 0.045]} c={b.color} />
      <Cone p={[0, 0.13, 0.115]} s={[0.012, 0.03, 0.012]} c="#e0a63a" r={[Math.PI / 2, 0, 0]} />
      <Blob p={[0, 0.08, -0.11]} s={[0.025, 0.012, 0.06]} c={b.color} r={[0.4, 0, 0]} />
      <group ref={wl} position={[0.05, 0.09, 0]}>
        <Blob p={[0.05, 0, 0]} s={[0.06, 0.01, 0.045]} c={b.color} />
      </group>
      <group ref={wr} position={[-0.05, 0.09, 0]}>
        <Blob p={[-0.05, 0, 0]} s={[0.06, 0.01, 0.045]} c={b.color} />
      </group>
    </group>
  )
}

export default function Animals() {
  const high = useGame((s) => s.quality === 'high')
  return (
    <>
      <Cat />
      <Fox />
      {Array.from({ length: high ? 5 : 2 }, (_, i) => (
        <Rabbit key={i} seed={i + 1} />
      ))}
      <Turtle />
      {perch.map((b, i) => (
        <Songbird key={i} b={b} />
      ))}
    </>
  )
}
