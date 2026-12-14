import { useGame } from './game'

// What you hear on the island:
// - ambience: wind, waves that get louder near the shore, occasional birds
//   (made here in code)
// - music: "Irish Waltz" by Pufino (freetouse.com), public/audio/irish-waltz.mp3,
//   looped quietly and faded in and out rather than started abruptly
// - effects: engine hum, and pickups that play notes from one pentatonic
//   scale, so any sequence of them sounds pleasant (made here in code)
// Sound and music are separate toggles, both off by default. The audio
// context only starts after the visitor turns one on (browsers require a
// click or key press first).

// C major pentatonic: C D E G A
const PENTA = [0, 2, 4, 7, 9]
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
const penta = (step: number, base = 72) =>
  midi(base + PENTA[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5))

interface Graph {
  ctx: AudioContext
  sfx: GainNode
  ambience: GainNode
  music: GainNode
  reverb: GainNode
  noise: AudioBuffer
  wind: GainNode
  waves: GainNode
  engineOsc: OscillatorNode
  engineGain: GainNode
}

let g: Graph | null = null
let birdTimer: ReturnType<typeof setTimeout> | undefined

function wanted() {
  const s = useGame.getState()
  return { sound: s.sound, music: s.music }
}

// A soft room: exponentially decaying noise as the impulse response
function makeReverb(ctx: AudioContext, seconds = 2.8) {
  const len = Math.floor(ctx.sampleRate * seconds)
  const buf = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
  }
  const conv = ctx.createConvolver()
  conv.buffer = buf
  return conv
}

function loopNoise(ctx: AudioContext, noise: AudioBuffer) {
  const src = ctx.createBufferSource()
  src.buffer = noise
  src.loop = true
  src.start()
  return src
}

// A slow wobble on a gain, for wind gusts and wave swells
function lfo(ctx: AudioContext, target: AudioParam, rate: number, depth: number) {
  const o = ctx.createOscillator()
  const d = ctx.createGain()
  o.frequency.value = rate
  d.gain.value = depth
  o.connect(d).connect(target)
  o.start()
}

function build(): Graph | null {
  try {
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0.9
    const comp = ctx.createDynamicsCompressor()
    master.connect(comp).connect(ctx.destination)

    const conv = makeReverb(ctx)
    const reverb = ctx.createGain()
    reverb.gain.value = 0.5
    reverb.connect(conv).connect(master)

    const mk = () => {
      const n = ctx.createGain()
      n.gain.value = 0
      n.connect(master)
      return n
    }
    const sfx = mk()
    const ambience = mk()
    const music = mk()

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const nd = noise.getChannelData(0)
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1

    // Wind: band-passed noise with slow gusts
    const windFilter = ctx.createBiquadFilter()
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 420
    windFilter.Q.value = 0.6
    const wind = ctx.createGain()
    wind.gain.value = 0.05
    loopNoise(ctx, noise).connect(windFilter).connect(wind).connect(ambience)
    lfo(ctx, wind.gain, 0.07, 0.03)
    lfo(ctx, windFilter.frequency, 0.05, 120)

    // Waves: low-passed noise with a slow swell; louder near the shore
    const waveFilter = ctx.createBiquadFilter()
    waveFilter.type = 'lowpass'
    waveFilter.frequency.value = 520
    const swell = ctx.createGain()
    swell.gain.value = 0.5
    lfo(ctx, swell.gain, 0.11, 0.45)
    const waves = ctx.createGain()
    waves.gain.value = 0.02
    loopNoise(ctx, noise).connect(waveFilter).connect(swell).connect(waves).connect(ambience)

    // Engine: a quiet low hum that follows the rover's speed
    const engineFilter = ctx.createBiquadFilter()
    engineFilter.type = 'lowpass'
    engineFilter.frequency.value = 300
    const engineOsc = ctx.createOscillator()
    engineOsc.type = 'sawtooth'
    engineOsc.frequency.value = 50
    const engineGain = ctx.createGain()
    engineGain.gain.value = 0
    engineOsc.connect(engineFilter).connect(engineGain).connect(sfx)
    engineOsc.start()

    return { ctx, sfx, ambience, music, reverb, noise, wind, waves, engineOsc, engineGain }
  } catch {
    return null
  }
}

