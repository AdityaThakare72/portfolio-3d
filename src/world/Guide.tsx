import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { glowAtNight } from './daylight'
import { useGame } from './game'
import { roverPose, useWorld } from './store'

// Tok: a little clockwork companion that floats beside the van. A cream
// enamel orb with brass trim and rivets, a warm amber visor whose face is
// drawn on a small canvas (so it can change expression), a leaf propeller,
// a curled antenna, sage ear-fins, a wind-up key on the back and a glowing
// lantern underneath that sheds golden motes. Click it to chat.

const COLORS = {
  cream: '#F2EAD3',
  seam: '#d8cdb2',
  brass: '#B5944B',
  brassDark: '#8a6d33',
  sage: '#8BAE8E',
  amber: '#FFB84D',
  bronze: '#3a2a1c',
}

const R = 0.45 // body radius

type Face = 'idle' | 'curious' | 'thinking' | 'happy'

// ---------------------------------------------------------------------------
// Shared materials and geometry (built once)
// ---------------------------------------------------------------------------

const mat = {
  cream: new THREE.MeshStandardMaterial({ color: COLORS.cream, roughness: 0.45, metalness: 0.02 }),
  seam: new THREE.MeshStandardMaterial({ color: COLORS.seam, roughness: 0.6 }),
  brass: new THREE.MeshStandardMaterial({ color: COLORS.brass, roughness: 0.38, metalness: 0.75 }),
  brassDark: new THREE.MeshStandardMaterial({ color: COLORS.brassDark, roughness: 0.5, metalness: 0.6 }),
  sage: new THREE.MeshStandardMaterial({ color: COLORS.sage, roughness: 0.55 }),
  bronze: new THREE.MeshStandardMaterial({ color: COLORS.bronze, roughness: 0.6, metalness: 0.3 }),
  lens: new THREE.MeshStandardMaterial({ color: COLORS.amber, emissive: COLORS.amber, emissiveIntensity: 1.6 }),
}
glowAtNight(mat.lens, 1.6, 3.2)

// A patch of the sphere's surface facing +z: the visor and its bezel
// (a little above the middle, like a face)
const VISOR_LIFT = 0.1
function spherePatch(radius: number, width: number, height: number) {
  return new THREE.SphereGeometry(radius, 20, 12, Math.PI / 2 - width / 2, width, Math.PI / 2 - height / 2 - VISOR_LIFT, height)
}

const geo = (() => {
  const body = new THREE.SphereGeometry(R, 28, 20)
  const bezel = spherePatch(R + 0.012, 1.34, 0.84)
  const screen = spherePatch(R + 0.02, 1.14, 0.66)
  // Brass band below the visor, and two panel seams over the top
  const bandY = -0.17
  const band = new THREE.TorusGeometry(Math.sqrt(R * R - bandY * bandY) + 0.005, 0.02, 6, 40)
  band.rotateX(Math.PI / 2)
  band.translate(0, bandY, 0)
  const seams = mergeGeometries(
    [-0.95, 0.95].map((a) => {
      const s = new THREE.TorusGeometry(R + 0.003, 0.006, 4, 40, Math.PI * 0.82)
      s.rotateZ(Math.PI * 0.09)
      s.rotateY(Math.PI / 2 + a)
      return s
    }),
  )!
  // Rivets along the band and around the visor
  const rivetParts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const rr = Math.sqrt(R * R - bandY * bandY) + 0.018
    rivetParts.push(new THREE.SphereGeometry(0.013, 5, 4).translate(Math.cos(a) * rr, bandY, Math.sin(a) * rr))
  }
  // ...and at the four corners just outside the visor's bezel
  for (const az of [-0.76, 0.76]) {
    for (const el of [0.5, -0.36]) {
      const rr = R + 0.01
      rivetParts.push(
        new THREE.SphereGeometry(0.012, 5, 4).translate(rr * Math.sin(az) * Math.cos(el), rr * Math.sin(el), rr * Math.cos(az) * Math.cos(el)),
      )
    }
  }
  const rivets = mergeGeometries(rivetParts)!
  // Leaf-shaped propeller blades and the paddle ear-fins
  const blade = new THREE.SphereGeometry(1, 10, 6)
  blade.scale(0.24, 0.012, 0.06)
  const fin = new THREE.SphereGeometry(1, 10, 8)
  fin.scale(0.05, 0.2, 0.11)
  // Curled clockwork antenna: a little spiral of brass wire
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 40; i++) {
    const k = i / 40
    if (k < 0.45) pts.push(new THREE.Vector3(0, (k / 0.45) * 0.16, 0))
    else {
      const t = (k - 0.45) / 0.55
      const a = t * Math.PI * 3.2
      const r = 0.055 * (1 - t * 0.7)
      pts.push(new THREE.Vector3(Math.sin(a) * r, 0.16 + 0.055 - Math.cos(a) * r, 0))
    }
  }
  const antenna = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.009, 5)
  // Wind-up key: two loops and a bar
  const key = mergeGeometries([
    new THREE.TorusGeometry(0.045, 0.012, 6, 14).translate(-0.05, 0, 0),
    new THREE.TorusGeometry(0.045, 0.012, 6, 14).translate(0.05, 0, 0),
    new THREE.BoxGeometry(0.05, 0.022, 0.02),
  ])!
  // Lantern cage bars under the body
  const cage = mergeGeometries(
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2
      return new THREE.CylinderGeometry(0.008, 0.008, 0.12, 4).translate(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13)
    }),
  )!
  return { body, bezel, screen, band, seams, rivets, blade, fin, antenna, key, cage }
})()

