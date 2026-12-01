import { useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { landmarkById, landmarks } from './landmarks'
import { P } from './palette'
import { TOKEN_COUNT, useGame } from './game'
import { nearestOnRoad, roadAt } from './roadPath'
import { roverAudio, sfx } from './sound'
import { SEA_LEVEL, heightAt } from './terrain'
import { roverPose, useWorld } from './store'

const MAX_FORWARD = 15
const MAX_REVERSE = 7
const TURN_RATE = 2.2

// Keys currently held, read every frame
const held = new Set<string>()
const KEYMAP: Record<string, string> = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyR: 'reset',
}

function useKeyboard() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = KEYMAP[e.code]
      if (!k) return
      // Don't hijack typing in inputs (e.g. a future chat box)
      if ((e.target as HTMLElement)?.closest('input, textarea')) return
      held.add(k)
      e.preventDefault()
    }
    const up = (e: KeyboardEvent) => {
      const k = KEYMAP[e.code]
      if (k) held.delete(k)
    }
    const clear = () => held.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      held.clear()
    }
  }, [])
}

// Where the rover parks when jumping to a landmark: on its path, just
// outside the building, facing it
function parkingSpot(id: string) {
  const l = landmarkById.get(id) ?? landmarks[0]
  return l.parking
}

// Where the drive starts: on the road by Home base, looking down the road
function startSpot() {
  const home = landmarkById.get('home') ?? landmarks[0]
  const p = roadAt(home.u + 0.012)
  return { x: p.x, z: p.z, yaw: Math.atan2(p.dx, p.dz) }
}

// Back onto the nearest bit of road, facing the way the car was heading
function respawnSpot(x: number, z: number, yaw: number) {
  const p = roadAt(nearestOnRoad(x, z).u)
  const along = Math.atan2(p.dx, p.dz)
  const flip = Math.cos(along - yaw) < 0
  return { x: p.x, z: p.z, yaw: flip ? along + Math.PI : along }
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const tmp = new THREE.Vector3()
const lookTarget = new THREE.Vector3()
const showPos = new THREE.Vector3()
const flightFrom = new THREE.Vector3()
const flightLook = new THREE.Vector3()
const showLook = new THREE.Vector3()
const look = new THREE.Vector3()
// Never let the camera dip into a hill
function keepAboveGround(p: THREE.Vector3) {
  const min = heightAt(p.x, p.z) + 1.6
  if (p.y < min) p.y = min
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

function Wheel({ x, z, spin }: { x: number; z: number; spin: React.RefObject<number> }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (ref.current) ref.current.rotation.x = spin.current
  })
  return (
    <group position={[x, 0.42, z]}>
      <mesh ref={ref} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.42, 0.42, 0.34, 10]} />
        <meshStandardMaterial color={P.dark} flatShading />
      </mesh>
    </group>
  )
}

