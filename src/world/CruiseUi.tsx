import { useEffect, useState } from 'react'
import { landmarkById } from './landmarks'
import { useWorld } from './store'

// Cruise mode on screen: starting it (the button, or on its own after a
// while with no input, once per visit), stopping it on any key, click or
// touch, the "you're cruising" note and a card for each place it passes.

const AUTO_DONE = 'island-cruise-auto'
const IDLE = 20 // seconds before cruise starts by itself
const IDLE_AT_PLACE = 45 // ...longer when parked at a place (reading its card)

function autoDone() {
  try {
    return sessionStorage.getItem(AUTO_DONE) === '1'
  } catch {
    return true
  }
}

function useCruiseControls() {
  const cruise = useWorld((s) => s.cruise)

  // Any key, click or touch takes the wheel back straight away
  useEffect(() => {
    if (!cruise) return
    const stop = () => useWorld.getState().setCruise(false)
    // Wait a moment so the click that started it doesn't also stop it
    const t = setTimeout(() => {
      window.addEventListener('keydown', stop)
      window.addEventListener('pointerdown', stop)
    }, 300)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', stop)
      window.removeEventListener('pointerdown', stop)
    }
  }, [cruise])

  // Idle timer: paused while something is open to read or type in
  useEffect(() => {
    if (autoDone()) return
    let idle = 0
    const reset = () => {
      idle = 0
    }
    const events = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    const timer = setInterval(() => {
      const w = useWorld.getState()
      if (w.cruise || w.welcomeOpen || w.chatOpen || w.noteOpen || w.placesOpen || document.hidden) {
        idle = 0
        return
      }
      idle += 1
      if (idle >= (w.nearby ? IDLE_AT_PLACE : IDLE) && !autoDone()) {
        try {
          sessionStorage.setItem(AUTO_DONE, '1')
        } catch {
          // ignore
        }
        // On its own it never turns the music on; that needs a click
        w.setCruise(true)
        clearInterval(timer)
      }
    }, 1000)
    return () => {
      clearInterval(timer)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [])
}

export default function CruiseUi() {
  useCruiseControls()
  const cruise = useWorld((s) => s.cruise)
  const nearby = useWorld((s) => s.nearby)
  // The note fades after a few seconds; the place card shows for ~5 s
  const [note, setNote] = useState(false)
  const [card, setCard] = useState<string | null>(null)
  useEffect(() => {
    if (!cruise) return
    setNote(true)
    const t = setTimeout(() => setNote(false), 5000)
    return () => clearTimeout(t)
  }, [cruise])
  useEffect(() => {
    if (!cruise || !nearby) return
    setCard(nearby)
    const t = setTimeout(() => setCard(null), 5000)
    return () => clearTimeout(t)
  }, [cruise, nearby])

  const place = card ? landmarkById.get(card) : undefined
  return (
    <>
      <div
        className={`pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full border border-[#C2A366]/70 bg-[rgba(250,245,232,0.82)] whitespace-nowrap px-4 py-1.5 text-xs font-medium text-[#2F2A24] shadow-md backdrop-blur transition-opacity duration-1000 sm:text-sm ${
          cruise ? (note ? 'opacity-100' : 'opacity-45') : 'opacity-0'
        }`}
        aria-hidden={!cruise}
      >
        <span className="sm:hidden">Cruising · tap to drive</span>
        <span className="hidden sm:inline">Cruising · press any key or tap to take the wheel</span>
      </div>
      <div
        className={`pointer-events-none absolute bottom-10 left-1/2 w-[min(88vw,380px)] -translate-x-1/2 rounded-2xl border border-[#C2A366] bg-[rgba(250,245,232,0.88)] px-5 py-3 text-center text-[#2F2A24] shadow-lg backdrop-blur transition-all duration-700 ${
          cruise && place ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
        }`}
        aria-live="polite"
      >
        {place && (
          <>
            <p className="text-base font-bold">{place.title}</p>
            <p className="mt-0.5 text-sm text-[#5b5247]">{place.tagline}</p>
          </>
        )}
      </div>
    </>
  )
}
