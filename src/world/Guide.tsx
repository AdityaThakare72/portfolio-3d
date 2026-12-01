import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { P } from './palette'
import { roverPose, useWorld } from './store'

// Tok: a small floating drone that keeps the rover company. Click it to chat.
const target = new THREE.Vector3()

export default function Guide() {
  const group = useRef<THREE.Group>(null)
  const rotor = useRef<THREE.Mesh>(null)
  const eyes = useRef<THREE.MeshStandardMaterial>(null)
  const [hover, setHover] = useState(false)
  const chatOpen = useWorld((s) => s.chatOpen)
  const talked = useWorld((s) => s.chat.length > 0)
  const noteOpen = useWorld((s) => s.noteOpen)
  const placesOpen = useWorld((s) => s.placesOpen)
  // The greeting shows for a few seconds after arriving, then gets out of the way
  const [greeting, setGreeting] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setGreeting(false), 8000)
    return () => clearTimeout(t)
  }, [])
  const setChatOpen = useWorld((s) => s.setChatOpen)
  const placed = useRef(false)
  const narrow = useThree((s) => s.size.width < 640)
  // ...or as soon as the visitor starts driving
  const startPos = useRef<{ x: number; z: number } | null>(null)

  useFrame(({ clock, camera }, rawDt) => {
    const g = group.current
    if (!g) return
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    if (greeting) {
      startPos.current ??= { x: roverPose.x, z: roverPose.z }
      if (Math.hypot(roverPose.x - startPos.current.x, roverPose.z - startPos.current.z) > 1.5) setGreeting(false)
    }
    // Hover beside the rover: to its left (the info card sits on the right) and a bit behind
    const side = narrow ? -1.7 : -2.6
    const back = -1.2
    const { x, z, yaw } = roverPose
    target.set(
      x + Math.cos(yaw) * -side + Math.sin(yaw) * back,
      roverPose.y + 2.6 + Math.sin(t * 2) * 0.25,
      z - Math.sin(yaw) * -side + Math.cos(yaw) * back,
    )
    // Jumps (Places, page links) move the rover far away: snap instead of flying
    if (!placed.current || g.position.distanceTo(target) > 25) {
      g.position.copy(target)
      placed.current = true
    } else {
      g.position.lerp(target, 1 - Math.exp(-dt * 2.5))
    }
    // Face the camera, so the screen face is always visible
    g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z)
    if (rotor.current) rotor.current.rotation.y += dt * 18
    // Blink every few seconds
    if (eyes.current) eyes.current.emissiveIntensity = t % 4 < 0.12 ? 0 : 1.6
  })

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation()
        setChatOpen(true)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHover(false)
        document.body.style.cursor = ''
      }}
    >
      {/* body */}
      <mesh castShadow scale={hover ? 1.08 : 1}>
        <sphereGeometry args={[0.55, 14, 10]} />
        <meshStandardMaterial color={P.white} flatShading />
      </mesh>
      {/* screen face */}
      <mesh position={[0, 0.02, 0.42]}>
        <boxGeometry args={[0.62, 0.36, 0.2]} />
        <meshStandardMaterial color={P.dark} />
      </mesh>
      {[-0.13, 0.13].map((ex) => (
        <mesh key={ex} position={[ex, 0.04, 0.53]}>
          <boxGeometry args={[0.1, 0.12, 0.02]} />
          <meshStandardMaterial ref={ex < 0 ? eyes : undefined} color={P.accent} emissive={P.accent} emissiveIntensity={1.6} />
        </mesh>
      ))}
      {/* rotor */}
      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.2, 6]} />
        <meshStandardMaterial color={P.slate} />
      </mesh>
      <mesh ref={rotor} position={[0, 0.73, 0]}>
        <boxGeometry args={[1.1, 0.03, 0.12]} />
        <meshStandardMaterial color={P.violet} />
      </mesh>
      {greeting && !talked && !chatOpen && !noteOpen && !placesOpen && (
        <Html position={[0, 1.25, 0]} center distanceFactor={14} zIndexRange={[11, 0]}>
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="cursor-pointer whitespace-nowrap rounded-full bg-white px-3 py-1 text-sm font-semibold text-slate-800 shadow-lg ring-2 ring-sky-400"
          >
            👋 {narrow ? 'Ask me!' : "I'm Tok. Ask me about Aditya!"}
          </button>
        </Html>
      )}
    </group>
  )
}
