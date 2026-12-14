import * as THREE from 'three'
import { FOG, HAZE, SUN_DIRECTION, TINT } from './paint'
import { SKY, SUN } from './palette'

// The island's day: a long golden hour, then dusk, a starry night and dawn,
// round again every few minutes. One clock (0..1) and a few keyframes; every
// frame the current look is blended from them and pushed into the lights,
// sky, fog and the shared colours the hand-written shaders read (TINT, HAZE,
// FOG.color, SUN_DIRECTION). Things that light up at night read `day.night`.

export const DAY_LENGTH = 480 // seconds for a full day

type Look = {
  top: string
  horizon: string
  fog: string
  glow: string // sun glow in the sky
  sunDir: [number, number, number] // where the sun disc sits in the sky
  lightDir: [number, number, number] // where the main light comes from (sun, then moon)
  light: string
  lightI: number
  hemiSky: string
  hemiGround: string
  hemiI: number
  ambient: number
  tint: string // brightness and colour for the hand-painted shaders
  cloud: string
  night: number // 0 day .. 1 full night
}

const MOON: [number, number, number] = [0.5, 0.52, 0.69]

const GOLDEN: Look = {
  top: SKY.top,
  horizon: SKY.horizon,
  fog: SKY.fog,
  glow: SKY.sun,
  sunDir: SUN,
  lightDir: SUN,
  light: '#fff2d6',
  lightI: 2.2,
  hemiSky: '#b8d8e8',
  hemiGround: '#8bb56a',
  hemiI: 0.85,
  ambient: 0.15,
  tint: '#ffffff',
  cloud: '#fff1e2',
  night: 0,
}

const DUSK: Look = {
  top: '#5a6aa8',
  horizon: '#f2a47e',
  fog: '#d8a48e',
  glow: '#ff9a5c',
  sunDir: [-0.66, 0.06, 0.75],
  lightDir: [-0.66, 0.16, 0.75],
  light: '#ffb07a',
  lightI: 1.2,
  hemiSky: '#9aa3cc',
  hemiGround: '#6f8752',
  hemiI: 0.62,
  ambient: 0.12,
  tint: '#e6c4ae',
  cloud: '#f7b598',
  night: 0.35,
}

const NIGHT: Look = {
  top: '#0c1533',
  horizon: '#2c3b66',
  fog: '#25335a',
  glow: '#000000',
  sunDir: [-0.6, -0.4, 0.7],
  lightDir: MOON,
  light: '#b4c4ff',
  lightI: 0.85,
  hemiSky: '#5b72b2',
  hemiGround: '#253634',
  hemiI: 0.62,
  ambient: 0.12,
  tint: '#7184b8',
  cloud: '#3a4775',
  night: 1,
}

const DAWN: Look = {
  top: '#7488c2',
  horizon: '#f5c3ae',
  fog: '#e2c8c0',
  glow: '#ffc39a',
  sunDir: [-0.5, 0.08, 0.86],
  lightDir: [-0.5, 0.2, 0.86],
  light: '#ffd0a8',
  lightI: 1.4,
  hemiSky: '#a8b4d6',
  hemiGround: '#7f9a62',
  hemiI: 0.66,
  ambient: 0.13,
  tint: '#ddd0d0',
  cloud: '#ffd6c4',
  night: 0.3,
}

// Where each look sits on the clock
const KEYS: [number, Look][] = [
  [0, GOLDEN],
  [0.42, GOLDEN],
  [0.5, DUSK],
  [0.58, NIGHT],
  [0.84, NIGHT],
  [0.92, DAWN],
  [1, GOLDEN],
]

// Middle of golden hour and middle of the night, for the ☀/☾ button
export const NOON = 0.2
export const MIDNIGHT = 0.71

