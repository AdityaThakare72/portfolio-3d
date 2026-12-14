import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from './game'
import { roverPose } from './store'
import { day, tickDay } from './daylight'
import { FOG } from './paint'
import { SKY } from './palette'

// The mood, following the day clock (daylight.ts): a warm low sun with a
// sky-blue fill at golden hour, a moon and stars at night. A gradient sky
// with a soft sun glow, exponential fog the colour of the horizon, and slow
// clouds. Cheap: one big sphere, three lights and a handful of cloud puffs.

const MOON_DIR = new THREE.Vector3(0.5, 0.52, 0.69).normalize()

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
  uniform vec3 moonDir;
  uniform float night;
  uniform float time;
  varying vec3 vDir;
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -0.2, 1.0);
    vec3 col = mix(horizon, top, smoothstep(0.0, 0.42, h));
    float sun = max(dot(d, sunDir), 0.0);
    col += sunColor * (pow(sun, 16.0) * 0.18 + pow(sun, 600.0) * 0.6);
    if (night > 0.01) {
      // Stars: one in a few hundred cells, twinkling, fading near the horizon
      vec3 p = d * 260.0;
      vec3 cell = floor(p);
      float r = hash(cell);
      float star = step(0.992, r) * smoothstep(0.42, 0.1, length(fract(p) - 0.5));
      star *= 0.6 + 0.4 * sin(time * (1.0 + r * 3.0) + r * 40.0);
      col += vec3(1.0, 0.96, 0.88) * star * smoothstep(0.03, 0.25, d.y) * night;
      // A soft round moon with a halo
      float m = dot(d, moonDir);
      col += vec3(1.0, 0.97, 0.88) * smoothstep(0.99955, 0.9997, m) * night;
      col += vec3(0.55, 0.62, 0.85) * pow(max(m, 0.0), 90.0) * 0.35 * night;
    }
    gl_FragColor = vec4(col, 1.0);
  }
`

function Sky() {
  const uniforms = useMemo(
    () => ({
      top: { value: day.top },
      horizon: { value: day.horizon },
      sunColor: { value: day.glow },
      sunDir: { value: day.sunDir },
      moonDir: { value: MOON_DIR },
      night: { value: 0 },
      time: { value: 0 },
    }),
    [],
  )
  useFrame(({ clock }) => {
    uniforms.night.value = day.night
    uniforms.time.value = clock.elapsedTime
  })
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
  const material = useMemo(
    () => new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#fff1e2', emissiveIntensity: 0.55, fog: false }),
    [],
  )
  useFrame((_, dt) => {
    if (group.current && !reduced) group.current.rotation.y += Math.min(dt, 0.1) * 0.004
    material.emissive.copy(day.cloud)
  })
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={c.pos} scale={c.scale}>
          {c.puffs.map((p, j) => (
            <mesh key={j} position={[p.x, p.y, p.z]} scale={[p.s, p.s * 0.7, p.s]} material={material}>
              <icosahedronGeometry args={[1, 2]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

// Runs the day clock and moves the lights, fog and background with it. The
// island is big, so the sun's (or moon's) shadow box travels with the car.
function DayDriver({ hemi, ambient }: { hemi: React.RefObject<THREE.HemisphereLight | null>; ambient: React.RefObject<THREE.AmbientLight | null> }) {
  const scene = useThree((s) => s.scene)
  const reduced = useGame((s) => s.reducedMotion)
  useFrame((_, dt) => {
    tickDay(Math.min(dt, 0.1), reduced)
    const sun = scene.getObjectByName('sun') as THREE.DirectionalLight | undefined
    if (sun) {
      const o = day.lightDir
      sun.position.set(roverPose.x + o.x * 70, roverPose.y + o.y * 70, roverPose.z + o.z * 70)
      sun.target.position.set(roverPose.x, roverPose.y, roverPose.z)
      sun.target.updateMatrixWorld()
      sun.color.copy(day.light)
      sun.intensity = day.lightI
    }
    if (hemi.current) {
      hemi.current.color.copy(day.hemiSky)
      hemi.current.groundColor.copy(day.hemiGround)
      hemi.current.intensity = day.hemiI
    }
    if (ambient.current) ambient.current.intensity = day.ambient
    if (scene.fog) scene.fog.color.copy(FOG.color)
    if (scene.background instanceof THREE.Color) scene.background.copy(day.horizon)
  })
  return null
}

export default function Atmosphere() {
  const high = useGame((s) => s.quality === 'high')
  const hemi = useRef<THREE.HemisphereLight>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  const sunPos = day.lightDir.clone().multiplyScalar(70)
  return (
    <>
      <color attach="background" args={[SKY.horizon]} />
      <fogExp2 attach="fog" args={[SKY.fog, FOG.density]} />
      {/* Sky-blue fill from above, warm grass bounce from below */}
      <hemisphereLight ref={hemi} args={['#b8d8e8', '#8bb56a', 0.85]} />
      <ambientLight ref={ambient} intensity={0.15} color="#ffe9d6" />
      <DayDriver hemi={hemi} ambient={ambient} />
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
