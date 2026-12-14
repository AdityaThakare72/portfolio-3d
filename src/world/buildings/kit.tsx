import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { glowAtNight } from '../daylight'

// Shared building kit for the storybook look: warm plaster, timber, tiled
// roofs, mossy stone and brass. Textures are painted on small canvases once
// and shared; materials are cached so every building reuses the same ones.

export type V3 = [number, number, number]

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function canvasTexture(size: [number, number], draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = size[0]
  c.height = size[1]
  draw(c.getContext('2d')!, size[0], size[1])
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Overlapping rows of rounded tiles
function tiles(base: string, dark: string, light: string) {
  return canvasTexture([128, 128], (g, w, h) => {
    const rand = seeded(base.length * 97 + base.charCodeAt(1))
    g.fillStyle = dark
    g.fillRect(0, 0, w, h)
    const rows = 6
    const rh = h / rows
    for (let r = 0; r < rows; r++) {
      const n = 5
      const tw = w / n
      for (let i = -1; i <= n; i++) {
        const x = i * tw + (r % 2 ? tw / 2 : 0)
        const l = rand()
        g.fillStyle = l > 0.7 ? light : base
        g.beginPath()
        g.roundRect(x + 1.5, r * rh + 1, tw - 3, rh * 1.15, [0, 0, 7, 7])
        g.fill()
        g.fillStyle = 'rgba(255,255,255,0.12)'
        g.fillRect(x + 4, r * rh + 3, tw - 10, 2)
      }
    }
    // A few moss spots
    for (let i = 0; i < 10; i++) {
      g.fillStyle = `rgba(110,140,70,${0.25 + rand() * 0.3})`
      g.beginPath()
      g.arc(rand() * w, rand() * h, 2 + rand() * 5, 0, Math.PI * 2)
      g.fill()
    }
  })
}

function stone(base: string) {
  return canvasTexture([128, 128], (g, w, h) => {
    const rand = seeded(7 + base.charCodeAt(2))
    g.fillStyle = '#6f6b5e'
    g.fillRect(0, 0, w, h)
    const rows = 5
    const rh = h / rows
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -14 : 0
      while (x < w) {
        const bw = 20 + rand() * 18
        const l = 0.85 + rand() * 0.25
        const c = new THREE.Color(base).multiplyScalar(l)
        g.fillStyle = `#${c.getHexString()}`
        g.beginPath()
        g.roundRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3, 5)
        g.fill()
        x += bw
      }
    }
    for (let i = 0; i < 18; i++) {
      g.fillStyle = `rgba(112,146,70,${0.2 + rand() * 0.35})`
      g.beginPath()
      g.arc(rand() * w, h - rand() * h * 0.5, 2 + rand() * 6, 0, Math.PI * 2)
      g.fill()
    }
  })
}

function planks(base: string) {
  return canvasTexture([128, 128], (g, w, h) => {
    const rand = seeded(13 + base.charCodeAt(3))
    const n = 6
    for (let i = 0; i < n; i++) {
      const c = new THREE.Color(base).multiplyScalar(0.88 + rand() * 0.22)
      g.fillStyle = `#${c.getHexString()}`
      g.fillRect((i * w) / n, 0, w / n, h)
      g.fillStyle = 'rgba(40,24,10,0.35)'
      g.fillRect((i * w) / n, 0, 1.5, h)
      for (let k = 0; k < 4; k++) {
        g.strokeStyle = 'rgba(60,36,16,0.15)'
        g.beginPath()
        const x = (i * w) / n + 3 + rand() * (w / n - 6)
        g.moveTo(x, 0)
        g.lineTo(x + (rand() - 0.5) * 4, h)
        g.stroke()
      }
    }
  })
}

function plaster(base: string) {
  return canvasTexture([128, 128], (g, w, h) => {
    const rand = seeded(29)
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(120,100,70,0.05)'
      g.beginPath()
      g.arc(rand() * w, rand() * h, 2 + rand() * 8, 0, Math.PI * 2)
      g.fill()
    }
  })
}

function thatch() {
  return canvasTexture([128, 128], (g, w, h) => {
    const rand = seeded(41)
    g.fillStyle = '#a98a52'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 900; i++) {
      const l = rand()
      g.strokeStyle = l > 0.6 ? '#d6b878' : l > 0.3 ? '#c4a466' : '#8f7444'
      g.lineWidth = 1.2
      const x = rand() * w
      const y = rand() * h
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (rand() - 0.5) * 3, y + 6 + rand() * 6)
      g.stroke()
    }
  })
}

const textures: Record<string, () => THREE.Texture> = {
  roofRed: () => tiles('#c4704f', '#7f3f2a', '#d88a64'),
  roofSlate: () => tiles('#66788a', '#3c4855', '#7f92a4'),
  roofGreen: () => tiles('#6f9a74', '#3f5e46', '#86b08a'),
  thatch,
  stone: () => stone('#b9b3a2'),
  stoneWarm: () => stone('#c9b08c'),
  timber: () => planks('#9a6b43'),
  timberDark: () => planks('#6e4a2e'),
  plaster: () => plaster('#f3e7cf'),
  plasterPink: () => plaster('#efcfc0'),
}
const texCache = new Map<string, THREE.Texture>()
function tex(name: string) {
  let t = texCache.get(name)
  if (!t) {
    t = textures[name]()
    texCache.set(name, t)
  }
  return t
}

