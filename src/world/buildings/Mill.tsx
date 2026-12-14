import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Tag } from '../parts'
import { B, C, Door, GableRoof, M, Window } from './kit'

// The Factory as an old stone mill: warm stone walls, a saw-tooth slate
// roof, a tall brick-red chimney puffing smoke. Knock the brass sensor
// posts out front over and the failure-risk gauge climbs. Front faces +z.

const Z = -2.5
const W = 9
const D = 6
const H = 5
const FRONT = Z + D / 2

const up = new THREE.Vector3()
const q = new THREE.Quaternion()

export default function Mill() {
  const sensors = useRef<(RapierRigidBody | null)[]>([])
  const needle = useRef<THREE.Group>(null)
  const smoke = useRef<THREE.Group>(null)
  const [risk, setRisk] = useState(0)
  useFrame(({ clock }, dt) => {
    let fallen = 0
    for (const s of sensors.current) {
      if (!s) continue
      const r = s.rotation()
      // tilt: how far the post's up axis leans
      up.set(0, 1, 0).applyQuaternion(q.set(r.x, r.y, r.z, r.w))
      if (up.y < 0.7) fallen++
    }
    const r = fallen / Math.max(1, sensors.current.length)
    if (Math.abs(r - risk) > 0.01) setRisk(r)
    if (needle.current) {
      const target = Math.PI / 2 - r * Math.PI
      needle.current.rotation.z += (target - needle.current.rotation.z) * (1 - Math.exp(-dt * 4))
    }
    smoke.current?.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.4 + i / 4) % 1
      c.position.set(Math.sin(t * 4 + i) * 0.4, t * 4.5, t * 1.2)
      c.scale.setScalar(0.5 + t * 1.1)
      ;((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.6 * (1 - t)
    })
  })
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[W / 2, H / 2, D / 2]} position={[0, H / 2, Z]} />
        <CylinderCollider args={[5, 0.85]} position={[3.4, 5, Z - 2]} />
      </RigidBody>

      {/* Stone hall with timber lintels */}
      <B p={[0, 0.2, Z]} s={[W + 0.3, 0.4, D + 0.3]} m="stone" />
      <B p={[0, H / 2 + 0.3, Z]} s={[W, H, D]} m="stoneWarm" />
      <B p={[0, H + 0.35, FRONT + 0.06]} s={[W + 0.2, 0.2, 0.18]} m="timberDark" shadow={false} />
      {/* Three gabled roof bays side by side */}
      {[-2, 0, 2].map((dz) => (
        <GableRoof key={dz} p={[0, H + 0.3, Z + dz]} w={W + 0.4} d={2.15} h={1.1} m="roofSlate" />
      ))}
      {/* Loading door between rows of lit windows */}
      <Door p={[0, 0.4, FRONT + 0.03]} w={2.6} h={2.8} m="timber" />
      {[-3.3, -2, 2, 3.3].map((x) => (
        <Window key={x} p={[x, 1.9, FRONT + 0.04]} w={0.9} h={1.2} lit />
      ))}
      {[-3.3, -1.1, 1.1, 3.3].map((x) => (
        <Window key={x} p={[x, 4, FRONT + 0.04]} w={0.8} h={0.8} lit />
      ))}

      {/* Chimney */}
      <C p={[3.4, 5, Z - 2]} rt={0.65} rb={0.85} h={10} m="plasterPink" seg={12} />
      <C p={[3.4, 10.1, Z - 2]} rt={0.8} rb={0.8} h={0.3} m="stone" seg={12} />
      <group ref={smoke} position={[3.4, 10.3, Z - 2]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i}>
            <icosahedronGeometry args={[0.6, 0]} />
            <meshStandardMaterial color="#f4efe6" transparent opacity={0.6} depthWrite={false} flatShading />
          </mesh>
        ))}
      </group>

      {/* Failure-risk gauge: a brass dial on a timber board */}
      <group position={[-3.2, 3, FRONT + 0.2]}>
        <B p={[0, 0, 0]} s={[2.2, 1.4, 0.15]} m="timberDark" />
        <mesh position={[0, -0.45, 0.08]} material={M('cream')}>
          <circleGeometry args={[0.85, 20, 0, Math.PI]} />
        </mesh>
        <group ref={needle} position={[0, -0.45, 0.12]} rotation={[0, 0, Math.PI / 2]}>
          <mesh position={[0.4, 0, 0]}>
            <boxGeometry args={[0.8, 0.06, 0.03]} />
            <meshStandardMaterial color={risk > 0.5 ? '#c4473a' : '#2f5d50'} />
          </mesh>
        </group>
      </group>
      <Tag p={[-3.2, 4.2, FRONT + 0.3]} tone={risk > 0.5 ? 'amber' : 'green'}>
        failure risk {Math.round(risk * 100)}%
      </Tag>

      {/* Sensor posts you can knock over */}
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
          <C p={[0, 0, 0]} rt={0.18} rb={0.26} h={1.8} m="brass" seg={8} />
          <mesh position={[0, 1, 0]}>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshStandardMaterial color="#7fd6c4" emissive="#4fc3b0" emissiveIntensity={1} />
          </mesh>
        </RigidBody>
      ))}
    </>
  )
}