// An original little rover: chunky body, screen face, antenna light.
// Parked for a moment, it unfolds into a robot: the cabin rises on a neck,
// arms come out of the sides and it waves.
function RoverModel({
  spin,
  speed,
  steer,
}: {
  spin: React.RefObject<number>
  speed: React.RefObject<number>
  steer: React.RefObject<number>
}) {
  const light = useRef<THREE.MeshStandardMaterial>(null)
  const chassis = useRef<THREE.Group>(null)
  const lastSpeed = useRef(0)
  const pitch = useRef(0)
  const head = useRef<THREE.Group>(null)
  const neck = useRef<THREE.Mesh>(null)
  const arms = useRef<(THREE.Group | null)[]>([])
  const stillFor = useRef(0)
  const unfold = useRef(0)
  const gold = useGame((s) => s.tokens.length >= TOKEN_COUNT)

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    if (light.current) light.current.emissiveIntensity = 1 + Math.sin(t * 4) * 0.8
    stillFor.current = Math.abs(speed.current) < 0.4 ? stillFor.current + dt : 0
    const target = stillFor.current > 1.2 ? 1 : 0
    // Fold away fast when driving off, unfold gently
    unfold.current += (target - unfold.current) * (1 - Math.exp(-dt * (target ? 3 : 9)))
    const u = unfold.current
    // Driving feel: lean out of turns, dip when braking, a little bounce
    if (chassis.current) {
      const v = speed.current
      const accel = (v - lastSpeed.current) / Math.max(dt, 0.001)
      lastSpeed.current = v
      pitch.current += (Math.max(-1, Math.min(1, accel / 25)) * 0.06 - pitch.current) * (1 - Math.exp(-dt * 6))
      const lean = steer.current * Math.min(1, Math.abs(v) / 12) * 0.09 * Math.sign(v || 1)
      chassis.current.rotation.z += (lean - chassis.current.rotation.z) * (1 - Math.exp(-dt * 6))
      chassis.current.rotation.x = -pitch.current
      chassis.current.position.y = Math.sin(t * 13) * 0.025 * Math.min(1, Math.abs(v) / 8)
    }
    if (head.current) head.current.position.y = 1.2 + u * 0.95
    if (neck.current) {
      neck.current.scale.y = Math.max(0.01, u)
      neck.current.position.y = 0.95 + u * 0.48
    }
    arms.current.forEach((a, i) => {
      if (!a) return
      const side = i === 0 ? -1 : 1
      a.scale.setScalar(Math.max(0.01, u))
      a.position.x = side * (0.75 + u * 0.15)
      // The right arm waves
      a.rotation.z = side * (0.3 + u * 0.5) + (i === 1 ? Math.sin(t * 6) * 0.5 * u : 0)
    })
  })

  const bodyColor = gold ? P.amber : P.accent
  return (
    <group>
      <group ref={chassis}>
      <RoundedBox args={[1.5, 0.55, 2.3]} radius={0.16} smoothness={3} position={[0, 0.75, 0]} castShadow>
        <meshStandardMaterial
          color={bodyColor}
          flatShading
          metalness={gold ? 0.5 : 0}
          roughness={gold ? 0.35 : 1}
          emissive={gold ? P.amber : '#000000'}
          emissiveIntensity={gold ? 0.2 : 0}
        />
      </RoundedBox>
      <mesh ref={neck} position={[0, 0.95, -0.2]} scale={[1, 0.01, 1]}>
        <cylinderGeometry args={[0.16, 0.2, 0.96, 8]} />
        <meshStandardMaterial color={P.slate} />
      </mesh>
      <group ref={head} position={[0, 1.2, 0]}>
        <RoundedBox args={[1.2, 0.5, 1.3]} radius={0.14} smoothness={3} position={[0, 0, -0.2]} castShadow>
          <meshStandardMaterial color={P.white} />
        </RoundedBox>
        {/* screen face, front is +z */}
        <mesh position={[0, 0.02, 0.46]}>
          <boxGeometry args={[0.95, 0.36, 0.04]} />
          <meshStandardMaterial color={P.dark} />
        </mesh>
        {[-0.22, 0.22].map((x) => (
          <mesh key={x} position={[x, 0.04, 0.49]}>
            <boxGeometry args={[0.14, 0.14, 0.02]} />
            <meshStandardMaterial color={P.accent} emissive={P.accent} emissiveIntensity={1.5} />
          </mesh>
        ))}
        {/* antenna */}
        <mesh position={[0.45, 0.55, -0.6]}>
          <cylinderGeometry args={[0.03, 0.03, 0.7, 5]} />
          <meshStandardMaterial color={P.slate} />
        </mesh>
        <mesh position={[0.45, 0.92, -0.6]}>
          <sphereGeometry args={[0.09, 8, 8]} />
          <meshStandardMaterial ref={light} color={P.violet} emissive={P.violet} />
        </mesh>
      </group>
      {[0, 1].map((i) => (
        <group
          key={i}
          ref={(g) => {
            arms.current[i] = g
          }}
          position={[i === 0 ? -0.75 : 0.75, 1.0, 0.1]}
          scale={0.01}
        >
          {/* shoulder at the group origin, arm hangs outwards and up */}
          <mesh position={[i === 0 ? -0.35 : 0.35, 0.2, 0]} castShadow>
            <boxGeometry args={[0.7, 0.2, 0.2]} />
            <meshStandardMaterial color={bodyColor} flatShading />
          </mesh>
          <mesh position={[i === 0 ? -0.75 : 0.75, 0.25, 0]}>
            <sphereGeometry args={[0.15, 8, 6]} />
            <meshStandardMaterial color={P.white} flatShading />
          </mesh>
        </group>
      ))}
      </group>
      <Wheel x={-0.82} z={0.75} spin={spin} />
      <Wheel x={0.82} z={0.75} spin={spin} />
      <Wheel x={-0.82} z={-0.75} spin={spin} />
      <Wheel x={0.82} z={-0.75} spin={spin} />
    </group>
  )
}

