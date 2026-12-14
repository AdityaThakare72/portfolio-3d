import { useMemo } from 'react'
import * as THREE from 'three'
import { landmarks } from './landmarks'
import { ROAD_WIDTH, SAMPLES, road } from './roadPath'
import { heightAt } from './terrain'

// The scenic road: a warm dirt country lane laid along the loop, its edges
// fading into the grass so it looks painted onto the hills, with a
// cobblestone patch where the van parks at each place.

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

// Packed earth with soft tyre tracks, pebbles and grass creeping in at the
// edges. The texture spans the full ribbon, fringe included (u 0..1).
function laneTexture() {
  const W = 256
  const H = 512
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const rand = seeded(5)
  // Green fringe → earth → green fringe (the fringe fades out by vertex alpha)
  const g = ctx.createLinearGradient(0, 0, W, 0)
  g.addColorStop(0, '#8fb35e')
  g.addColorStop(0.12, '#a7a46a')
  g.addColorStop(0.2, '#c4a676')
  g.addColorStop(0.5, '#caa97a')
  g.addColorStop(0.8, '#c4a676')
  g.addColorStop(0.88, '#a7a46a')
  g.addColorStop(1, '#8fb35e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // Damp, darker patches (drawn so they wrap top/bottom seamlessly)
  for (let i = 0; i < 26; i++) {
    const x = W * (0.25 + rand() * 0.5)
    const y = rand() * H
    const r = 10 + rand() * 26
    for (const dy of [-H, 0, H]) {
      const grad = ctx.createRadialGradient(x, y + dy, 0, x, y + dy, r)
      grad.addColorStop(0, 'rgba(150,112,74,0.35)')
      grad.addColorStop(1, 'rgba(150,112,74,0)')
      ctx.fillStyle = grad
      ctx.fillRect(x - r, y + dy - r, r * 2, r * 2)
    }
  }
  // Two tyre tracks: slightly darker, smoother bands
  for (const cx of [0.36, 0.64]) {
    const tg = ctx.createLinearGradient(W * (cx - 0.06), 0, W * (cx + 0.06), 0)
    tg.addColorStop(0, 'rgba(140,104,70,0)')
    tg.addColorStop(0.5, 'rgba(140,104,70,0.28)')
    tg.addColorStop(1, 'rgba(140,104,70,0)')
    ctx.fillStyle = tg
    ctx.fillRect(W * (cx - 0.06), 0, W * 0.12, H)
  }
  // A grassy ridge down the middle, between the tracks
  for (let i = 0; i < 260; i++) {
    const x = W * (0.5 + (rand() - 0.5) * 0.08)
    const y = rand() * H
    ctx.fillStyle = `rgba(${120 + rand() * 30},${150 + rand() * 30},80,${0.25 + rand() * 0.3})`
    ctx.fillRect(x, y, 1.5, 3 + rand() * 4)
  }
  // Pebbles
  for (let i = 0; i < 700; i++) {
    const x = W * (0.18 + rand() * 0.64)
    const y = rand() * H
    const s = 1 + rand() * 2.4
    const l = rand() > 0.5 ? 225 : 120
    ctx.fillStyle = `rgba(${l},${l - 20},${l - 45},${0.35 + rand() * 0.3})`
    ctx.beginPath()
    ctx.ellipse(x, y, s, s * 0.7, rand() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  // Grass tufts creeping in from both edges
  for (let i = 0; i < 900; i++) {
    const side = rand() > 0.5
    const d = Math.pow(rand(), 2) * 0.16
    const x = W * (side ? 0.12 + d : 0.88 - d)
    const y = rand() * H
    ctx.strokeStyle = `rgba(${110 + rand() * 40},${150 + rand() * 40},${70 + rand() * 20},0.7)`
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (rand() - 0.5) * 5, y - 4 - rand() * 6)
    ctx.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Rounded cobbles in warm greys, with moss in the joints
function cobbleTexture() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')!
  const rand = seeded(11)
  ctx.fillStyle = '#7f8a5a'
  ctx.fillRect(0, 0, S, S)
  const rows = 8
  const h = S / rows
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? h * 0.55 : 0
    for (let x = -h; x < S + h; x += h * 1.1) {
      const cx = x + off + (rand() - 0.5) * 4
      const cy = r * h + h / 2 + (rand() - 0.5) * 4
      const l = 150 + rand() * 50
      ctx.fillStyle = `rgb(${l},${l - 6},${l - 18})`
      ctx.beginPath()
      ctx.ellipse(cx, cy, h * 0.5, h * 0.42, rand() * 0.4, 0, Math.PI * 2)
      ctx.fill()
      // A highlight on top of each stone
      ctx.fillStyle = 'rgba(255,250,235,0.18)'
      ctx.beginPath()
      ctx.ellipse(cx - h * 0.1, cy - h * 0.12, h * 0.25, h * 0.15, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// How far the fringe reaches past the lane edge, as a fraction of half-width
const FRINGE = 1.3

function laneGeometry() {
  const positions: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const index: number[] = []
  const half = ROAD_WIDTH / 2
  // Extra steps across so the ribbon follows the camber of the ground; the
  // outer pair is the soft fringe that fades into the grass
  const across = [-FRINGE, -1, -0.5, 0, 0.5, 1, FRINGE]
  for (let i = 0; i <= SAMPLES; i++) {
    const p = road[i % SAMPLES]
    const prev = road[(i - 1 + SAMPLES) % SAMPLES]
    const next = road[(i + 1) % SAMPLES]
    let dx = next.x - prev.x
    let dz = next.z - prev.z
    const len = Math.hypot(dx, dz) || 1
    dx /= len
    dz /= len
    const nx = -dz
    const nz = dx
    for (const a of across) {
      const x = p.x + nx * half * a
      const z = p.z + nz * half * a
      positions.push(x, heightAt(x, z) + 0.06, z)
      uvs.push((a + FRINGE) / (2 * FRINGE), (i / SAMPLES) * 70)
      colors.push(1, 1, 1, Math.abs(a) > 1 ? 0 : 1)
    }
  }
  const cols = across.length
  for (let i = 0; i < SAMPLES; i++) {
    for (let k = 0; k < cols - 1; k++) {
      const a = i * cols + k
      const b = a + cols
      // Wound so the faces point up
      index.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// A square of cobbles, draped over the ground, fading out at its rim
function cobbleGeometry(cx: number, cz: number, yaw: number, size: number) {
  const n = 12
  const positions: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const index: number[] = []
  const cs = Math.cos(yaw)
  const sn = Math.sin(yaw)
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const lx = (i / n - 0.5) * size
      const lz = (j / n - 0.5) * size
      const x = cx + lx * cs + lz * sn
      const z = cz - lx * sn + lz * cs
      positions.push(x, heightAt(x, z) + 0.09, z)
      uvs.push((lx / size) * 5, (lz / size) * 5)
      const r = Math.hypot(lx, lz) / (size / 2)
      colors.push(1, 1, 1, Math.max(0, Math.min(1, (1 - r) / 0.3)))
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i
      const b = a + n + 1
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export default function Road() {
  const { lane, laneTex, cobbles, cobbleTex } = useMemo(
    () => ({
      lane: laneGeometry(),
      laneTex: laneTexture(),
      cobbles: landmarks.map((l) => cobbleGeometry(l.parking.x, l.parking.z, l.parking.yaw, 10)),
      cobbleTex: cobbleTexture(),
    }),
    [],
  )
  return (
    <>
      <mesh geometry={lane} receiveShadow renderOrder={1}>
        <meshStandardMaterial
          map={laneTex}
          vertexColors
          transparent
          depthWrite={false}
          roughness={0.95}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      {cobbles.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow renderOrder={2}>
          <meshStandardMaterial
            map={cobbleTex}
            vertexColors
            transparent
            depthWrite={false}
            roughness={0.9}
            polygonOffset
            polygonOffsetFactor={-4}
          />
        </mesh>
      ))}
    </>
  )
}
