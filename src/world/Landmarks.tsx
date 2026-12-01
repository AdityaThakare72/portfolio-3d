import { useFrame } from '@react-three/fiber'
import { CylinderCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { nodeById, nodes } from '../data/portfolio'
import { landmarks, type Landmark } from './landmarks'
import { P } from './palette'
import { Beacon, Box, Cyl, Label, Roof, Tag } from './parts'
import { useWorld } from './store'
import { SEA_LEVEL, heightAt } from './terrain'

// Every landmark is built with its front facing +z, then turned towards home base

function Home() {
  return (
    <>
      <RigidBody type="fixed" colliders="cuboid" position={[0, 0, -3]}>
        <Box p={[0, 1.5, 0]} s={[6, 3, 4.5]} c={P.white} />
      </RigidBody>
      <Roof p={[0, 4.1, -3]} w={6.8} h={2.2} d={5.2} c={P.violet} />
      <Box p={[0, 1.1, -0.7]} s={[1.2, 2.2, 0.1]} c={P.wood} />
      <Box p={[-1.9, 1.8, -0.7]} s={[1.1, 0.9, 0.1]} c={P.glass} emissive={P.glass} glow={0.3} />
      <Box p={[1.9, 1.8, -0.7]} s={[1.1, 0.9, 0.1]} c={P.glass} emissive={P.glass} glow={0.3} />
      {/* flag */}
      <Cyl p={[3.8, 2.5, -1]} rt={0.06} rb={0.06} h={5} c={P.slate} />
      <Flag p={[4.4, 4.6, -1]} c={P.accent} />
    </>
  )
}

function Flag({ p, c }: { p: [number, number, number]; c: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 3 + p[0]) * 0.25
  })
  return (
    <mesh ref={ref} position={p}>
      <boxGeometry args={[1.2, 0.7, 0.04]} />
      <meshStandardMaterial color={c} flatShading />
    </mesh>
  )
}

function NeonTower() {
  const light = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (light.current) light.current.emissiveIntensity = 1.2 + Math.sin(clock.elapsedTime * 3) * 0.8
  })
  return (
    <>
      <RigidBody type="fixed" colliders="cuboid" position={[0, 0, -2]}>
        <Box p={[0, 9, 0]} s={[6, 18, 6]} c={P.glass} />
      </RigidBody>
      {Array.from({ length: 8 }, (_, i) => (
        <Box key={i} p={[0, 1.5 + i * 2.1, -2]} s={[6.15, 0.35, 6.15]} c={P.dark} emissive={P.accent} glow={0.35} />
      ))}
      <Box p={[0, 18.4, -2]} s={[4, 0.8, 4]} c={P.dark} />
      <Cyl p={[0, 20, -2]} rt={0.08} rb={0.12} h={3} c={P.slate} />
      <mesh position={[0, 21.6, -2]}>
        <sphereGeometry args={[0.35, 10, 10]} />
        <meshStandardMaterial ref={light} color={P.emerald} emissive={P.emerald} />
      </mesh>
      {/* entrance canopy */}
      <Box p={[0, 2.6, 1.6]} s={[3.4, 0.2, 1.4]} c={P.dark} />
      <Box p={[0, 1.2, 1.05]} s={[2, 2.4, 0.1]} c={P.accent} emissive={P.accent} glow={0.25} />
      <Tag p={[0, 3.4, 2.4]} tone="green">● In production</Tag>
    </>
  )
}

