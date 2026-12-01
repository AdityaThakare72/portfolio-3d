import { useMemo } from 'react'
import * as THREE from 'three'
import { ROAD_WIDTH, SAMPLES, road } from './roadPath'
import { heightAt } from './terrain'

// The scenic road: a ribbon laid along the loop, sitting just above the
// smoothed terrain, with a soft painted texture (warm tarmac, sandy edges,
// a dashed centre line).

function roadTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')!
  // Sandy shoulders fading into warm grey tarmac
  const g = ctx.createLinearGradient(0, 0, 128, 0)
  g.addColorStop(0, '#d8c49a')
  g.addColorStop(0.1, '#9a948c')
  g.addColorStop(0.5, '#8d8882')
  g.addColorStop(0.9, '#9a948c')
  g.addColorStop(1, '#d8c49a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 256)
  // A little speckle so it doesn't look like plastic
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '40,30,20'},0.05)`
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 2, 2)
  }
  // Edge lines and a dashed centre
  ctx.fillStyle = 'rgba(250,244,230,0.75)'
  ctx.fillRect(14, 0, 3, 256)
  ctx.fillRect(111, 0, 3, 256)
  ctx.fillStyle = 'rgba(255,236,180,0.85)'
  ctx.fillRect(62, 20, 4, 90)
  ctx.fillRect(62, 148, 4, 90)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export default function Road() {
  const { geometry, texture } = useMemo(() => {
    const positions: number[] = []
    const uvs: number[] = []
    const index: number[] = []
    const half = ROAD_WIDTH / 2
    // Two extra steps across so the ribbon follows the camber of the ground
    const across = [-1, -0.5, 0, 0.5, 1]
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
        uvs.push((a + 1) / 2, (i / SAMPLES) * 70)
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
    g.setIndex(index)
    g.computeVertexNormals()
    return { geometry: g, texture: roadTexture() }
  }, [])
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial map={texture} roughness={0.9} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}
