import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { P } from './palette'
import { useHideBehindCamera } from './hideBehindCamera'
import { useWorld } from './store'

type V3 = [number, number, number]

// Name tags, job-match beacons and small text tags for the places

// Floating name tag over a landmark; brighter when the rover is parked there
export function Label({ id, title, y }: { id: string; title: string; y: number }) {
  const near = useWorld((s) => s.nearby === id)
  const highlighted = useWorld((s) => s.highlighted.includes(id))
  const anchor = useRef<THREE.Group>(null)
  const el = useRef<HTMLDivElement>(null)
  useHideBehindCamera(anchor, el)
  // Parked here: the info card already shows the name, and a tag this close
  // to the camera would fill the screen
  return (
    <group ref={anchor} position={[0, y, 0]}>
      {!near && (
        <Html center distanceFactor={28} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div
            ref={el}
            className="whitespace-nowrap rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-slate-800 shadow-lg"
          >
            {title}
            {highlighted && <span className="ml-2 rounded-full bg-amber-300 px-2 text-xs text-amber-950">job match</span>}
          </div>
        </Html>
      )}
    </group>
  )
}

// A light beam over landmarks the job matcher marked
export function Beacon({ id }: { id: string }) {
  const on = useWorld((s) => s.highlighted.includes(id))
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = 0.18 + Math.sin(clock.elapsedTime * 2) * 0.06
  })
  if (!on) return null
  return (
    <mesh position={[0, 30, 0]}>
      <cylinderGeometry args={[1.2, 2.2, 60, 16, 1, true]} />
      <meshBasicMaterial ref={mat} color={P.amber} transparent opacity={0.2} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  )
}

// Small text tag for things inside a landmark (kart, boats...)
export function Tag({
  p,
  children,
  tone = 'light',
  size = 1,
}: {
  p: V3
  children: ReactNode
  tone?: 'light' | 'green' | 'amber'
  // Scale for tags seen from further away
  size?: number
}) {
  const cls =
    tone === 'green'
      ? 'bg-emerald-500 text-white'
      : tone === 'amber'
        ? 'bg-amber-300 text-amber-950'
        : 'bg-white/90 text-slate-700'
  const anchor = useRef<THREE.Group>(null)
  const el = useRef<HTMLDivElement>(null)
  useHideBehindCamera(anchor, el)
  return (
    <group ref={anchor} position={p}>
      <Html center distanceFactor={12 * size} zIndexRange={[9, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={el} className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold shadow ${cls}`}>
          {children}
        </div>
      </Html>
    </group>
  )
}