const col = () => new THREE.Color()
// Current blended look, ready to read every frame
export const day = {
  t: 0.06,
  target: -1, // when skipping ahead, where to stop
  top: col(),
  horizon: col(),
  fog: col(),
  glow: col(),
  sunDir: new THREE.Vector3(),
  lightDir: new THREE.Vector3(),
  light: col(),
  lightI: 1,
  hemiSky: col(),
  hemiGround: col(),
  hemiI: 1,
  ambient: 0,
  cloud: col(),
  night: 0,
}

const ca = new THREE.Color()
const cb = new THREE.Color()
const va = new THREE.Vector3()
const vb = new THREE.Vector3()
function mixColor(out: THREE.Color, a: string, b: string, k: number) {
  out.copy(ca.set(a).lerp(cb.set(b), k))
}
function mixDir(out: THREE.Vector3, a: [number, number, number], b: [number, number, number], k: number) {
  out.copy(va.set(...a).normalize().lerp(vb.set(...b).normalize(), k)).normalize()
}

function blend(t: number) {
  let i = 0
  while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++
  const [t0, a] = KEYS[i]
  const [t1, b] = KEYS[i + 1]
  const raw = t1 > t0 ? (t - t0) / (t1 - t0) : 0
  const k = raw * raw * (3 - 2 * raw)
  mixColor(day.top, a.top, b.top, k)
  mixColor(day.horizon, a.horizon, b.horizon, k)
  mixColor(day.fog, a.fog, b.fog, k)
  mixColor(day.glow, a.glow, b.glow, k)
  mixColor(day.light, a.light, b.light, k)
  mixColor(day.hemiSky, a.hemiSky, b.hemiSky, k)
  mixColor(day.hemiGround, a.hemiGround, b.hemiGround, k)
  mixColor(day.cloud, a.cloud, b.cloud, k)
  mixColor(TINT, a.tint, b.tint, k)
  mixDir(day.sunDir, a.sunDir, b.sunDir, k)
  mixDir(day.lightDir, a.lightDir, b.lightDir, k)
  day.lightI = a.lightI + (b.lightI - a.lightI) * k
  day.hemiI = a.hemiI + (b.hemiI - a.hemiI) * k
  day.ambient = a.ambient + (b.ambient - a.ambient) * k
  day.night = a.night + (b.night - a.night) * k
  // Shared by the painted shaders
  FOG.color.copy(day.fog)
  HAZE.copy(day.horizon).lerp(day.fog, 0.5)
  SUN_DIRECTION.copy(day.lightDir)
}
blend(day.t)

// Things that glow brighter after dark: windows, lamps, lanterns, Tok
type Glow = { mat: THREE.MeshStandardMaterial; dayI: number; nightI: number }
const glows: Glow[] = []
export function glowAtNight(mat: THREE.Material, dayI: number, nightI: number) {
  if (glows.some((g) => g.mat === mat)) return
  glows.push({ mat: mat as THREE.MeshStandardMaterial, dayI, nightI })
}

// Advance the clock. `still` (reduced motion) holds the time unless skipping.
export function tickDay(dt: number, still: boolean) {
  if (day.target >= 0) {
    // Skip ahead quickly (about 4 s), always forwards
    const left = (day.target - day.t + 1) % 1
    const step = Math.max(0.05, left) * dt * (still ? 1.2 : 0.8)
    if (left <= step || left > 0.999) {
      day.t = day.target
      day.target = -1
    } else {
      day.t = (day.t + step) % 1
    }
  } else if (!still) {
    day.t = (day.t + dt / DAY_LENGTH) % 1
  }
  blend(day.t)
  for (const g of glows) g.mat.emissiveIntensity = g.dayI + (g.nightI - g.dayI) * day.night
}

export function isNight() {
  const t = day.target >= 0 ? day.target : day.t
  return t > 0.5 && t < 0.88
}

// The ☀/☾ button: jump to night, or on to morning
export function skipDay() {
  day.target = isNight() ? NOON : MIDNIGHT
}