// ---------------------------------------------------------------------------
// The face: a 128x64 canvas, redrawn only when the expression changes
// ---------------------------------------------------------------------------

function drawFace(ctx: CanvasRenderingContext2D, face: Face, blink: boolean, gear: number) {
  const W = 128
  const H = 64
  // Warm dark glass, a little lighter in the middle
  const bg = ctx.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W / 1.6)
  bg.addColorStop(0, '#4a3020')
  bg.addColorStop(1, '#22160e')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.shadowColor = 'rgba(255, 184, 77, 0.9)'
  ctx.shadowBlur = 8
  ctx.fillStyle = '#ffc46a'
  ctx.strokeStyle = '#ffc46a'
  ctx.lineCap = 'round'
  ctx.lineWidth = 3.5
  const ex = [44, 84]
  const eyeY = face === 'curious' ? 26 : 29
  if (face === 'happy') {
    // ^ ^ eyes and a wide smile
    for (const x of ex) {
      ctx.beginPath()
      ctx.arc(x, eyeY + 5, 8, Math.PI * 1.15, Math.PI * 1.85)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(64, 38, 9, Math.PI * 0.15, Math.PI * 0.85)
    ctx.stroke()
  } else if (face === 'thinking') {
    // One eye shut tight, the other narrowed, and a little turning gear
    ctx.beginPath()
    ctx.moveTo(ex[0] - 7, eyeY)
    ctx.lineTo(ex[0] + 7, eyeY - 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(ex[1], eyeY, 5, 3.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(57, 43)
    ctx.lineTo(70, 41)
    ctx.stroke()
    ctx.save()
    ctx.translate(108, 14)
    ctx.rotate(gear)
    ctx.lineWidth = 2.2
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3)
      ctx.fillRect(-1.6, -9, 3.2, 4)
    }
    ctx.beginPath()
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  } else {
    // Soft upright oval eyes (thin lines mid-blink)
    for (const x of ex) {
      ctx.beginPath()
      if (blink) ctx.ellipse(x, eyeY + 2, 6, 1.4, 0, 0, Math.PI * 2)
      else if (face === 'curious') ctx.ellipse(x, eyeY, 6.5, 10, 0, 0, Math.PI * 2)
      else ctx.ellipse(x, eyeY, 5.5, 8.5, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    if (face === 'curious') ctx.arc(64, 45, 3.2, 0, Math.PI * 2)
    else ctx.arc(64, 38, 6, Math.PI * 0.2, Math.PI * 0.8)
    ctx.stroke()
  }
  ctx.shadowBlur = 0
}

// ---------------------------------------------------------------------------
// Golden motes drifting down from the lantern and fading out
// ---------------------------------------------------------------------------

const MOTES = 10
const moteVertex = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  varying float vAlpha;
  void main() {
    float k = fract(uTime * 0.35 + aPhase);
    vec3 p = position;
    p.y -= k * 0.9;
    p.x += sin(uTime * 1.7 + aPhase * 12.0) * 0.06 * k;
    p.z += cos(uTime * 1.3 + aPhase * 9.0) * 0.06 * k;
    vAlpha = (1.0 - k) * smoothstep(0.0, 0.12, k);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = (2.0 + (1.0 - k) * 4.0) * 12.0 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`
const moteFragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha;
    gl_FragColor = vec4(vec3(1.0, 0.78, 0.4) * a, a);
  }
`

function Motes() {
  const { positions, phases, material } = useMemo(() => {
    const positions = new Float32Array(MOTES * 3)
    const phases = new Float32Array(MOTES)
    for (let i = 0; i < MOTES; i++) {
      const a = (i / MOTES) * Math.PI * 2
      positions.set([Math.cos(a) * 0.08, -R - 0.12, Math.sin(a) * 0.08], i * 3)
      phases[i] = i / MOTES + (i % 3) * 0.07
    }
    const material = new THREE.ShaderMaterial({
      vertexShader: moteVertex,
      fragmentShader: moteFragment,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    return { positions, phases, material }
  }, [])
  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime
  })
  return (
    <points material={material} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aPhase" args={[phases, 1]} />
      </bufferGeometry>
    </points>
  )
}

// ---------------------------------------------------------------------------
// Tok
// ---------------------------------------------------------------------------

const target = new THREE.Vector3()
const last = new THREE.Vector3()

export default function Guide() {
  const group = useRef<THREE.Group>(null)
  const turn = useRef<THREE.Group>(null)
  const prop = useRef<THREE.Group>(null)
  const key = useRef<THREE.Mesh>(null)
  const finL = useRef<THREE.Group>(null)
  const finR = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  const chatOpen = useWorld((s) => s.chatOpen)
  const thinking = useWorld((s) => s.tokThinking)
  const welcome = useWorld((s) => s.welcomeOpen)
  const cruise = useWorld((s) => s.cruise)
  const chatLength = useWorld((s) => s.chat.length)
  const lastIsTok = useWorld((s) => s.chat.length > 0 && s.chat[s.chat.length - 1].role === 'tok')
  const talked = chatLength > 0
  const noteOpen = useWorld((s) => s.noteOpen)
  const placesOpen = useWorld((s) => s.placesOpen)
  const reduced = useGame((s) => s.reducedMotion)
  // The greeting shows for a few seconds once the welcome card is gone,
  // then gets out of the way
  const [greeting, setGreeting] = useState(true)
  useEffect(() => {
    if (welcome) return
    const t = setTimeout(() => setGreeting(false), 8000)
    return () => clearTimeout(t)
  }, [welcome])
  // A happy face for a moment after a click or an answer
  const [cheer, setCheer] = useState(false)
  useEffect(() => {
    if (!lastIsTok) return
    setCheer(true)
    const t = setTimeout(() => setCheer(false), 3500)
    return () => clearTimeout(t)
  }, [chatLength, lastIsTok])
  const setChatOpen = useWorld((s) => s.setChatOpen)
  const placed = useRef(false)
  const narrow = useThree((s) => s.size.width < 640)
  // ...or as soon as the visitor starts driving
  const startPos = useRef<{ x: number; z: number } | null>(null)

  const face: Face = thinking
    ? 'thinking'
    : cheer || (greeting && !welcome && !talked)
      ? 'happy'
      : hover || chatOpen
        ? 'curious'
        : 'idle'

  // The visor's canvas
  const screen = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 64
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: '#ffffff',
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.1,
    })
    return { ctx: canvas.getContext('2d')!, texture, material }
  }, [])
  const faceState = useRef({ drawn: '', blinkAt: 3, blinkUntil: 0 })

  useFrame(({ clock, camera }, rawDt) => {
    const g = group.current
    if (!g) return
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    if (greeting && !welcome) {
      startPos.current ??= { x: roverPose.x, z: roverPose.z }
      if (Math.hypot(roverPose.x - startPos.current.x, roverPose.z - startPos.current.z) > 1.5) setGreeting(false)
    }
    // Hover beside the van: to its left (the info card sits on the right) and a bit behind
    const side = narrow ? -1.7 : -2.6
    const back = -1.2
    const { x, z, yaw } = roverPose
    target.set(
      x + Math.cos(yaw) * -side + Math.sin(yaw) * back,
      roverPose.y + 2.6 + (reduced ? 0 : Math.sin(t * 2) * 0.18),
      z - Math.sin(yaw) * -side + Math.cos(yaw) * back,
    )
    last.copy(g.position)
    // Jumps (Places, page links) move the van far away: snap instead of flying
    if (!placed.current || g.position.distanceTo(target) > 25) {
      g.position.copy(target)
      placed.current = true
    } else {
      // Spring-damped follow: quick to catch up, soft to settle
      g.position.lerp(target, 1 - Math.exp(-dt * 2.5))
    }
    const speed = dt > 0 ? Math.hypot(g.position.x - last.x, g.position.z - last.z) / dt : 0

    // Turn: face the camera when stopped or talking; when the van is on the
    // move, look the way it's going (and show the wind-up key)
    if (turn.current) {
      const toCam = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z)
      const engaged = hover || chatOpen || face === 'happy' || thinking
      const want = engaged || speed < 3 ? toCam : yaw
      const cur = turn.current.rotation.y
      const d = Math.atan2(Math.sin(want - cur), Math.cos(want - cur))
      turn.current.rotation.y = cur + d * (1 - Math.exp(-dt * (engaged ? 6 : 2.5)))
      // Lean into the motion a little
      turn.current.rotation.x = THREE.MathUtils.lerp(turn.current.rotation.x, Math.min(speed, 12) * 0.012, 1 - Math.exp(-dt * 3))
    }
    if (prop.current) prop.current.rotation.y += dt * (reduced ? 4 : 16)
    if (key.current && !reduced) key.current.rotation.z += dt * 0.8
    // Ear-fins flutter with speed; the left one perks up when curious
    const flap = reduced ? 0 : Math.sin(t * 3.2) * 0.08 + Math.min(speed, 12) * 0.02
    if (finL.current) finL.current.rotation.z = THREE.MathUtils.lerp(finL.current.rotation.z, 0.35 + flap + (face === 'curious' ? 0.6 : 0) + (face === 'happy' ? 0.35 : 0), 1 - Math.exp(-dt * 6))
    if (finR.current) finR.current.rotation.z = THREE.MathUtils.lerp(finR.current.rotation.z, -0.35 - flap - (face === 'happy' ? 0.35 : 0), 1 - Math.exp(-dt * 6))

    // Face: blink every 3–5 seconds when idle; the gear turns while thinking
    const fs = faceState.current
    if (t > fs.blinkAt) {
      fs.blinkUntil = t + 0.13
      fs.blinkAt = t + 3 + Math.random() * 2
    }
    const blink = (face === 'idle' || face === 'curious') && t < fs.blinkUntil
    const gear = face === 'thinking' ? Math.floor(t * 8) : 0
    const id = `${face}${blink}${gear}`
    if (id !== fs.drawn) {
      drawFace(screen.ctx, face, blink, gear * 0.35)
      screen.texture.needsUpdate = true
      fs.drawn = id
    }
  })

  const open = () => {
    setCheer(true)
    setTimeout(() => setCheer(false), 2500)
    setChatOpen(true)
  }

  return (
    <group ref={group}>
      <group ref={turn} scale={hover ? 1.06 : 1}>
        {/* Body: cream enamel with a brass band, panel seams and rivets */}
        <mesh geometry={geo.body} material={mat.cream} castShadow />
        <mesh geometry={geo.band} material={mat.brass} />
        <mesh geometry={geo.seams} material={mat.seam} />
        <mesh geometry={geo.rivets} material={mat.brass} />
        {/* Visor: brass bezel and the amber screen set into it */}
        <mesh geometry={geo.bezel} material={mat.brass} />
        <mesh geometry={geo.screen} material={screen.material} />

        {/* Top: collar, stem and the spinning leaf propeller */}
        <mesh position={[0, R - 0.01, 0]} material={mat.brass}>
          <cylinderGeometry args={[0.07, 0.1, 0.05, 12]} />
        </mesh>
        <mesh position={[0, R + 0.08, 0]} material={mat.brassDark}>
          <cylinderGeometry args={[0.014, 0.014, 0.14, 6]} />
        </mesh>
        <group ref={prop} position={[0, R + 0.16, 0]}>
          <mesh material={mat.brass}>
            <sphereGeometry args={[0.03, 8, 6]} />
          </mesh>
          <mesh geometry={geo.blade} material={mat.brass} position={[0.2, 0, 0]} rotation={[0.25, 0, 0]} />
          <mesh geometry={geo.blade} material={mat.brass} position={[-0.2, 0, 0]} rotation={[-0.25, 0, 0]} />
        </group>
        {/* Curled clockwork antenna off to one side */}
        <mesh geometry={geo.antenna} material={mat.brass} position={[0.2, R - 0.1, -0.05]} rotation={[0, 0, -0.35]} />

        {/* Sage ear-fins on brass pivots */}
        {[-1, 1].map((sd) => (
          <group key={sd} position={[sd * (R + 0.01), -0.02, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} material={mat.brass}>
              <cylinderGeometry args={[0.065, 0.065, 0.05, 14]} />
            </mesh>
            <mesh position={[sd * 0.03, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mat.brassDark}>
              <cylinderGeometry args={[0.03, 0.03, 0.04, 10]} />
            </mesh>
            <group ref={sd < 0 ? finL : finR} position={[sd * 0.05, 0, 0]}>
              <mesh geometry={geo.fin} material={mat.sage} position={[sd * 0.06, -0.16, 0]} rotation={[0, 0, sd * 0.25]} />
            </group>
          </group>
        ))}

        {/* Back: wind-up key and two small vents */}
        <mesh position={[0, 0.02, -R - 0.03]} rotation={[Math.PI / 2, 0, 0]} material={mat.brassDark}>
          <cylinderGeometry args={[0.02, 0.02, 0.07, 6]} />
        </mesh>
        <mesh ref={key} geometry={geo.key} material={mat.brass} position={[0, 0.02, -R - 0.075]} />
        {[-0.13, 0.13].map((vx) => (
          <mesh key={vx} position={[vx, 0.13, -Math.sqrt(R * R - vx * vx - 0.13 * 0.13) - 0.005]} rotation={[0.3, vx * -2, 0]} material={mat.brassDark}>
            <boxGeometry args={[0.07, 0.1, 0.02]} />
          </mesh>
        ))}

        {/* Lantern base: brass cup, cage and the glowing lens */}
        <mesh position={[0, -R + 0.02, 0]} material={mat.brass}>
          <cylinderGeometry args={[0.17, 0.12, 0.06, 16]} />
        </mesh>
        <mesh geometry={geo.cage} material={mat.brass} position={[0, -R - 0.06, 0]} />
        <mesh position={[0, -R - 0.08, 0]} material={mat.lens}>
          <sphereGeometry args={[0.11, 14, 8]} />
        </mesh>
        <mesh position={[0, -R - 0.13, 0]} material={mat.brass}>
          <cylinderGeometry args={[0.15, 0.1, 0.02, 16]} />
        </mesh>
      </group>
      <Motes />

      {/* A generous invisible ball that catches the clicks */}
      <mesh
        onClick={(e) => {
          e.stopPropagation()
          open()
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHover(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHover(false)
          document.body.style.cursor = ''
        }}
      >
        <sphereGeometry args={[0.75, 10, 8]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>

      {greeting && !welcome && !cruise && !talked && !chatOpen && !noteOpen && !placesOpen && (
        <Html position={[0, 1.15, 0]} center distanceFactor={14} zIndexRange={[11, 0]}>
          <button
            type="button"
            onClick={open}
            className="cursor-pointer whitespace-nowrap rounded-full border border-[#C2A366] bg-[#FAF5E8] px-3 py-1 text-sm font-semibold text-[#2F2A24] shadow-lg"
          >
            👋 {narrow ? 'Ask me!' : "I'm Tok. Ask me about Aditya!"}
          </button>
        </Html>
      )}
    </group>
  )
}
