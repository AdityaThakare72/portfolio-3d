import * as THREE from 'three'
import { useGame } from './game'
import { musicDeclined, syncAudio } from './sound'
import { useWorld } from './store'
import { ROAD_LENGTH, nearestOnRoad, roadAt } from './roadPath'
import { landmarks } from './landmarks'

// Cruise mode: the van drives the scenic loop by itself while the camera
// moves between a few film-style shots. The autopilot only works the same
// throttle and steering a visitor would, so taking the wheel back (any key,
// click or touch) is instant and nothing jumps.

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export const cruiseState = {
  // +1 drives with the road's direction, -1 against it (picked at the start)
  dir: 1,
  shot: 0,
  shotTime: 0,
  // Blend from the previous shot (0) to the current one (1)
  blend: 1,
  prevShot: 0,
}

// The Cruise button: also brings the music in, unless they've said no to it
export function startCruiseFromButton() {
  if (!useGame.getState().music && !musicDeclined()) {
    useGame.getState().setMusic(true)
    syncAudio()
  }
  useWorld.getState().setCruise(true)
}

// Start-up: pick the direction the van already faces, so it never U-turns
export function startCruise(x: number, z: number, yaw: number) {
  const p = roadAt(nearestOnRoad(x, z).u)
  cruiseState.dir = Math.cos(Math.atan2(p.dx, p.dz) - yaw) >= 0 ? 1 : -1
  cruiseState.shot = 0
  cruiseState.prevShot = 0
  cruiseState.shotTime = 0
  cruiseState.blend = 1
}

// Throttle and steering for this frame: aim at a point a little way along
// the road (further at speed), ease off into bends and past the places.
// `frame` is the real time since the last frame: on a slow device the van
// turns further between frames, so the steering is gentler to match.
export function autopilot(x: number, z: number, yaw: number, speed: number, frame: number) {
  const { dir } = cruiseState
  const { u } = nearestOnRoad(x, z)
  const ahead = (6 + Math.max(0, speed) * 0.55) / ROAD_LENGTH
  const target = roadAt(u + dir * ahead)
  const want = Math.atan2(target.x - x, target.z - z)
  const err = wrap(want - yaw)
  const gain = Math.min(2.4, 0.45 / (2.2 * Math.max(frame, 0.001)))
  const steer = THREE.MathUtils.clamp(err * gain, -1, 1)
  // How much the road turns over the next ~18 m
  const a = roadAt(u)
  const b = roadAt(u + (dir * 18) / ROAD_LENGTH)
  const bend = Math.abs(wrap(Math.atan2(b.dx, b.dz) - Math.atan2(a.dx, a.dz)))
  let throttle = 0.56 - Math.min(0.24, bend * 0.45)
  // A little slower going past a place, so its card can be read
  for (const l of landmarks) {
    if (Math.hypot(x - l.position[0], z - l.position[1]) < l.zone + 8) throttle = Math.min(throttle, 0.36)
  }
  // Big heading error (just started, or pushed off line): slow right down
  throttle *= 1 - Math.min(0.7, Math.abs(err) * 0.6)
  return { throttle, steer }
}

// ---------------------------------------------------------------------------
// Camera shots, each relative to the van (front = +z along its heading)
// ---------------------------------------------------------------------------

type Shot = (out: THREE.Vector3, look: THREE.Vector3, van: THREE.Vector3, yaw: number, t: number) => void

const side = (yaw: number) => new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
const fwd = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))

const SHOTS: Shot[] = [
  // Chase: behind and a little above, looking down the road
  (out, look, van, yaw) => {
    const f = fwd(yaw)
    out.copy(van).addScaledVector(f, -10).setY(van.y + 4.2)
    look.copy(van).addScaledVector(f, 6).setY(van.y + 1.4)
  },
  // Low side: down in the grass beside the van, tracking along with it
  (out, look, van, yaw, t) => {
    const f = fwd(yaw)
    const s = side(yaw)
    out.copy(van).addScaledVector(s, 7).addScaledVector(f, 2 - t * 0.25).setY(van.y + 1.3)
    look.copy(van).addScaledVector(f, 1.5).setY(van.y + 1.1)
  },
  // High drone: well above and behind, the island spread out ahead
  (out, look, van, yaw, t) => {
    const f = fwd(yaw)
    const s = side(yaw)
    out.copy(van).addScaledVector(f, -16).addScaledVector(s, -6 + t * 0.6).setY(van.y + 18)
    look.copy(van).addScaledVector(f, 10).setY(van.y)
  },
  // Front reverse: ahead of the van, looking back as it drives towards us
  (out, look, van, yaw) => {
    const f = fwd(yaw)
    const s = side(yaw)
    out.copy(van).addScaledVector(f, 9).addScaledVector(s, -1.5).setY(van.y + 2.2)
    look.copy(van).setY(van.y + 1.2)
  },
]

const a = new THREE.Vector3()
const al = new THREE.Vector3()
const b = new THREE.Vector3()
const bl = new THREE.Vector3()

// Where the camera wants to be this frame. With reduced motion there are
// only two shots, held twice as long, with slower blends.
export function cruiseCamera(
  out: THREE.Vector3,
  look: THREE.Vector3,
  van: THREE.Vector3,
  yaw: number,
  dt: number,
  reduced: boolean,
) {
  const s = cruiseState
  const hold = reduced ? 18 : 8 + (s.shot % 3) // 8–10 s per shot
  const blendTime = reduced ? 4 : 2.2
  s.shotTime += dt
  if (s.shotTime > hold) {
    s.prevShot = s.shot
    s.shot = reduced ? (s.shot === 0 ? 2 : 0) : (s.shot + 1) % SHOTS.length
    s.shotTime = 0
    s.blend = 0
  }
  s.blend = Math.min(1, s.blend + dt / blendTime)
  SHOTS[s.shot](b, bl, van, yaw, s.shotTime)
  if (s.blend < 1) {
    SHOTS[s.prevShot](a, al, van, yaw, s.shotTime + hold)
    const e = s.blend < 0.5 ? 4 * s.blend ** 3 : 1 - Math.pow(-2 * s.blend + 2, 3) / 2
    out.lerpVectors(a, b, e)
    look.lerpVectors(al, bl, e)
  } else {
    out.copy(b)
    look.copy(bl)
  }
}
