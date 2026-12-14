import { useFrame, useThree } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { autopilot, cruiseCamera, startCruise } from './cruise'
import { landmarkById, landmarks } from './landmarks'
import { useGame } from './game'
import { nearestOnRoad, roadAt } from './roadPath'
import { roverAudio, sfx } from './sound'
import { SEA_LEVEL, heightAt } from './terrain'
import { crowns, roverPose, useWorld } from './store'
import Van from './Van'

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

// Looking around the van: drag the view (mouse, or a finger away from the
// joystick) to swing the camera round it, or press C to see its front.
// `angle` 0 is behind the van, π is in front of it.
const orbit = { angle: 0, target: 0, dragging: false, userSet: false }
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const FRONT = Math.PI - 0.45 // a three-quarter view of the front

function useOrbitControls() {
  const el = useThree((s) => s.gl.domElement)
  useEffect(() => {
    let lastX = 0
    let id: number | null = null
    el.style.touchAction = 'none'
    const down = (e: PointerEvent) => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
      id = e.pointerId
      lastX = e.clientX
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const dx = e.clientX - lastX
      if (!orbit.dragging && Math.abs(dx) < 4) return
      if (!orbit.dragging) orbit.target = orbit.angle
      orbit.dragging = true
      orbit.userSet = true
      lastX = e.clientX
      orbit.target -= dx * (e.pointerType === 'mouse' ? 0.006 : 0.009)
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = null
      orbit.dragging = false
    }
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'KeyC' || (e.target as HTMLElement)?.closest('input, textarea')) return
      orbit.userSet = true
      orbit.target = Math.abs(wrapAngle(orbit.angle)) > Math.PI / 2 ? 0 : FRONT
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', key)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', key)
      orbit.angle = orbit.target = 0
      orbit.dragging = orbit.userSet = false
    }
  }, [el])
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
const vanHead = new THREE.Vector3()
// Never let the camera dip into a hill
// Pull the camera in towards the van if a tree crown is between them, so
// swinging round (or driving through a wood) never puts it in the leaves
const fromVan = new THREE.Vector3()
function keepOutOfTrees(van: THREE.Vector3, cam: THREE.Vector3) {
  fromVan.subVectors(cam, van)
  const len = fromVan.length()
  if (len < 0.01) return
  fromVan.divideScalar(len)
  let reach = len
  for (const c of crowns) {
    // Quick skip for crowns nowhere near the line
    if (Math.abs(c.x - van.x) > len + c.r || Math.abs(c.z - van.z) > len + c.r) continue
    const ox = c.x - van.x
    const oy = c.y - van.y
    const oz = c.z - van.z
    const along = ox * fromVan.x + oy * fromVan.y + oz * fromVan.z
    const off2 = ox * ox + oy * oy + oz * oz - along * along
    const r = c.r + 0.4
    if (off2 > r * r) continue
    const enter = along - Math.sqrt(r * r - off2)
    if (enter > 0 && enter < reach) reach = enter
  }
  if (reach < len) cam.copy(van).addScaledVector(fromVan, Math.max(4, reach))
}

