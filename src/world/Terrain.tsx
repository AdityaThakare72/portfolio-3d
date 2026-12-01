import { HeightfieldCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import * as THREE from 'three'
import { GRID, SEA_LEVEL, WORLD_SIZE, heights, slopeAt } from './terrain'

// The drawn hills and their physics twin, both from the same height grid.
// Colours come from height and steepness: wet sand → sand → meadow → deep
// green → rock on steep faces.

const SAND_WET = new THREE.Color('#d9c08f')
const SAND = new THREE.Color('#ecd6a6')
const MEADOW = new THREE.Color('#a9d17e')
const MEADOW_LIGHT = new THREE.Color('#bfdc8c')
const DEEP = new THREE.Color('#7fb565')
const ROCK = new THREE.Color('#b3a896')
const SEABED = new THREE.Color('#8fb7a8')

function groundColor(x: number, z: number, h: number, out: THREE.Color) {
  if (h < SEA_LEVEL - 0.3) return out.copy(SEABED).lerp(SAND_WET, Math.max(0, 1 + h / 6))
  if (h < SEA_LEVEL + 0.6) return out.copy(SAND_WET).lerp(SAND, (h - SEA_LEVEL + 0.3) / 0.9)
  if (h < SEA_LEVEL + 1.8) return out.copy(SAND).lerp(MEADOW, (h - SEA_LEVEL - 0.6) / 1.2)
  // Meadow tones drift with height and a little noise, so hills read as soft patches
  const n = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.5 + 0.5
  out.copy(MEADOW).lerp(MEADOW_LIGHT, n * 0.6).lerp(DEEP, Math.min(1, Math.max(0, (h - 9) / 14)))
  const s = slopeAt(x, z)
  if (s > 0.45) out.lerp(ROCK, Math.min(1, (s - 0.45) / 0.4))
  return out
}

export default function Terrain() {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID, GRID)
    g.rotateX(-Math.PI / 2)
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for (let iz = 0; iz <= GRID; iz++) {
      for (let ix = 0; ix <= GRID; ix++) {
        const v = iz * (GRID + 1) + ix
        const h = heights[ix * (GRID + 1) + iz]
        pos.setY(v, h)
        groundColor(pos.getX(v), pos.getZ(v), h, c)
        colors.set([c.r, c.g, c.b], v * 3)
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [])

  // The physics heightfield takes the same numbers, in the same layout
  const field = useMemo(() => Array.from(heights), [])

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <HeightfieldCollider args={[GRID, GRID, field, { x: WORLD_SIZE, y: 1, z: WORLD_SIZE }]} />
      </RigidBody>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
    </>
  )
}

// Hazy mountains far out at sea, for depth on the horizon (no physics)
export function Mountains() {
  const peaks = useMemo(() => {
    const list: { x: number; z: number; r: number; h: number; tone: number }[] = []
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.sin(i * 7.3) * 0.12
      const d = 330 + Math.sin(i * 3.7) * 40
      list.push({
        x: Math.cos(a) * d,
        z: Math.sin(a) * d,
        r: 45 + ((i * 37) % 30),
        h: 45 + ((i * 53) % 55),
        tone: (i * 0.37) % 1,
      })
    }
    return list
  }, [])
  return (
    <>
      {peaks.map((p, i) => (
        <mesh key={i} position={[p.x, -4 + p.h / 2, p.z]}>
          <coneGeometry args={[p.r, p.h, 7, 1]} />
          <meshBasicMaterial color={new THREE.Color('#a9b9cf').lerp(new THREE.Color('#d8c8c4'), p.tone)} fog={false} />
        </mesh>
      ))}
    </>
  )
}
