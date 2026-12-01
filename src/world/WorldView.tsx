import { PerformanceMonitor } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Physics, RigidBody } from '@react-three/rapier'
import { Suspense, useEffect, useState } from 'react'
import { useView } from '../hooks/useView'
import Atmosphere from './Atmosphere'
import Collectibles from './Collectibles'
import { useGame } from './game'
import Guide from './Guide'
import Hud from './Hud'
import Island from './Island'
import Landmarks from './Landmarks'
import Life from './Life'
import { P, SKY } from './palette'
import Rover from './Rover'
import { stopSound, syncAudio } from './sound'
import { useWorld } from './store'

// A few stacks of crates near home base, just for bumping into
const CRATE_STACKS: [number, number][] = [
  [-8, 14],
  [9, 17],
  [-14, -12],
  [15, -6],
]

function Crates() {
  return (
    <>
      {CRATE_STACKS.flatMap(([x, z], s) =>
        [
          [0, 0.5, 0],
          [1.05, 0.5, 0],
          [0.5, 1.5, 0],
        ].map(([dx, y, dz], i) => (
          <RigidBody key={`${s}-${i}`} position={[x + dx, y, z + dz]} colliders="cuboid" mass={0.4}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[1, 1, 1]} />
              <meshStandardMaterial color={i === 2 ? P.violet : P.wood} flatShading />
            </mesh>
          </RigidBody>
        )),
      )}
    </>
  )
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

function NoWebGL() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center">
      <p className="max-w-sm text-slate-700">
        Your browser can't show the 3D island (WebGL is turned off or not supported). Everything is on the
        main page too.
      </p>
      <button
        type="button"
        onClick={() => useView.getState().setView('page')}
        className="cursor-pointer rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white"
      >
        Back to the page
      </button>
    </div>
  )
}

export default function WorldView() {
  const [webgl] = useState(hasWebGL)
  const high = useGame((s) => s.quality === 'high')

  // Saved sound/music preferences resume when the island opens; browsers
  // may hold audio until the first click or key press, so retry then
  useEffect(() => {
    syncAudio()
    const resume = () => syncAudio()
    window.addEventListener('pointerdown', resume, { once: true })
    window.addEventListener('keydown', resume, { once: true })
    return () => {
      window.removeEventListener('pointerdown', resume)
      window.removeEventListener('keydown', resume)
    }
  }, [])

  // Start fresh each time the world is opened (Tok's chat is kept)
  useEffect(
    () => () => {
      useWorld.getState().setNearby(null)
      useWorld.getState().setChatOpen(false)
      useWorld.getState().setNoteOpen(false)
      useWorld.getState().setPlacesOpen(false)
      stopSound()
    },
    [],
  )

  if (!webgl) return <NoWebGL />
  return (
    <div className="fixed inset-0" style={{ background: SKY.horizon }}>
      <Canvas shadows={high} dpr={high ? [1, 1.5] : [1, 1]} camera={{ fov: 55, near: 0.5, far: 400, position: [0, 8, 0] }}>
        {/* Weak device struggling? Drop to low quality once, and say so */}
        <PerformanceMonitor
          onDecline={() => {
            const g = useGame.getState()
            if (g.quality === 'high') {
              g.setQuality('low')
              g.showToast('Switched to low quality for smoother driving. You can change it in the top bar.', 5000)
            }
          }}
        />
        <Atmosphere />
        <Suspense fallback={null}>
          <Physics gravity={[0, -20, 0]}>
            <Island />
            <Landmarks />
            <Crates />
            <Rover />
          </Physics>
          <Guide />
          <Collectibles />
          <Life />
        </Suspense>
      </Canvas>
      {/* Soft vignette: draws the eye to the middle, costs nothing */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(60,40,30,0.28) 100%)' }}
      />
      <Hud />
    </div>
  )
}
