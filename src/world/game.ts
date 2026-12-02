import { create } from 'zustand'

// The small game on the island: tokens to collect, bugs to fix, a
// hallucination ghost to catch. Progress is kept in this browser only
// (localStorage), as a convenience; everything works without it.

const KEY = 'island-progress-v2'
// The first island's progress: only the settings carry over (the coins and
// bugs moved when the island was rebuilt)
const OLD_KEY = 'island-progress-v1'

interface Saved {
  tokens: number[]
  bugs: number[]
  ghosts: number
  // Sound effects + ambience (wind, waves, birds)
  sound: boolean
  // The calm background music
  music: boolean
  // 'low' turns off shadows and lowers the resolution for weaker devices
  quality: 'high' | 'low'
  // false = "Auto": the island picks and may drop to low on its own
  qualityChosen: boolean
}

// Phones and small screens start on low quality unless the visitor chooses
const weakDevice = () => {
  try {
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 640
  } catch {
    return false
  }
}

function load(): Saved {
  try {
    const old = localStorage.getItem(OLD_KEY)
    if (old && !localStorage.getItem(KEY)) {
      const o = JSON.parse(old) as Partial<Saved>
      localStorage.setItem(
        KEY,
        JSON.stringify({ sound: o.sound === true, music: o.music === true, quality: o.quality, qualityChosen: o.qualityChosen === true }),
      )
      localStorage.removeItem(OLD_KEY)
    }
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as Partial<Saved>
      return {
        tokens: Array.isArray(s.tokens) ? s.tokens.filter((n) => typeof n === 'number') : [],
        bugs: Array.isArray(s.bugs) ? s.bugs.filter((n) => typeof n === 'number') : [],
        ghosts: typeof s.ghosts === 'number' ? s.ghosts : 0,
        sound: s.sound === true,
        music: s.music === true,
        qualityChosen: s.qualityChosen === true,
        quality: s.qualityChosen === true ? (s.quality === 'low' ? 'low' : 'high') : weakDevice() ? 'low' : 'high',
      }
    }
  } catch {
    // private mode or blocked storage: start fresh
  }
  return {
    tokens: [],
    bugs: [],
    ghosts: 0,
    sound: false,
    music: false,
    quality: weakDevice() ? 'low' : 'high',
    qualityChosen: false,
  }
}

function save(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // ignore
  }
}

export const TOKEN_COUNT = 24
export const BUG_COUNT = 6

// Visitors who ask their device for less motion get calmer camera moves
const prefersReducedMotion = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

interface GameState extends Saved {
  reducedMotion: boolean
  setMusic: (on: boolean) => void
  // Automatic change (slow device); keeps the label on "Auto"
  setQuality: (q: 'high' | 'low') => void
  // The visitor's own pick from the top bar
  chooseQuality: (mode: 'auto' | 'high' | 'low') => void
  toast: { text: string; id: number } | null
  collectToken: (i: number) => void
  fixBug: (i: number) => void
  catchGhost: () => void
  setSound: (on: boolean) => void
  showToast: (text: string, ms?: number) => void
  reset: () => void
}

let toastId = 0
let toastTimer: ReturnType<typeof setTimeout> | undefined

export const useGame = create<GameState>((set, get) => {
  const persist = () => {
    const { tokens, bugs, ghosts, sound, music, quality, qualityChosen } = get()
    save({ tokens, bugs, ghosts, sound, music, quality, qualityChosen })
  }
  return {
    ...load(),
    reducedMotion: prefersReducedMotion(),
    toast: null,
    showToast: (text, ms = 3200) => {
      clearTimeout(toastTimer)
      set({ toast: { text, id: ++toastId } })
      toastTimer = setTimeout(() => set({ toast: null }), ms)
    },
    collectToken: (i) => {
      if (get().tokens.includes(i)) return
      const tokens = [...get().tokens, i]
      set({ tokens })
      persist()
      if (tokens.length === TOKEN_COUNT) {
        get().showToast('All tokens collected: context window full! Your rover is now gold. 🏆')
      } else if (tokens.length === 1) {
        get().showToast(`A little game: collect all ${TOKEN_COUNT} 🪙 tokens for a gold rover, and fix the 🐞 bugs on the way.`, 6500)
      }
    },
    fixBug: (i) => {
      if (get().bugs.includes(i)) return
      const bugs = [...get().bugs, i]
      set({ bugs })
      persist()
      get().showToast(
        bugs.length === BUG_COUNT
          ? 'All bugs fixed. Ship it! 🚀'
          : bugs.length === 1 && get().tokens.length === 0
            ? `Bug fixed! A little game: fix all ${BUG_COUNT} 🐞 and collect the 🪙 tokens.`
            : `Bug fixed! ${BUG_COUNT - bugs.length} left.`,
        bugs.length === 1 && get().tokens.length === 0 ? 6500 : 3200,
      )
    },
    catchGhost: () => {
      set({ ghosts: get().ghosts + 1 })
      persist()
      get().showToast('Hallucination caught: no source, no claim. 👻')
    },
    setSound: (sound) => {
      set({ sound })
      persist()
    },
    setMusic: (music) => {
      set({ music })
      persist()
    },
    setQuality: (quality) => {
      set({ quality })
      persist()
    },
    chooseQuality: (mode) => {
      if (mode === 'auto') set({ qualityChosen: false, quality: weakDevice() ? 'low' : 'high' })
      else set({ qualityChosen: true, quality: mode })
      persist()
    },
    reset: () => {
      set({ tokens: [], bugs: [], ghosts: 0 })
      persist()
    },
  }
})
