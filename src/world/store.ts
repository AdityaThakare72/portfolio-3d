import { create } from 'zustand'

// Shared state for the 3D world. This file is tiny and imported by the
// readable page too (to jump to a landmark), so it must not import three.js.

export interface Controls {
  // -1..1: back / forward
  throttle: number
  // -1..1: right / left
  steer: number
}

interface WorldState {
  // Landmark the rover is parked at, if any (shows its info card)
  nearby: string | null
  // Landmark to drop the rover at on the next frame
  teleportTo: string | null
  // Landmarks to mark with a light beam (from the job matcher)
  highlighted: string[]
  // Touch joystick input; the keyboard is read separately
  touch: Controls
  setNearby: (id: string | null) => void
  teleport: (id: string) => void
  clearTeleport: () => void
  setHighlighted: (ids: string[]) => void
  setTouch: (c: Controls) => void
}

export const useWorld = create<WorldState>((set) => ({
  nearby: null,
  teleportTo: null,
  highlighted: [],
  touch: { throttle: 0, steer: 0 },
  setNearby: (nearby) => set({ nearby }),
  teleport: (teleportTo) => set({ teleportTo }),
  clearTeleport: () => set({ teleportTo: null }),
  setHighlighted: (highlighted) => set({ highlighted }),
  setTouch: (touch) => set({ touch }),
}))
