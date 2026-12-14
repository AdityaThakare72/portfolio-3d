import { RoundedBox } from '@react-three/drei'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { day, glowAtNight } from './daylight'
import { useGame } from './game'
import { heightAt } from './terrain'
import { fences, lamps, mailbox, milestones, signposts, walls, type Run } from './propsLayout'

// Roadside props along the lane: split-rail fences, dry-stone walls, brass
// lamps, milestones, signposts and Home's mailbox. Positions come from
// propsLayout.ts; each repeated part is one instanced mesh.

const WOOD = '#9a6e45'
const WOOD_DARK = '#7a5434'
const BRASS = '#c9a45a'
const STONE = '#a7a395'
const MOSS = '#7f9a4f'

type M = THREE.Matrix4
const tmp = new THREE.Object3D()
function mat(p: [number, number, number], r: [number, number, number], s: [number, number, number], order: THREE.EulerOrder = 'YXZ') {
  tmp.position.set(...p)
  tmp.rotation.set(r[0], r[1], r[2], order)
  tmp.scale.set(...s)
  tmp.updateMatrix()
  return tmp.matrix.clone()
}

// Yaw and pitch from post a to post b (local +z along the segment)
function span(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const flat = Math.hypot(dx, dz)
  return { yaw: Math.atan2(dx, dz), pitch: -Math.atan2(b.y - a.y, flat), len: Math.hypot(flat, b.y - a.y) }
}

function Instanced({
  geometry,
  material,
  matrices,
  colors,
  shadows = false,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: M[]
  colors?: THREE.Color[]
  shadows?: boolean
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    matrices.forEach((x, i) => m.setMatrixAt(i, x))
    colors?.forEach((c, i) => m.setColorAt(i, c))
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [matrices, colors])
  if (!matrices.length) return null
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow={shadows} receiveShadow />
}

// ---------------------------------------------------------------------------
// Fences and walls
// ---------------------------------------------------------------------------

function fenceParts(runs: Run[]) {
  const posts: M[] = []
  const rails: M[] = []
  for (const run of runs) {
    run.forEach((p, i) => {
      posts.push(mat([p.x, p.y + 0.5, p.z], [p.tilt, 0, p.tilt * 0.6], [1, 1, 1]))
      const q = run[i + 1]
      if (!q) return
      const { yaw, pitch, len } = span(p, q)
      for (const h of [0.45, 0.88]) {
        const sag = h === 0.45 ? 0.02 : -0.02
        rails.push(mat([(p.x + q.x) / 2, (p.y + q.y) / 2 + h + sag, (p.z + q.z) / 2], [pitch, yaw, 0], [1, 1, len + 0.25]))
      }
    })
  }
  return { posts, rails }
}

function wallParts(runs: Run[]) {
  const stones: M[] = []
  const colors: THREE.Color[] = []
  const moss: M[] = []
  const base = new THREE.Color(STONE)
  let n = 0
  const shade = () => {
    n++
    const t = Math.sin(n * 91.7) * 0.5 + 0.5
    return base.clone().offsetHSL(0, -0.02 + t * 0.04, -0.07 + t * 0.12)
  }
  for (const run of runs) {
    run.forEach((p, i) => {
      const q = run[i + 1] ?? p
      const { yaw } = span(p, q.x === p.x ? run[i - 1] ?? p : q)
      const s = 0.85 + (Math.sin(i * 12.9 + p.x) * 0.5 + 0.5) * 0.3
      stones.push(mat([p.x, p.y + 0.18, p.z], [0.1, yaw + 0.4, 0.05], [s * 0.95, 0.5, s * 0.7]))
      colors.push(shade())
      if (q === p) return
      const mx = (p.x + q.x) / 2
      const my = (p.y + q.y) / 2
      const mz = (p.z + q.z) / 2
      stones.push(mat([mx, my + 0.5, mz], [-0.05, yaw - 0.3, 0.08], [s * 0.85, 0.42, s * 0.62]))
      colors.push(shade())
      if (i % 2 === 0) moss.push(mat([mx, my + 0.72, mz], [0, yaw, 0], [0.75, 0.16, 0.5]))
    })
  }
  return { stones, colors, moss }
}

// ---------------------------------------------------------------------------
// Text on stone and wood
// ---------------------------------------------------------------------------