function Library({ id }: { id: string }) {
  const active = useWorld((s) => s.nearby === id)
  const shelf = useRef<THREE.MeshStandardMaterial[]>([])
  useFrame(({ clock }) => {
    shelf.current.forEach((m, i) => {
      if (!m) return
      // Shelves "retrieve" in turn while you're parked here
      m.emissiveIntensity = active ? 0.2 + Math.max(0, Math.sin(clock.elapsedTime * 3 - i * 0.9)) * 1.4 : 0.1
    })
  })
  const columns = [-3.6, -2.2, -0.75, 0.75, 2.2, 3.6]
  return (
    <>
      <RigidBody type="fixed" colliders="cuboid">
        <Box p={[0, 0.25, -1]} s={[9.5, 0.5, 7]} c={P.white} />
        <Box p={[0, 3.2, -3.9]} s={[9, 5.4, 0.4]} c={P.white} />
      </RigidBody>
      <Box p={[0, 0.55, 2.7]} s={[8, 0.3, 0.8]} c={P.white} />
      {columns.map((x) => (
        <RigidBody key={x} type="fixed" colliders={false} position={[x, 0, 1.6]}>
          <CylinderCollider args={[2.4, 0.32]} position={[0, 2.9, 0]} />
          <Cyl p={[0, 2.9, 0]} rt={0.3} rb={0.34} h={4.8} c={P.white} />
        </RigidBody>
      ))}
      <Box p={[0, 5.55, -1]} s={[9.6, 0.5, 6.6]} c={P.white} />
      <mesh position={[0, 6.5, -1]} rotation={[-Math.PI / 2, 0, 0]} scale={[4.9, 6.4, 1.3]} castShadow>
        <cylinderGeometry args={[1, 1, 0.6, 3, 1]} />
        <meshStandardMaterial color={P.white} flatShading />
      </mesh>
      {/* glowing book shelves */}
      {[-3, -1, 1, 3].map((x, i) => (
        <mesh key={x} position={[x, 2.3, -3.4]} castShadow>
          <boxGeometry args={[1.6, 3.2, 0.5]} />
          <meshStandardMaterial
            ref={(m) => {
              if (m) shelf.current[i] = m
            }}
            color={P.wood}
            emissive={P.amber}
            emissiveIntensity={0.1}
            flatShading
          />
        </mesh>
      ))}
      <Tag p={[0, 7.8, 2]}>⚖ cited answers · 70K chunks</Tag>
    </>
  )
}

// The router benchmark as a race: a tiny XGBoost kart laps a slow LLM blimp
function RaceTrack() {
  const kart = useRef<THREE.Group>(null)
  const blimp = useRef<THREE.Group>(null)
  const R = 7.5
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (kart.current) {
      const a = t * 1.3
      kart.current.position.set(Math.cos(a) * R, 0, Math.sin(a) * R * 0.65)
      kart.current.rotation.y = -a
    }
    if (blimp.current) {
      const a = t * 0.3 + 1
      blimp.current.position.set(Math.cos(a) * R, 5 + Math.sin(t) * 0.3, Math.sin(a) * R * 0.65)
      blimp.current.rotation.y = -a
    }
  })
  return (
    <>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.65, 1]} receiveShadow>
        <ringGeometry args={[R - 1.4, R + 1.4, 40]} />
        <meshStandardMaterial color={P.dark} />
      </mesh>
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.65, 1]}>
        <ringGeometry args={[R - 0.06, R + 0.06, 40]} />
        <meshStandardMaterial color={P.white} />
      </mesh>
      <group ref={kart}>
        <Box p={[0, 0.4, 0]} s={[0.7, 0.35, 1.3]} c={P.emerald} r={[0, Math.PI / 2, 0]} />
        <Box p={[0, 0.72, 0]} s={[0.5, 0.3, 0.5]} c={P.white} />
        <Tag p={[0, 1.6, 0]} tone="green">XGBoost · 5 MB · 0.74</Tag>
      </group>
      <group ref={blimp}>
        <mesh scale={[1, 1, 2.4]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <sphereGeometry args={[0.9, 12, 10]} />
          <meshStandardMaterial color={P.rose} flatShading />
        </mesh>
        <Box p={[0, -0.95, 0]} s={[0.8, 0.35, 0.5]} c={P.white} />
        <Tag p={[0, 1.7, 0]} tone="amber">LLM router · 0.51</Tag>
      </group>
      {/* finish arch with the scoreboard */}
      <RigidBody type="fixed" colliders="cuboid" position={[0, 0, 4.9]}>
        <Box p={[-2.3, 1.8, 0]} s={[0.4, 3.6, 0.4]} c={P.white} />
        <Box p={[2.3, 1.8, 0]} s={[0.4, 3.6, 0.4]} c={P.white} />
      </RigidBody>
      <Box p={[0, 3.9, 4.9]} s={[5.2, 0.9, 0.3]} c={P.dark} emissive={P.accent} glow={0.2} />
      <Tag p={[0, 3.9, 5.2]}>exact match: fine-tuned Laya 0.76 · LLM 0.51</Tag>
    </>
  )
}

