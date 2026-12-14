import { landmarks } from './landmarks'
import { ROAD_WIDTH, SAMPLES, nearestOnRoad, road } from './roadPath'

// The island's ground: rolling hills from seeded noise, a beach ring and a
// sea floor that drops away, with the road and each place's pad smoothed
// flat. One grid feeds the visible mesh, the physics heightfield and
// heightAt(), so what you see is what you drive on.

export const SEA_LEVEL = 0
export const LAND_RADIUS = 100
export const WORLD_SIZE = 300
export const GRID = 128 // quads per side
const STEP = WORLD_SIZE / GRID
const HALF = WORLD_SIZE / 2

// Value noise + fbm, seeded, so the island is the same on every visit
function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function noise(x: number, z: number) {
  const xi = Math.floor(x)
  const zi = Math.floor(z)
  const xf = x - xi
  const zf = z - zi
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi)
  const b = hash(xi + 1, zi)
  const c = hash(xi, zi + 1)
  const d = hash(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x: number, z: number) {
  let sum = 0
  let amp = 0.5
  let f = 1
  for (let o = 0; o < 4; o++) {
    sum += noise(x * f, z * f) * amp
    f *= 2
    amp *= 0.5
  }
  return sum / 0.9375
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// A small bay below the harbour, so its jetty reaches open water
const harbour = landmarks.find((l) => l.id === 'harbor')
const cove = harbour
  ? (() => {
      const [hx, hz] = harbour.position
      // Push out from the road, away from the island
      const dx = hx - harbour.parking.x
      const dz = hz - harbour.parking.z
      const len = Math.hypot(dx, dz) || 1
      return { x: hx + (dx / len) * 16, z: hz + (dz / len) * 16 }
    })()
  : null

// Raw landscape before the stream and the road are cut in
function landscape(x: number, z: number) {
  const r = Math.hypot(x, z)
  // Slight wobble on the coastline so it isn't a perfect circle
  const coast = LAND_RADIUS + (noise(Math.atan2(z, x) * 3 + 10, 4) - 0.5) * 14
  let land = 1 - smooth(coast - 22, coast + 4, r)
  if (cove) land *= smooth(6, 20, Math.hypot(x - cove.x, z - cove.z))
  const hills = Math.pow(fbm(x * 0.012 + 3, z * 0.012 + 7), 1.35) * 26
  const gentle = fbm(x * 0.05, z * 0.05) * 1.2
  return land * (1.2 + hills + gentle) + (1 - land) * -7
}

// A little stream inside the road loop, running from the eastern hills
// down into a pond in the west. Its water level only ever falls, following
// the lowest ground along its course, and the channel is carved below it.
const STREAM_PATH: [number, number][] = [
  [36, -27],
  [26, -21],
  [15, -15],
  [4, -9],
  [-8, -4],
  [-18, -1],
  [-26, 0],
]
export const POND = { x: -33, z: 0, r: 8 }
// Half-width of the water at the surface (where the bank meets it)
export const STREAM_HALF = 1.2 + 0.5 / 0.33

export const stream = (() => {
  // Fine samples along the course, each with its arc length
  const pts: { x: number; z: number; s: number; level: number }[] = []
  let s = 0
  for (let i = 0; i < STREAM_PATH.length - 1; i++) {
    const [ax, az] = STREAM_PATH[i]
    const [bx, bz] = STREAM_PATH[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    const n = Math.ceil(len / 1.5)
    for (let k = 0; k < n; k++) {
      const t = k / n
      pts.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, s: s + len * t, level: 0 })
    }
    s += len
  }
  const [lx, lz] = STREAM_PATH[STREAM_PATH.length - 1]
  pts.push({ x: lx, z: lz, s, level: 0 })
  // Water sits a little below both banks and never runs uphill
  let level = Infinity
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const nx = -(b.z - a.z) / len
    const nz = (b.x - a.x) / len
    let low = landscape(p.x, p.z)
    for (const k of [-6, -3.5, 3.5, 6]) low = Math.min(low, landscape(p.x + nx * k, p.z + nz * k))
    level = Math.min(level, low - 0.45)
    p.level = level
  })
  // The pond's surface: below the stream's end and the ground around it
  let pondLevel = level
  for (let a = 0; a < Math.PI * 2; a += 0.3) {
    pondLevel = Math.min(pondLevel, landscape(POND.x + Math.cos(a) * POND.r, POND.z + Math.sin(a) * POND.r) - 0.45)
  }
  pondLevel = Math.min(pondLevel, landscape(POND.x, POND.z) - 0.45)
  // The last stretch eases down to the pond's surface so the two meet
  for (const p of pts) {
    const t = 1 - smooth(POND.r, POND.r + 8, Math.hypot(p.x - POND.x, p.z - POND.z))
    p.level += (pondLevel - p.level) * t
  }
  return { pts, length: s, pondLevel }
})()