function milestoneTexture(to: string, metres: number) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 320
  const g = c.getContext('2d')!
  g.fillStyle = '#b3ae9f'
  g.fillRect(0, 0, 256, 320)
  // Weathered speckle
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(${i % 2 ? '255,255,240' : '60,58,50'},${0.05 + (i % 7) * 0.012})`
    g.fillRect((i * 73) % 256, (i * 151) % 320, 2 + (i % 3), 2 + (i % 2))
  }
  // Moss creeping up from the bottom
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(110,140,70,${0.25 + (i % 5) * 0.08})`
    const x = (i * 97) % 256
    g.beginPath()
    g.arc(x, 320 - ((i * 37) % 60), 6 + (i % 4) * 3, 0, Math.PI * 2)
    g.fill()
  }
  // Carved letters: dark cut with a pale lower lip
  const carve = (text: string, y: number, size: number) => {
    g.font = `bold ${size}px Georgia, serif`
    g.textAlign = 'center'
    g.fillStyle = 'rgba(255,250,235,0.55)'
    g.fillText(text, 129, y + 2)
    g.fillStyle = '#4c4a42'
    g.fillText(text, 128, y)
  }
  const words = to.split(' ')
  const lines: string[] = []
  for (const w of words) {
    const last = lines[lines.length - 1]
    if (last && (last + ' ' + w).length <= 11) lines[lines.length - 1] = last + ' ' + w
    else lines.push(w)
  }
  lines.forEach((l, k) => carve(l, 70 + k * 40, 34))
  carve(`${metres} m`, 70 + lines.length * 40 + 50, 54)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const boardCache = new Map<string, THREE.CanvasTexture>()
// An arrow-shaped board with the place's name, pointing right or left
function boardTexture(text: string, right: boolean) {
  const key = `${text}|${right}`
  const hit = boardCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 112
  const g = c.getContext('2d')!
  if (!right) {
    g.translate(512, 0)
    g.scale(-1, 1)
  }
  g.beginPath()
  g.moveTo(8, 14)
  g.lineTo(440, 14)
  g.lineTo(504, 56)
  g.lineTo(440, 98)
  g.lineTo(8, 98)
  g.closePath()
  g.fillStyle = '#b98a58'
  g.fill()
  g.lineWidth = 6
  g.strokeStyle = '#6e4a2b'
  g.stroke()
  // Wood grain
  g.save()
  g.clip()
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = `rgba(90,58,30,${0.12 + (i % 3) * 0.05})`
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(0, 22 + i * 6)
    g.bezierCurveTo(160, 18 + i * 6 + (i % 2) * 4, 330, 26 + i * 6, 512, 20 + i * 6)
    g.stroke()
  }
  g.restore()
  if (!right) g.setTransform(1, 0, 0, 1, 0, 0)
  g.font = 'bold 40px Georgia, serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#3d2814'
  const cx = right ? 230 : 282
  let size = 40
  while (g.measureText(text).width > 390 && size > 22) {
    size -= 2
    g.font = `bold ${size}px Georgia, serif`
  }
  g.fillText(text, cx, 58)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  boardCache.set(key, t)
  return t
}

function Board({ text, right, y }: { text: string; right: boolean; y: number }) {
  // Front reads from the lane; the back is the same board seen from behind,
  // so its arrow is drawn the other way round
  const front = useMemo(() => boardTexture(text, right), [text, right])
  const back = useMemo(() => boardTexture(text, !right), [text, right])
  const x = right ? 0.62 : -0.62
  return (
    <group position={[x, y, 0]}>
      <mesh position={[0, 0, 0.07]}>
        <planeGeometry args={[1.6, 0.35]} />
        <meshStandardMaterial map={front} transparent alphaTest={0.5} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0, 0.03]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.6, 0.35]} />
        <meshStandardMaterial map={back} transparent alphaTest={0.5} roughness={0.9} />
      </mesh>
    </group>
  )
}

function Signpost({ s }: { s: (typeof signposts)[number] }) {
  return (
    // Turned a little off the lane so drivers see the boards coming, not edge-on
    <group position={[s.x, s.y, s.z]} rotation={[0, s.yaw + 0.55, 0]} scale={1.2}>
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 2.5, 7]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <coneGeometry args={[0.13, 0.18, 7]} />
        <meshStandardMaterial color={BRASS} roughness={0.4} metalness={0.15} />
      </mesh>
      <Board text={s.onwards} right={s.onwardsRight} y={2.05} />
      <Board text={s.back} right={!s.onwardsRight} y={1.6} />
    </group>
  )
}

