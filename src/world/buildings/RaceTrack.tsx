import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Tag } from '../parts'
import { B, C, M } from './kit'

// The router benchmark as a country race: a tiny XGBoost kart laps a slow
// LLM blimp round a dirt oval with a white rail fence, under a timber finish
// arch hung with bunting.

const R = 7.5
const SQUASH = 0.65

export default function RaceTrack() {
  const kart = useRef<THREE.Group>(null)
  const blimp = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (kart.current) {
      const a = t * 1.3
      kart.current.position.set(Math.cos(a) * R, 0, Math.sin(a) * R * SQUASH)
      kart.current.rotation.y = -a
    }
    if (blimp.current) {
      const a = t * 0.3 + 1
      blimp.current.position.set(Math.cos(a) * R, 5 + Math.sin(t) * 0.3, Math.sin(a) * R * SQUASH)
      blimp.current.rotation.y = -a
    }
  })
  // Rail posts round the outside of the oval, leaving a gap at the arch
  const posts = useMemo(() => {
    const out: [number, number, number][] = []
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      const x = Math.cos(a) * (R + 1.9)
      const z = Math.sin(a) * (R + 1.9) * SQUASH * 1.08
      if (z > 4 && Math.abs(x) < 3) continue
      out.push([x, z, a])
    }
    return out
  }, [])
  const flags = ['#c4473a', '#f2cf5b', '#5f8fbf', '#7fae5b', '#e98aa0']
  return (
    <>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, SQUASH, 1]} receiveShadow>
        <ringGeometry args={[R - 1.4, R + 1.4, 48]} />
        <meshStandardMaterial color="#b8915f" roughness={1} />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, SQUASH, 1]}>
        <ringGeometry args={[R - 0.06, R + 0.06, 48]} />
        <meshStandardMaterial color="#f6f0e2" />
      </mesh>
      {posts.map(([x, z], i) => (
        <B key={i} p={[x, 0.45, z]} s={[0.1, 0.9, 0.1]} m="trim" shadow={false} />
      ))}
      {posts.map(([x, z], i) => {
        const next = posts[i + 1]
        if (!next || Math.hypot(next[0] - x, next[1] - z) > 2.5) return null
        const len = Math.hypot(next[0] - x, next[1] - z)
        return (
          <B
            key={`r${i}`}
            p={[(x + next[0]) / 2, 0.75, (z + next[1]) / 2]}
            s={[len, 0.08, 0.08]}
            m="trim"
            r={[0, -Math.atan2(next[1] - z, next[0] - x), 0]}
            shadow={false}
          />
        )
      })}

      <group ref={kart}>
        <B p={[0, 0.38, 0]} s={[1.3, 0.32, 0.75]} m="sage" />
        <B p={[0, 0.66, 0]} s={[0.5, 0.3, 0.5]} m="cream" />
        <mesh position={[0, 0.95, 0]} material={M('brass')}>
          <sphereGeometry args={[0.17, 10, 8]} />
        </mesh>
        <Tag p={[0, 1.6, 0]} tone="green">
          XGBoost · 5 MB · 0.74
        </Tag>
      </group>
      <group ref={blimp}>
        <mesh scale={[1, 1, 2.4]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <sphereGeometry args={[0.9, 16, 12]} />
          <meshStandardMaterial color="#e3a08a" roughness={0.8} />
        </mesh>
        <B p={[0, -0.95, 0]} s={[0.8, 0.35, 0.5]} m="timber" />
        <Tag p={[0, 1.7, 0]} tone="amber">
          LLM router · 0.51
        </Tag>
      </group>

      {/* Finish arch with bunting and the scoreboard */}
      <RigidBody type="fixed" colliders={false} position={[0, 0, 4.9]}>
        <CuboidCollider args={[0.22, 1.8, 0.22]} position={[-2.3, 1.8, 0]} />
        <CuboidCollider args={[0.22, 1.8, 0.22]} position={[2.3, 1.8, 0]} />
      </RigidBody>
      <C p={[-2.3, 1.9, 4.9]} rt={0.18} rb={0.22} h={3.8} m="timberDark" seg={8} />
      <C p={[2.3, 1.9, 4.9]} rt={0.18} rb={0.22} h={3.8} m="timberDark" seg={8} />
      <B p={[0, 3.9, 4.9]} s={[5.4, 0.9, 0.25]} m="timber" />
      <B p={[0, 4.42, 4.9]} s={[5.7, 0.12, 0.35]} m="timberDark" shadow={false} />
      {Array.from({ length: 9 }, (_, i) => {
        const x = -2.2 + i * 0.55
        const sag = Math.sin((i / 8) * Math.PI) * 0.25
        return (
          <mesh key={i} position={[x, 3.25 - sag, 4.95]} rotation={[0, 0, Math.PI]}>
            <coneGeometry args={[0.16, 0.32, 3]} />
            <meshStandardMaterial color={flags[i % flags.length]} flatShading />
          </mesh>
        )
      })}
      <Tag p={[0, 3.9, 5.2]}>exact match: fine-tuned Laya 0.76 · LLM 0.51</Tag>
    </>
  )
}
