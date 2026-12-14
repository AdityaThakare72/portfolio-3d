import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from './game'
import { FOG, fogFactor, SUN_DIRECTION, TINT } from './paint'
import { GRID, WORLD_SIZE, grassMask, heights } from './terrain'
import { roverPose } from './store'
import { windTime } from './wind'

// The meadow: a dense field of grass tufts and wildflowers drawn only in a
// square around the camera. Each tuft has a fixed spot in the world and is
// wrapped into the square as the camera moves, so nothing crawls. The GPU
// lifts each tuft onto the hills from a height texture and thins it out
// from a mask (no grass on the road, the beach or under the places).
// Gusts roll across the field as broad bands that bend the blades and
// light up their tips, like wind over a summer meadow.

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

// Shared GPU data: heights (same grid as physics) and the grass mask
function useGroundTextures() {
  return useMemo(() => {
    const hTex = new THREE.DataTexture(heights, GRID + 1, GRID + 1, THREE.RedFormat, THREE.FloatType)
    hTex.minFilter = hTex.magFilter = THREE.NearestFilter
    hTex.needsUpdate = true
    const res = 256
    const mTex = new THREE.DataTexture(grassMask(res), res, res, THREE.RedFormat, THREE.UnsignedByteType)
    mTex.minFilter = mTex.magFilter = THREE.LinearFilter
    mTex.needsUpdate = true
    return { hTex, mTex }
  }, [])
}

// A tuft: three curved blades fanned around the root, 2 segments each.
// aH = height along the blade (0 root → 1 tip).
function tuftGeometry() {
  const pos: number[] = []
  const hAttr: number[] = []
  const index: number[] = []
  let v = 0
  const rand = seeded(17)
  for (let b = 0; b < 3; b++) {
    const yaw = (b / 3) * Math.PI * 2 + rand() * 0.8
    const lean = 0.12 + rand() * 0.2
    const height = 0.4 + rand() * 0.22
    const width = 0.085
    const ox = Math.cos(yaw + 1.3) * 0.07
    const oz = Math.sin(yaw + 1.3) * 0.07
    const cx = Math.cos(yaw)
    const cz = Math.sin(yaw)
    const segs = [0, 0.55, 1]
    segs.forEach((t, i) => {
      const w = width * (1 - t * 0.9)
      // Blades curve outward as they rise
      const out = lean * t * t
      const px = ox + cx * out
      const pz = oz + cz * out
      const y = height * t
      // Width runs across the blade, perpendicular to its lean
      pos.push(px - cz * w, y, pz + cx * w, px + cz * w, y, pz - cx * w)
      hAttr.push(t, t)
      if (i > 0) {
        const a = v - 2
        index.push(a, a + 1, v, a + 1, v + 1, v)
      }
      v += 2
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aH', new THREE.Float32BufferAttribute(hAttr, 1))
  g.setIndex(index)
  return g
}

// A wildflower: a thin stem and a small round head
function flowerGeometry() {
  const pos: number[] = []
  const hAttr: number[] = []
  const part: number[] = []
  const index: number[] = []
  const stemH = 0.55
  const w = 0.018
  pos.push(-w, 0, 0, w, 0, 0, -w, stemH, 0, w, stemH, 0)
  hAttr.push(0, 0, 1, 1)
  part.push(0, 0, 0, 0)
  index.push(0, 1, 2, 1, 3, 2)
  // Head: a flat-ish disc of 6 petals around a centre, tilted up to the sky
  const c = 4
  pos.push(0, stemH + 0.02, 0)
  hAttr.push(1)
  part.push(2)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    pos.push(Math.cos(a) * 0.09, stemH + Math.sin(a) * 0.03, Math.sin(a) * 0.09)
    hAttr.push(1)
    part.push(1)
    index.push(c, c + 1 + i, c + 1 + ((i + 1) % 6))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aH', new THREE.Float32BufferAttribute(hAttr, 1))
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1))
  g.setIndex(index)
  return g
}

// Per-instance: a spot inside the square (0..1, 0..1) and a random number
function scatter(count: number, seed: number) {
  const rand = seeded(seed)
  const spot = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    spot[i * 3] = rand()
    spot[i * 3 + 1] = rand()
    spot[i * 3 + 2] = rand()
  }
  return new THREE.InstancedBufferAttribute(spot, 3)
}