function keepAboveGround(p: THREE.Vector3) {
  const min = heightAt(p.x, p.z) + 1.6
  if (p.y < min) p.y = min
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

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
  useOrbitControls()
  const body = useRef<RapierRigidBody>(null)
  const spin = useRef(0)
  const steerRef = useRef(0)
  const speed = useRef(0)
  const camera = useThree((s) => s.camera)
  const narrow = useThree((s) => s.size.width < 640)
  // 0 = normal follow camera, 1 = framing the place you're parked at
  const show = useRef(0)
  // Seconds the van has been standing still
  const stillFor = useRef(0)
  const lookInit = useRef(false)
  // A gentle camera flight after jumping to a place (instead of a cut)
  const flight = useRef<{ from: THREE.Vector3; fromLook: THREE.Vector3; t: number } | null>(null)
  // Was cruise mode on last frame
  const cruising = useRef(false)
  // The speed the autopilot holds
  const cruiseSpeed = useRef(0)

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

    // Yaw from the body's rotation; the rover's front is +z
    const q = b.rotation()
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x))

    // Input: keyboard + touch joystick, or the autopilot in cruise mode
    let throttle: number
    let steer: number
    if (world.cruise) {
      if (!cruising.current) {
        // Off in the meadow? Start from the nearest bit of road
        if (nearestOnRoad(t.x, t.z).dist > 5) {
          const s = respawnSpot(t.x, t.z, yaw)
          b.setTranslation({ x: s.x, y: heightAt(s.x, s.z) + 1, z: s.z }, true)
          b.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), true)
          b.setLinvel({ x: 0, y: 0, z: 0 }, true)
          b.setAngvel({ x: 0, y: 0, z: 0 }, true)
          speed.current = 0
          cruiseSpeed.current = 0
          startCruise(s.x, s.z, s.yaw)
          cruising.current = true
          return
        }
        startCruise(t.x, t.z, yaw)
        cruising.current = true
        cruiseSpeed.current = Math.max(0, speed.current)
      }
      ;({ throttle, steer } = autopilot(t.x, t.z, yaw, speed.current, rawDt))
    } else {
      cruising.current = false
      throttle = clamp((held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0) + world.touch.throttle, -1, 1)
      steer = clamp((held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0) + world.touch.steer, -1, 1)
    }
    steerRef.current = steer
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
    let newSpeed = forwardSpeed + (target - forwardSpeed) * (1 - Math.exp(-dt * rate))
    if (world.cruise) {
      // The autopilot holds its own smooth speed, so ground friction
      // between frames can't drag it below what it asked for
      cruiseSpeed.current += (target - cruiseSpeed.current) * (1 - Math.exp(-dt * 1.2))
      newSpeed = cruiseSpeed.current
    }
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

    // Where the camera sits around the van. Driving off brings it back
    // behind; standing still for a moment away from the places, it drifts
    // round to the front so you can see the van (and the robot wave)
    stillFor.current = Math.abs(newSpeed) < 0.4 ? stillFor.current + dt : 0
    if (!orbit.dragging) {
      if (Math.abs(newSpeed) > 2) {
        orbit.target = 0
        orbit.userSet = false
      } else if (!orbit.userSet && !near && stillFor.current > 2.5 && !useGame.getState().reducedMotion) {
        orbit.target = FRONT
      }
    }
    const orbitRate = orbit.dragging ? 14 : Math.abs(newSpeed) > 2 ? 2.5 : 0.9
    orbit.angle = wrapAngle(orbit.angle + wrapAngle(orbit.target - orbit.angle) * (1 - Math.exp(-dt * orbitRate)))
    if (!orbit.dragging) orbit.target = orbit.angle + wrapAngle(orbit.target - orbit.angle)
    // 0 behind the van .. 1 in front of it
    const front = (1 - Math.cos(orbit.angle)) / 2
    const ox = Math.sin(yaw + orbit.angle)
    const oz = Math.cos(yaw + orbit.angle)

    // Follow camera: behind and above, pulled back further on phones; a
    // little closer and lower when looking at the van from the front
    const dist = (narrow ? 13 : 10) * (1 - 0.3 * front)
    const height = (narrow ? 7.5 : 5.5) * (1 - 0.4 * front)
    tmp.set(t.x - ox * dist, t.y + height, t.z - oz * dist)
    const ahead = 2 * (1 - front)
    lookTarget.set(t.x + ox * ahead, t.y + 1.2 + front * 0.6, t.z + oz * ahead)

    // Parked (or slow) at a tall or wide place: pull back and frame the
    // whole building; driving off blends back to the follow camera
    const place = near ? landmarkById.get(near) : undefined
    const frame = place?.view
    // (not while you're looking round the van yourself)
    const wantShow = frame && Math.abs(newSpeed) < 4 && front < 0.15 ? 1 : 0
    show.current += (wantShow - show.current) * (1 - Math.exp(-dt * (wantShow ? 1.5 : 4)))
    if (frame && place && show.current > 0.001) {
      const back = frame.back * (narrow ? 1.25 : 1)
      showPos.set(t.x - fx * back, t.y + frame.height * (narrow ? 1.2 : 1), t.z - fz * back)
      showLook.set(place.position[0], heightAt(place.position[0], place.position[1]) + frame.lookY, place.position[1])
      tmp.lerp(showPos, show.current)
      lookTarget.lerp(showLook, show.current)
    }

    // Cruise mode: the film-style shots take over from the follow camera
    if (world.cruise) {
      vanHead.set(t.x, t.y, t.z)
      cruiseCamera(tmp, lookTarget, vanHead, yaw, dt, useGame.getState().reducedMotion)
      show.current = 0
      orbit.angle = orbit.target = 0
    }

    vanHead.set(t.x, t.y + 1.5, t.z)
    keepOutOfTrees(vanHead, tmp)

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
      <Van spin={spin} speed={speed} steer={steerRef} />
    </RigidBody>
    <Dust speed={speed} />
    </>
  )
}
