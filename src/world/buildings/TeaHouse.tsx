import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useRef } from 'react'
import * as THREE from 'three'
import { B, C, Door, Gable, GableRoof, Lantern, M, Plant, Window } from './kit'

// Home base as the Meadow Tea House: a plaster cottage with dark timber
// beams, a tiled roof, a deep porch with lanterns and a brass teapot sign.
// Front faces +z.

const Z = -3.2 // middle of the house
const W = 7
const D = 5
const H = 3.2
const FRONT = Z + D / 2

function Smoke({ p }: { p: [number, number, number] }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    g.current?.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.25 + i / 3) % 1
      c.position.set(Math.sin(t * 5 + i) * 0.25, t * 2.6, t * 0.6)
      c.scale.setScalar(0.25 + t * 0.55)
      ;((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.55 * (1 - t)
    })
  })
  return (
    <group ref={g} position={p}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <icosahedronGeometry args={[0.6, 0]} />
          <meshStandardMaterial color="#f4efe6" transparent opacity={0.5} depthWrite={false} flatShading />
        </mesh>
      ))}
    </group>
  )
}

// Brass teapot hanging from a bracket
function TeapotSign({ p }: { p: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.3) * 0.06
  })
  return (
    <group position={p}>
      <B p={[0.45, 0, 0]} s={[0.9, 0.07, 0.07]} m="iron" shadow={false} />
      <group ref={ref} position={[0.8, -0.05, 0]}>
        <B p={[0, -0.15, 0]} s={[0.02, 0.3, 0.02]} m="iron" shadow={false} />
        <mesh position={[0, -0.55, 0]} scale={[1, 0.8, 1]} material={M('brass')} castShadow>
          <sphereGeometry args={[0.28, 14, 10]} />
        </mesh>
        <mesh position={[0, -0.3, 0]} material={M('brass')}>
          <sphereGeometry args={[0.07, 8, 6]} />
        </mesh>
        <mesh position={[0.3, -0.5, 0]} rotation={[0, 0, -0.9]} material={M('brass')}>
          <cylinderGeometry args={[0.03, 0.06, 0.35, 8]} />
        </mesh>
        <mesh position={[-0.28, -0.55, 0]} material={M('brass')}>
          <torusGeometry args={[0.13, 0.03, 6, 12]} />
        </mesh>
      </group>
    </group>
  )
}

export default function TeaHouse() {
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[W / 2, H / 2 + 0.2, D / 2]} position={[0, H / 2 + 0.2, Z]} />
        <CuboidCollider args={[0.12, 1.4, 0.12]} position={[-3.4, 1.4, 1.55]} />
        <CuboidCollider args={[0.12, 1.4, 0.12]} position={[3.4, 1.4, 1.55]} />
      </RigidBody>

      {/* Stone plinth, plaster walls, timber beams */}
      <B p={[0, 0.2, Z]} s={[W + 0.3, 0.4, D + 0.3]} m="stone" />
      <B p={[0, H / 2 + 0.3, Z]} s={[W, H, D]} m="plaster" />
      <B p={[0, H + 0.25, FRONT + 0.04]} s={[W + 0.1, 0.18, 0.1]} m="timberDark" shadow={false} />
      <B p={[0, 0.55, FRONT + 0.04]} s={[W + 0.1, 0.14, 0.1]} m="timberDark" shadow={false} />
      {[-3.45, -1.15, 1.15, 3.45].map((x) => (
        <B key={x} p={[x, H / 2 + 0.35, FRONT + 0.04]} s={[0.18, H - 0.1, 0.1]} m="timberDark" shadow={false} />
      ))}
      {[-1, 1].map((k) => (
        <B key={k} p={[k * 3.53, H / 2 + 0.35, Z]} s={[0.1, H - 0.1, D + 0.05]} m="timberDark" shadow={false} />
      ))}

      {/* Tiled roof with plaster gable ends and a stone chimney */}
      <GableRoof p={[0, H + 0.3, Z]} w={W + 0.9} d={D + 1.3} h={2.4} m="roofRed" />
      {[-1, 1].map((k) => (
        <Gable key={k} p={[k * (W / 2 - 0.05), H + 0.3, Z]} d={D} h={2.15} m="plaster" r={[0, Math.PI / 2, 0]} />
      ))}
      <B p={[2.2, H + 2.4, Z - 1]} s={[0.75, 2, 0.75]} m="stone" />
      <B p={[2.2, H + 3.45, Z - 1]} s={[0.9, 0.15, 0.9]} m="stone" />
      <Smoke p={[2.2, H + 3.6, Z - 1]} />

      {/* Front: door between two lit windows with flower boxes */}
      <Door p={[0, 0.4, FRONT + 0.02]} />
      <Window p={[-2.3, 2.1, FRONT + 0.04]} w={1} h={1.1} lit flowers />
      <Window p={[2.3, 2.1, FRONT + 0.04]} w={1} h={1.1} lit flowers />
      <Window p={[W / 2 + 0.04, 2.1, Z]} w={1} h={1.1} lit flowers r={[0, Math.PI / 2, 0]} />
      <Window p={[-W / 2 - 0.04, 2.1, Z]} w={1} h={1.1} lit r={[0, -Math.PI / 2, 0]} />

      {/* Porch: timber deck, posts and a sage-tiled lean-to roof */}
      <B p={[0, 0.3, FRONT + 1.2]} s={[W + 0.4, 0.2, 2.4]} m="timber" />
      <B p={[0, 0.15, FRONT + 2.6]} s={[1.8, 0.3, 0.5]} m="stone" />
      {[-3.4, -1.1, 1.1, 3.4].map((x) => (
        <C key={x} p={[x, 1.65, FRONT + 2.25]} rt={0.09} rb={0.11} h={2.7} m="timberDark" seg={6} />
      ))}
      <B p={[0, 2.98, FRONT + 2.25]} s={[W + 0.2, 0.16, 0.16]} m="timberDark" />
      <B p={[0, 3.45, FRONT + 1.25]} s={[W + 0.8, 0.12, 2.9]} m="roofGreen" r={[0.3, 0, 0]} />
      <Lantern p={[-1.1, 2.6, FRONT + 2.25]} />
      <Lantern p={[1.1, 2.6, FRONT + 2.25]} />
      <TeapotSign p={[3.4, 2.6, FRONT + 2.25]} />

      {/* A bench and a little tea table on the porch */}
      <B p={[-2.3, 0.75, FRONT + 0.45]} s={[1.7, 0.1, 0.45]} m="timber" />
      <B p={[-2.3, 1.05, FRONT + 0.25]} s={[1.7, 0.45, 0.06]} m="timber" />
      {[-3, -1.6].map((x) => (
        <B key={x} p={[x, 0.55, FRONT + 0.45]} s={[0.08, 0.4, 0.4]} m="timberDark" shadow={false} />
      ))}
      <C p={[2.3, 0.78, FRONT + 0.9]} rt={0.4} rb={0.4} h={0.06} m="timber" seg={14} />
      <C p={[2.3, 0.57, FRONT + 0.9]} rt={0.05} rb={0.08} h={0.4} m="timberDark" seg={6} />
      <mesh position={[2.25, 0.9, FRONT + 0.9]} scale={[1, 0.8, 1]} material={M('cream')}>
        <sphereGeometry args={[0.13, 12, 8]} />
      </mesh>

      <Plant p={[-4, 0.2, FRONT + 1.6]} s={1.1} />
      <Plant p={[4, 0.2, FRONT + 1.6]} s={1.1} />
      <Plant p={[-4.2, 0, Z - 1.5]} s={1.5} pot={false} />
    </>
  )
}