// Distance to the stream's course and the water level at the nearest point
export function nearStream(x: number, z: number) {
  let best = Infinity
  let level = 0
  const p = stream.pts
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]
    const b = p[i + 1]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
    const px = a.x + dx * t
    const pz = a.z + dz * t
    const d = (x - px) ** 2 + (z - pz) ** 2
    if (d < best) {
      best = d
      level = a.level + (b.level - a.level) * t
    }
  }
  return { dist: Math.sqrt(best), level }
}

// Anywhere wet or right on the bank
export function nearWater(x: number, z: number, margin = 2.5) {
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + margin) return true
  return nearStream(x, z).dist < STREAM_HALF + margin
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k))
  return b * (1 - h) + a * h - k * h * (1 - h)
}

// Banks rise at a steady 1 in 3, gentle enough for the van to climb out
const BANK = 0.33
const REACH = 16

function natural(x: number, z: number) {
  let h = landscape(x, z)
  // Quick reject: the stream and pond only live in this box
  if (x < -26 - REACH - 12 || x > 36 + REACH || z < -27 - REACH || z > 8 + REACH) return h
  const ns = nearStream(x, z)
  if (ns.dist < REACH) {
    // A flat bed 0.5 m under the water, then a steady bank up to the land
    const bed = ns.level - 0.5 + Math.max(0, ns.dist - 1.2) * BANK
    h = smin(h, bed, 0.6)
  }
  const dp = Math.hypot(x - POND.x, z - POND.z)
  if (dp < POND.r + REACH) {
    const bowl = stream.pondLevel - 0.7 + Math.max(0, dp - POND.r * 0.7) * BANK
    h = smin(h, bowl, 0.8)
  }
  return h
}

// Road height: the landscape under it, smoothed, kept above the sea and
// limited to a 10% grade so the car never rolls back
const MAX_GRADE = 0.1
export const roadHeight: number[] = (() => {
  let h = road.map((p) => Math.max(natural(p.x, p.z), 1.2))
  for (let pass = 0; pass < 12; pass++) {
    h = h.map((_, i) => {
      let s = 0
      for (let k = -4; k <= 4; k++) s += h[(i + k + SAMPLES) % SAMPLES]
      return s / 9
    })
  }
  const seg = (i: number) => {
    const a = road[i]
    const b = road[(i + 1) % SAMPLES]
    return Math.hypot(b.x - a.x, b.z - a.z)
  }
  // Clamp the grade both ways round the loop until it settles
  for (let it = 0; it < 6; it++) {
    for (let i = 0; i < SAMPLES * 2; i++) {
      const a = i % SAMPLES
      const b = (i + 1) % SAMPLES
      const lim = seg(a) * MAX_GRADE
      if (h[b] > h[a] + lim) h[b] = h[a] + lim
      if (h[b] < h[a] - lim) h[b] = h[a] - lim
    }
    for (let i = SAMPLES * 2; i > 0; i--) {
      const a = i % SAMPLES
      const b = (i - 1) % SAMPLES
      const lim = seg(b) * MAX_GRADE
      if (h[b] > h[a] + lim) h[b] = h[a] + lim
      if (h[b] < h[a] - lim) h[b] = h[a] - lim
    }
  }
  return h
})()

function roadHeightAt(u: number) {
  const f = u * SAMPLES
  const i = Math.floor(f)
  const k = f - i
  return roadHeight[i % SAMPLES] * (1 - k) + roadHeight[(i + 1) % SAMPLES] * k
}

// Each place sits on a flat pad level with the road beside it
const pads = landmarks.map((l) => ({
  x: l.position[0],
  z: l.position[1],
  // The harbour's pad stays small so the ground falls away under its jetty
  r: l.id === 'harbor' ? 4 : l.zone + 3,
  h: roadHeightAt(l.u),
}))

function shaped(x: number, z: number) {
  let h = natural(x, z)
  // Pads first, then the road on top, so the road keeps its gentle grade
  // even where it passes a pad
  for (const p of pads) {
    const d = Math.hypot(x - p.x, z - p.z)
    const pw = 1 - smooth(p.r, p.r + (p.r < 6 ? 4 : 9), d)
    if (pw > 0) h = h * (1 - pw) + p.h * pw
  }
  const near = nearestOnRoad(x, z, 16)
  const half = ROAD_WIDTH / 2
  const w = 1 - smooth(half + 1.5, half + 11, near.dist)
  if (w > 0) h = h * (1 - w) + roadHeightAt(near.u) * w
  return h
}

