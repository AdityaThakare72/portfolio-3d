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
export const roverPose = { x: 0, y: 0, z: 11, yaw: 0 }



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
  // Waiting for Tok's answer (Tok's face shows it thinking)
  tokThinking: boolean
  setTokThinking: (on: boolean) => void
  // Cruise mode: the van drives the loop by itself with film-style shots
  cruise: boolean
  setCruise: (on: boolean) => void
  // The "take a two-minute breather" welcome card, once per visit
  welcomeOpen: boolean
  setWelcomeOpen: (open: boolean) => void
  // "Leave a note" form on the island
  noteOpen: boolean
  // Put the car at an exact spot (development tests only)
  placeCar: { x: number; z: number; yaw: number } | null
  // "Reset car" button: put the car back on the road
  resetCar: boolean
  requestResetCar: () => void
  clearResetCar: () => void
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
  tokThinking: false,
  setTokThinking: (tokThinking) => set({ tokThinking }),
  cruise: false,
  setCruise: (cruise) => set({ cruise }),
  welcomeOpen: false,
  setWelcomeOpen: (welcomeOpen) => set({ welcomeOpen }),
  noteOpen: false,
  placeCar: null,
  resetCar: false,
  requestResetCar: () => set({ resetCar: true }),
  clearResetCar: () => set({ resetCar: false }),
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

// Development only: lets browser tests read and set where the car is
if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as {
    __roverPose: typeof roverPose
    __placeCar: (x: number, z: number, yaw: number) => void
  }
  w.__roverPose = roverPose
  w.__placeCar = (x, z, yaw) => useWorld.setState({ placeCar: { x, z, yaw } })
}

// Tree crowns as rough spheres, filled in by Trees.tsx, so the camera can
// keep out of the leaves when it swings round the van
export const crowns: { x: number; y: number; z: number; r: number }[] = []
