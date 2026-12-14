import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useRef } from 'react'
import * as THREE from 'three'
import { nodeById } from '../../data/portfolio'
import type { Landmark } from '../landmarks'
import { Tag } from '../parts'
import { SEA_LEVEL, heightAt } from '../terrain'
import { B, C, Lantern, M } from './kit'

// Merged PRs are docked; open ones bob outside, waiting for review. A timber
// ramp runs from the pad down to a jetty, and a little striped lighthouse
// keeps watch. Front faces +z (the road); the water is towards -z.

const RAMP = 14

function Lighthouse({ p }: { p: [number, number, number] }) {
  const lamp = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (lamp.current) lamp.current.rotation.y += dt * 1.2
  })
  return (
    <group position={p}>
      <C p={[0, 0.2, 0]} rt={1.1} rb={1.2} h={0.4} m="stone" seg={12} />
      {[0, 1, 2].map((i) => (
        <C key={i} p={[0, 0.4 + 0.75 + i * 1.5, 0]} rt={0.82 - (i + 0.5) * 0.08} rb={0.82 - i * 0.08} h={1.5} m={i % 2 ? 'rust' : 'cream'} seg={14} />
      ))}
      <C p={[0, 4.95, 0]} rt={0.75} rb={0.75} h={0.12} m="iron" seg={14} />
      <group ref={lamp} position={[0, 5.35, 0]}>
        <C p={[0, 0, 0]} rt={0.4} rb={0.4} h={0.6} m="glassWarm" seg={10} />
        <B p={[0.3, 0, 0]} s={[0.2, 0.3, 0.3]} m="brass" shadow={false} />
      </group>
      <mesh position={[0, 5.95, 0]} material={M('roofRed')} castShadow>
        <coneGeometry args={[0.6, 0.6, 12]} />
      </mesh>
      <B p={[0, 1, 0.78]} s={[0.45, 0.9, 0.06]} m="timberDark" shadow={false} />
    </group>
  )
}

export default function Harbour({ landmark }: { landmark: Landmark }) {
  const boats = landmark.nodeIds.map((id) => nodeById.get(id)!).filter(Boolean)
  const refs = useRef<(THREE.Group | null)[]>([])
  // The harbour's pad sits above the sea, so a ramp runs down to a jetty
  const water = SEA_LEVEL - heightAt(landmark.position[0], landmark.position[1])
  const jettyY = water + 0.6
  const drop = 0.1 - jettyY
  const rampLen = Math.hypot(RAMP, drop)
  const rampTilt = -Math.atan2(drop, RAMP)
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
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1.5, 0.1, rampLen / 2]} position={[0, (0.1 + jettyY) / 2, -RAMP / 2]} rotation={[rampTilt, 0, 0]} />
        <CuboidCollider args={[1.7, 0.1, 5]} position={[0, jettyY, -RAMP - 5]} />
        <CylinderCollider args={[3, 1]} position={[3, 3, -1.5]} />
      </RigidBody>
      <B p={[0, (0.1 + jettyY) / 2, -RAMP / 2]} s={[3, 0.2, rampLen]} r={[rampTilt, 0, 0]} m="timber" />
      <B p={[0, jettyY, -RAMP - 5]} s={[3.4, 0.2, 10]} m="timber" />
      {[-RAMP - 9, -RAMP - 5, -RAMP - 1].map((z) =>
        [-1.8, 1.8].map((x) => <C key={`${z}${x}`} p={[x, jettyY - 0.6, z]} rt={0.15} rb={0.15} h={1.6} m="timberDark" seg={6} />),
      )}
      <Lantern p={[1.8, jettyY + 0.55, -RAMP - 9]} s={0.9} />
      <Lighthouse p={[3, 0, -1.5]} />

      {boats.map((n, i) => {
        const merged = n.prStatus === 'merged'
        const pos: [number, number, number] = merged
          ? [3.6, water - 0.3, -RAMP - 3 - i * 4]
          : [-5 - open * 3.5, water - 0.3, -RAMP - 8 - (open++ % 2) * 4]
        return (
          <group
            key={n.id}
            ref={(g) => {
              refs.current[i] = g
            }}
            position={pos}
          >
            <mesh scale={[1, 0.5, 2.2]} material={M(i % 2 ? 'cream' : 'sage')} castShadow>
              <sphereGeometry args={[1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
            </mesh>
            <B p={[0, 0.02, 0]} s={[1.7, 0.08, 3.6]} m="timber" shadow={false} />
            <C p={[0, 1.2, 0]} rt={0.05} rb={0.06} h={2.4} m="timberDark" seg={6} />
            <mesh position={[0.45, 2, 0]}>
              <boxGeometry args={[0.8, 0.5, 0.04]} />
              <meshStandardMaterial color={merged ? '#34d399' : '#fbbf24'} />
            </mesh>
            <Tag p={[0, 3, 0]} tone={merged ? 'green' : 'amber'} size={2}>
              {n.label} #{n.links?.source?.match(/pull\/(\d+)/)?.[1]} · {merged ? 'merged' : 'open'}
            </Tag>
          </group>
        )
      })}
    </>
  )
}
