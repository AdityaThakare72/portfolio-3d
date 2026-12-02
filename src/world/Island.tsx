import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import { P } from './palette'
import Road from './Road'
import Terrain, { Mountains } from './Terrain'
import { LAND_RADIUS, SEA_LEVEL, clearGround, heightAt } from './terrain'
import { swayingLeaves } from './wind'

// Shared by every tree, so the whole forest sways in one breeze
const leafMaterial = swayingLeaves(P.leaf)
const leafDarkMaterial = swayingLeaves(P.leafDark)

// Deterministic random so the island looks the same on every visit
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function Tree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <RigidBody type="fixed" colliders={false} position={position}>
      <CylinderCollider args={[1.2 * scale, 0.35 * scale]} position={[0, 1.2 * scale, 0]} />
      <mesh position={[0, 0.7 * scale, 0]} castShadow>
        <cylinderGeometry args={[0.18 * scale, 0.26 * scale, 1.4 * scale, 6]} />
        <meshStandardMaterial color={P.trunk} flatShading />
      </mesh>
      <mesh position={[0, 2.1 * scale, 0]} castShadow material={leafMaterial}>
        <coneGeometry args={[1.1 * scale, 2.2 * scale, 7]} />
      </mesh>
      <mesh position={[0, 3.0 * scale, 0]} castShadow material={leafDarkMaterial}>
        <coneGeometry args={[0.75 * scale, 1.6 * scale, 7]} />
      </mesh>
    </RigidBody>
  )
}

function Rock({ position, scale }: { position: [number, number, number]; scale: number }) {
  return (
    <RigidBody type="fixed" colliders="hull" position={position}>
      <mesh castShadow receiveShadow rotation={[0.3, scale * 3, 0.2]}>
        <dodecahedronGeometry args={[scale, 0]} />
        <meshStandardMaterial color={P.rock} flatShading />
      </mesh>
    </RigidBody>
  )
}

export default function Island() {
  // Trees and rocks scattered over the hills, off the road and the places
  const scenery = useMemo(() => {
    const rand = seeded(7)
    const trees: { p: [number, number, number]; s: number }[] = []
    const rocks: { p: [number, number, number]; s: number }[] = []
    let tries = 0
    while ((trees.length < 140 || rocks.length < 30) && tries < 9000) {
      tries++
      const r = Math.sqrt(rand()) * (LAND_RADIUS - 6)
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (!clearGround(x, z)) continue
      const y = heightAt(x, z)
      if (trees.length < 140 && rand() > 0.2) trees.push({ p: [x, y - 0.1, z], s: 0.9 + rand() * 0.9 })
      else if (rocks.length < 30) rocks.push({ p: [x, y + 0.1, z], s: 0.5 + rand() * 1.1 })
    }
    return { trees, rocks }
  }, [])

  return (
    <>
      <Terrain />
      <Road />
      <Mountains />

      {/* Sea: a calm sheet at sea level, the seabed shows through near the shore */}
      <mesh position={[0, SEA_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[600, 64]} />
        <meshStandardMaterial color={P.sea} transparent opacity={0.86} roughness={0.35} />
      </mesh>

      {scenery.trees.map((t, i) => (
        <Tree key={`t${i}`} position={t.p} scale={t.s} />
      ))}
      {scenery.rocks.map((r, i) => (
        <Rock key={`r${i}`} position={r.p} scale={r.s} />
      ))}
    </>
  )
}