const vertex = /* glsl */ `
  precision highp float;
  attribute float aH;
  attribute vec3 aSpot;
  #ifdef FLOWER
    attribute float aPart;
    varying float vPart;
  #endif
  uniform sampler2D uHeight;
  uniform sampler2D uMask;
  uniform vec2 uCenter;
  uniform float uSize;
  uniform float uTime;
  uniform float uMotion;
  uniform float uScale;
  uniform float uFade;
  uniform float uHazeR;
  varying float vH;
  varying float vGust;
  varying float vRand;
  varying float vDist;
  varying vec2 vWorld;
  varying float vFar;

  const float HALF = ${(WORLD_SIZE / 2).toFixed(1)};
  const float STEP = ${(WORLD_SIZE / GRID).toFixed(6)};
  const int GRIDN = ${GRID};

  float hAt(int ix, int iz) {
    ix = clamp(ix, 0, GRIDN); iz = clamp(iz, 0, GRIDN);
    return texelFetch(uHeight, ivec2(iz, ix), 0).r;
  }
  // Same triangle split as heightAt() in terrain.ts
  float groundHeight(vec2 p) {
    vec2 f = (p + HALF) / STEP;
    vec2 i = floor(f);
    vec2 t = f - i;
    int ix = int(i.x), iz = int(i.y);
    if (t.x + t.y <= 1.0) {
      float h00 = hAt(ix, iz);
      return h00 + (hAt(ix + 1, iz) - h00) * t.x + (hAt(ix, iz + 1) - h00) * t.y;
    }
    float h11 = hAt(ix + 1, iz + 1);
    return h11 + (hAt(ix, iz + 1) - h11) * (1.0 - t.x) + (hAt(ix + 1, iz) - h11) * (1.0 - t.y);
  }

  void main() {
    // Wrap this tuft's fixed world spot into the square around the camera
    vec2 p = aSpot.xy * uSize;
    vec2 world = uCenter + mod(p - uCenter, uSize) - uSize * 0.5;
    float r = aSpot.z;
    vRand = r;

    // Thin out by the mask, and shrink toward this layer's edge so it never shows
    float mask = texture2D(uMask, (world + HALF) / (HALF * 2.0)).r;
    float dist = length(world - uCenter);
    float grow = smoothstep(r * 0.9, r * 0.9 + 0.1, mask) * (1.0 - smoothstep(uFade * 0.55, uFade, dist));
    vFar = smoothstep(uHazeR * 0.3, uHazeR * 0.85, dist);

    // Random turn and size per tuft
    float a = r * 61.0;
    float cs = cos(a), sn = sin(a);
    vec3 pos = position;
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    float size = (0.75 + fract(r * 13.7) * 0.6) * uScale * grow;
    // Taller in big soft patches across the meadow
    size *= 0.8 + 0.4 * (sin(world.x * 0.07) * cos(world.y * 0.06) * 0.5 + 0.5);
    pos *= size;

    // Wind: broad gusts rolling across the field, plus a light flutter
    vec2 windDir = normalize(vec2(0.8, 0.6));
    float along = dot(world, windDir);
    float gust = sin(along * 0.09 - uTime * 1.3) * 0.5 + 0.5;
    gust *= sin(dot(world, vec2(-0.6, 0.8)) * 0.05 + uTime * 0.21) * 0.35 + 0.65;
    gust = pow(gust, 2.0);
    float flutter = sin(uTime * 3.4 + r * 30.0 + along * 0.4) * 0.12;
    float bend = (0.18 + gust * 0.75 + flutter) * uMotion * aH * aH;
    pos.xz += windDir * bend * size;
    pos.y -= bend * bend * 0.35 * size;
    vGust = gust * uMotion;
    vH = aH;
    #ifdef FLOWER
      vPart = aPart;
    #endif

    vec3 wp = vec3(world.x, groundHeight(world) - 0.05, world.y) + pos;
    vWorld = world;
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const fragment = /* glsl */ `
  precision highp float;
  uniform vec3 uBase;
  uniform vec3 uTip;
  uniform vec3 uTipWarm;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  ${fogFactor}
  uniform float uSunUp;
  uniform vec3 uTint;
  #ifdef FLOWER
    varying float vPart;
  #endif
  varying float vH;
  varying float vGust;
  varying float vRand;
  varying float vDist;
  varying vec2 vWorld;
  varying float vFar;
  uniform vec3 uGround;

  void main() {
    // Large slow colour patches: some meadow warmer, some cooler
    float patchA = sin(vWorld.x * 0.045 + 1.0) * cos(vWorld.y * 0.05 - 2.0) * 0.5 + 0.5;
    float patchB = sin((vWorld.x - vWorld.y) * 0.03) * 0.5 + 0.5;
    vec3 tip = mix(uTip, uTipWarm, patchA * 0.8);
    vec3 col = mix(uBase, tip, smoothstep(0.0, 1.0, vH));
    col *= 0.9 + patchB * 0.15 + (vRand - 0.5) * 0.12;
    // A passing gust catches the light on the tips
    col += vec3(0.16, 0.15, 0.06) * vGust * vH * vH;
    col *= uSunUp;
    // Far blades melt into the ground colour, so the meadow has no edge
    col = mix(col, uGround, vFar * 0.85);
    #ifdef FLOWER
      if (vPart > 0.5) {
        float k = fract(vRand * 7.3);
        vec3 petal = k < 0.45 ? vec3(1.0, 0.98, 0.92) : k < 0.8 ? vec3(1.0, 0.86, 0.35) : vec3(0.98, 0.78, 0.86);
        col = vPart > 1.5 ? vec3(1.0, 0.8, 0.3) : petal;
      }
    #endif
    col *= uTint;
    col = mix(col, uFogColor, fogAmount(vDist, uFogDensity));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function meadowMaterial(
  hTex: THREE.Texture,
  mTex: THREE.Texture,
  center: { value: THREE.Vector2 },
  layer: Layer,
  hazeR: number,
  motion: number,
  flower: boolean,
) {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: flower ? { FLOWER: '' } : {},
    side: THREE.DoubleSide,
    uniforms: {
      uHeight: { value: hTex },
      uMask: { value: mTex },
      uCenter: center,
      uSize: { value: layer.size },
      uFade: { value: layer.fade },
      uHazeR: { value: hazeR },
      uTime: windTime,
      uMotion: { value: motion },
      uScale: { value: layer.scale },
      uBase: { value: new THREE.Color('#4f8a3c') },
      uTip: { value: new THREE.Color('#a9cf62') },
      uTipWarm: { value: new THREE.Color('#c7dd78') },
      uGround: { value: new THREE.Color('#86b85a') },
      // Overall brightness from how high the sun is
      uSunUp: { value: 0.92 + SUN_DIRECTION.y * 0.15 },
      uFogColor: { value: FOG.color },
      uFogDensity: { value: FOG.density },
      uTint: { value: TINT },
    },
  })
}