export type Mat =
  | 'plaster'
  | 'plasterPink'
  | 'timber'
  | 'timberDark'
  | 'trim'
  | 'stone'
  | 'stoneWarm'
  | 'roofRed'
  | 'roofSlate'
  | 'roofGreen'
  | 'thatch'
  | 'brass'
  | 'iron'
  | 'glass'
  | 'glassWarm'
  | 'moss'
  | 'leaf'
  | 'leafLight'
  | 'flowerPink'
  | 'flowerYellow'
  | 'canvas'
  | 'sage'
  | 'cream'
  | 'rust'

const matCache = new Map<string, THREE.Material>()
// One cached material per name; textured ones get a texture repeat per metre
export function M(name: Mat): THREE.Material {
  const hit = matCache.get(name)
  if (hit) return hit
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o })
  let m: THREE.Material
  switch (name) {
    case 'trim':
      m = std({ color: '#f6f0e2' })
      break
    case 'brass':
      m = std({ color: '#c9a45a', roughness: 0.4, metalness: 0.15 })
      break
    case 'iron':
      m = std({ color: '#3d4247', roughness: 0.7 })
      break
    case 'glass':
      m = std({ color: '#cfe9e4', roughness: 0.15, transparent: true, opacity: 0.38, depthWrite: false })
      break
    case 'glassWarm':
      m = std({ color: '#ffe2a6', emissive: '#ffbf5e', emissiveIntensity: 0.55, roughness: 0.4 })
      // Windows and lanterns light up after dark
      glowAtNight(m, 0.55, 2.6)
      break
    case 'moss':
      m = std({ color: '#7f9a4f', roughness: 1 })
      break
    case 'leaf':
      m = std({ color: '#5f8f45', roughness: 1, flatShading: true })
      break
    case 'leafLight':
      m = std({ color: '#86b35a', roughness: 1, flatShading: true })
      break
    case 'flowerPink':
      m = std({ color: '#e98aa0', roughness: 1 })
      break
    case 'flowerYellow':
      m = std({ color: '#f2cf5b', roughness: 1 })
      break
    case 'canvas':
      m = std({ color: '#efe4c8', roughness: 1, side: THREE.DoubleSide })
      break
    case 'sage':
      m = std({ color: '#9cc3a4' })
      break
    case 'cream':
      m = std({ color: '#f1e7cf' })
      break
    case 'rust':
      m = std({ color: '#b8653a' })
      break
    default: {
      const map = tex(name).clone()
      map.needsUpdate = true
      // Roofs and walls tile about every 2 m, set per geometry by uv scale
      m = std({ map, color: '#ffffff' })
    }
  }
  matCache.set(name, m)
  return m
}

// Box geometry whose uvs are in metres / 2, so textures keep their size
// whatever the box's dimensions
const boxCache = new Map<string, THREE.BoxGeometry>()
function boxGeo(s: V3) {
  const key = s.join(',')
  let g = boxCache.get(key)
  if (g) return g
  g = new THREE.BoxGeometry(...s)
  const uv = g.getAttribute('uv') as THREE.BufferAttribute
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    // Face size along u and v
    const [fu, fv] = ax > 0.5 ? [s[2], s[1]] : ay > 0.5 ? [s[0], s[2]] : [s[0], s[1]]
    uv.setXY(i, (uv.getX(i) * fu) / 2, (uv.getY(i) * fv) / 2)
  }
  boxCache.set(key, g)
  return g
}

export function B({ p, s, m, r, shadow = true }: { p: V3; s: V3; m: Mat; r?: V3; shadow?: boolean }) {
  return <mesh position={p} rotation={r} geometry={boxGeo(s)} material={M(m)} castShadow={shadow} receiveShadow />
}

export function C({
  p,
  r: rot,
  rt,
  rb,
  h,
  m,
  seg = 12,
}: {
  p: V3
  r?: V3
  rt: number
  rb: number
  h: number
  m: Mat
  seg?: number
}) {
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg)
    // Wrap the texture round at its real size
    const uv = g.getAttribute('uv') as THREE.BufferAttribute
    const circ = Math.PI * (rt + rb)
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * circ) / 2, (uv.getY(i) * h) / 2)
    return g
  }, [rt, rb, h, seg])
  return <mesh position={p} rotation={rot} geometry={geo} material={M(m)} castShadow receiveShadow />
}

// A gable roof: a triangular prism with a little overhang, ridge along x
export function GableRoof({ p, w, d, h, m, r }: { p: V3; w: number; d: number; h: number; m: Mat; r?: V3 }) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-d / 2, 0)
    shape.lineTo(0, h)
    shape.lineTo(d / 2, 0)
    shape.lineTo(d / 2 - 0.12, -0.06)
    shape.lineTo(0, h - 0.18)
    shape.lineTo(-d / 2 + 0.12, -0.06)
    shape.closePath()
    const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false })
    g.translate(0, 0, -w / 2)
    g.rotateY(Math.PI / 2)
    // Extrude uvs are in shape units; halve them so tiles are ~2 per metre
    const uv = g.getAttribute('uv') as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.6)
    return g
  }, [w, d, h])
  return <mesh position={p} rotation={r} geometry={geo} material={M(m)} castShadow receiveShadow />
}

