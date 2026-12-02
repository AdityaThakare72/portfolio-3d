import { HeightfieldCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import * as THREE from 'three'
import { SKY } from './palette'
import { SUN_DIRECTION } from './paint'
import { GRID, SEA_LEVEL, WORLD_SIZE, heights, slopeAt } from './terrain'

// The drawn hills and their physics twin, both from the same height grid.
// Colours come from height and steepness: wet sand → sand → meadow → deep
// green → rock on steep faces.

const SAND_WET = new THREE.Color('#d9c08f')
const SAND = new THREE.Color('#ecd6a6')
const MEADOW = new THREE.Color('#8fbd5e')
const MEADOW_LIGHT = new THREE.Color('#a8c96e')
const DEEP = new THREE.Color('#6d9e4e')
const ROCK = new THREE.Color('#b3a896')
const SEABED = new THREE.Color('#8fb7a8')

function groundColor(x: number, z: number, h: number, out: THREE.Color) {
  if (h < SEA_LEVEL - 0.3) return out.copy(SEABED).lerp(SAND_WET, Math.max(0, 1 + h / 6))
  if (h < SEA_LEVEL + 0.6) return out.copy(SAND_WET).lerp(SAND, (h - SEA_LEVEL + 0.3) / 0.9)
  if (h < SEA_LEVEL + 1.8) return out.copy(SAND).lerp(MEADOW, (h - SEA_LEVEL - 0.6) / 1.2)
  // Meadow tones drift with height and a little noise, so hills read as soft patches
  const n = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.5 + 0.5
  out.copy(MEADOW).lerp(MEADOW_LIGHT, n * 0.6).lerp(DEEP, Math.min(1, Math.max(0, (h - 9) / 14)))
  const s = slopeAt(x, z)
  if (s > 0.45) out.lerp(ROCK, Math.min(1, (s - 0.45) / 0.4))
  return out
}

export default function Terrain() {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID, GRID)
    g.rotateX(-Math.PI / 2)
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for (let iz = 0; iz <= GRID; iz++) {
      for (let ix = 0; ix <= GRID; ix++) {
        const v = iz * (GRID + 1) + ix
        const h = heights[ix * (GRID + 1) + iz]
        pos.setY(v, h)
        groundColor(pos.getX(v), pos.getZ(v), h, c)
        colors.set([c.r, c.g, c.b], v * 3)
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [])

  // The physics heightfield takes the same numbers, in the same layout
  const field = useMemo(() => Array.from(heights), [])

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <HeightfieldCollider args={[GRID, GRID, field, { x: WORLD_SIZE, y: 1, z: WORLD_SIZE }]} />
      </RigidBody>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
    </>
  )
}

// Distant mountains: three ridgelines circling the island, each further
// one paler and bluer (atmospheric perspective), their feet dissolving into
// the haze on the horizon, the sunny side warm and the far peaks capped with
// snow. Painted with a small shader, no physics.

interface Ridge {
  radius: number
  depth: number
  low: number
  high: number
  seed: number
  color: string
  lit: string
  shade: string
  snow: number
  haze: number
}

const RIDGES: Ridge[] = [
  { radius: 240, depth: 45, low: 8, high: 36, seed: 3, color: '#7896a0', lit: '#c4b296', shade: '#58758a', snow: 0, haze: 0.12 },
  { radius: 320, depth: 70, low: 18, high: 62, seed: 7, color: '#8ea4bd', lit: '#dcc2ad', shade: '#7489aa', snow: 0, haze: 0.28 },
  { radius: 420, depth: 90, low: 30, high: 105, seed: 11, color: '#a3b1cb', lit: '#ead2c0', shade: '#8996b8', snow: 1, haze: 0.38 },
]

// A smooth, looping height profile around the ring from a few harmonics
function ridgeProfile(r: Ridge) {
  const waves = [3, 5, 8, 13, 21, 34].map((k, i) => ({
    k,
    amp: 1 / (i + 1.2),
    phase: Math.sin(r.seed * 12.9898 + k * 78.233) * 43758.5453,
  }))
  const total = waves.reduce((s, w) => s + w.amp, 0)
  return (a: number) => {
    let h = 0
    for (const w of waves) h += w.amp * Math.pow(Math.sin(w.k * a + w.phase) * 0.5 + 0.5, 1.6)
    return r.low + (r.high - r.low) * Math.min(1, (h / total) * 1.7)
  }
}

