// Where the roadside props go, as plain math: timber fences on the outer
// side of the sharper bends, dry-stone walls where the bank rises steeply
// beside the lane, brass lamps every so often, a milestone between each pair
// of places and a signpost at every parking spot.

import { landmarks } from './landmarks'
import { ROAD_LENGTH, ROAD_WIDTH, SAMPLES, road } from './roadPath'
import { SEA_LEVEL, heightAt, nearWater, roadHeight } from './terrain'

type Side = 1 | -1
export type Post = { x: number; y: number; z: number; tilt: number }
export type Run = Post[]

const HALF = ROAD_WIDTH / 2
const FENCE_OFFSET = HALF + 2.1
const WALL_OFFSET = HALF + 1.9
const LAMP_OFFSET = HALF + 1.1
const STEP = ROAD_LENGTH / SAMPLES

const wrap = (i: number) => ((i % SAMPLES) + SAMPLES) % SAMPLES

// Unit direction of travel at sample i
function tangent(i: number) {
  const a = road[wrap(i - 1)]
  const b = road[wrap(i + 1)]
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
  return { dx: (b.x - a.x) / len, dz: (b.z - a.z) / len }
}

// A point beside the road at sample i, on side 1 or -1
function beside(i: number, side: Side, offset: number) {
  const p = road[wrap(i)]
  const { dx, dz } = tangent(i)
  return { x: p.x - dz * offset * side, z: p.z + dx * offset * side }
}

// Signed turn over roughly 10 m: positive bends towards side 1
function turn(i: number) {
  const a = tangent(i - 5)
  const b = tangent(i + 5)
  return Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz)
}

// Too close to a place, its parking spot or the water for a prop
function blocked(x: number, z: number) {
  if (heightAt(x, z) < SEA_LEVEL + 0.4) return true
  if (nearWater(x, z, 1)) return true
  return landmarks.some(
    (l) =>
      Math.hypot(x - l.position[0], z - l.position[1]) < l.zone + 1 ||
      Math.hypot(x - l.parking.x, z - l.parking.z) < 10,
  )
}

// Deterministic jitter so fence posts lean a little, always the same way
function jitter(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s) - 0.5
}

// Where the bank on one side rises well above the lane
function steepBank(i: number, side: Side) {
  const p = beside(i, side, HALF + 8)
  return heightAt(p.x, p.z) - roadHeight[wrap(i)] > 1.5
}

// Where the ground on one side falls away below the lane
function drop(i: number, side: Side) {
  const p = beside(i, side, HALF + 8)
  return roadHeight[wrap(i)] - heightAt(p.x, p.z) > 1.5
}

// Walk a stretch of samples on one side, dropping a post every `gap` metres
// and starting a new run whenever a post would be blocked
function runsAlong(want: (i: number) => boolean, side: Side, offset: number, gap: number, minPosts: number) {
  const runs: Run[] = []
  let cur: Run = []
  let travelled = gap
  const flush = () => {
    if (cur.length >= minPosts) runs.push(cur)
    cur = []
    travelled = gap
  }
  for (let i = 0; i < SAMPLES; i++) {
    if (!want(i)) {
      flush()
      continue
    }
    travelled += STEP
    if (travelled < gap) continue
    const p = beside(i, side, offset)
    if (blocked(p.x, p.z)) {
      flush()
      continue
    }
    cur.push({ x: p.x, y: heightAt(p.x, p.z), z: p.z, tilt: jitter(i * side) * 0.08 })
    travelled = 0
  }
  flush()
  return runs
}

const BEND = 0.28

export const walls: Run[] = ([1, -1] as Side[]).flatMap((side) =>
  runsAlong((i) => steepBank(i, side), side, WALL_OFFSET, 1.6, 4),
)

