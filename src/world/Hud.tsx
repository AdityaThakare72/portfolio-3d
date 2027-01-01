import { useEffect, useRef, useState } from 'react'
import { AVAILABILITY, HEADLINE, SUMMARY, nodeById, type Node } from '../data/portfolio'
import NoteForm from '../components/page/NoteForm'
import { useNotesEnabled } from '../hooks/notes'
import { useView } from '../hooks/useView'
import { BUG_COUNT, TOKEN_COUNT, useGame } from './game'
import { MUSIC_CREDIT, setMusicDeclined, syncAudio } from './sound'
import GuideChat from './GuideChat'
import { landmarkById, landmarks } from './landmarks'
import { useWorld } from './store'
import Welcome from './Welcome'
import CruiseUi from './CruiseUi'
import { startCruiseFromButton } from './cruise'
import { isNight, skipDay } from './daylight'

// ☾ brings the night on, ☀ brings the morning back (the day also turns by itself)
function DayButton() {
  const [night, setNight] = useState(isNight)
  useEffect(() => {
    const t = setInterval(() => setNight(isNight()), 500)
    return () => clearInterval(t)
  }, [])
  return (
    <button
      type="button"
      onClick={() => {
        skipDay()
        setNight(isNight())
      }}
      aria-label={night ? 'Skip to morning' : 'Skip to night'}
      title={night ? 'Skip to morning' : 'Skip to night'}
      className="cursor-pointer rounded-full px-2 py-0.5 pointer-coarse:px-2.5 pointer-coarse:py-2 text-base leading-none text-slate-500 transition-colors hover:bg-slate-100"
    >
      {night ? '☀' : '☾'}
    </button>
  )
}

const btn =
  'pointer-events-auto inline-flex cursor-pointer items-center justify-center rounded-full pointer-coarse:min-h-10 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-slate-800 shadow-md backdrop-blur transition hover:bg-white sm:px-3.5 sm:text-sm'

const prNumber = (n: Node) => n.links?.source?.match(/pull\/(\d+)/)?.[1]

// Where "Read more" goes on the readable page
function pageSection(n: Node) {
  if (n.type === 'project') return `project-${n.id}`
  if (n.kind === 'oss') return 'open-source'
  if (n.kind === 'education') return 'education'
  return 'experience'
}

