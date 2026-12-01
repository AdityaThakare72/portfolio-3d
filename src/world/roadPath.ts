// The scenic road: a closed loop through the hills, as plain math (no
// three.js), so landmarks.ts can place buildings along it without pulling 3D
// code into the main page.

export type V2 = { x: number; z: number }

// Control points, roughly a ring with wiggles: it swings out to the coast
// for the harbour and back in through the hills.
const CONTROL: V2[] = [
  { x: 0, z: 64 },
  { x: 40, z: 58 },
  { x: 66, z: 30 },
  { x: 62, z: -10 },
  { x: 74, z: -44 },
  { x: 40, z: -66 },
  { x: 4, z: -56 },
  { x: -36, z: -70 },
  { x: -78, z: -40 },
  { x: -64, z: 2 },
  { x: -70, z: 38 },
  { x: -36, z: 62 },
]

export const ROAD_WIDTH = 7

// Uniform Catmull-Rom on a closed loop
function catmull(p0: V2, p1: V2, p2: V2, p3: V2, t: number): V2 {
  const t2 = t * t
  const t3 = t2 * t
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
  return { x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) }
}

// Dense samples along the loop, evenly spaced by distance
export const SAMPLES = 480
export const road: V2[] = (() => {
  const raw: V2[] = []
  const n = CONTROL.length
  const per = 60
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n]
    const p1 = CONTROL[i]
    const p2 = CONTROL[(i + 1) % n]
    const p3 = CONTROL[(i + 2) % n]
    for (let k = 0; k < per; k++) raw.push(catmull(p0, p1, p2, p3, k / per))
  }
  // Re-sample at equal arc length
  const cum = [0]
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1]
    const b = raw[i % raw.length]
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z))
  }
  const total = cum[cum.length - 1]
  const out: V2[] = []
  let j = 0
  for (let s = 0; s < SAMPLES; s++) {
    const target = (s / SAMPLES) * total
    while (cum[j + 1] < target) j++
    const a = raw[j]
    const b = raw[(j + 1) % raw.length]
    const f = (target - cum[j]) / (cum[j + 1] - cum[j] || 1)
    out.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f })
  }
  return out
})()

export const ROAD_LENGTH = road.reduce((sum, p, i) => {
  const q = road[(i + 1) % road.length]
  return sum + Math.hypot(q.x - p.x, q.z - p.z)
}, 0)

const wrap = (i: number) => ((i % SAMPLES) + SAMPLES) % SAMPLES

// Point and heading at a fraction (0..1) of the loop
export function roadAt(u: number) {
  const f = (((u % 1) + 1) % 1) * SAMPLES
  const i = Math.floor(f)
  const a = road[wrap(i)]
  const b = road[wrap(i + 1)]
  const k = f - i
  const dx = b.x - a.x
  const dz = b.z - a.z
  const len = Math.hypot(dx, dz) || 1
  return { x: a.x + dx * k, z: a.z + dz * k, dx: dx / len, dz: dz / len }
}

function segDist(x: number, z: number, i: number) {
  const a = road[wrap(i)]
  const b = road[wrap(i + 1)]
  const abx = b.x - a.x
  const abz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1)))
  const px = a.x + abx * t
  const pz = a.z + abz * t
  return { d: (x - px) * (x - px) + (z - pz) * (z - pz), t }
}

// Nearest point on the road to (x, z): distance and loop fraction.
// A coarse pass over every 8th point finds the area, then the nearby
// segments are checked exactly. With `within`, points clearly further away
// than that skip the exact pass.
export function nearestOnRoad(x: number, z: number, within = Infinity) {
  let coarse = Infinity
  let ci = 0
  for (let i = 0; i < SAMPLES; i += 8) {
    const p = road[i]
    const d = (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z)
    if (d < coarse) {
      coarse = d
      ci = i
    }
  }
  if (Math.sqrt(coarse) > within + 12) return { dist: Math.sqrt(coarse), u: ci / SAMPLES }
  let best = Infinity
  let bestU = 0
  for (let k = -12; k <= 12; k++) {
    const { d, t } = segDist(x, z, ci + k)
    if (d < best) {
      best = d
      bestU = wrap(ci + k) / SAMPLES + t / SAMPLES
    }
  }
  return { dist: Math.sqrt(best), u: bestU % 1 }
}

// Exact search over every segment (used to check the fast one)
export function nearestOnRoadExact(x: number, z: number) {
  let best = Infinity
  let bestU = 0
  for (let i = 0; i < SAMPLES; i++) {
    const a = road[i]
    const b = road[wrap(i + 1)]
    const abx = b.x - a.x
    const abz = b.z - a.z
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1)))
    const px = a.x + abx * t
    const pz = a.z + abz * t
    const d = (x - px) * (x - px) + (z - pz) * (z - pz)
    if (d < best) {
      best = d
      bestU = (i + t) / SAMPLES
    }
  }
  return { dist: Math.sqrt(best), u: bestU }
}

// A place beside the road: its centre, the way its front faces (towards the
// road), and where the car parks (on the road, facing the building)
export function placeBeside(u: number, side: 'in' | 'out', offset: number) {
  const p = roadAt(u)
  // Left-hand normal of the travel direction
  let nx = -p.dz
  let nz = p.dx
  // Point it towards or away from the island centre as asked
  const outward = nx * p.x + nz * p.z > 0
  if ((side === 'out') !== outward) {
    nx = -nx
    nz = -nz
  }
  const x = p.x + nx * offset
  const z = p.z + nz * offset
  return {
    position: [x, z] as [number, number],
    // Building's +z (front) points back at the road
    yaw: Math.atan2(p.x - x, p.z - z),
    parking: { x: p.x, z: p.z, yaw: Math.atan2(x - p.x, z - p.z) },
    u,
  }
}
