import { Canvas } from '@react-three/fiber'
import { Physics, RigidBody } from '@react-three/rapier'
import { Suspense, useEffect, useState } from 'react'
import { useView } from '../hooks/useView'
import Collectibles from './Collectibles'
import Guide from './Guide'
import Hud from './Hud'
import Island from './Island'
import Landmarks from './Landmarks'
import { P } from './palette'
import Rover from './Rover'
import { stopSound } from './sound'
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
    <div className="fixed inset-0" style={{ background: P.sky }}>
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 55, near: 0.5, far: 400, position: [0, 8, 0] }}>
        <color attach="background" args={[P.sky]} />
        <fog attach="fog" args={[P.fog, 60, 170]} />
        <hemisphereLight args={['#ffffff', P.grassDark, 0.9]} />
        <directionalLight
          position={[30, 45, 20]}
          intensity={1.6}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-70}
          shadow-camera-right={70}
          shadow-camera-top={70}
          shadow-camera-bottom={-70}
          shadow-camera-far={150}
          shadow-bias={-0.0005}
        />
        <Suspense fallback={null}>
          <Physics gravity={[0, -20, 0]}>
            <Island />
            <Landmarks />
            <Crates />
            <Rover />
          </Physics>
          <Guide />
          <Collectibles />
        </Suspense>
      </Canvas>
      <Hud />
    </div>
  )
}
