import { useEffect, useRef, useState } from 'react'
import { useGame } from './game'
import { MUSIC_CREDIT, setMusicDeclined, syncAudio } from './sound'
import { useWorld } from './store'

// "Take a two-minute breather": a soft card over the live island the first
// time someone opens it in a visit (sessionStorage, so a reload or coming
// back later in the same visit doesn't show it again). One button turns the
// music on, the other carries on in silence.

const SEEN = 'island-welcome-seen'

function seen() {
  try {
    return sessionStorage.getItem(SEEN) === '1'
  } catch {
    return false
  }
}

function Headphones() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" strokeLinecap="round" />
      <rect x="3" y="14" width="4.5" height="6.5" rx="1.8" />
      <rect x="16.5" y="14" width="4.5" height="6.5" rx="1.8" />
    </svg>
  )
}

export default function Welcome() {
  const open = useWorld((s) => s.welcomeOpen)
  const setOpen = useWorld((s) => s.setWelcomeOpen)
  const [leaving, setLeaving] = useState(false)
  const primary = useRef<HTMLButtonElement>(null)

  // Once per visit
  useEffect(() => {
    if (!seen()) setOpen(true)
  }, [setOpen])

  useEffect(() => {
    if (open) primary.current?.focus()
  }, [open])

  if (!open) return null

  const close = (music: boolean) => {
    if (leaving) return
    try {
      sessionStorage.setItem(SEEN, '1')
    } catch {
      // private mode: it just shows again next time
    }
    useGame.getState().setMusic(music)
    setMusicDeclined(!music)
    // Inside the click, so the browser lets the audio start
    syncAudio()
    setLeaving(true)
    setTimeout(() => {
      setOpen(false)
      setLeaving(false)
    }, 400)
  }

  return (
    <div
      className={`pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#2f2a24]/10 p-4 transition-opacity duration-[400ms] ${
        leaving ? 'opacity-0' : 'opacity-100'
      }`}
      onKeyDown={(e) => {
        // Keep the driving keys from moving the van behind the card
        e.stopPropagation()
        if (e.key === 'Escape') close(false)
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        className="w-[min(92vw,440px)] rounded-2xl border border-[#C2A366] bg-[rgba(250,245,232,0.88)] px-6 py-7 text-center text-[#2F2A24] shadow-[0_18px_50px_rgba(47,42,36,0.22)] backdrop-blur-[10px] sm:px-8"
      >
        <p className="text-[11px] font-semibold tracking-[0.18em] text-[#8a7445]">A QUIET LITTLE DETOUR</p>
        <h2 id="welcome-title" className="mt-2 text-2xl font-bold sm:text-[1.7rem]">
          Take a two-minute breather.
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[#4a4239]">
          Days get loud and fast. If you can, put on your earphones, slow down for a moment, and take a quiet drive
          around my world—let's get to know each other at your own pace.
        </p>
        <button
          ref={primary}
          type="button"
          onClick={() => close(true)}
          className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#6E9475] px-5 py-2.5 font-semibold text-[#FAF5E8] shadow-md transition hover:bg-[#5f8466] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2A366]"
        >
          <Headphones />
          Put on earphones &amp; explore
        </button>
        <div>
          <button
            type="button"
            onClick={() => close(false)}
            className="mt-3 cursor-pointer text-sm text-[#6b6156] underline-offset-4 hover:underline"
          >
            Continue quietly
          </button>
        </div>
        <p className="mt-5 text-[11px] text-[#8b8175]">
          Music: "{MUSIC_CREDIT.title}" by {MUSIC_CREDIT.artist} ({MUSIC_CREDIT.source})
        </p>
      </section>
    </div>
  )
}