// Researcher, Writer and Critic pass a draft around until the score clears the bar
function ResearchLab() {
  const draft = useRef<THREE.Mesh>(null)
  const bar = useRef<THREE.Mesh>(null)
  const robots: [number, number, string, string][] = [
    [-2.4, 2.2, P.accent, 'Researcher'],
    [2.4, 2.2, P.violet, 'Writer'],
    [0, 4.6, P.rose, 'Critic'],
  ]
  useFrame(({ clock }) => {
    // 6s loop: researcher → writer → critic, twice, then it passes
    const t = clock.elapsedTime % 6
    const stops = [robots[0], robots[1], robots[2], robots[1], robots[2]]
    const seg = Math.min(4, Math.floor(t / 1.2))
    const f = (t % 1.2) / 1.2
    const a = stops[seg]
    const b = stops[Math.min(4, seg + 1)]
    if (draft.current) {
      draft.current.position.set(
        THREE.MathUtils.lerp(a[0], b[0], f),
        1.6 + Math.sin(f * Math.PI) * 1.2,
        THREE.MathUtils.lerp(a[1], b[1], f),
      )
    }
    if (bar.current) {
      const score = t < 3.6 ? 0.45 : Math.min(1, 0.45 + (t - 3.6) * 0.4)
      bar.current.scale.x = score
      bar.current.position.x = -1 + score
    }
  })
  return (
    <>
      <RigidBody type="fixed" colliders="hull" position={[0, 0, -3.5]}>
        <mesh castShadow receiveShadow>
          <sphereGeometry args={[4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={P.white} flatShading />
        </mesh>
      </RigidBody>
      <Box p={[0, 1.2, 0.3]} s={[1.6, 2.4, 0.2]} c={P.accent} emissive={P.accent} glow={0.3} />
      <RigidBody type="fixed" colliders="hull">
        <Cyl p={[0, 0.5, 3.3]} rt={1.2} rb={1.2} h={1} c={P.wood} seg={10} />
      </RigidBody>
      {robots.map(([x, z, c, name]) => (
        <group key={name} position={[x, 0, z]}>
          <Cyl p={[0, 0.7, 0]} rt={0.4} rb={0.5} h={1.4} c={c} />
          <mesh position={[0, 1.65, 0]} castShadow>
            <sphereGeometry args={[0.42, 10, 8]} />
            <meshStandardMaterial color={P.white} flatShading />
          </mesh>
          <Tag p={[0, 2.5, 0]}>{name}</Tag>
        </group>
      ))}
      <mesh ref={draft} castShadow>
        <boxGeometry args={[0.5, 0.06, 0.7]} />
        <meshStandardMaterial color={P.white} emissive={P.amber} emissiveIntensity={0.4} />
      </mesh>
      {/* the Critic's score bar */}
      <group position={[0, 3.6, 4.6]}>
        <Box p={[0, 0, 0]} s={[2.1, 0.3, 0.1]} c={P.dark} />
        <mesh ref={bar} position={[0, 0, 0.06]}>
          <boxGeometry args={[2, 0.22, 0.05]} />
          <meshStandardMaterial color={P.emerald} emissive={P.emerald} emissiveIntensity={0.6} />
        </mesh>
        <Box p={[0.6, 0, 0.1]} s={[0.05, 0.45, 0.05]} c={P.amber} />
      </group>
    </>
  )
}

// Knock the sensors over and the failure-risk gauge climbs
function Factory() {
  const sensors = useRef<(RapierRigidBody | null)[]>([])
  const needle = useRef<THREE.Group>(null)
  const smoke = useRef<THREE.Group>(null)
  const [risk, setRisk] = useState(0)
  useFrame(({ clock }, dt) => {
    let fallen = 0
    for (const s of sensors.current) {
      if (!s) continue
      const q = s.rotation()
      // tilt: how far the pillar's up axis leans
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w))
      if (up.y < 0.7) fallen++
    }
    const r = fallen / Math.max(1, sensors.current.length)
    if (Math.abs(r - risk) > 0.01) setRisk(r)
    if (needle.current) {
      const target = Math.PI / 2 - r * Math.PI
      needle.current.rotation.z += (target - needle.current.rotation.z) * (1 - Math.exp(-dt * 4))
    }
    smoke.current?.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.5 + i / 4) % 1
      c.position.y = 9 + t * 4
      c.scale.setScalar(0.4 + t * 0.9)
      ;((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.7 * (1 - t)
    })
  })
  return (
    <>
      <RigidBody type="fixed" colliders="cuboid" position={[0, 0, -2.5]}>
        <Box p={[0, 2.5, 0]} s={[9, 5, 6]} c={P.rock} />
      </RigidBody>
      {[-3, 0, 3].map((x) => (
        <mesh key={x} position={[x, 5.7, -2.5]} rotation={[Math.PI / 2, 0, Math.PI / 2]} scale={[1, 1, 1]} castShadow>
          <cylinderGeometry args={[1.7, 1.7, 6, 3, 1]} />
          <meshStandardMaterial color={P.slate} flatShading />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders="hull" position={[3.4, 0, -4.5]}>
        <Cyl p={[0, 4.5, 0]} rt={0.6} rb={0.8} h={9} c={P.rose} />
      </RigidBody>
      <group ref={smoke} position={[3.4, 0, -4.5]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.6, 8, 6]} />
            <meshStandardMaterial color={P.white} transparent opacity={0.6} flatShading />
          </mesh>
        ))}
      </group>
      <Box p={[0, 1.4, 0.55]} s={[3, 2.8, 0.1]} c={P.amber} emissive={P.amber} glow={0.15} />
      {/* failure-risk gauge */}
      <group position={[-3.2, 3, 0.7]}>
        <Box p={[0, 0, 0]} s={[2.2, 1.4, 0.15]} c={P.dark} />
        <group ref={needle} position={[0, -0.45, 0.1]} rotation={[0, 0, Math.PI / 2]}>
          <Box p={[0.45, 0, 0]} s={[0.9, 0.08, 0.04]} c={risk > 0.5 ? P.rose : P.emerald} />
        </group>
      </group>
      <Tag p={[-3.2, 4.2, 0.8]} tone={risk > 0.5 ? 'amber' : 'green'}>
        failure risk {Math.round(risk * 100)}%
      </Tag>
      {/* sensor pillars you can knock over */}
      {[-3, -1, 1, 3].map((x, i) => (
        <RigidBody
          key={x}
          ref={(b) => {
            sensors.current[i] = b
          }}
          colliders="hull"
          position={[x, 0.9, 4]}
          mass={0.3}
        >
          <Cyl p={[0, 0, 0]} rt={0.22} rb={0.28} h={1.8} c={P.white} />
          <mesh position={[0, 1, 0]}>
            <sphereGeometry args={[0.2, 8, 6]} />
            <meshStandardMaterial color={P.accent} emissive={P.accent} emissiveIntensity={1} />
          </mesh>
        </RigidBody>
      ))}
    </>
  )
}

