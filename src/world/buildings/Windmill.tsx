import { useFrame } from '@react-three/fiber'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Tag } from '../parts'
import { B, C, Door, Lantern, M, Plant, Window } from './kit'

// Neon AI as the Windmill Observatory: a tapered stone mill whose sails keep
// turning (it's running in production), a timber gallery, and a copper
// observatory dome with a brass telescope on top. Front faces +z.

const Z = -2 // tower centre
const TALL = 12
const RB = 3 // radius at the foot
const RT = 2.1 // radius at the top
const radiusAt = (y: number) => RB + (RT - RB) * (y / TALL)

// One sail: a spar with a canvas lattice
function Sail({ angle }: { angle: number }) {
  return (
    <group rotation={[0, 0, angle]}>
      <B p={[0, 3.3, 0]} s={[0.16, 6.4, 0.12]} m="timberDark" />
      <B p={[0.55, 3.9, 0.04]} s={[0.95, 4.6, 0.03]} m="canvas" />
      {[1.9, 2.8, 3.7, 4.6, 5.5].map((y) => (
        <B key={y} p={[0.55, y, 0.08]} s={[1.05, 0.05, 0.05]} m="timber" shadow={false} />
      ))}
      <B p={[1.05, 3.9, 0.08]} s={[0.06, 4.6, 0.06]} m="timber" shadow={false} />
    </group>
  )
}

export default function Windmill() {
  const sails = useRef<THREE.Group>(null)
  const beacon = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }, dt) => {
    if (sails.current) sails.current.rotation.z -= dt * 0.6
    // Steady green pulse: the service is up
    if (beacon.current) beacon.current.emissiveIntensity = 1.2 + Math.sin(clock.elapsedTime * 3) * 0.8
  })
  // Gallery railing posts round the tower
  const posts = useMemo(() => {
    const out: [number, number][] = []
    const r = radiusAt(7.2) + 0.9
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      out.push([Math.sin(a) * r, Math.cos(a) * r])
    }
    return out
  }, [])
  // Far enough out that the sail tips clear the wider foot of the tower
  const hubZ = Z + radiusAt(3) + 0.45
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[TALL / 2, RB]} position={[0, TALL / 2, Z]} />
      </RigidBody>

      {/* Tower */}
      <C p={[0, 0.3, Z]} rt={RB + 0.25} rb={RB + 0.35} h={0.6} m="stone" seg={16} />
      <C p={[0, TALL / 2, Z]} rt={RT} rb={RB} h={TALL} m="stoneWarm" seg={16} />
      <Door p={[0, 0.55, Z + radiusAt(1.5) + 0.04]} w={1.2} h={2.2} />
      <Window p={[0, 4.3, Z + radiusAt(4.3) + 0.05]} w={0.8} h={1.1} lit />
      <Window p={[radiusAt(5) * 0.7 + 0.04, 5, Z + radiusAt(5) * 0.7]} w={0.7} h={1} lit r={[0, Math.PI / 4, 0]} />
      <Window p={[-radiusAt(3) * 0.7 - 0.04, 3, Z + radiusAt(3) * 0.7]} w={0.7} h={1} lit r={[0, -Math.PI / 4, 0]} />

      {/* Timber gallery with a railing */}
      <C p={[0, 7.2, Z]} rt={radiusAt(7.2) + 1} rb={radiusAt(7.2) + 1} h={0.18} m="timber" seg={20} />
      {posts.map(([x, z], i) => (
        <B key={i} p={[x, 7.65, Z + z]} s={[0.08, 0.75, 0.08]} m="timberDark" shadow={false} />
      ))}
      <mesh position={[0, 8.02, Z]} rotation={[Math.PI / 2, 0, 0]} material={M('timberDark')}>
        <torusGeometry args={[radiusAt(7.2) + 0.9, 0.05, 4, 24]} />
      </mesh>

      {/* Observatory: brass ring, copper dome with a slit, telescope */}
      <C p={[0, TALL + 0.3, Z]} rt={RT + 0.3} rb={RT + 0.3} h={0.6} m="brass" seg={16} />
      <mesh position={[0, TALL + 0.6, Z]} material={M('roofGreen')} castShadow>
        <sphereGeometry args={[RT + 0.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <group position={[0, TALL + 0.6, Z]} rotation={[0, -0.6, 0]}>
        <B p={[0, 1.15, 0.9]} s={[0.7, 1.4, 1.5]} m="iron" r={[-0.65, 0, 0]} />
        <C p={[0, 1.9, 1.7]} r={[1.0, 0, 0]} rt={0.22} rb={0.3} h={2.4} m="brass" />
      </group>
      <mesh position={[0, TALL + 2.95, Z]}>
        <sphereGeometry args={[0.25, 10, 8]} />
        <meshStandardMaterial ref={beacon} color="#34d399" emissive="#34d399" />
      </mesh>

      {/* Sails on the front, turning */}
      <C p={[0, 9.6, hubZ - 0.7]} r={[Math.PI / 2, 0, 0]} rt={0.3} rb={0.4} h={1.6} m="timberDark" />
      <group ref={sails} position={[0, 9.6, hubZ]}>
        <mesh material={M('brass')}>
          <sphereGeometry args={[0.38, 12, 8]} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <Sail key={i} angle={(i * Math.PI) / 2} />
        ))}
      </group>

      <Lantern p={[1.1, 2.6, Z + radiusAt(2.6) + 0.15]} />
      <Lantern p={[-1.1, 2.6, Z + radiusAt(2.6) + 0.15]} />
      <Plant p={[2.4, 0, Z + 2.6]} s={1.1} />
      <Plant p={[-2.4, 0, Z + 2.6]} s={1.1} />
      <Tag p={[0, 3.6, Z + 4.2]} tone="green">
        ● In production
      </Tag>
    </>
  )
}