// A soft bell / felt-piano note: two sine partials with a quick attack and
// a long decay, partly sent to the reverb
function bell(dest: GainNode, freq: number, when: number, volume: number, decay = 2.2) {
  if (!g) return
  const { ctx, reverb } = g
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, when)
  env.gain.linearRampToValueAtTime(volume, when + 0.012)
  env.gain.exponentialRampToValueAtTime(0.0001, when + decay)
  for (const [mult, amp] of [
    [1, 1],
    [2, 0.25],
    [3, 0.08],
  ]) {
    const o = ctx.createOscillator()
    const a = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = freq * mult
    a.gain.value = amp
    o.connect(a).connect(env)
    o.start(when)
    o.stop(when + decay + 0.1)
  }
  env.connect(dest)
  env.connect(reverb)
}

// ---------------------------------------------------------------------------
// Music: one recorded track, routed through the music gain so it can be
// faded smoothly on every browser (phones ignore an <audio> element's volume)
// ---------------------------------------------------------------------------

const TRACK = '/audio/irish-waltz.mp3'
export const MUSIC_CREDIT = { title: 'Irish Waltz', artist: 'Pufino', source: 'freetouse.com', url: 'https://freetouse.com/music' }
const MUSIC_VOLUME = 0.24
const FADE_IN = 1.8
const FADE_OUT = 0.6

// Whether the visitor said no to the music this visit (the welcome card's
// "Continue quietly", or switching it off), so cruise mode won't bring it in
const DECLINED = 'island-music-declined'
export function musicDeclined() {
  try {
    return sessionStorage.getItem(DECLINED) === '1'
  } catch {
    return false
  }
}
export function setMusicDeclined(no: boolean) {
  try {
    if (no) sessionStorage.setItem(DECLINED, '1')
    else sessionStorage.removeItem(DECLINED)
  } catch {
    // ignore
  }
}

let track: HTMLAudioElement | null = null
let trackPause: ReturnType<typeof setTimeout> | undefined

function fadeMusic(on: boolean) {
  if (!g) return
  const { ctx, music } = g
  const t = ctx.currentTime
  music.gain.cancelScheduledValues(t)
  music.gain.setValueAtTime(music.gain.value, t)
  clearTimeout(trackPause)
  if (on) {
    if (!track) {
      // Only downloaded once someone turns the music on
      track = new Audio(TRACK)
      track.loop = true
      track.preload = 'auto'
      ctx.createMediaElementSource(track).connect(music)
    }
    void track.play().catch(() => {})
    music.gain.linearRampToValueAtTime(MUSIC_VOLUME, t + FADE_IN)
  } else {
    music.gain.linearRampToValueAtTime(0, t + FADE_OUT)
    trackPause = setTimeout(() => track?.pause(), FADE_OUT * 1000 + 60)
  }
}

// Occasional birdsong: a few quick rising chirps, every 7–18 seconds
function scheduleBirds() {
  clearTimeout(birdTimer)
  birdTimer = setTimeout(() => {
    if (g && wanted().sound) {
      const { ctx, ambience, reverb } = g
      const start = ctx.currentTime + 0.05
      const chirps = 2 + Math.floor(Math.random() * 3)
      const base = 2600 + Math.random() * 900
      for (let i = 0; i < chirps; i++) {
        const t = start + i * 0.13
        const o = ctx.createOscillator()
        const e = ctx.createGain()
        o.type = 'sine'
        o.frequency.setValueAtTime(base, t)
        o.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.07)
        e.gain.setValueAtTime(0, t)
        e.gain.linearRampToValueAtTime(0.018, t + 0.015)
        e.gain.exponentialRampToValueAtTime(0.0001, t + 0.1)
        o.connect(e)
        e.connect(ambience)
        e.connect(reverb)
        o.start(t)
        o.stop(t + 0.12)
      }
    }
    scheduleBirds()
  }, 7000 + Math.random() * 11000)
}