function ridgeGeometry(r: Ridge) {
  const segs = 360
  const rows = 7
  const profile = ridgeProfile(r)
  const pos: number[] = []
  const rel: number[] = []
  const index: number[] = []
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2
    const top = profile(a)
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      // The face rises away from the island, with a little crumple for facets
      const crumple = Math.sin(a * 97 + j * 2.1 + r.seed) * 0.5 + Math.sin(a * 41 - j * 1.3) * 0.5
      const y = -8 + (top + 8) * Math.pow(t, 0.85) + (j > 0 && j < rows ? crumple * 3 : 0)
      const rad = r.radius + r.depth * t + crumple * 4
      pos.push(Math.cos(a) * rad, y, Math.sin(a) * rad)
      rel.push(Math.max(0, y) / r.high)
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j
      const b = (i + 1) * (rows + 1) + j
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aRel', new THREE.Float32BufferAttribute(rel, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const mountainVertex = /* glsl */ `
  attribute float aRel;
  varying float vRel;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying float vBrush;
  varying float vSnowLine;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vRel = aRel;
    vNormal = normalize(normal);
    vWorld = position;
    // Noise per vertex (cheap): brush variation and a ragged snow line
    vBrush = vnoise(position.xz * 0.04 + position.y * 0.05) - 0.5;
    vSnowLine = 0.8 + (vnoise(position.xz * 0.06) - 0.5) * 0.12;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const mountainFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uLit;
  uniform vec3 uShade;
  uniform vec3 uHaze;
  uniform vec3 uSunDir;
  uniform float uSnow;
  uniform float uHazeAmount;
  varying float vRel;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying float vBrush;
  varying float vSnowLine;
  void main() {
    vec3 n = normalize(vNormal);
    float light = dot(n, uSunDir) * 0.5 + 0.5;
    // Soft painted bands: cool shade, the layer's own colour, warm sunlit slopes
    float l = clamp(light + vBrush * 0.18, 0.0, 1.0);
    vec3 col = mix(uShade, uColor, smoothstep(0.3, 0.5, l));
    col = mix(col, uLit, smoothstep(0.62, 0.85, l) * 0.75);
    // Snow on the tallest peaks, ragged at the edge
    if (uSnow > 0.0) {
      float line = vSnowLine - max(n.y, 0.0) * 0.05;
      float s = smoothstep(line, line + 0.04, vRel) * uSnow;
      vec3 snow = mix(vec3(0.78, 0.83, 0.94), vec3(1.0, 0.97, 0.93), smoothstep(0.35, 0.7, l));
      col = mix(col, snow, s);
    }
    // Distance haze, strongest at the foot so the range rises out of the mist
    float foot = 1.0 - smoothstep(0.0, 0.55, vRel);
    col = mix(col, uHaze, clamp(uHazeAmount + foot * 0.75, 0.0, 0.95));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function Mountains() {
  const layers = useMemo(
    () =>
      RIDGES.map((r) => ({
        geometry: ridgeGeometry(r),
        material: new THREE.ShaderMaterial({
          vertexShader: mountainVertex,
          fragmentShader: mountainFragment,
          uniforms: {
            uColor: { value: new THREE.Color(r.color) },
            uLit: { value: new THREE.Color(r.lit) },
            uShade: { value: new THREE.Color(r.shade) },
            uHaze: { value: new THREE.Color(SKY.horizon).lerp(new THREE.Color(SKY.fog), 0.5) },
            uSunDir: { value: SUN_DIRECTION },
            uSnow: { value: r.snow },
            uHazeAmount: { value: r.haze },
          },
        }),
      })),
    [],
  )
  return (
    <>
      {layers.map((l, i) => (
        // Drawn far to near so nearer ridges cover the ones behind
        <mesh key={i} geometry={l.geometry} material={l.material} renderOrder={-10 + i} />
      ))}
    </>
  )
}
