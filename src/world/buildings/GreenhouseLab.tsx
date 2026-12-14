import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { Fragment, useRef } from 'react'
import * as THREE from 'three'
import { P } from '../palette'
import { Tag } from '../parts'
import { B, C, Door, M, Plant } from './kit'

// The Research Lab as the Greenhouse Lab: a white-framed glasshouse full of
// plants on a stone footing. Out front, the Researcher, Writer and Critic
// pass a draft round a timber table until the Critic's score clears the bar.
// Front faces +z.

const Z = -3.6
const W = 8
const D = 5
const H = 2.8 // wall height
const RISE = 1.6 // roof ridge above the walls
const FRONT = Z + D / 2
const BAR = 0.07

// White frame bars over one wall: verticals every metre and a rail
function Frame({ w, h, p, r }: { w: number; h: number; p: [number, number, number]; r?: [number, number, number] }) {
  const n = Math.round(w)
  return (
    <group position={p} rotation={r}>
      <mesh position={[0, h / 2, 0]} material={M('glass')}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {Array.from({ length: n + 1 }, (_, i) => (
        <B key={i} p={[-w / 2 + (i * w) / n, h / 2, 0.02]} s={[BAR, h, BAR]} m="trim" shadow={false} />
      ))}
      {[0.05, 1.1, h - 0.04].map((y) => (
        <B key={y} p={[0, y, 0.02]} s={[w + BAR, BAR, BAR]} m="trim" shadow={false} />
      ))}
    </group>
  )
}

// One slope of the glass roof
function RoofSlope({ side }: { side: 1 | -1 }) {
  const half = D / 2
  const len = Math.hypot(half, RISE)
  const tilt = Math.atan2(RISE, half)
  const n = Math.round(W)
  return (
    <group position={[0, H + 0.3 + RISE / 2, Z + (side * half) / 2]} rotation={[side * tilt, 0, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={M('glass')}>
        <planeGeometry args={[W, len]} />
      </mesh>
      {Array.from({ length: n + 1 }, (_, i) => (
        <B key={i} p={[-W / 2 + (i * W) / n, 0.02, 0]} s={[BAR, BAR, len]} m="trim" shadow={false} />
      ))}
    </group>
  )
}

export default function GreenhouseLab() {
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
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[W / 2, (H + RISE) / 2, D / 2]} position={[0, (H + RISE) / 2, Z]} />
        <CylinderCollider args={[0.5, 1.2]} position={[0, 0.5, 3.3]} />
      </RigidBody>

      {/* Stone footing, benches of plants inside, then the glass on top */}
      <B p={[0, 0.15, Z]} s={[W + 0.3, 0.3, D + 0.3]} m="stone" />
      {[-1.4, 1.4].map((z) => (
        <Fragment key={z}>
          <B p={[0, 0.75, Z + z]} s={[W - 1, 0.1, 1]} m="timber" />
          {[-3, -1.8, -0.6, 0.6, 1.8, 3].map((x, i) => (
            <Plant key={x} p={[x, 0.8, Z + z]} s={0.75 + ((i * 7 + z * 3) % 3) * 0.12} />
          ))}
        </Fragment>
      ))}
      <Plant p={[0, 0.3, Z]} s={2} pot={false} />
      <Frame w={W} h={H} p={[0, 0.3, FRONT]} />
      <Frame w={W} h={H} p={[0, 0.3, Z - D / 2]} r={[0, Math.PI, 0]} />
      <Frame w={D} h={H} p={[W / 2, 0.3, Z]} r={[0, Math.PI / 2, 0]} />
      <Frame w={D} h={H} p={[-W / 2, 0.3, Z]} r={[0, -Math.PI / 2, 0]} />
      <RoofSlope side={1} />
      <RoofSlope side={-1} />
      <B p={[0, H + 0.3 + RISE, Z]} s={[W + 0.2, 0.12, 0.12]} m="trim" />
      {/* Glass gable ends */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * W / 2, H + 0.3, Z]} rotation={[0, (k * Math.PI) / 2, 0]} material={M('glass')}>
          <shapeGeometry
            args={[
              new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(0, RISE), new THREE.Vector2(D / 2, 0)]),
            ]}
          />
        </mesh>
      ))}
      {/* Weather vane on the ridge */}
      <B p={[2.5, H + RISE + 0.75, Z]} s={[0.05, 0.8, 0.05]} m="brass" shadow={false} />
      <B p={[2.5, H + RISE + 1.05, Z]} s={[0.7, 0.05, 0.05]} m="brass" shadow={false} />
      <mesh position={[2.85, H + RISE + 1.05, Z]} rotation={[0, 0, -Math.PI / 2]} material={M('brass')}>
        <coneGeometry args={[0.1, 0.25, 4]} />
      </mesh>

      <Door p={[0, 0.3, FRONT + 0.05]} w={1.2} h={2.3} m="sage" />

      {/* The team out front */}
      <C p={[0, 0.45, 3.3]} rt={1.2} rb={1.15} h={0.12} m="timber" seg={16} />
      <C p={[0, 0.22, 3.3]} rt={0.2} rb={0.35} h={0.42} m="timberDark" seg={8} />
      {robots.map(([x, z, c, name]) => (
        <group key={name} position={[x, 0, z]}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <cylinderGeometry args={[0.4, 0.5, 1.4, 12]} />
            <meshStandardMaterial color="#f1e7cf" roughness={0.8} />
          </mesh>
          <mesh position={[0, 1.15, 0]}>
            <cylinderGeometry args={[0.43, 0.43, 0.18, 12]} />
            <meshStandardMaterial color={c} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.65, 0]} material={M('brass')} castShadow>
            <sphereGeometry args={[0.42, 14, 10]} />
          </mesh>
          <Tag p={[0, 2.5, 0]}>{name}</Tag>
        </group>
      ))}
      <mesh ref={draft} castShadow>
        <boxGeometry args={[0.5, 0.06, 0.7]} />
        <meshStandardMaterial color="#fffaf0" emissive="#fbbf24" emissiveIntensity={0.4} />
      </mesh>
      {/* The Critic's score bar, on a timber board */}
      <group position={[0, 3.6, 4.6]}>
        <B p={[0, 0, -0.02]} s={[2.3, 0.45, 0.1]} m="timberDark" shadow={false} />
        <mesh ref={bar} position={[0, 0, 0.06]}>
          <boxGeometry args={[2, 0.22, 0.05]} />
          <meshStandardMaterial color="#34d399" emissive="#34d399" emissiveIntensity={0.6} />
        </mesh>
        <B p={[0.6, 0, 0.1]} s={[0.05, 0.45, 0.05]} m="brass" shadow={false} />
      </group>
    </>
  )
}