// Bring the audio graph in line with the toggles; call after a click/key
export function syncAudio() {
  const { sound, music } = wanted()
  if (!sound && !music) {
    if (g) {
      const t = g.ctx.currentTime
      g.sfx.gain.setTargetAtTime(0, t, 0.2)
      g.ambience.gain.setTargetAtTime(0, t, 0.4)
      fadeMusic(false)
    }
    return
  }
  g ??= build()
  if (!g) return
  if (g.ctx.state === 'suspended') void g.ctx.resume()
  const t = g.ctx.currentTime
  g.sfx.gain.setTargetAtTime(sound ? 1 : 0, t, 0.2)
  g.ambience.gain.setTargetAtTime(sound ? 1 : 0, t, 1.2)
  // Music fades in slowly, and out a little faster
  fadeMusic(music)
  if (sound) scheduleBirds()
}

// Called every frame by the rover: engine hum + how close we are to the shore
export function roverAudio(speed: number, distFromCenter: number) {
  if (!g || !wanted().sound) return
  const t = g.ctx.currentTime
  const s = Math.min(1, Math.abs(speed) / 15)
  g.engineOsc.frequency.setTargetAtTime(48 + s * 60, t, 0.1)
  g.engineGain.gain.setTargetAtTime(0.004 + s * 0.022, t, 0.15)
  const shore = Math.min(1, Math.max(0, (distFromCenter - 30) / 25))
  g.waves.gain.setTargetAtTime(0.02 + shore * 0.11, t, 0.5)
}

const play = (fn: (now: number) => void) => {
  if (!g || !wanted().sound) return
  fn(g.ctx.currentTime + 0.01)
}

export const sfx = {
  // Each token plays the next note up the scale, so a run of pickups climbs
  token: (count: number) => play((t) => bell(g!.sfx, penta(count % 10, 79), t, 0.09, 1.4)),
  bug: () =>
    play((t) => {
      bell(g!.sfx, penta(1, 67), t, 0.07, 0.6)
      bell(g!.sfx, penta(3, 67), t + 0.08, 0.06, 0.8)
    }),
  ghost: () => play((t) => [4, 3, 2, 0].forEach((s, i) => bell(g!.sfx, penta(s, 76), t + i * 0.09, 0.06, 1.2))),
  done: () => play((t) => [0, 2, 4, 5, 7].forEach((s, i) => bell(g!.sfx, penta(s, 72), t + i * 0.11, 0.08, 2))),
  // Soft two-note chime when parking at a place
  arrive: () =>
    play((t) => {
      bell(g!.sfx, penta(3, 72), t, 0.05, 1.8)
      bell(g!.sfx, penta(5, 72), t + 0.14, 0.05, 2.2)
    }),
}

// Silence everything when the island closes
export function stopSound() {
  clearTimeout(birdTimer)
  if (g) {
    const t = g.ctx.currentTime
    g.sfx.gain.setTargetAtTime(0, t, 0.05)
    g.ambience.gain.setTargetAtTime(0, t, 0.1)
    fadeMusic(false)
  }
}

// Tab hidden: fade everything down, then pause; visible again: carry on
// (the music fades back in if it was on)
let suspendTimer: ReturnType<typeof setTimeout> | undefined
export function pauseAudio(paused: boolean) {
  if (!g) return
  clearTimeout(suspendTimer)
  if (paused) {
    const t = g.ctx.currentTime
    g.sfx.gain.setTargetAtTime(0, t, 0.15)
    g.ambience.gain.setTargetAtTime(0, t, 0.15)
    fadeMusic(false)
    suspendTimer = setTimeout(() => void g?.ctx.suspend(), FADE_OUT * 1000 + 120)
  } else syncAudio()
}
