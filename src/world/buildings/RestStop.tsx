import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { nodeById } from '../../data/portfolio'
import type { Landmark } from '../landmarks'
import { Tag } from '../parts'
import { B, C, Door, Gable, GableRoof, Lantern, M, Plant, Window } from './kit'

// The Workshop as the Explorer's Rest Stop: a timber cabin with a striped
// awning, an old sage-and-brass fuel pump for the van, barrels and crates,
// and a row of signboards out front, one per smaller project. Front faces +z.

const Z = -2.7
const W = 6.6
const D = 4.2
const H = 3
const FRONT = Z + D / 2

function FuelPump({ p }: { p: [number, number, number] }) {
  return (
    <group position={p}>
      <B p={[0, 0.1, 0]} s={[0.9, 0.2, 0.7]} m="stone" />
      <B p={[0, 0.95, 0]} s={[0.62, 1.5, 0.45]} m="sage" />
      <C p={[0, 1.85, 0]} rt={0.3} rb={0.3} h={0.32} m="cream" seg={16} />
      <mesh position={[0, 1.85, 0.16]} material={M('glassWarm')}>
        <circleGeometry args={[0.2, 16]} />
      </mesh>
      <mesh position={[0, 2.1, 0]} material={M('brass')}>
        <sphereGeometry args={[0.12, 10, 8]} />
      </mesh>
      <B p={[0, 1.15, 0.24]} s={[0.4, 0.35, 0.03]} m="cream" shadow={false} />
      {/* Nozzle hooked on the side, hose looping down */}
      <B p={[0.36, 1.2, 0]} s={[0.1, 0.3, 0.12]} m="brass" shadow={false} />
      <mesh position={[0.42, 0.8, 0]} rotation={[0, Math.PI / 2, 0]} material={M('iron')}>
        <torusGeometry args={[0.32, 0.035, 6, 14, Math.PI]} />
      </mesh>
    </group>
  )
}

export default function RestStop({ landmark }: { landmark: Landmark }) {
  const projects = landmark.nodeIds.map((id) => nodeById.get(id)!).filter(Boolean)
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[W / 2, H / 2, D / 2]} position={[0, H / 2, Z]} />
        <CylinderCollider args={[1, 0.4]} position={[-4.4, 1, -0.3]} />
        <CylinderCollider args={[0.5, 0.45]} position={[4, 0.5, -0.6]} />
      </RigidBody>

      {/* Cabin */}
      <B p={[0, 0.15, Z]} s={[W + 0.3, 0.3, D + 0.3]} m="stone" />
      <B p={[0, H / 2 + 0.25, Z]} s={[W, H, D]} m="timber" />
      {[-1, 1].map((k) =>
        [-1, 1].map((j) => (
          <B key={`${k}${j}`} p={[k * (W / 2), H / 2 + 0.25, Z + j * (D / 2)]} s={[0.25, H, 0.25]} m="timberDark" />
        )),
      )}
      <GableRoof p={[0, H + 0.25, Z]} w={W + 0.8} d={D + 1.2} h={1.8} m="roofRed" />
      {[-1, 1].map((k) => (
        <Gable key={k} p={[k * (W / 2 - 0.05), H + 0.25, Z]} d={D} h={1.6} m="timberDark" r={[0, Math.PI / 2, 0]} />
      ))}
      <Door p={[-1.3, 0.3, FRONT + 0.02]} w={1.1} h={2.2} m="sage" />
      <Window p={[1.3, 1.7, FRONT + 0.04]} w={1.8} h={1.1} lit flowers />
      <Window p={[W / 2 + 0.04, 1.7, Z]} w={0.9} h={0.9} lit r={[0, Math.PI / 2, 0]} />

      {/* Striped awning over the front */}
      {Array.from({ length: 8 }, (_, i) => (
        <B
          key={i}
          p={[-W / 2 + 0.5 + i * ((W - 1) / 7), 3.05, FRONT + 0.75]}
          s={[(W - 1) / 7, 0.05, 1.6]}
          m={i % 2 ? 'cream' : 'rust'}
          r={[0.35, 0, 0]}
          shadow={i === 0}
        />
      ))}
      <Lantern p={[0, 2.5, FRONT + 0.3]} />

      <FuelPump p={[-4.4, 0, -0.3]} />
      <C p={[4, 0.5, -0.6]} rt={0.4} rb={0.45} h={1} m="timberDark" seg={12} />
      <C p={[4.5, 0.4, 0.4]} rt={0.35} rb={0.4} h={0.8} m="timber" seg={12} />
      <B p={[3.7, 0.35, FRONT - 0.2]} s={[0.7, 0.7, 0.7]} m="timber" r={[0, 0.3, 0]} />
      <B p={[3.75, 0.95, FRONT - 0.2]} s={[0.5, 0.5, 0.5]} m="timber" r={[0, -0.2, 0]} />
      <Plant p={[-3.6, 0.3, FRONT + 0.4]} s={1} />

      {/* One signboard per project */}
      {projects.map((p, i) => {
        const x = (i - (projects.length - 1) / 2) * 3.2
        return (
          <group key={p.id} position={[x, 0, 2.5]}>
            <C p={[0, 0.85, 0]} rt={0.07} rb={0.09} h={1.7} m="timberDark" seg={6} />
            <B p={[0, 1.75, 0]} s={[2.6, 0.7, 0.1]} m="timber" />
            <B p={[0, 2.15, 0]} s={[2.75, 0.08, 0.16]} m="timberDark" shadow={false} />
            <Tag p={[0, 1.75, 0.2]}>
              {p.shortLabel ?? p.label}
              {p.status === 'in-progress' ? ' (in progress)' : ''}
            </Tag>
          </group>
        )
      })}
    </>
  )
}
