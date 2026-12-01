import { create } from 'zustand'

// Shared state for the 3D world. This file is tiny and imported by the
// readable page too (to jump to a landmark), so it must not import three.js.

export interface Controls {
  // -1..1: back / forward
  throttle: number
  // -1..1: right / left
  steer: number
}

export interface ChatMessage {
  role: 'visitor' | 'tok'
  text: string
  // Island place the answer points at ("Take me there")
  place?: string
}

// Where the rover is, written every frame by the rover and read by Tok.
// A plain object (not state) so it doesn't re-render anything.
export const roverPose = { x: 0, z: 11, yaw: 0 }

interface WorldState {
  // Landmark the rover is parked at, if any (shows its info card)
  nearby: string | null
  // Landmark to drop the rover at on the next frame
  teleportTo: string | null
  // Landmarks to mark with a light beam (from the job matcher)
  highlighted: string[]
  // Touch joystick input; the keyboard is read separately
  touch: Controls
  // Tok's chat panel and conversation (kept while the panel is closed)
  chatOpen: boolean
  chat: ChatMessage[]
  setChatOpen: (open: boolean) => void
  // "Leave a note" form on the island
  noteOpen: boolean
  // The Places list (jump to a place)
  placesOpen: boolean
  setPlacesOpen: (open: boolean) => void
  setNoteOpen: (open: boolean) => void
  addChat: (m: ChatMessage) => void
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
  chatOpen: false,
  chat: [],
  setChatOpen: (chatOpen) => set({ chatOpen }),
  noteOpen: false,
  placesOpen: false,
  setPlacesOpen: (placesOpen) => set({ placesOpen }),
  setNoteOpen: (noteOpen) => set({ noteOpen }),
  addChat: (m) => set((s) => ({ chat: [...s.chat, m] })),
  setNearby: (nearby) => set({ nearby }),
  teleport: (teleportTo) => set({ teleportTo }),
  clearTeleport: () => set({ teleportTo: null }),
  setHighlighted: (highlighted) => set({ highlighted }),
  setTouch: (touch) => set({ touch }),
}))