// Little dust puffs behind the rear wheels at speed
const PUFFS = 18
function Dust({ speed }: { speed: React.RefObject<number> }) {
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const life = useRef(Array.from({ length: PUFFS }, () => ({ age: 99, x: 0, y: 0, z: 0 })))
  const next = useRef(0)
  const timer = useRef(0)
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const v = Math.abs(speed.current)
    timer.current -= dt
    if (v > 5 && timer.current <= 0) {
      timer.current = 0.07
      const { x, z, yaw } = roverPose
      const fx = Math.sin(yaw)
      const fz = Math.cos(yaw)
      const side = next.current % 2 ? 0.7 : -0.7
      const p = life.current[next.current]
      p.age = 0
      p.x = x - fx * 1.2 + Math.cos(yaw) * side
      p.y = roverPose.y + 0.25
      p.z = z - fz * 1.2 - Math.sin(yaw) * side
      next.current = (next.current + 1) % PUFFS
    }
    life.current.forEach((p, i) => {
      const m = refs.current[i]
      if (!m) return
      p.age += dt
      const k = p.age / 0.9
      m.visible = k < 1
      if (k >= 1) return
      m.position.set(p.x, p.y + k * 0.6, p.z)
      m.scale.setScalar(0.25 + k * 0.6)
      ;(m.material as THREE.MeshLambertMaterial).opacity = 0.45 * (1 - k)
    })
  })
  return (
    <>
      {Array.from({ length: PUFFS }, (_, i) => (
        <mesh key={i} ref={(m) => { refs.current[i] = m }} visible={false}>
          <icosahedronGeometry args={[1, 0]} />
          <meshLambertMaterial color="#e9d8b4" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </>
  )
}

export default function Rover() {
  useKeyboard()
  const body = useRef<RapierRigidBody>(null)
  const spin = useRef(0)
  const steerRef = useRef(0)
  const speed = useRef(0)
  const camera = useThree((s) => s.camera)
  const narrow = useThree((s) => s.size.width < 640)
  // 0 = normal follow camera, 1 = framing the place you're parked at
  const show = useRef(0)
  const lookInit = useRef(false)
  // A gentle camera flight after jumping to a place (instead of a cut)
  const flight = useRef<{ from: THREE.Vector3; fromLook: THREE.Vector3; t: number } | null>(null)

  useFrame((_, rawDt) => {
    const b = body.current
    if (!b) return
    const dt = Math.min(rawDt, 0.1)
    const world = useWorld.getState()

    // Exact placement (development tests)
    if (world.placeCar) {
      const pc = world.placeCar
      useWorld.setState({ placeCar: null })
      b.setTranslation({ x: pc.x, y: heightAt(pc.x, pc.z) + 0.8, z: pc.z }, true)
      b.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pc.yaw), true)
      b.setLinvel({ x: 0, y: 0, z: 0 }, true)
      b.setAngvel({ x: 0, y: 0, z: 0 }, true)
      speed.current = 0
    }

    // Jump to a landmark (from the Places list or a "See it in 3D" button)
    if (world.teleportTo) {
      const s = parkingSpot(world.teleportTo)
      b.setTranslation({ x: s.x, y: heightAt(s.x, s.z) + 1, z: s.z }, true)
      b.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), true)
      b.setLinvel({ x: 0, y: 0, z: 0 }, true)
      b.setAngvel({ x: 0, y: 0, z: 0 }, true)
      speed.current = 0
      const l = landmarkById.get(world.teleportTo)
      world.clearTeleport()
      flightFrom.copy(camera.position)
      flightLook.copy(look)
      // Snap the camera so it doesn't swoop across the island, straight
      // into the place's framing if it has one
      const v = l?.view
      const back = v?.back ?? 10
      const camX = s.x - Math.sin(s.yaw) * back
      const camZ = s.z - Math.cos(s.yaw) * back
      camera.position.set(camX, Math.max(heightAt(s.x, s.z), heightAt(camX, camZ)) + (v?.height ?? 6), camZ)
      if (l && v) {
        look.set(l.position[0], heightAt(l.position[0], l.position[1]) + v.lookY, l.position[1])
        show.current = 1
      } else {
        look.set(s.x + Math.sin(s.yaw) * 2, heightAt(s.x, s.z) + 1.2, s.z + Math.cos(s.yaw) * 2)
        show.current = 0
      }
      lookInit.current = true
      if (useGame.getState().reducedMotion || !camera.position.lengthSq()) {
        camera.lookAt(look)
      } else {
        // Undo the snap: fly from where the camera was
        flight.current = { from: flightFrom.clone(), fromLook: flightLook.clone(), t: 0 }
      }
    }

    const t = b.translation()
    // In the sea, under the ground, or the R key / Reset button: back to the road
    const ground = heightAt(t.x, t.z)
    if (t.y < SEA_LEVEL - 0.4 || t.y < ground - 2.5 || held.has('reset') || world.resetCar) {
      held.delete('reset')
      if (world.resetCar) world.clearResetCar()
      const q0 = b.rotation()
      const yaw0 = Math.atan2(2 * (q0.w * q0.y + q0.x * q0.z), 1 - 2 * (q0.y * q0.y + q0.x * q0.x))
      const s = respawnSpot(t.x, t.z, yaw0)
      b.setTranslation({ x: s.x, y: heightAt(s.x, s.z) + 1, z: s.z }, true)
      b.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), true)
      b.setLinvel({ x: 0, y: 0, z: 0 }, true)
      b.setAngvel({ x: 0, y: 0, z: 0 }, true)
      speed.current = 0
      return
    }

    // Input: keyboard + touch joystick
    const throttle = clamp(
      (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0) + world.touch.throttle,
      -1,
      1,
    )
    const steer = clamp(
      (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0) + world.touch.steer,
      -1,
      1,
    )
    steerRef.current = steer

    // Yaw from the body's rotation; the rover's front is +z
    const q = b.rotation()
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x))
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    roverPose.x = t.x
    roverPose.y = t.y
    roverPose.z = t.z
    roverPose.yaw = yaw

    // Arcade driving: ease towards the target speed, kill most sideways slide
    const v = b.linvel()
    const forwardSpeed = v.x * fx + v.z * fz
    const target = throttle >= 0 ? throttle * MAX_FORWARD : throttle * MAX_REVERSE
    const rate = throttle !== 0 ? 2.2 : 3.5
    const newSpeed = forwardSpeed + (target - forwardSpeed) * (1 - Math.exp(-dt * rate))
    const latX = v.x - forwardSpeed * fx
    const latZ = v.z - forwardSpeed * fz
    const grip = Math.exp(-dt * 8)
    b.setLinvel({ x: fx * newSpeed + latX * grip, y: v.y, z: fz * newSpeed + latZ * grip }, true)

    // Steering scales with speed (no spinning on the spot), reverses in reverse
    const steerScale = clamp(newSpeed / 5, -1, 1)
    b.setAngvel({ x: 0, y: steer * TURN_RATE * steerScale, z: 0 }, true)

    speed.current = newSpeed
    spin.current += (newSpeed * dt) / 0.42
    roverAudio(newSpeed, Math.hypot(t.x, t.z))

    // Which landmark are we parked near?
    let near: string | null = null
    let best = Infinity
    for (const l of landmarks) {
      const d = Math.hypot(t.x - l.position[0], t.z - l.position[1])
      if (d < l.zone && d < best) {
        best = d
        near = l.id
      }
    }
    if (near !== world.nearby) {
      world.setNearby(near)
      if (near) sfx.arrive()
    }

    // Follow camera: behind and above, pulled back further on phones
    const dist = narrow ? 13 : 10
    const height = narrow ? 7.5 : 5.5
    tmp.set(t.x - fx * dist, t.y + height, t.z - fz * dist)
    lookTarget.set(t.x + fx * 2, t.y + 1.2, t.z + fz * 2)

    // Parked (or slow) at a tall or wide place: pull back and frame the
    // whole building; driving off blends back to the follow camera
    const place = near ? landmarkById.get(near) : undefined
    const frame = place?.view
    const wantShow = frame && Math.abs(newSpeed) < 4 ? 1 : 0
    show.current += (wantShow - show.current) * (1 - Math.exp(-dt * (wantShow ? 1.5 : 4)))
    if (frame && place && show.current > 0.001) {
      const back = frame.back * (narrow ? 1.25 : 1)
      showPos.set(t.x - fx * back, t.y + frame.height * (narrow ? 1.2 : 1), t.z - fz * back)
      showLook.set(place.position[0], heightAt(place.position[0], place.position[1]) + frame.lookY, place.position[1])
      tmp.lerp(showPos, show.current)
      lookTarget.lerp(showLook, show.current)
    }

    const f = flight.current
    if (f) {
      // Rise in a soft arc across the island and settle on the new place
      f.t = Math.min(1, f.t + dt / 1.6)
      const e = ease(f.t)
      camera.position.lerpVectors(f.from, tmp, e)
      camera.position.y += Math.sin(Math.PI * e) * Math.min(25, f.from.distanceTo(tmp) * 0.3)
      look.lerpVectors(f.fromLook, lookTarget, e)
      keepAboveGround(camera.position)
      camera.lookAt(look)
      if (f.t >= 1) flight.current = null
    } else {
      camera.position.lerp(tmp, 1 - Math.exp(-dt * 3.5))
      if (!lookInit.current) {
        look.copy(lookTarget)
        lookInit.current = true
      } else {
        look.lerp(lookTarget, 1 - Math.exp(-dt * 6))
      }
      keepAboveGround(camera.position)
      camera.lookAt(look)
    }
  })

  const start = startSpot()
  return (
    <>
    <RigidBody
      ref={body}
      name="rover"
      colliders={false}
      position={[start.x, heightAt(start.x, start.z) + 0.6, start.z]}
      rotation={[0, start.yaw, 0]}
      enabledRotations={[false, true, false]}
      linearDamping={0.2}
      angularDamping={2}
      ccd
    >
      <CuboidCollider args={[0.85, 0.5, 1.25]} position={[0, 0.5, 0]} mass={2} friction={0.2} />
      <RoverModel spin={spin} speed={speed} steer={steerRef} />
    </RigidBody>
    <Dust speed={speed} />
    </>
  )
}
