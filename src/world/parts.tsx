import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { P } from './palette'
import { useWorld } from './store'

type V3 = [number, number, number]

// Small building blocks so the landmark files stay readable
export function Box({
  p,
  s,
  c,
  r,
  emissive,
  glow = 0,
  opacity,
}: {
  p: V3
  s: V3
  c: string
  r?: V3
  emissive?: string
  glow?: number
  opacity?: number
}) {
  return (
    <mesh position={p} rotation={r} castShadow receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial
        color={c}
        flatShading
        emissive={emissive ?? '#000000'}
        emissiveIntensity={glow}
        transparent={opacity !== undefined}
        opacity={opacity ?? 1}
      />
    </mesh>
  )
}

export function Cyl({
  p,
  rt,
  rb,
  h,
  c,
  seg = 8,
  r,
}: {
  p: V3
  rt: number
  rb: number
  h: number
  c: string
  seg?: number
  r?: V3
}) {
  return (
    <mesh position={p} rotation={r} castShadow receiveShadow>
      <cylinderGeometry args={[rt, rb, h, seg]} />
      <meshStandardMaterial color={c} flatShading />
    </mesh>
  )
}

// A gable roof: a 4-sided cone turned so its edges line up with the walls
export function Roof({ p, w, h, d, c }: { p: V3; w: number; h: number; d: number; c: string }) {
  return (
    <mesh position={p} rotation={[0, Math.PI / 4, 0]} scale={[w / Math.SQRT2, 1, d / Math.SQRT2]} castShadow>
      <coneGeometry args={[1, h, 4]} />
      <meshStandardMaterial color={c} flatShading />
    </mesh>
  )
}

// HTML labels are drawn even when their point is behind the camera, which
// mirrors them onto the screen; hide them in that case
const toLabel = new THREE.Vector3()
const camDir = new THREE.Vector3()
function useHideBehindCamera(anchor: RefObject<THREE.Group | null>, el: RefObject<HTMLDivElement | null>) {
  useFrame(({ camera }) => {
    if (!anchor.current || !el.current) return
    anchor.current.getWorldPosition(toLabel).sub(camera.position)
    camera.getWorldDirection(camDir)
    el.current.style.visibility = toLabel.dot(camDir) > 0 ? 'visible' : 'hidden'
  })
}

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
