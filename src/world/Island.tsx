import { RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import { P } from './palette'
import Props from './Props'
import Road from './Road'
import Terrain, { Mountains } from './Terrain'
import { LAND_RADIUS, SEA_LEVEL, clearGround, heightAt } from './terrain'
import Trees from './Trees'
import Water from './Water'

// Deterministic random so the island looks the same on every visit
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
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
  // Rocks scattered over the hills, off the road and the places
  const rocks = useMemo(() => {
    const rand = seeded(7)
    const list: { p: [number, number, number]; s: number }[] = []
    let tries = 0
    while (list.length < 30 && tries++ < 4000) {
      const r = Math.sqrt(rand()) * (LAND_RADIUS - 6)
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (!clearGround(x, z)) continue
      list.push({ p: [x, heightAt(x, z) + 0.1, z], s: 0.5 + rand() * 1.1 })
    }
    return list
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

      <Trees />
      <Water />
      <Props />
      {rocks.map((r, i) => (
        <Rock key={`r${i}`} position={r.p} scale={r.s} />
      ))}
    </>
  )
}