// Two layers share one centre: a dense one close to the camera and a
// sparse, wider one whose blades melt into the ground colour. Most of the
// detail lands where you look, for far fewer blades overall.
interface Layer {
  size: number // side of the wrapped square
  fade: number // distance from the centre where blades have shrunk away
  count: number
  scale: number
  seed: number
}

function grassMesh(layer: Layer, hazeR: number, motion: number, tex: { hTex: THREE.Texture; mTex: THREE.Texture }, center: { value: THREE.Vector2 }) {
  const ig = new THREE.InstancedBufferGeometry().copy(tuftGeometry() as THREE.InstancedBufferGeometry)
  ig.instanceCount = layer.count
  ig.setAttribute('aSpot', scatter(layer.count, layer.seed))
  const m = new THREE.Mesh(ig, meadowMaterial(tex.hTex, tex.mTex, center, layer, hazeR, motion, false))
  m.frustumCulled = false
  return m
}

export default function Meadow() {
  const high = useGame((s) => s.quality === 'high')
  const reduced = useGame((s) => s.reducedMotion)
  const tex = useGroundTextures()
  const camera = useThree((s) => s.camera)
  const center = useMemo(() => ({ value: new THREE.Vector2() }), [])
  const motion = reduced ? 0.35 : 1

  const { near, far, ahead } = useMemo(
    () =>
      high
        ? {
            near: { size: 34, fade: 17, count: 9000, scale: 1, seed: 11 },
            far: { size: 72, fade: 36, count: 9000, scale: 1.15, seed: 29 },
            ahead: 12,
          }
        : {
            near: { size: 26, fade: 13, count: 4000, scale: 1, seed: 11 },
            far: { size: 48, fade: 24, count: 3500, scale: 1.15, seed: 29 },
            ahead: 8,
          },
    [high],
  )
  const flowers = high ? 1100 : 380

  const layers = useMemo(
    () => [grassMesh(near, far.fade, motion, tex, center), grassMesh(far, far.fade, motion, tex, center)],
    [near, far, motion, tex, center],
  )

  const blooms = useMemo(() => {
    const ig = new THREE.InstancedBufferGeometry().copy(flowerGeometry() as THREE.InstancedBufferGeometry)
    ig.instanceCount = flowers
    // Flowers grow in clumps: keep only spots where a slow noise is high
    const rand = seeded(23)
    const spot = new Float32Array(flowers * 3)
    for (let i = 0; i < flowers; ) {
      const x = rand()
      const y = rand()
      const n = Math.sin(x * 37) * Math.cos(y * 29) + Math.sin((x + y) * 17) * 0.5
      if (n < 0.55 && rand() > 0.08) continue
      spot.set([x, y, rand()], i * 3)
      i++
    }
    ig.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 3))
    const m = new THREE.Mesh(ig, meadowMaterial(tex.hTex, tex.mTex, center, { ...far, scale: 1 }, far.fade, motion, true))
    m.frustumCulled = false
    return m
  }, [flowers, far, motion, tex, center])

  useFrame(() => {
    // Centre the meadow between the camera and the car, where you are looking
    const dx = roverPose.x - camera.position.x
    const dz = roverPose.z - camera.position.z
    const d = Math.hypot(dx, dz) || 1
    const k = Math.min(d * 0.8, ahead + d * 0.4) / d
    center.value.set(camera.position.x + dx * k, camera.position.z + dz * k)
  })

  return (
    <>
      {layers.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      <primitive object={blooms} />
    </>
  )
}
