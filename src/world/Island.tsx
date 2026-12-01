import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import { ISLAND_RADIUS, landmarks } from './landmarks'
import { P } from './palette'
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

// A flat sandy path from home base to a landmark
function Path({ to }: { to: [number, number] }) {
  const [x, z] = to
  const len = Math.hypot(x, z)
  const angle = Math.atan2(x, z)
  return (
    <mesh
      position={[x / 2, 0.02, z / 2]}
      rotation={[-Math.PI / 2, 0, angle]}
      receiveShadow
    >
      <planeGeometry args={[3.2, len]} />
      <meshStandardMaterial color={P.path} />
    </mesh>
  )
}

export default function Island() {
  // Trees and rocks scattered away from the landmarks and the paths
  const scenery = useMemo(() => {
    const rand = seeded(7)
    const trees: { p: [number, number, number]; s: number }[] = []
    const rocks: { p: [number, number, number]; s: number }[] = []
    const clear = (x: number, z: number, pad: number) =>
      landmarks.every((l) => Math.hypot(x - l.position[0], z - l.position[1]) > l.zone + pad) &&
      // keep paths clear: distance from each home→landmark segment
      landmarks.every((l) => {
        const [lx, lz] = l.position
        const t = Math.max(0, Math.min(1, (x * lx + z * lz) / (lx * lx + lz * lz || 1)))
        return Math.hypot(x - lx * t, z - lz * t) > 3.5
      })
    let tries = 0
    while ((trees.length < 70 || rocks.length < 18) && tries < 4000) {
      tries++
      const r = 8 + rand() * (ISLAND_RADIUS - 11)
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (!clear(x, z, 2)) continue
      if (trees.length < 70 && rand() > 0.25) trees.push({ p: [x, 0, z], s: 0.8 + rand() * 0.7 })
      else if (rocks.length < 18) rocks.push({ p: [x, 0.3, z], s: 0.5 + rand() * 0.9 })
    }
    return { trees, rocks }
  }, [])

  // Invisible wall at the shoreline, as a ring of boxes
  const walls = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2
        return { a, x: Math.cos(a) * (ISLAND_RADIUS + 1), z: Math.sin(a) * (ISLAND_RADIUS + 1) }
      }),
    [],
  )

  return (
    <>
      {/* Ground */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[ISLAND_RADIUS + 6, 0.5, ISLAND_RADIUS + 6]} position={[0, -0.5, 0]} />
        {walls.map((w, i) => (
          <CuboidCollider
            key={i}
            args={[4.2, 3, 0.5]}
            position={[w.x, 2, w.z]}
            rotation={[0, -w.a + Math.PI / 2, 0]}
          />
        ))}
      </RigidBody>
      <mesh position={[0, -0.6, 0]} receiveShadow>
        <cylinderGeometry args={[ISLAND_RADIUS + 4, ISLAND_RADIUS + 7, 1.2, 40]} />
        <meshStandardMaterial color={P.sand} flatShading />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[ISLAND_RADIUS - 1, 40]} />
        <meshStandardMaterial color={P.grass} />
      </mesh>

      {/* Sea */}
      <mesh position={[0, -0.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[400, 48]} />
        <meshStandardMaterial color={P.sea} />
      </mesh>

      {landmarks
        .filter((l) => l.id !== 'home')
        .map((l) => (
          <Path key={l.id} to={l.position} />
        ))}

      {scenery.trees.map((t, i) => (
        <Tree key={`t${i}`} position={t.p} scale={t.s} />
      ))}
      {scenery.rocks.map((r, i) => (
        <Rock key={`r${i}`} position={r.p} scale={r.s} />
      ))}
    </>
  )
}
