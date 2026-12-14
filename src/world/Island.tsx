import { RigidBody } from '@react-three/rapier'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from './game'
import { P } from './palette'
import Props from './Props'
import Road from './Road'
import Terrain, { Mountains } from './Terrain'
import { LAND_RADIUS, SEA_LEVEL, clearGround, heightAt } from './terrain'
import Trees from './Trees'
import Water from './Water'

// Deterministic random so the island looks the same on every visit
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

// Rounded boulder, lumpy and a little flattened, grey stone with moss
// growing over the top (vertex colours, so one material for all of them)
function boulderGeometry(seed: number) {
  const rand = seeded(seed)
  const g = new THREE.IcosahedronGeometry(1, 2)
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  const k = [rand() * 6, rand() * 6, rand() * 6]
  const colors: number[] = []
  const stone = new THREE.Color('#9a9b93')
  const stoneDark = new THREE.Color('#787b78')
  const moss = new THREE.Color('#6f9a3e')
  const mossLight = new THREE.Color('#9dbd52')
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const bump = 1 + Math.sin(x * 2.3 + k[0]) * 0.1 + Math.sin(y * 3.1 + k[1]) * 0.08 + Math.sin(z * 2.7 + k[2]) * 0.1
    pos.setXYZ(i, x * bump * 1.15, y * bump * 0.72, z * bump)
    // Moss on the upward faces, ragged at its edge
    const top = y + Math.sin(x * 5 + k[1]) * 0.15 + Math.sin(z * 4 + k[0]) * 0.15
    c.copy(stone).lerp(stoneDark, Math.max(0, -y) * 0.6 + rand() * 0.15)
    if (top > 0.25) c.copy(moss).lerp(mossLight, Math.min(1, (top - 0.25) * 1.6) * 0.6 + rand() * 0.1)
    colors.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

const boulderMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })

function Boulder({ position, scale, seed }: { position: [number, number, number]; scale: number; seed: number }) {
  const geometry = useMemo(() => boulderGeometry(seed), [seed])
  return (
    <RigidBody type="fixed" colliders="hull" position={position} rotation={[0, seed, 0]}>
      <mesh geometry={geometry} material={boulderMaterial} scale={scale} castShadow receiveShadow />
    </RigidBody>
  )
}

// Clover: little patches of three-leaf sprigs and a few white flower heads,
// lying on the ground between the grass
function cloverTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const rand = seeded(31)
  for (let i = 0; i < 9; i++) {
    const cx = 8 + rand() * 48
    const cy = 8 + rand() * 48
    const r = 3 + rand() * 2.5
    const a0 = rand() * Math.PI * 2
    ctx.fillStyle = rand() > 0.5 ? '#4f8a3a' : '#5e9a42'
    for (let l = 0; l < 3; l++) {
      const a = a0 + (l * Math.PI * 2) / 3
      ctx.beginPath()
      ctx.arc(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, r * 0.75, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = '#f6f1e4'
    ctx.beginPath()
    ctx.arc(14 + rand() * 36, 14 + rand() * 36, 3.2, 0, Math.PI * 2)
    ctx.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Clover({ patches }: { patches: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const per = 14
  const spots = useMemo(() => {
    const rand = seeded(19)
    const list: THREE.Matrix4[] = []
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    let made = 0
    let tries = 0
    while (made < patches && tries++ < 3000) {
      const r = Math.sqrt(rand()) * (LAND_RADIUS - 10)
      const a = rand() * Math.PI * 2
      const cx = Math.cos(a) * r
      const cz = Math.sin(a) * r
      if (!clearGround(cx, cz, 6)) continue
      made++
      for (let i = 0; i < per; i++) {
        const x = cx + (rand() - 0.5) * 4
        const z = cz + (rand() - 0.5) * 4
        if (!clearGround(x, z, 5)) continue
        e.set(-Math.PI / 2, 0, rand() * Math.PI * 2)
        q.setFromEuler(e)
        const s = 0.6 + rand() * 0.5
        list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + 0.04, z), q, new THREE.Vector3(s, s, s)))
      }
    }
    return list
  }, [patches])
  const texture = useMemo(cloverTexture, [])
  useLayoutEffect(() => {
    if (!ref.current) return
    spots.forEach((m, i) => ref.current!.setMatrixAt(i, m))
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [spots])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} receiveShadow>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial map={texture} alphaTest={0.5} roughness={1} polygonOffset polygonOffsetFactor={-2} />
    </instancedMesh>
  )
}

export default function Island() {
  const high = useGame((s) => s.quality === 'high')
  // Mossy boulders scattered over the hills, off the road and the places
  const rocks = useMemo(() => {
    const rand = seeded(7)
    const list: { p: [number, number, number]; s: number }[] = []
    let tries = 0
    while (list.length < 30 && tries++ < 4000) {
      const r = Math.sqrt(rand()) * (LAND_RADIUS - 6)
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (!clearGround(x, z)) continue
      list.push({ p: [x, heightAt(x, z) + 0.05, z], s: 0.5 + rand() * 1.1 })
    }
    return list
  }, [])

  return (
    <>
      <Terrain />
      <Road />
      <Mountains />

      {/* Sea: a calm sheet at sea level, the seabed shows through near the shore */}
      <mesh position={[0, SEA_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[600, 64]} />
        <meshStandardMaterial color={P.sea} transparent opacity={0.86} roughness={0.35} />
      </mesh>

      <Trees />
      <Water />
      <Props />
      {rocks.map((r, i) => (
        <Boulder key={`r${i}`} position={r.p} scale={r.s} seed={i + 1} />
      ))}
      <Clover patches={high ? 40 : 15} />
    </>
  )
}
