import { useGame } from './game'

// Tiny synthesized sounds (no audio files): an engine hum that follows the
// rover's speed, plus short blips for tokens, bugs and the ghost. Off by
// default; the audio context only starts after the visitor turns sound on.

let ctx: AudioContext | null = null
let engineOsc: OscillatorNode | null = null
let engineGain: GainNode | null = null

function audio(): AudioContext | null {
  if (!useGame.getState().sound) return null
  if (!ctx) {
    try {
      ctx = new AudioContext()
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 420
      engineOsc = ctx.createOscillator()
      engineOsc.type = 'sawtooth'
      engineOsc.frequency.value = 50
      engineGain = ctx.createGain()
      engineGain.gain.value = 0
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination)
      engineOsc.start()
    } catch {
      ctx = null
      return null
    }
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

// Called every frame by the rover
export function engine(speed: number) {
  const a = useGame.getState().sound ? audio() : null
  if (!a || !engineOsc || !engineGain) {
    if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
    return
  }
  const s = Math.min(1, Math.abs(speed) / 15)
  engineOsc.frequency.setTargetAtTime(48 + s * 70, a.currentTime, 0.08)
  engineGain.gain.setTargetAtTime(0.015 + s * 0.035, a.currentTime, 0.1)
}

function blip(notes: number[], type: OscillatorType = 'sine', step = 0.07, volume = 0.08) {
  const a = audio()
  if (!a) return
  notes.forEach((f, i) => {
    const o = a.createOscillator()
    const g = a.createGain()
    o.type = type
    o.frequency.value = f
    const t = a.currentTime + i * step
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(volume, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + step * 2.2)
    o.connect(g).connect(a.destination)
    o.start(t)
    o.stop(t + step * 2.5)
  })
}

export const sfx = {
  token: () => blip([880, 1320]),
  bug: () => blip([300, 200, 520], 'square', 0.06, 0.05),
  ghost: () => blip([660, 520, 390, 260], 'triangle', 0.09),
  done: () => blip([523, 659, 784, 1046], 'sine', 0.1),
}

// Silence the hum when the island closes
export function stopSound() {
  if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02)
}
