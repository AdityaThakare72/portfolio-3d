import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from './game'
import { roverPose } from './store'
import { FOG } from './paint'
import { SKY, SUN } from './palette'

// Golden-hour mood: a warm low sun with a sky-blue fill, a gradient sky with
// a soft sun glow, exponential fog the colour of the horizon, and slow
// clouds. Cheap: one big sphere, two lights and a handful of cloud puffs.

const SUN_DIR = new THREE.Vector3(...SUN).normalize()

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const skyFragment = /* glsl */ `
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 sunColor;
  uniform vec3 sunDir;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -0.2, 1.0);
    vec3 col = mix(horizon, top, smoothstep(0.0, 0.42, h));
    float sun = max(dot(d, sunDir), 0.0);
    col += sunColor * (pow(sun, 16.0) * 0.18 + pow(sun, 600.0) * 0.6);
    gl_FragColor = vec4(col, 1.0);
  }
`

function Sky() {
  const uniforms = useMemo(
    () => ({
      top: { value: new THREE.Color(SKY.top) },
      horizon: { value: new THREE.Color(SKY.horizon) },
      sunColor: { value: new THREE.Color(SKY.sun) },
      sunDir: { value: SUN_DIR },
    }),
    [],
  )
  return (
    <mesh renderOrder={-1}>
      <sphereGeometry args={[620, 32, 16]} />
      <shaderMaterial
        vertexShader={skyVertex}
        fragmentShader={skyFragment}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  )
}

// Deterministic puffs so the sky looks the same each visit
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function Clouds() {
  const group = useRef<THREE.Group>(null)
  const clouds = useMemo(() => {
    const rand = seeded(11)
    return Array.from({ length: 11 }, () => {
      const a = rand() * Math.PI * 2
      const r = 150 + rand() * 80
      return {
        pos: [Math.cos(a) * r, 60 + rand() * 35, Math.sin(a) * r] as [number, number, number],
        scale: 4 + rand() * 4,
        puffs: Array.from({ length: 4 + Math.floor(rand() * 3) }, (_, i) => ({
          x: (i - 2) * 1.1 + rand() * 0.6,
          y: rand() * 0.6,
          z: (rand() - 0.5) * 1.2,
          s: 0.8 + rand() * 0.7,
        })),
      }
    })
  }, [])
  const reduced = useGame((s) => s.reducedMotion)
  useFrame((_, dt) => {
    if (group.current && !reduced) group.current.rotation.y += Math.min(dt, 0.1) * 0.004
  })
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={c.pos} scale={c.scale}>
          {c.puffs.map((p, j) => (
            <mesh key={j} position={[p.x, p.y, p.z]} scale={[p.s, p.s * 0.7, p.s]}>
              <icosahedronGeometry args={[1, 2]} />
              <meshLambertMaterial color="#ffffff" emissive="#fff1e2" emissiveIntensity={0.55} fog={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

// The island is big now, so the sun's shadow box travels with the car
function SunFollow({ offset }: { offset: THREE.Vector3 }) {
  const scene = useThree((s) => s.scene)
  useFrame(() => {
    const sun = scene.getObjectByName('sun') as THREE.DirectionalLight | undefined
    if (!sun) return
    sun.position.set(roverPose.x + offset.x, roverPose.y + offset.y, roverPose.z + offset.z)
    sun.target.position.set(roverPose.x, roverPose.y, roverPose.z)
    sun.target.updateMatrixWorld()
  })
  return null
}

export default function Atmosphere() {
  const high = useGame((s) => s.quality === 'high')
  const sunPos = SUN_DIR.clone().multiplyScalar(70)
  return (
    <>
      <color attach="background" args={[SKY.horizon]} />
      <fogExp2 attach="fog" args={[SKY.fog, FOG.density]} />
      {/* Sky-blue fill from above, warm grass bounce from below */}
      <hemisphereLight args={['#b8d8e8', '#8bb56a', 0.85]} />
      <ambientLight intensity={0.15} color="#ffe9d6" />
      <SunFollow offset={sunPos} />
      <directionalLight
        name="sun"
        position={[sunPos.x, sunPos.y, sunPos.z]}
        intensity={2.2}
        color="#fff2d6"
        castShadow={high}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-near={1}
        shadow-camera-far={180}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
      <Sky />
      <Clouds />
    </>
  )
}