function Milestone({ m }: { m: (typeof milestones)[number] }) {
  const tex = useMemo(() => milestoneTexture(m.to, m.metres), [m.to, m.metres])
  return (
    <group position={[m.x, m.y, m.z]} rotation={[0, m.yaw, 0]} scale={1.4}>
      <RoundedBox args={[0.62, 0.95, 0.3]} radius={0.12} smoothness={2} position={[0, 0.4, 0]} castShadow>
        <meshStandardMaterial color="#aaa594" roughness={0.95} />
      </RoundedBox>
      <mesh position={[0, 0.42, 0.152]}>
        <planeGeometry args={[0.5, 0.62]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      <mesh position={[0.1, 0.87, -0.02]} scale={[0.34, 0.08, 0.2]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={MOSS} roughness={1} />
      </mesh>
    </group>
  )
}

function Mailbox({ vine }: { vine: boolean }) {
  const leaves = useMemo(() => {
    const out: [number, number, number][] = []
    for (let i = 0; i < 16; i++) {
      const a = i * 1.9
      out.push([Math.cos(a) * 0.08, 0.1 + i * 0.065, Math.sin(a) * 0.08])
    }
    return out
  }, [])
  return (
    <group position={[mailbox.x, mailbox.y, mailbox.z]} rotation={[0, mailbox.yaw, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[0.1, 1.1, 0.1]} />
        <meshStandardMaterial color={WOOD} roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.18, 0.05]} castShadow>
        <boxGeometry args={[0.34, 0.24, 0.55]} />
        <meshStandardMaterial color="#8fb0ab" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.3, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.17, 0.17, 0.55, 12, 1, false, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#8fb0ab" roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      {/* Little red flag, up: there is post */}
      <mesh position={[0.19, 1.38, -0.05]}>
        <boxGeometry args={[0.02, 0.3, 0.04]} />
        <meshStandardMaterial color="#c4473a" />
      </mesh>
      <mesh position={[0.19, 1.48, 0.03]}>
        <boxGeometry args={[0.02, 0.12, 0.14]} />
        <meshStandardMaterial color="#c4473a" />
      </mesh>
      {vine &&
        leaves.map((p, i) => (
          <mesh key={i} position={p} scale={[0.07, 0.05, 0.07]}>
            <sphereGeometry args={[1, 6, 4]} />
            <meshStandardMaterial color={i % 3 ? '#5f8f45' : '#79a653'} roughness={1} />
          </mesh>
        ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Lamps
// ---------------------------------------------------------------------------

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,226,160,0.9)')
  grad.addColorStop(0.35, 'rgba(255,205,120,0.35)')
  grad.addColorStop(1, 'rgba(255,190,100,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

function lampParts() {
  const base: M[] = []
  const post: M[] = []
  const arm: M[] = []
  const glass: M[] = []
  const cap: M[] = []
  const glow: number[] = []
  for (const l of lamps) {
    const s = Math.sin(l.yaw)
    const c = Math.cos(l.yaw)
    // Local +z points over the lane
    const at = (z: number, y: number): [number, number, number] => [l.x + s * z, l.y + y, l.z + c * z]
    base.push(mat(at(0, 0.2), [0, l.yaw, 0], [1, 1, 1]))
    post.push(mat(at(0, 1.75), [0, 0, 0], [1, 1, 1]))
    arm.push(mat(at(0.45, 3.2), [0, l.yaw, 0], [1, 1, 1]))
    glass.push(mat(at(0.85, 2.9), [0, l.yaw, 0], [1, 1, 1]))
    cap.push(mat(at(0.85, 3.12), [0, l.yaw, 0], [1, 1, 1]))
    glow.push(...at(0.85, 2.9))
  }
  return { base, post, arm, glass, cap, glow: new Float32Array(glow) }
}

// Warm pools of light on the ground under each lamp, shown after dusk. Each
// is a small grid draped over the terrain, all merged into one mesh.
function poolGeometry() {
  const N = 4
  const R = 3.4
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (const l of lamps) {
    const cx = l.x + Math.sin(l.yaw) * 1.2
    const cz = l.z + Math.cos(l.yaw) * 1.2
    const start = pos.length / 3
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        const x = cx + (i / N - 0.5) * 2 * R
        const z = cz + (j / N - 0.5) * 2 * R
        pos.push(x, heightAt(x, z) + 0.07, z)
        uv.push(i / N, j / N)
      }
    }
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = start + j * (N + 1) + i
        index.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

// ---------------------------------------------------------------------------

export default function Props() {
  const high = useGame((s) => s.quality === 'high')
  const parts = useMemo(() => {
    const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.9 })
    const woodDark = new THREE.MeshStandardMaterial({ color: WOOD_DARK, roughness: 0.9 })
    const brass = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.4, metalness: 0.15 })
    const stone = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true })
    const moss = new THREE.MeshStandardMaterial({ color: MOSS, roughness: 1 })
    const lampGlass = new THREE.MeshStandardMaterial({ color: '#ffe3a3', emissive: '#ffc766', emissiveIntensity: 1.2 })
    glowAtNight(lampGlass, 1.2, 3.2)
    const glowMap = glowTexture()
    return {
      fence: fenceParts(fences),
      wall: wallParts(walls),
      lamp: lampParts(),
      geo: {
        post: new THREE.CylinderGeometry(0.08, 0.1, 1.1, 6),
        rail: new THREE.BoxGeometry(0.07, 0.1, 1),
        stone: new THREE.DodecahedronGeometry(0.55, 0),
        moss: new THREE.SphereGeometry(0.5, 8, 5),
        lampBase: new THREE.BoxGeometry(0.42, 0.4, 0.42),
        lampPost: new THREE.CylinderGeometry(0.05, 0.07, 2.9, 8),
        lampArm: new THREE.BoxGeometry(0.05, 0.05, 0.95),
        lampGlass: new THREE.BoxGeometry(0.24, 0.32, 0.24),
        lampCap: new THREE.ConeGeometry(0.22, 0.16, 4),
      },
      mats: { wood, woodDark, brass, stone, moss, lampGlass },
      glowMat: new THREE.PointsMaterial({
        map: glowMap,
        size: 1.3,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      pool: poolGeometry(),
      poolMat: new THREE.MeshBasicMaterial({
        map: glowMap,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    }
  }, [])
  const glowPoints = useRef<THREE.Points>(null)
  const pool = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const n = day.night
    // Halos swell after dark; on Low they only appear at night
    parts.glowMat.opacity = 0.7 * (1 - n) + 0.95 * n
    parts.glowMat.size = 1.3 + n * 1.5
    if (glowPoints.current) glowPoints.current.visible = high || n > 0.15
    parts.poolMat.opacity = Math.max(0, n - 0.2) * 0.75
    if (pool.current) pool.current.visible = n > 0.2
  })
  const { fence, wall, lamp, geo, mats } = parts

  // Fence sections and wall segments you bump into, lamp and mailbox posts
  const colliders = useMemo(() => {
    const out: { kind: 'box' | 'cyl'; args: number[]; p: [number, number, number]; r?: [number, number, number, 'YXZ'] }[] = []
    for (const run of fences) {
      for (let i = 0; i + 1 < run.length; i++) {
        const a = run[i]
        const b = run[i + 1]
        const { yaw, pitch, len } = span(a, b)
        out.push({ kind: 'box', args: [0.08, 0.5, len / 2], p: [(a.x + b.x) / 2, (a.y + b.y) / 2 + 0.55, (a.z + b.z) / 2], r: [pitch, yaw, 0, 'YXZ'] })
      }
    }
    for (const run of walls) {
      for (let i = 0; i + 1 < run.length; i++) {
        const a = run[i]
        const b = run[i + 1]
        const { yaw, pitch, len } = span(a, b)
        out.push({ kind: 'box', args: [0.45, 0.45, len / 2 + 0.2], p: [(a.x + b.x) / 2, (a.y + b.y) / 2 + 0.35, (a.z + b.z) / 2], r: [pitch, yaw, 0, 'YXZ'] })
      }
    }
    for (const l of lamps) out.push({ kind: 'cyl', args: [1.6, 0.18], p: [l.x, l.y + 1.6, l.z] })
    out.push({ kind: 'cyl', args: [0.7, 0.2], p: [mailbox.x, mailbox.y + 0.7, mailbox.z] })
    return out
  }, [])

  return (
    <>
      <Instanced geometry={geo.post} material={mats.woodDark} matrices={fence.posts} shadows={high} />
      <Instanced geometry={geo.rail} material={mats.wood} matrices={fence.rails} shadows={high} />
      <Instanced geometry={geo.stone} material={mats.stone} matrices={wall.stones} colors={wall.colors} shadows={high} />
      <Instanced geometry={geo.moss} material={mats.moss} matrices={wall.moss} />

      <Instanced geometry={geo.lampBase} material={mats.stone} matrices={lamp.base} />
      <Instanced geometry={geo.lampPost} material={mats.brass} matrices={lamp.post} shadows={high} />
      <Instanced geometry={geo.lampArm} material={mats.brass} matrices={lamp.arm} />
      <Instanced geometry={geo.lampGlass} material={mats.lampGlass} matrices={lamp.glass} />
      <Instanced geometry={geo.lampCap} material={mats.brass} matrices={lamp.cap} />
      <points ref={glowPoints} material={parts.glowMat}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lamp.glow, 3]} />
        </bufferGeometry>
      </points>
      <mesh ref={pool} geometry={parts.pool} material={parts.poolMat} renderOrder={2} visible={false} />

      {milestones.map((m, i) => (
        <Milestone key={i} m={m} />
      ))}
      {signposts.map((s, i) => (
        <Signpost key={i} s={s} />
      ))}
      <Mailbox vine={high} />

      <RigidBody type="fixed" colliders={false}>
        {colliders.map((c, i) =>
          c.kind === 'box' ? (
            <CuboidCollider key={i} args={c.args as [number, number, number]} position={c.p} rotation={c.r} />
          ) : (
            <CylinderCollider key={i} args={c.args as [number, number]} position={c.p} />
          ),
        )}
      </RigidBody>
    </>
  )
}