// The grid: heights[ix * (GRID + 1) + iz], x-major with z varying fastest,
// which is also the layout the physics heightfield expects
export const heights = (() => {
  const a = new Float32Array((GRID + 1) * (GRID + 1))
  for (let ix = 0; ix <= GRID; ix++) {
    for (let iz = 0; iz <= GRID; iz++) {
      a[ix * (GRID + 1) + iz] = shaped(-HALF + ix * STEP, -HALF + iz * STEP)
    }
  }
  return a
})()

const at = (ix: number, iz: number) =>
  heights[Math.min(GRID, Math.max(0, ix)) * (GRID + 1) + Math.min(GRID, Math.max(0, iz))]

// Ground height anywhere, matching the drawn and physical terrain
export function heightAt(x: number, z: number) {
  const fx = (x + HALF) / STEP
  const fz = (z + HALF) / STEP
  const ix = Math.floor(fx)
  const iz = Math.floor(fz)
  const tx = fx - ix
  const tz = fz - iz
  // Same triangle split as the mesh (diagonal from (0,1) to (1,0))
  if (tx + tz <= 1) {
    const h00 = at(ix, iz)
    return h00 + (at(ix + 1, iz) - h00) * tx + (at(ix, iz + 1) - h00) * tz
  }
  const h11 = at(ix + 1, iz + 1)
  return h11 + (at(ix, iz + 1) - h11) * (1 - tx) + (at(ix + 1, iz) - h11) * (1 - tz)
}

// The footbridge: somewhere along the middle of the stream where both banks
// stand well above the water, so the arch clears it and the deck stays
// nearly flat. `yaw` is the way the deck runs (across the flow); `span` is
// its half-length.
export const bridge = (() => {
  const p = stream.pts
  const span = 10
  let best = { x: 0, z: 0, yaw: 0, span, clear: -Infinity }
  for (let i = Math.floor(p.length * 0.25); i < p.length * 0.75; i++) {
    const a = p[i - 1]
    const b = p[i + 1]
    const yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2
    const ends = [1, -1].map((k) => heightAt(p[i].x + Math.sin(yaw) * span * k, p[i].z + Math.cos(yaw) * span * k))
    const clear = Math.min(...ends) - p[i].level
    if (clear > best.clear) best = { x: p[i].x, z: p[i].z, yaw, span, clear }
  }
  return best
})()

// Steepness at a point (0 = flat), for colouring rock vs grass
export function slopeAt(x: number, z: number) {
  const e = STEP
  const dx = heightAt(x + e, z) - heightAt(x - e, z)
  const dz = heightAt(x, z + e) - heightAt(x, z - e)
  return Math.hypot(dx, dz) / (2 * e)
}

export { roadHeightAt }

// Somewhere on dry land, clear of the road and every place's pad
export function clearGround(x: number, z: number, roadGap = 9) {
  if (heightAt(x, z) < SEA_LEVEL + 1.4) return false
  if (nearWater(x, z)) return false
  if (landmarks.some((l) => Math.hypot(x - l.position[0], z - l.position[1]) < l.zone + 4)) return false
  // Keep a clearing in front of each place, where the camera frames it
  if (landmarks.some((l) => Math.hypot(x - l.parking.x, z - l.parking.z) < 26)) return false
  return nearestOnRoad(x, z, roadGap).dist > roadGap
}

// Where meadow grass grows, as a res × res grid over the world (row = z,
// column = x), 0..255: none on the road, under the places, on the beach or
// on rock faces, with soft edges and a little patchiness
export function grassMask(res: number) {
  const out = new Uint8Array(res * res)
  const cell = WORLD_SIZE / res
  const half = ROAD_WIDTH / 2
  for (let iz = 0; iz < res; iz++) {
    for (let ix = 0; ix < res; ix++) {
      const x = -HALF + (ix + 0.5) * cell
      const z = -HALF + (iz + 0.5) * cell
      const h = heightAt(x, z)
      let m = smooth(SEA_LEVEL + 1.1, SEA_LEVEL + 2.2, h)
      if (m > 0) m *= 1 - smooth(0.5, 0.8, slopeAt(x, z))
      if (m > 0 && nearWater(x, z, 0.6)) m = 0
      if (m > 0) m *= smooth(half + 0.2, half + 1.6, nearestOnRoad(x, z, half + 4).dist)
      for (const l of landmarks) {
        if (m <= 0) break
        m *= smooth(l.zone * 0.75, l.zone + 2, Math.hypot(x - l.position[0], z - l.position[1]))
      }
      // Fuller in some patches, thinner in others
      if (m > 0) m *= 0.55 + 0.45 * fbm(x * 0.06 + 11, z * 0.06 - 4)
      out[iz * res + ix] = Math.round(Math.min(1, m) * 255)
    }
  }
  return out
}
