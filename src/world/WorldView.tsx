import { PerformanceMonitor } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Physics, RigidBody } from '@react-three/rapier'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useView } from '../hooks/useView'
import Atmosphere from './Atmosphere'
import Collectibles from './Collectibles'
import { useGame } from './game'
import Guide from './Guide'
import Hud from './Hud'
import Island from './Island'
import Landmarks from './Landmarks'
import Life from './Life'
import Animals from './Animals'
import { B } from './buildings/kit'
import { landmarkById } from './landmarks'
import { heightAt } from './terrain'
import { SKY } from './palette'
import Rover from './Rover'
import { pauseAudio, stopSound, syncAudio } from './sound'
import { useWorld } from './store'

// Two stacks of timber crates on Home base's pad, just for bumping into
const home = landmarkById.get('home')!
const CRATE_STACKS: [number, number][] = [
  [home.position[0] + (home.parking.x - home.position[0]) * 0.55 + 5, home.position[1] + (home.parking.z - home.position[1]) * 0.55],
  [home.position[0] + (home.parking.x - home.position[0]) * 0.55 - 5, home.position[1] + (home.parking.z - home.position[1]) * 0.55],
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
          <RigidBody key={`${s}-${i}`} position={[x + dx, heightAt(x, z) + y, z + dz]} colliders="cuboid" mass={0.4}>
            <B p={[0, 0, 0]} s={[1, 1, 1]} m={i === 2 ? 'timberDark' : 'timber'} />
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

// Mounted with the island inside <Suspense>, so it runs once the physics
// engine and everything else are ready
function Ready({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady])
  return null
}

export default function WorldView() {
  const [webgl] = useState(hasWebGL)
  const [ready, setReady] = useState(false)
  const markReady = useCallback(() => setReady(true), [])
  const high = useGame((s) => s.quality === 'high')
  // Hidden tab: stop drawing and simulating (battery, fans). Coming back,
  // physics stays paused for a frame so it doesn't try to catch up on the
  // time away and throw the car.
  const [visible, setVisible] = useState(() => !document.hidden)
  const [physicsPaused, setPhysicsPaused] = useState(false)
  useEffect(() => {
    const onChange = () => {
      if (document.hidden) {
        setVisible(false)
        setPhysicsPaused(true)
        pauseAudio(true)
      } else {
        setVisible(true)
        pauseAudio(false)
        requestAnimationFrame(() => requestAnimationFrame(() => setPhysicsPaused(false)))
      }
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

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
      <Canvas frameloop={visible ? 'always' : 'never'} shadows={high} dpr={high ? [1, 1.5] : [1, 1]} camera={{ fov: 55, near: 0.5, far: 900, position: [0, 8, 0] }}>
        {/* On "Auto", quietly drop to low quality if the device struggles */}
        <PerformanceMonitor
          onDecline={() => {
            const g = useGame.getState()
            if (!g.qualityChosen && g.quality === 'high') g.setQuality('low')
          }}
        />
        <Atmosphere />
        <Suspense fallback={null}>
          <Physics gravity={[0, -20, 0]} paused={physicsPaused}>
            <Island />
            <Landmarks />
            <Crates />
            <Rover />
          </Physics>
          <Guide />
          <Collectibles />
          <Life />
          <Animals />
          <Ready onReady={markReady} />
        </Suspense>
      </Canvas>
      {/* Soft vignette: draws the eye to the middle, costs nothing */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(60,40,30,0.28) 100%)' }}
      />
      <Hud />
      {/* The sky shows first; the rest follows when the physics engine is in */}
      <div
        aria-hidden={ready}
        className={`pointer-events-none fixed inset-x-0 top-[38%] z-20 flex justify-center transition-opacity duration-700 ${ready ? 'opacity-0' : 'opacity-100'}`}
      >
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white/80 px-5 py-3 shadow-md backdrop-blur" role="status">
          <div className="island-loader h-1.5 w-40 overflow-hidden rounded-full bg-white">
            <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-sky-500 to-violet-500" />
          </div>
          <p className="text-xs font-medium text-slate-600">{ready ? 'Ready' : 'Warming up the island…'}</p>
        </div>
      </div>
    </div>
  )
}
