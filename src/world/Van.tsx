import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { day, glowAtNight } from './daylight'
import { TOKEN_COUNT, useGame } from './game'

// The Retro Explorer: a little sage-and-cream kei van with a roof rack full
// of luggage, whitewall tyres and a brass wind-up key on its back. Parked
// for a moment it unfolds into the Explorer robot: the body rises on legs,
// arms swing out of the sides, a brass head pops up through the sunroof and
// one hand holds a glowing lantern. Front is +z.

const SAGE = '#9cc3a4'
const CREAM = '#f1e7cf'
const BRASS = '#c9a45a'
const RUST = '#b8653a'
const INDIGO = '#3b4a7a'
const GLASS = '#7d9ea3'
const TYRE = '#2c2a2a'
const LEATHER = '#8a5a3b'
const WOOD = '#9a6b43'

type Num = React.RefObject<number>

const WHEELS: [number, number][] = [
  [-0.74, 0.85],
  [0.74, 0.85],
  [-0.74, -0.85],
  [0.74, -0.85],
]

function Wheel({ x, z, spin, at }: { x: number; z: number; spin: Num; at: (g: THREE.Group | null) => void }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    if (ref.current) ref.current.rotation.x = spin.current
  })
  const out = Math.sign(x)
  return (
    <group ref={at} position={[x, 0.36, z]}>
      <group ref={ref}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.36, 0.36, 0.26, 14]} />
          <meshStandardMaterial color={TYRE} roughness={0.9} />
        </mesh>
        {/* whitewall ring and a chrome hub cap on the outer face */}
        <mesh position={[out * 0.131, 0, 0]} rotation={[0, (out * Math.PI) / 2, 0]}>
          <ringGeometry args={[0.17, 0.28, 18]} />
          <meshStandardMaterial color="#f4efe4" roughness={0.7} />
        </mesh>
        <mesh position={[out * 0.135, 0, 0]} rotation={[0, (out * Math.PI) / 2, 0]}>
          <circleGeometry args={[0.14, 14]} />
          <meshStandardMaterial color="#e2e4e1" roughness={0.4} />
        </mesh>
      </group>
    </group>
  )
}

function Suitcase({ p, s, c, r = 0 }: { p: [number, number, number]; s: [number, number, number]; c: string; r?: number }) {
  return (
    <group position={p} rotation={[0, r, 0]}>
      <RoundedBox args={s} radius={0.04} smoothness={2} castShadow>
        <meshStandardMaterial color={c} roughness={0.85} />
      </RoundedBox>
      {/* a strap round the middle */}
      <mesh>
        <boxGeometry args={[s[0] + 0.01, s[1] + 0.01, 0.05]} />
        <meshStandardMaterial color={INDIGO} roughness={0.9} />
      </mesh>
    </group>
  )
}

// Shared so they can brighten after dark
const lanternGlass = new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb648', emissiveIntensity: 1.6, transparent: true, opacity: 0.9 })
const headlamp = new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe3a0', emissiveIntensity: 0.7 })
glowAtNight(lanternGlass, 1.6, 3)
glowAtNight(headlamp, 0.7, 4)

