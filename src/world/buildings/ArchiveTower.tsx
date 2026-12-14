import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import * as THREE from 'three'
import { Tag } from '../parts'
import { useWorld } from '../store'
import { B, C, Door, Gable, GableRoof, Lantern, M, Plant } from './kit'

// The Law Library as the Archive Tower: a warm stone reading hall with tall
// windows full of book spines, and a round tower with a slate spire. While
// you're parked here the shelves light up one after another, like a search
// pulling up the right passages. Front faces +z.

const HZ = -1.8 // hall centre
const HW = 8
const HD = 5
const HH = 5
const HFRONT = HZ + HD / 2
const TX = 3.9 // tower
const TZ = -2.6
const TR = 2
// Two shelf windows either side of the door
const COLUMNS = [-3.65, -2.2, 1.0, 2.45]

function spineTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#3b2617'
  g.fillRect(0, 0, 128, 256)
  const colours = ['#8c3b2e', '#2f5d50', '#c99a3d', '#3c4f7a', '#7a4b2a', '#a25a3c', '#556b2f']
  let seed = 3
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  for (let shelf = 0; shelf < 5; shelf++) {
    const y0 = shelf * 51
    let x = 4
    while (x < 124) {
      const w = 5 + rand() * 7
      const h = 30 + rand() * 14
      g.fillStyle = colours[Math.floor(rand() * colours.length)]
      g.fillRect(x, y0 + 48 - h, w - 1, h)
      g.fillStyle = 'rgba(255,230,160,0.5)'
      g.fillRect(x + 1, y0 + 48 - h + 5, w - 3, 2)
      x += w
    }
    g.fillStyle = '#6e4a2e'
    g.fillRect(0, y0 + 48, 128, 4)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// A tall window with a rounded top, filled with shelves
function ShelfWindow({ x, material }: { x: number; material: THREE.Material }) {
  const w = 1.15
  const h = 2.7
  return (
    <group position={[x, 2.55, HFRONT + 0.03]}>
      <B p={[0, 0, 0]} s={[w + 0.24, h + 0.2, 0.1]} m="trim" shadow={false} />
      <mesh position={[0, h / 2 + 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} material={M('trim')}>
        <cylinderGeometry args={[(w + 0.24) / 2, (w + 0.24) / 2, 0.1, 12, 1, false, -Math.PI / 2, Math.PI]} />
      </mesh>
      <mesh position={[0, 0, 0.06]} material={material}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <mesh position={[0, h / 2, 0.06]} material={material}>
        <circleGeometry args={[w / 2, 12, 0, Math.PI]} />
      </mesh>
      <B p={[0, -h / 2 - 0.12, 0.1]} s={[w + 0.4, 0.1, 0.25]} m="stone" shadow={false} />
    </group>
  )
}

export default function ArchiveTower({ id }: { id: string }) {
  const active = useWorld((s) => s.nearby === id)
  const shelves = useMemo(() => {
    const map = spineTexture()
    return COLUMNS.map(
      () => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffd27a', emissiveIntensity: 0.15, roughness: 0.8 }),
    )
  }, [])
  useFrame(({ clock }) => {
    shelves.forEach((m, i) => {
      // Shelves "retrieve" in turn while you're parked here
      m.emissiveIntensity = active ? 0.25 + Math.max(0, Math.sin(clock.elapsedTime * 3 - i * 0.9)) * 1.3 : 0.15
    })
  })
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[HW / 2, HH / 2, HD / 2]} position={[-0.6, HH / 2, HZ]} />
        <CylinderCollider args={[5, TR]} position={[TX, 5, TZ]} />
      </RigidBody>

      {/* Reading hall */}
      <B p={[-0.6, 0.25, HZ + 0.2]} s={[HW + 0.4, 0.5, HD + 0.8]} m="stone" />
      <B p={[-0.6, HH / 2 + 0.3, HZ]} s={[HW, HH, HD]} m="stoneWarm" />
      <B p={[-0.6, HH + 0.35, HFRONT + 0.06]} s={[HW + 0.2, 0.22, 0.2]} m="stone" shadow={false} />
      <GableRoof p={[-0.6, HH + 0.4, HZ]} w={HW + 0.6} d={HD + 1} h={2.2} m="roofSlate" />
      <Gable p={[-0.6 - HW / 2 + 0.05, HH + 0.4, HZ]} d={HD} h={1.95} m="stoneWarm" r={[0, Math.PI / 2, 0]} />
      {COLUMNS.map((x, i) => (
        <ShelfWindow key={x} x={x} material={shelves[i]} />
      ))}

      {/* Entrance: steps up to a door in the middle, lanterns either side */}
      <B p={[-0.6, 0.15, HFRONT + 0.9]} s={[2.2, 0.3, 0.8]} m="stone" />
      <Door p={[-0.6, 0.5, HFRONT + 0.04]} w={1.1} h={2.3} />
      <Lantern p={[-1.55, 2.3, HFRONT + 0.25]} s={0.9} />
      <Lantern p={[0.35, 2.3, HFRONT + 0.25]} s={0.9} />

      {/* Round tower with a slate spire, a clock face and a brass finial */}
      <C p={[TX, 5, TZ]} rt={TR} rb={TR + 0.15} h={10} m="stone" seg={16} />
      <C p={[TX, 10.1, TZ]} rt={TR + 0.3} rb={TR + 0.3} h={0.3} m="stone" seg={16} />
      <mesh position={[TX, 11.8, TZ]} material={M('roofSlate')} castShadow>
        <coneGeometry args={[TR + 0.35, 3.4, 16]} />
      </mesh>
      <B p={[TX, 13.75, TZ]} s={[0.06, 0.8, 0.06]} m="brass" shadow={false} />
      <mesh position={[TX, 14.2, TZ]} material={M('brass')}>
        <sphereGeometry args={[0.14, 8, 6]} />
      </mesh>
      <group position={[TX, 8.4, TZ + TR + 0.06]}>
        <mesh material={M('trim')}>
          <circleGeometry args={[0.75, 20]} />
        </mesh>
        <mesh position={[0, 0, 0.01]} material={M('brass')}>
          <ringGeometry args={[0.62, 0.72, 20]} />
        </mesh>
        <B p={[0, 0.22, 0.03]} s={[0.05, 0.45, 0.02]} m="iron" shadow={false} />
        <B p={[0.15, 0, 0.03]} s={[0.32, 0.05, 0.02]} m="iron" shadow={false} />
      </group>
      {[3, 5.6].map((y) => (
        <group key={y} position={[TX, y, TZ + TR + 0.05]}>
          <B p={[0, 0, 0]} s={[0.55, 0.95, 0.08]} m="trim" shadow={false} />
          <B p={[0, 0, 0.04]} s={[0.4, 0.8, 0.04]} m="glassWarm" shadow={false} />
        </group>
      ))}

      <Plant p={[-5.3, 0, HFRONT + 0.8]} s={1.2} pot={false} />
      <Plant p={[1.6, 0.5, HFRONT + 0.6]} s={0.9} />
      <Tag p={[-0.6, HH + 3, HFRONT]}>⚖ cited answers · 70K chunks</Tag>
    </>
  )
}