// Gable end wall (the triangle under a gable roof), facing ±x
export function Gable({ p, d, h, m, r }: { p: V3; d: number; h: number; m: Mat; r?: V3 }) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-d / 2, 0)
    shape.lineTo(0, h)
    shape.lineTo(d / 2, 0)
    shape.closePath()
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false })
    g.translate(0, 0, -0.1)
    const uv = g.getAttribute('uv') as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5)
    return g
  }, [d, h])
  return <mesh position={p} rotation={r} geometry={geo} material={M(m)} castShadow receiveShadow />
}

// A framed window on a wall facing +z: trim frame, glass (warm glow when
// lit), cross bars and a sill; optional flower box
export function Window({
  p,
  w = 0.9,
  h = 1.1,
  lit = false,
  flowers = false,
  r,
}: {
  p: V3
  w?: number
  h?: number
  lit?: boolean
  flowers?: boolean
  r?: V3
}) {
  return (
    <group position={p} rotation={r}>
      <B p={[0, 0, 0]} s={[w + 0.18, h + 0.18, 0.08]} m="trim" shadow={false} />
      <B p={[0, 0, 0.05]} s={[w, h, 0.04]} m={lit ? 'glassWarm' : 'glass'} shadow={false} />
      <B p={[0, 0, 0.08]} s={[0.06, h, 0.04]} m="trim" shadow={false} />
      <B p={[0, 0, 0.08]} s={[w, 0.06, 0.04]} m="trim" shadow={false} />
      <B p={[0, -h / 2 - 0.1, 0.08]} s={[w + 0.3, 0.08, 0.2]} m="trim" shadow={false} />
      {flowers && <FlowerBox p={[0, -h / 2 - 0.25, 0.2]} w={w + 0.2} />}
    </group>
  )
}

export function Door({ p, w = 1.1, h = 2.1, m = 'timberDark', r }: { p: V3; w?: number; h?: number; m?: Mat; r?: V3 }) {
  return (
    <group position={p} rotation={r}>
      <B p={[0, h / 2, 0]} s={[w + 0.2, h + 0.15, 0.08]} m="trim" shadow={false} />
      <B p={[0, h / 2, 0.05]} s={[w, h, 0.06]} m={m} shadow={false} />
      <mesh position={[w * 0.32, h * 0.48, 0.12]} material={M('brass')}>
        <sphereGeometry args={[0.06, 8, 6]} />
      </mesh>
    </group>
  )
}

const blossom = new THREE.IcosahedronGeometry(0.09, 0)
export function FlowerBox({ p, w }: { p: V3; w: number }) {
  const n = Math.max(3, Math.round(w / 0.18))
  return (
    <group position={p}>
      <B p={[0, 0, 0]} s={[w, 0.2, 0.25]} m="timber" shadow={false} />
      {Array.from({ length: n }, (_, i) => {
        const x = -w / 2 + 0.1 + (i / (n - 1)) * (w - 0.2)
        return (
          <mesh
            key={i}
            geometry={blossom}
            material={M(i % 3 === 0 ? 'flowerYellow' : i % 3 === 1 ? 'flowerPink' : 'leafLight')}
            position={[x, 0.16 + (i % 2) * 0.05, 0.02]}
            scale={i % 3 === 2 ? 1.4 : 1}
          />
        )
      })}
    </group>
  )
}

// A hanging lantern: brass cap, warm glass
export function Lantern({ p, s = 1 }: { p: V3; s?: number }) {
  return (
    <group position={p} scale={s}>
      <B p={[0, 0, 0]} s={[0.22, 0.3, 0.22]} m="glassWarm" shadow={false} />
      <mesh position={[0, 0.22, 0]} material={M('brass')}>
        <coneGeometry args={[0.2, 0.16, 4]} />
      </mesh>
      <B p={[0, -0.17, 0]} s={[0.26, 0.04, 0.26]} m="brass" shadow={false} />
    </group>
  )
}

// A potted shrub
const shrub = new THREE.IcosahedronGeometry(0.5, 0)
export function Plant({ p, s = 1, pot = true }: { p: V3; s?: number; pot?: boolean }) {
  return (
    <group position={p} scale={s}>
      {pot && <C p={[0, 0.2, 0]} rt={0.28} rb={0.2} h={0.4} m="rust" seg={8} />}
      <mesh geometry={shrub} material={M('leaf')} position={[0, pot ? 0.7 : 0.4, 0]} castShadow />
      <mesh geometry={shrub} material={M('leafLight')} position={[0.18, pot ? 0.95 : 0.65, 0.1]} scale={0.6} castShadow />
    </group>
  )
}

// Group helper that mirrors children across x (for symmetrical facades)
export function Mirror({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <group scale={[-1, 1, 1]}>{children}</group>
    </>
  )
}