function NodeBlock({ n }: { n: Node }) {
  const link = 'font-semibold text-sky-700 hover:underline'
  if (n.kind === 'education') {
    return (
      <p className="text-sm text-slate-700">
        <span className="font-semibold text-slate-900">{n.label}</span>: {n.description}
      </p>
    )
  }
  const pr = prNumber(n)
  return (
    <div>
      <h3 className="font-semibold text-slate-900">
        {n.role && n.kind === 'experience' ? `${n.role} · ${n.label}` : n.label}
        {pr && <span className="font-normal text-slate-500"> #{pr}</span>}
        {n.prStatus && (
          <span
            className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${
              n.prStatus === 'merged' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
            }`}
          >
            {n.prStatus === 'merged' ? 'Merged' : 'Open, awaiting review'}
          </span>
        )}
        {n.status === 'in-progress' && (
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">In progress</span>
        )}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-700">{n.description}</p>
      {n.highlights && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {n.highlights.slice(0, 3).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      {n.story && <p className="mt-2 text-sm text-slate-700"><span className="font-semibold text-slate-900">The proof:</span> {n.story.outcome}</p>}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {n.links?.live && (
          <a href={n.links.live} target="_blank" rel="noreferrer" className={link}>
            Live demo ↗
          </a>
        )}
        {n.links?.source && (
          <a href={n.links.source} target="_blank" rel="noreferrer" className={link}>
            {pr ? `PR #${pr}` : 'Source code'} ↗
          </a>
        )}
        <button type="button" onClick={() => useView.getState().setView('page', pageSection(n))} className={`cursor-pointer ${link}`}>
          Read on the page →
        </button>
      </div>
    </div>
  )
}

function InfoCard() {
  const nearby = useWorld((s) => s.nearby)
  const l = nearby ? landmarkById.get(nearby) : undefined
  // On phones the card starts folded so the island stays visible
  const narrow = () => window.innerWidth < 640
  const [collapsed, setCollapsed] = useState(narrow)
  useEffect(() => setCollapsed(narrow()), [nearby])
  if (!l) return null
  const items = l.nodeIds.map((id) => nodeById.get(id)).filter((n): n is Node => !!n)
  return (
    <section
      aria-live="polite"
      className="pointer-events-auto absolute inset-x-3 top-24 max-h-[42vh] overflow-y-auto rounded-2xl bg-white/95 p-4 shadow-xl backdrop-blur sm:inset-x-auto sm:right-4 sm:top-20 sm:max-h-[70vh] sm:w-[380px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{l.title}</h2>
          <p className="text-xs text-slate-500">{l.tagline}</p>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
        >
          {collapsed ? 'Show' : 'Hide'}
        </button>
      </div>
      {!collapsed && (
        <div className="mt-3 space-y-4">
          {l.id === 'home' && (
            <div>
              <p className="font-semibold text-sky-700">Aditya Thakare · {HEADLINE}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{SUMMARY}</p>
              <p className="mt-2 text-xs font-medium text-amber-700">{AVAILABILITY}</p>
              <LeaveNoteButton />
            </div>
          )}
          {items.map((n) => (
            <NodeBlock key={n.id} n={n} />
          ))}
        </div>
      )}
    </section>
  )
}

function LeaveNoteButton() {
  const enabled = useNotesEnabled()
  const setNoteOpen = useWorld((s) => s.setNoteOpen)
  if (!enabled) return null
  return (
    <button
      type="button"
      onClick={() => setNoteOpen(true)}
      className="mt-3 cursor-pointer rounded-full bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-800"
    >
      ✉ Leave Aditya a note
    </button>
  )
}

function NoteModal() {
  const open = useWorld((s) => s.noteOpen)
  const setOpen = useWorld((s) => s.setNoteOpen)
  if (!open) return null
  return (
    <div
      className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      <div
        role="dialog"
        aria-label="Leave a note"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Leave a note</h2>
          <button type="button" onClick={() => setOpen(false)} className="cursor-pointer rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">
            Close
          </button>
        </div>
        <NoteForm from="island" light />
      </div>
    </div>
  )
}

function Places({ onClose }: { onClose: () => void }) {
  const teleport = useWorld((s) => s.teleport)
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Places">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Jump to a place</h2>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">
            Close
          </button>
        </div>
        <ul className="mt-3 space-y-1">
          {landmarks.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => {
                  teleport(l.id)
                  onClose()
                }}
                className="w-full cursor-pointer rounded-xl px-3 py-2 text-left hover:bg-sky-50"
              >
                <span className="block font-semibold text-slate-900">{l.title}</span>
                <span className="block text-xs text-slate-500">{l.tagline}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

// On-screen joystick for touch screens: up/down drives, left/right steers
// Shape a stick axis: a small dead zone so a resting thumb doesn't creep,
// then a gentle curve so small moves steer finely and full tilt is still full
function shape(v: number, power: number) {
  const DEAD = 0.12
  const a = Math.abs(v)
  if (a < DEAD) return 0
  return Math.sign(v) * Math.pow((a - DEAD) / (1 - DEAD), power)
}

// A floating joystick: touch anywhere in the lower-left of the screen and it
// appears under the thumb; let go and it settles back in the corner. The rest
// of the screen is for looking around.
function Joystick() {
  const setTouch = useWorld((s) => s.setTouch)
  const [base, setBase] = useState<{ x: number; y: number } | null>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const active = useRef<number | null>(null)
  const centre = useRef({ x: 0, y: 0 })
  const R = 56
  const move = (e: React.PointerEvent) => {
    if (active.current !== e.pointerId) return
    let x = e.clientX - centre.current.x
    let y = e.clientY - centre.current.y
    const d = Math.hypot(x, y)
    if (d > R) {
      x = (x / d) * R
      y = (y / d) * R
    }
    setKnob({ x, y })
    setTouch({ throttle: shape(-y / R, 1.2), steer: shape(-x / R, 1.6) })
  }
  const end = (e: React.PointerEvent) => {
    if (active.current !== e.pointerId) return
    active.current = null
    setBase(null)
    setKnob({ x: 0, y: 0 })
    setTouch({ throttle: 0, steer: 0 })
  }
  // Settle back if the joystick goes away mid-drive (chat opened, cruise)
  useEffect(() => () => setTouch({ throttle: 0, steer: 0 }), [setTouch])
  return (
    <div
      onPointerDown={(e) => {
        if (active.current !== null) return
        active.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        // Keep the whole ring on screen
        const x = Math.max(R + 16, Math.min(window.innerWidth - R - 16, e.clientX))
        const y = Math.max(R + 16, Math.min(window.innerHeight - R - 16, e.clientY))
        centre.current = { x, y }
        setBase({ x, y })
        move(e)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      aria-label="Drive joystick"
      className="pointer-events-auto absolute bottom-0 left-0 h-[45%] w-1/2 touch-none select-none"
    >
      <div
        className={`fixed h-36 w-36 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70 backdrop-blur transition-opacity ${
          base ? 'bg-white/30 opacity-100' : 'bg-white/20 opacity-70'
        }`}
        // Under the thumb while held, otherwise resting in the corner
        style={base ? { left: base.x, top: base.y } : { left: 96, top: 'calc(100% - 96px)' }}
      >
        <div
          className="absolute left-1/2 top-1/2 h-16 w-16 rounded-full bg-white/90 shadow-lg"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
      </div>
    </div>
  )
}

// Score pill: tokens, bugs fixed, ghosts caught, plus the sound toggle
// Score pill: tokens, bugs fixed, ghosts caught, plus sound, music and
// quality toggles
function Score() {
  const tokens = useGame((s) => s.tokens.length)
  const bugs = useGame((s) => s.bugs.length)
  const ghosts = useGame((s) => s.ghosts)
  const sound = useGame((s) => s.sound)
  const music = useGame((s) => s.music)
  const quality = useGame((s) => s.quality)
  const chosen = useGame((s) => s.qualityChosen)
  // The counters only appear once someone has started playing, so they
  // aren't mistaken for stats about Aditya
  const playing = tokens + bugs + ghosts > 0
  const toggle = 'cursor-pointer rounded-full px-2 py-0.5 pointer-coarse:px-2.5 pointer-coarse:py-2 hover:bg-slate-100'
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-white/90 py-1 pl-3 pr-1 text-xs font-semibold text-slate-700 shadow-md backdrop-blur sm:text-sm">
      {playing && (
        <>
          <span title="Tokens collected">🪙 {tokens}/{TOKEN_COUNT}</span>
          <span className="text-slate-300">·</span>
          <span title="Bugs fixed">🐞 {bugs}/{BUG_COUNT}</span>
          {ghosts > 0 && (
            <>
              <span className="text-slate-300">·</span>
              <span title="Hallucinations caught">👻 {ghosts}</span>
            </>
          )}
          <span className="mx-1 h-4 w-px bg-slate-200" />
        </>
      )}
      <span className="group relative">
        <button
          type="button"
          onClick={() => {
            useGame.getState().setMusic(!music)
            setMusicDeclined(music)
            syncAudio()
          }}
          aria-pressed={music}
          aria-label={music ? 'Turn music off' : 'Turn music on'}
          className={`cursor-pointer rounded-full px-2 py-0.5 pointer-coarse:px-2.5 pointer-coarse:py-2 text-base leading-none transition-colors ${
            music ? 'music-playing bg-[#e8f0e2] text-[#4f7556] ring-1 ring-[#C2A366]' : 'text-slate-400 hover:bg-slate-100'
          }`}
        >
          ♫
        </button>
        {/* Always-there credit for the track */}
        <span
          role="tooltip"
          className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#2F2A24]/90 px-2 py-1 text-[11px] font-medium text-[#FAF5E8] opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
        >
          {MUSIC_CREDIT.title} — {MUSIC_CREDIT.artist}
        </span>
      </span>
      <DayButton />
      <button
        type="button"
        onClick={() => {
          useGame.getState().setSound(!sound)
          syncAudio()
        }}
        aria-pressed={sound}
        aria-label={sound ? 'Turn sound off' : 'Turn sound on'}
        title={sound ? 'Sound on (wind, waves, effects)' : 'Sound off'}
        className={toggle}
      >
        {sound ? '🔊' : '🔇'}
      </button>
      <button
        type="button"
        // Auto → High → Low → Auto
        onClick={() => useGame.getState().chooseQuality(!chosen ? 'high' : quality === 'high' ? 'low' : 'auto')}
        aria-label={`Graphics quality: ${chosen ? (quality === 'high' ? 'high' : 'low') : 'automatic'}. Click to change.`}
        title={
          chosen
            ? quality === 'high'
              ? 'High quality (click for low)'
              : 'Low quality (click for automatic)'
            : `Automatic quality, currently ${quality} (click for high)`
        }
        className={`${toggle} text-[11px] font-bold text-slate-500 sm:text-xs`}
      >
        {chosen ? (quality === 'high' ? 'HQ' : 'LQ') : 'Auto'}
      </button>
    </div>
  )
}

function Toast() {
  const toast = useGame((s) => s.toast)
  if (!toast) return null
  return (
    <div
      key={toast.id}
      role="status"
      className="absolute bottom-48 left-1/2 z-20 w-max max-w-[min(92vw,560px)] -translate-x-1/2 rounded-2xl bg-slate-900/85 px-4 py-2 text-center text-sm font-semibold text-white shadow-lg sm:bottom-40"
    >
      {toast.text}
    </div>
  )
}

export default function Hud() {
  const places = useWorld((s) => s.placesOpen)
  const setPlaces = useWorld((s) => s.setPlacesOpen)
  const chatOpen = useWorld((s) => s.chatOpen)
  const setChatOpen = useWorld((s) => s.setChatOpen)
  const toast = useGame((s) => s.toast)
  const [hint, setHint] = useState(true)
  const welcome = useWorld((s) => s.welcomeOpen)
  const cruise = useWorld((s) => s.cruise)
  const touchScreen = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

  // Hide the hint once they start driving (counting from when the welcome
  // card is gone)
  useEffect(() => {
    if (welcome) return
    const off = () => setHint(false)
    window.addEventListener('keydown', off, { once: true })
    const unsub = useWorld.subscribe((s) => {
      if (s.touch.throttle !== 0 || s.teleportTo) setHint(false)
    })
    const t = setTimeout(off, 12000)
    return () => {
      window.removeEventListener('keydown', off)
      unsub()
      clearTimeout(t)
    }
  }, [welcome])

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      <div
        className={`absolute inset-x-2 top-3 flex items-center justify-between gap-1 transition-opacity duration-700 sm:inset-x-3 sm:gap-2 ${
          cruise ? 'pointer-events-none opacity-0 [&_*]:!pointer-events-none' : ''
        }`}
      >
        <div className="flex items-center gap-1">
        <button type="button" onClick={() => useView.getState().setView('page')} className={btn}>
          ← <span className="sm:hidden">Page</span>
          <span className="hidden sm:inline">Back to page</span>
        </button>
        <button
          type="button"
          onClick={() => useWorld.getState().requestResetCar()}
          title="Put the car back on the road (or press R)"
          aria-label="Reset car"
          className={btn}
        >
          ↺<span className="hidden sm:inline"> Reset car</span>
        </button>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setChatOpen(!chatOpen)}
            className={`${btn} !bg-[#6E9475] !text-[#FAF5E8] hover:!bg-[#5f8466]`}
          >
            <span className="sm:hidden">Tok</span>
            <span className="hidden sm:inline">Ask Tok</span>
          </button>
          <button type="button" onClick={startCruiseFromButton} className={btn} title="Sit back: the van drives the loop by itself">
            <span aria-hidden="true">▶</span>
            <span className="hidden sm:inline"> Cruise</span>
            <span className="sr-only sm:hidden">Cruise</span>
          </button>
          <button type="button" onClick={() => setPlaces(true)} className={btn}>
            Places
          </button>
          <a href="/Aditya_Thakare_Resume_AI_Engineer.pdf" download className={`${btn} !bg-sky-700 !text-white hover:!bg-sky-800`}>
            Resume
          </a>
        </div>
      </div>

      <div
        className={`absolute left-3 top-14 transition-opacity duration-700 xl:left-1/2 xl:top-3.5 xl:-translate-x-1/2 ${
          cruise ? 'opacity-0 [&_*]:!pointer-events-none' : ''
        }`}
      >
        <Score />
      </div>
      <Toast />

      {!welcome && !cruise && !(touchScreen && chatOpen) && <InfoCard />}

      {hint && !welcome && !cruise && !chatOpen && !toast && (
        <div className="absolute bottom-44 left-1/2 w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl bg-slate-900/80 px-4 py-3 text-center text-sm text-white shadow-lg sm:bottom-8">
          {touchScreen
            ? 'Touch the lower left and drag to drive. Drag anywhere else to look around the van.'
            : 'Drive with W A S D or the arrow keys; drag the view (or press C) to look around the van.'}{' '}
          Park next to a
          building to read about it, open <span className="font-semibold">Places</span> to jump straight there, or
          ask <span className="font-semibold">Tok</span>, the little robot, anything about Aditya. Gold coins and bugs along
          the way are a small game. Tap ♫ for calm music.
        </div>
      )}

      {touchScreen && !chatOpen && !welcome && !cruise && <Joystick />}
      <CruiseUi />
      <GuideChat />
      {places && <Places onClose={() => setPlaces(false)} />}
      <NoteModal />
      <Welcome />
    </div>
  )
}