// A guard fence on the outer side of the sharper bends (the side the road
// turns away from) and wherever the ground drops away beside the lane
const outerBend = (i: number, side: Side) => -Math.sign(turn(i)) === side && Math.abs(turn(i)) > BEND
export const fences: Run[] = ([1, -1] as Side[]).flatMap((side) =>
  runsAlong((i) => (outerBend(i, side) || drop(i, side)) && !steepBank(i, side), side, FENCE_OFFSET, 2.4, 4),
)

// Lamps every ~45 m, swapping sides each time, nudged along if the spot is
// taken by a place
export const lamps: { x: number; y: number; z: number; yaw: number }[] = (() => {
  const out: { x: number; y: number; z: number; yaw: number }[] = []
  const every = Math.round(45 / STEP)
  let side: Side = 1
  for (let i = 0; i < SAMPLES; i += every) {
    for (let k = 0; k < every / 2; k += 3) {
      const p = beside(i + k, side, LAMP_OFFSET)
      if (blocked(p.x, p.z)) continue
      const q = road[wrap(i + k)]
      // The arm reaches out over the lane
      out.push({ x: p.x, y: heightAt(p.x, p.z), z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) })
      break
    }
    side = side === 1 ? -1 : 1
  }
  return out
})()

// Places in order round the loop
const order = [...landmarks].sort((a, b) => a.u - b.u)
const shortTitle = (t: string) => t.replace(/^The /, '')

// One milestone between each pair of places, a quarter of the way along,
// telling you how far the next place is down the road
export const milestones = order.flatMap((l, k) => {
  const next = order[(k + 1) % order.length]
  const gap = (next.u - l.u + 1) % 1
  const side: Side = k % 2 ? 1 : -1
  for (const f of [0.25, 0.3, 0.2, 0.35]) {
    const i = Math.round((l.u + gap * f) * SAMPLES)
    const p = beside(i, side, HALF + 1.6)
    if (blocked(p.x, p.z)) continue
    const metres = Math.round((gap * (1 - f) * ROAD_LENGTH) / 10) * 10
    const q = road[wrap(i)]
    return [{ x: p.x, y: heightAt(p.x, p.z), z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z), to: shortTitle(next.title), metres }]
  }
  return []
})

// A signpost just past every parking spot, across the lane from the place,
// pointing to the next place each way
export const signposts = order.map((l, k) => {
  const next = order[(k + 1) % order.length]
  const prev = order[(k - 1 + order.length) % order.length]
  const i = Math.round(l.u * SAMPLES) + 5
  const p0 = road[wrap(i)]
  const { dx, dz } = tangent(i)
  // Left normal, flipped to the side away from the building
  let nx = -dz
  let nz = dx
  if (nx * (l.position[0] - p0.x) + nz * (l.position[1] - p0.z) > 0) {
    nx = -nx
    nz = -nz
  }
  const x = p0.x + nx * (HALF + 1.7)
  const z = p0.z + nz * (HALF + 1.7)
  return {
    x,
    y: heightAt(x, z),
    z,
    // Boards face the lane
    yaw: Math.atan2(-nx, -nz),
    // Whether "onwards round the loop" is to the right as you face the sign
    onwardsRight: -nz * dx + nx * dz > 0,
    onwards: shortTitle(next.title),
    back: shortTitle(prev.title),
  }
})

// Tin mailbox at the edge of the lane just before Home
export const mailbox = (() => {
  const home = landmarks.find((l) => l.id === 'home')!
  const i = Math.round(home.u * SAMPLES) - 6
  const p0 = road[wrap(i)]
  const { dx, dz } = tangent(i)
  let nx = -dz
  let nz = dx
  if (nx * (home.position[0] - p0.x) + nz * (home.position[1] - p0.z) < 0) {
    nx = -nx
    nz = -nz
  }
  const x = p0.x + nx * (HALF + 1.3)
  const z = p0.z + nz * (HALF + 1.3)
  return { x, y: heightAt(x, z), z, yaw: Math.atan2(-nx, -nz) }
})()