// Headlight beams for the night: two soft cones and a warm patch on the road
// ahead (and, on High, a real spotlight). All fade in with the dark.
const beamVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`
const beamFragment = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float along = pow(vUv.y, 1.8);
    float soft = pow(abs(dot(vNormal, vView)), 1.5);
    float a = along * soft * uOpacity;
    gl_FragColor = vec4(vec3(1.0, 0.88, 0.62) * a, a);
  }
`
function patchTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,225,165,0.75)')
  grad.addColorStop(0.5, 'rgba(255,205,130,0.3)')
  grad.addColorStop(1, 'rgba(255,190,110,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

function Headlights() {
  const high = useGame((s) => s.quality === 'high')
  const group = useRef<THREE.Group>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(0, 0, 12)
    return o
  }, [])
  const { beam, beamGeo, patch } = useMemo(() => {
    const geo = new THREE.ConeGeometry(0.9, 4.2, 16, 1, true)
    // Tip at the lamp, opening forwards and a little down
    geo.translate(0, -2.1, 0)
    geo.rotateX(-Math.PI / 2 + 0.12)
    return {
      beamGeo: geo,
      beam: new THREE.ShaderMaterial({
        vertexShader: beamVertex,
        fragmentShader: beamFragment,
        uniforms: { uOpacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
      patch: new THREE.MeshBasicMaterial({
        map: patchTexture(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    }
  }, [])
  useFrame(() => {
    const n = Math.max(0, day.night - 0.15) / 0.85
    beam.uniforms.uOpacity.value = n * 0.32
    patch.opacity = n * 0.8
    if (group.current) group.current.visible = n > 0.01
    if (spot.current) spot.current.intensity = n * 30
  })
  return (
    <>
      <group ref={group} visible={false}>
        {[-0.5, 0.5].map((x) => (
          <mesh key={x} geometry={beamGeo} material={beam} position={[x, 0.88, 1.3]} renderOrder={3} />
        ))}
        <mesh material={patch} position={[0, 0.06, 5.2]} rotation={[-Math.PI / 2, 0, 0]} scale={[3.6, 7.5, 1]} renderOrder={2}>
          <planeGeometry />
        </mesh>
      </group>
      {high && (
        <>
          <primitive object={target} />
          <spotLight ref={spot} position={[0, 0.9, 1.4]} target={target} intensity={0} distance={26} angle={0.6} penumbra={0.7} decay={1.2} color="#ffe2b0" />
        </>
      )}
    </>
  )
}

function Arm({ side, holdLantern, armRef }: { side: 1 | -1; holdLantern: boolean; armRef: (g: THREE.Group | null) => void }) {
  return (
    // The group origin is the shoulder; the arm hangs down from it
    <group ref={armRef} position={[side * 0.84, 1.15, 0.35]} scale={0.01}>
      <mesh position={[0, -0.25, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.5, 8]} />
        <meshStandardMaterial color={BRASS} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.11, 10, 8]} />
        <meshStandardMaterial color={RUST} roughness={0.7} />
      </mesh>
      <RoundedBox args={[0.2, 0.45, 0.2]} radius={0.05} smoothness={2} position={[0, -0.7, 0]} castShadow>
        <meshStandardMaterial color={SAGE} roughness={0.75} />
      </RoundedBox>
      <mesh position={[0, -0.98, 0]}>
        <sphereGeometry args={[0.12, 10, 8]} />
        <meshStandardMaterial color={BRASS} roughness={0.5} />
      </mesh>
      {holdLantern && (
        <group position={[0, -1.25, 0]}>
          <mesh>
            <cylinderGeometry args={[0.1, 0.12, 0.26, 8]} />
            <primitive object={lanternGlass} attach="material" />
          </mesh>
          <mesh position={[0, 0.17, 0]}>
            <coneGeometry args={[0.13, 0.1, 8]} />
            <meshStandardMaterial color={BRASS} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.15, 0]}>
            <cylinderGeometry args={[0.13, 0.13, 0.04, 8]} />
            <meshStandardMaterial color={BRASS} roughness={0.5} />
          </mesh>
        </group>
      )}
    </group>
  )
}

export default function Van({ spin, speed, steer }: { spin: Num; speed: Num; steer: Num }) {
  const chassis = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const key = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const feet = useRef<(THREE.Mesh | null)[]>([])
  const arms = useRef<(THREE.Group | null)[]>([])
  const doors = useRef<(THREE.Group | null)[]>([])
  const wheels = useRef<(THREE.Group | null)[]>([])
  const lastSpeed = useRef(0)
  const pitch = useRef(0)
  const stillFor = useRef(0)
  const unfold = useRef(0)
  const gold = useGame((s) => s.tokens.length >= TOKEN_COUNT)

  // Once every token is collected the lower body turns polished brass
  const lower = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: gold ? '#d8b25e' : SAGE,
        roughness: gold ? 0.35 : 0.75,
        metalness: gold ? 0.55 : 0,
      }),
    [gold],
  )
  const cream = useMemo(() => new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.8 }), [])
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.2, metalness: 0.3 }), [])
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.4, metalness: 0.15 }), [])
  const chrome = useMemo(() => new THREE.MeshStandardMaterial({ color: '#dfe2df', roughness: 0.35, metalness: 0.1 }), [])

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    const v = speed.current
    stillFor.current = Math.abs(v) < 0.4 ? stillFor.current + dt : 0
    const target = stillFor.current > 1.2 ? 1 : 0
    // Fold away fast when driving off, unfold gently
    unfold.current += (target - unfold.current) * (1 - Math.exp(-dt * (target ? 2.4 : 9)))
    const u = unfold.current
    // Stages: doors open first, then it stands up, then the head pops out
    const doorsOpen = Math.min(1, u / 0.35)
    const stand = Math.min(1, Math.max(0, (u - 0.2) / 0.55))
    const pop = Math.min(1, Math.max(0, (u - 0.6) / 0.4))

    // Driving feel: lean out of turns, dip when braking, a little bounce
    if (chassis.current) {
      const accel = (v - lastSpeed.current) / Math.max(dt, 0.001)
      lastSpeed.current = v
      pitch.current += (Math.max(-1, Math.min(1, accel / 25)) * 0.06 - pitch.current) * (1 - Math.exp(-dt * 6))
      const lean = steer.current * Math.min(1, Math.abs(v) / 12) * 0.09 * Math.sign(v || 1)
      chassis.current.rotation.z += (lean - chassis.current.rotation.z) * (1 - Math.exp(-dt * 6))
      chassis.current.rotation.x = -pitch.current
      chassis.current.position.y = Math.sin(t * 13) * 0.025 * Math.min(1, Math.abs(v) / 8)
    }
    const lift = stand * 0.95
    if (body.current) {
      body.current.position.y = lift
      // Standing robot sways and breathes a little
      body.current.rotation.z = Math.sin(t * 1.3) * 0.03 * stand
    }
    legs.current.forEach((g) => {
      if (!g) return
      g.visible = stand > 0.01
      // From the body's floor down to the ground
      g.scale.y = Math.max(0.01, (0.42 + lift) / 1)
      g.position.y = 0.42 + lift
    })
    // Rear wheels become the robot's feet beside its legs; front wheels tuck up
    wheels.current.forEach((w, i) => {
      if (!w) return
      const [bx, bz] = WHEELS[i]
      const front = bz > 0
      w.position.x = bx * (1 - stand * (front ? 0.25 : 0.18))
      w.position.z = front ? bz : bz + stand * 0.8
      w.position.y = 0.36 + (front ? lift + stand * 0.15 : 0)
    })
    feet.current.forEach((f) => {
      if (f) f.visible = stand > 0.01
    })
    doors.current.forEach((g, i) => {
      if (!g) return
      const side = i === 0 ? -1 : 1
      g.rotation.y = side * -doorsOpen * 1.25
    })
    arms.current.forEach((a, i) => {
      if (!a) return
      const side = i === 0 ? -1 : 1
      a.scale.setScalar(Math.max(0.01, stand))
      a.position.x = side * (0.84 + stand * 0.12)
      // The left arm waves, the right one holds the lantern
      a.rotation.z = i === 0 ? -(0.3 + stand * 2.1) + Math.sin(t * 5) * 0.35 * pop : side * 0.15 * stand
      a.rotation.x = i === 1 ? -0.35 * stand : 0
    })
    if (head.current) {
      head.current.position.y = 1.2 + pop * 1.05
      head.current.rotation.y = Math.sin(t * 0.8) * 0.4 * pop
    }
    // The wind-up key turns while driving
    if (key.current) key.current.rotation.z += dt * (0.6 + Math.abs(v) * 0.5)
  })

  return (
    <group>
      <group ref={chassis}>
        <group ref={body}>
          {/* Sage lower body and cream upper cabin */}
          <RoundedBox args={[1.6, 0.66, 2.5]} radius={0.14} smoothness={3} position={[0, 0.78, 0]} material={lower} castShadow receiveShadow />
          <RoundedBox args={[1.54, 0.62, 2.36]} radius={0.2} smoothness={3} position={[0, 1.4, -0.04]} material={cream} castShadow />
          {/* A sage stripe where the two colours meet */}
          <mesh position={[0, 1.11, 0]} material={lower}>
            <boxGeometry args={[1.62, 0.05, 2.52]} />
          </mesh>
          {/* Windows: windscreen, rear and three down each side */}
          <mesh position={[0, 1.45, 1.15]} rotation={[-0.12, 0, 0]} material={glass}>
            <boxGeometry args={[1.3, 0.42, 0.04]} />
          </mesh>
          <mesh position={[0, 1.45, -1.23]} material={glass}>
            <boxGeometry args={[1.2, 0.38, 0.04]} />
          </mesh>
          {[-1, 1].map((side) =>
            [-0.72, -0.05].map((z) => (
              <mesh key={`${side}${z}`} position={[side * 0.775, 1.45, z]} material={glass}>
                <boxGeometry args={[0.04, 0.38, 0.55]} />
              </mesh>
            )),
          )}
          {/* Sliding doors (with their windows) that swing open into arms */}
          {[-1, 1].map((side, i) => (
            <group
              key={side}
              ref={(g) => {
                doors.current[i] = g
              }}
              position={[side * 0.8, 0, 0.9]}
            >
              <mesh position={[0, 1.0, -0.32]} material={lower}>
                <boxGeometry args={[0.05, 0.62, 0.6]} />
              </mesh>
              <mesh position={[side * 0.01, 1.45, -0.32]} material={glass}>
                <boxGeometry args={[0.05, 0.36, 0.5]} />
              </mesh>
            </group>
          ))}
          {/* The cream V on the nose */}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.2, 1.0, 1.255]} rotation={[0, 0, side * -0.72]} material={cream}>
              <boxGeometry args={[0.22, 0.52, 0.03]} />
            </mesh>
          ))}
          {/* Face: round headlights in brass bezels, an emblem, chrome bumper, plate */}
          {[-0.5, 0.5].map((x) => (
            <group key={x} position={[x, 0.88, 1.26]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={brass}>
                <cylinderGeometry args={[0.15, 0.15, 0.05, 16]} />
              </mesh>
              <mesh position={[0, 0, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.11, 0.11, 0.03, 16]} />
                <primitive object={headlamp} attach="material" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.98, 1.265]} rotation={[Math.PI / 2, 0, 0]} material={brass}>
            <cylinderGeometry args={[0.13, 0.13, 0.04, 18]} />
          </mesh>
          <mesh position={[0, 0.98, 1.29]}>
            <torusGeometry args={[0.08, 0.018, 6, 16]} />
            <meshStandardMaterial color={CREAM} />
          </mesh>
          <mesh position={[0, 0.5, 1.3]} material={chrome}>
            <boxGeometry args={[1.66, 0.1, 0.1]} />
          </mesh>
          <mesh position={[0, 0.5, -1.3]} material={chrome}>
            <boxGeometry args={[1.66, 0.1, 0.1]} />
          </mesh>
          <mesh position={[0, 0.62, 1.29]}>
            <boxGeometry args={[0.42, 0.13, 0.02]} />
            <meshStandardMaterial color="#e8a33d" />
          </mesh>
          {/* Wing mirrors */}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.88, 1.2, 0.95]} material={chrome}>
              <boxGeometry args={[0.08, 0.12, 0.06]} />
            </mesh>
          ))}
          {/* Spare tyre on the back */}
          <group position={[0.3, 0.95, -1.32]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.28, 0.28, 0.16, 14]} />
              <meshStandardMaterial color={TYRE} roughness={0.9} />
            </mesh>
            <mesh position={[0, 0, -0.085]} rotation={[0, Math.PI, 0]}>
              <ringGeometry args={[0.12, 0.2, 16]} />
              <meshStandardMaterial color="#f4efe4" />
            </mesh>
          </group>
          {/* Brass wind-up key */}
          <group ref={key} position={[-0.45, 1.05, -1.32]}>
            <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]} material={brass}>
              <cylinderGeometry args={[0.03, 0.03, 0.16, 6]} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.1, 0, -0.17]} rotation={[0, 0, Math.PI / 2]} material={brass}>
                <torusGeometry args={[0.07, 0.025, 6, 12]} />
              </mesh>
            ))}
          </group>
          {/* Wooden roof rack piled with luggage */}
          <group position={[0, 1.76, -0.1]}>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * 0.66, 0.08, 0]}>
                <boxGeometry args={[0.06, 0.06, 1.9]} />
                <meshStandardMaterial color={WOOD} roughness={0.9} />
              </mesh>
            ))}
            {[-0.85, -0.3, 0.3, 0.85].map((z) => (
              <mesh key={z} position={[0, 0.03, z]}>
                <boxGeometry args={[1.38, 0.04, 0.06]} />
                <meshStandardMaterial color={WOOD} roughness={0.9} />
              </mesh>
            ))}
            {[-0.85, 0.85].flatMap((z) =>
              [-0.66, 0.66].map((x) => (
                <mesh key={`${x}${z}`} position={[x, 0.0, z]}>
                  <boxGeometry args={[0.05, 0.12, 0.05]} />
                  <meshStandardMaterial color={WOOD} roughness={0.9} />
                </mesh>
              )),
            )}
            <Suitcase p={[-0.25, 0.2, -0.45]} s={[0.7, 0.3, 0.5]} c={LEATHER} r={0.05} />
            <Suitcase p={[0.32, 0.18, -0.5]} s={[0.5, 0.26, 0.45]} c={RUST} r={-0.1} />
            <Suitcase p={[-0.1, 0.43, -0.5]} s={[0.5, 0.2, 0.38]} c="#a77a4c" r={0.2} />
            {/* A rolled bedroll */}
            <mesh position={[0.05, 0.17, 0.35]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.16, 0.16, 1.1, 12]} />
              <meshStandardMaterial color="#c8a978" roughness={0.95} />
            </mesh>
          </group>

          {/* Robot parts tucked inside until it stands up */}
          <group ref={head} position={[0, 1.2, 0.72]}>
            <mesh castShadow material={brass}>
              <sphereGeometry args={[0.3, 16, 12]} />
            </mesh>
            {[-0.11, 0.11].map((x) => (
              <group key={x} position={[x, 0.04, 0.26]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.075, 0.075, 0.05, 12]} />
                  <meshStandardMaterial color="#1f2a33" />
                </mesh>
                <mesh position={[0, 0, 0.03]}>
                  <sphereGeometry args={[0.035, 8, 6]} />
                  <meshStandardMaterial color="#ffd27a" emissive="#ffb648" emissiveIntensity={1.4} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0.34, 0]} material={brass}>
              <cylinderGeometry args={[0.02, 0.02, 0.14, 5]} />
            </mesh>
          </group>
          <Arm side={-1} holdLantern={false} armRef={(g) => { arms.current[0] = g }} />
          <Arm side={1} holdLantern armRef={(g) => { arms.current[1] = g }} />
        </group>

        {/* Legs: from the body's floor down to big brass-and-rust feet */}
        {[-0.42, 0.42].map((x, i) => (
          <group
            key={x}
            ref={(g) => {
              legs.current[i] = g
            }}
            position={[x, 0.42, -0.05]}
            visible={false}
          >
            <mesh position={[0, -0.5, 0]} castShadow material={brass}>
              <cylinderGeometry args={[0.11, 0.13, 1, 8]} />
            </mesh>
          </group>
        ))}
        {[-0.42, 0.42].map((x, i) => (
          <mesh
            key={x}
            ref={(m) => {
              feet.current[i] = m
            }}
            position={[x, 0.08, 0.05]}
            visible={false}
            castShadow
          >
            <boxGeometry args={[0.3, 0.16, 0.45]} />
            <meshStandardMaterial color={RUST} roughness={0.7} />
          </mesh>
        ))}
      </group>
      <Headlights />
      {WHEELS.map(([x, z], i) => (
        <Wheel
          key={i}
          x={x}
          z={z}
          spin={spin}
          at={(g) => {
            wheels.current[i] = g
          }}
        />
      ))}
    </group>
  )
}