// Merged PRs are docked; open ones bob outside, waiting for review
function Harbour({ landmark }: { landmark: Landmark }) {
  const boats = landmark.nodeIds.map((id) => nodeById.get(id)!).filter(Boolean)
  const refs = useRef<(THREE.Group | null)[]>([])
  // The harbour's pad sits above the sea, so a ramp runs down to a jetty
  const water = SEA_LEVEL - heightAt(landmark.position[0], landmark.position[1])
  const jettyY = water + 0.6
  const RAMP = 14
  const drop = 0.1 - jettyY
  useFrame(({ clock }) => {
    refs.current.forEach((g, i) => {
      if (!g) return
      g.position.y = water - 0.3 + Math.sin(clock.elapsedTime * 1.5 + i) * 0.12
      g.rotation.z = Math.sin(clock.elapsedTime + i) * 0.05
    })
  })
  let open = 0
  return (
    <>
      {/* ramp from the pad down to a jetty on the water (-z, away from the road) */}
      <RigidBody type="fixed" colliders="cuboid">
        <Box p={[0, (0.1 + jettyY) / 2, -RAMP / 2]} s={[3, 0.2, Math.hypot(RAMP, drop)]} r={[-Math.atan2(drop, RAMP), 0, 0]} c={P.wood} />
        <Box p={[0, jettyY, -RAMP - 5]} s={[3.4, 0.2, 10]} c={P.wood} />
      </RigidBody>
      {[-RAMP - 9, -RAMP - 5, -RAMP - 1].map((z) => (
        <Cyl key={z} p={[1.8, jettyY - 0.6, z]} rt={0.15} rb={0.15} h={1.4} c={P.trunk} />
      ))}
      {boats.map((n, i) => {
        const merged = n.prStatus === 'merged'
        const pos: [number, number, number] = merged
          ? [3.6, water - 0.3, -RAMP - 3 - i * 4]
          : [-5 - open * 3.5, water - 0.3, -RAMP - 8 - (open++ % 2) * 4]
        return (
          <group key={n.id} ref={(g) => { refs.current[i] = g }} position={pos}>
            <mesh scale={[1, 0.5, 2.2]} castShadow>
              <sphereGeometry args={[1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
              <meshStandardMaterial color={P.white} flatShading side={THREE.DoubleSide} />
            </mesh>
            <Cyl p={[0, 1.2, 0]} rt={0.05} rb={0.05} h={2.4} c={P.slate} />
            <Box p={[0.45, 2, 0]} s={[0.8, 0.5, 0.04]} c={merged ? P.emerald : P.amber} />
            <Tag p={[0, 3, 0]} tone={merged ? 'green' : 'amber'} size={2}>
              {n.label} #{n.links?.source?.match(/pull\/(\d+)/)?.[1]} · {merged ? 'merged' : 'open'}
            </Tag>
          </group>
        )
      })}
    </>
  )
}

function Workshop({ landmark }: { landmark: Landmark }) {
  const projects = landmark.nodeIds.map((id) => nodeById.get(id)!).filter(Boolean)
  return (
    <>
      <RigidBody type="fixed" colliders="cuboid" position={[0, 0, -2.5]}>
        <Box p={[0, 1.6, 0]} s={[6, 3.2, 4]} c={P.wood} />
      </RigidBody>
      <Roof p={[0, 4.1, -2.5]} w={6.8} h={1.8} d={4.8} c={P.slate} />
      <Box p={[0, 1.3, -0.45]} s={[3, 2.6, 0.1]} c={P.dark} />
      {projects.map((p, i) => {
        const x = (i - (projects.length - 1) / 2) * 3.2
        return (
          <group key={p.id} position={[x, 0, 2.5]}>
            <Cyl p={[0, 0.8, 0]} rt={0.08} rb={0.08} h={1.6} c={P.trunk} />
            <Box p={[0, 1.7, 0]} s={[2.6, 0.7, 0.1]} c={P.white} />
            <Tag p={[0, 1.7, 0.2]}>
              {p.shortLabel ?? p.label}
              {p.status === 'in-progress' ? ' (in progress)' : ''}
            </Tag>
          </group>
        )
      })}
    </>
  )
}

function Building({ landmark }: { landmark: Landmark }): ReactNode {
  switch (landmark.id) {
    case 'home':
      return <Home />
    case 'neon':
      return <NeonTower />
    case 'library':
      return <Library id={landmark.id} />
    case 'track':
      return <RaceTrack />
    case 'lab':
      return <ResearchLab />
    case 'factory':
      return <Factory />
    case 'harbor':
      return <Harbour landmark={landmark} />
    case 'workshop':
      return <Workshop landmark={landmark} />
    default:
      return null
  }
}

const LABEL_HEIGHT: Record<string, number> = { neon: 24, library: 9.5, home: 7, lab: 6.5, factory: 11, track: 7, harbor: 5, workshop: 6.5 }

export default function Landmarks() {
  // Keep `nodes` referenced so new projects added to the data show up after a reload
  void nodes
  return (
    <>
      {landmarks.map((l) => {
        const [x, z] = l.position
        // Each place stands on its flat pad, its front (+z) facing the road
        return (
          <group key={l.id} position={[x, heightAt(x, z), z]} rotation={[0, l.yaw, 0]}>
            <Building landmark={l} />
            <Label id={l.id} title={l.title} y={LABEL_HEIGHT[l.id] ?? 7} />
            <Beacon id={l.id} />
          </group>
        )
      })}
    </>
  )
}
