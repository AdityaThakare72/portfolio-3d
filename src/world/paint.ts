import * as THREE from 'three'
import { SKY, SUN } from './palette'

// Shared pieces for the painted (anime-film-inspired) look: a canvas-painted
// leaf texture, three-tone shading that leans warm in the sun and cool in
// shadow, and fog that matches the scene. Everything is drawn in code.

export const SUN_DIRECTION = new THREE.Vector3(...SUN).normalize()

// Fog values must match <fogExp2> in Atmosphere.tsx. Exponential fog: clear
// close by, then a soft deepening haze (about 25% at 100 m, 70% at 200 m)
export const FOG = { color: new THREE.Color(SKY.fog), density: 0.0054 }
// Brightness and colour of the time of day for the hand-painted shaders, and
// the far haze colour; both changed in place by daylight.ts
export const TINT = new THREE.Color(1, 1, 1)
export const HAZE = new THREE.Color(SKY.horizon).lerp(new THREE.Color(SKY.fog), 0.5)

// The same curve as three.js FogExp2, for the custom shaders
export const fogFactor = /* glsl */ `
  float fogAmount(float dist, float density) {
    float k = dist * density;
    return 1.0 - exp(-k * k);
  }
`

// A cluster of soft leaf blobs on transparent ground, white so the shader
// can colour it. Edges are dabbed darker so cards read as painted clumps.
export function leafTexture() {
  const size = 128
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  let seed = 9
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  // Big soft shape first, then leafy dabs around its edge
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * size * 0.36
    const x = size / 2 + Math.cos(a) * r
    const y = size / 2 + Math.sin(a) * r
    const w = size * (0.07 + rand() * 0.08)
    const shade = 150 + Math.floor((1 - r / (size * 0.36)) * 105)
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`
    ctx.beginPath()
    ctx.ellipse(x, y, w, w * (0.55 + rand() * 0.3), rand() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

// Long drooping strands of little leaves for the willows, white on clear
// like the leaf clumps, lighter at the top where the sun catches them
export function strandTexture() {
  const size = 128
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  let seed = 23
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  for (let k = 0; k < 5; k++) {
    const x0 = size * (0.14 + k * 0.18 + (rand() - 0.5) * 0.08)
    const bend = (rand() - 0.5) * size * 0.12
    const len = size * (0.5 + rand() * 0.48)
    for (let y = 0; y < len; y += 3) {
      const t = y / len
      const x = x0 + Math.sin(t * Math.PI) * bend
      const w = size * (0.045 - t * 0.02) * (0.7 + rand() * 0.6)
      const shade = Math.floor(235 - t * 80 - rand() * 40)
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`
      ctx.beginPath()
      ctx.ellipse(x + (rand() - 0.5) * 3, y, w, w * 1.7, (rand() - 0.5) * 0.8, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

// GLSL: three-band painted light. `n` = soft normal, `v` = direction to
// the camera, all in world space. Returns a colour to multiply the base by.
export const paintedLight = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uLight;
  uniform vec3 uMid;
  uniform vec3 uShadow;
  uniform vec3 uRim;
  vec3 paint(vec3 n, vec3 v, float detail) {
    float wrap = dot(n, uSunDir) * 0.5 + 0.5;
    wrap = clamp(wrap + (detail - 0.75) * 0.5, 0.0, 1.0);
    vec3 col = mix(uShadow, uMid, smoothstep(0.32, 0.46, wrap));
    col = mix(col, uLight, smoothstep(0.62, 0.74, wrap));
    // Warm glow where the low sun shines through the leaves toward the camera
    float back = max(dot(-v, uSunDir), 0.0);
    float edge = pow(1.0 - max(dot(v, n), 0.0), 2.5);
    col += uRim * edge * (0.12 + back * 0.55);
    return col;
  }
`

export const fogGlsl = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uTint;
  ${fogFactor}
  vec3 applyFog(vec3 col, float dist) {
    return mix(col * uTint, uFogColor, fogAmount(dist, uFogDensity));
  }
`

export function paintUniforms(tones: { light: string; mid: string; shadow: string; rim?: string }) {
  return {
    uSunDir: { value: SUN_DIRECTION },
    uLight: { value: new THREE.Color(tones.light) },
    uMid: { value: new THREE.Color(tones.mid) },
    uShadow: { value: new THREE.Color(tones.shadow) },
    uRim: { value: new THREE.Color(tones.rim ?? '#ffd58a') },
    uFogColor: { value: FOG.color },
    uFogDensity: { value: FOG.density },
    uTint: { value: TINT },
  }
}
