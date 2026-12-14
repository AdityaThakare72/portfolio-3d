import { useEffect, useRef, useState } from 'react'
import { NOT_ENABLED, SUGGESTED, askGuide, guideEnabled, type GuideAnswer } from './guide'
import { landmarkById } from './landmarks'
import { useWorld } from './store'

const narrow = () => window.innerWidth < 640

export default function GuideChat() {
  const open = useWorld((s) => s.chatOpen)
  const chat = useWorld((s) => s.chat)
  const setOpen = useWorld((s) => s.setChatOpen)
  const addChat = useWorld((s) => s.addChat)
  const teleport = useWorld((s) => s.teleport)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    guideEnabled().then(setEnabled)
  }, [])

  // Keep the newest message in view
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [chat.length, busy, open])

  useEffect(() => {
    if (open && !narrow()) input.current?.focus()
  }, [open])

  if (!open) return null

  const reply = (a: GuideAnswer) => addChat({ role: 'tok', text: a.text, place: a.place })

  const askSuggested = (i: number) => {
    const s = SUGGESTED[i]
    addChat({ role: 'visitor', text: s.q })
    reply(s.answer())
  }

  const send = async () => {
    const q = text.trim().slice(0, 500)
    if (!q || busy) return
    setText('')
    const history = useWorld.getState().chat
    addChat({ role: 'visitor', text: q })
    if (!enabled) {
      reply(NOT_ENABLED)
      return
    }
    setBusy(true)
    useWorld.getState().setTokThinking(true)
    try {
      reply(await askGuide(q, history))
    } catch (e) {
      reply({ text: `${e instanceof Error ? e.message : 'Something went wrong.'} Try one of the suggested questions.` })
    } finally {
      setBusy(false)
      useWorld.getState().setTokThinking(false)
    }
  }

  const goTo = (place: string) => {
    teleport(place)
    // On phones, get out of the way so they can see where they landed
    if (narrow()) setOpen(false)
  }

  const asked = new Set(chat.filter((m) => m.role === 'visitor').map((m) => m.text))
  const chips = SUGGESTED.map((s, i) => ({ ...s, i })).filter((s) => !asked.has(s.q))

  return (
    <section
      role="dialog"
      aria-label="Chat with Tok"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex max-h-[62vh] flex-col rounded-t-2xl bg-white/95 shadow-2xl backdrop-blur sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-h-[min(70vh,560px)] sm:w-[370px] sm:rounded-2xl"
    >
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="font-bold text-slate-900">Tok, your guide</h2>
          <p className="text-xs text-slate-500">Ask anything about Aditya's work</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="cursor-pointer rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
        >
          Close
        </button>
      </header>

      <div ref={list} className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm" aria-live="polite">
        {chat.length === 0 && (
          <p className="rounded-2xl rounded-tl-sm bg-sky-50 px-3 py-2 text-slate-800">
            Hi, I'm Tok! I know Aditya's projects, his work and his open-source PRs, and I can drive you to
            any of them. Pick a question or type your own.
          </p>
        )}
        {chat.map((m, i) =>
          m.role === 'visitor' ? (
            <p key={i} className="ml-10 rounded-2xl rounded-tr-sm bg-sky-700 px-3 py-2 text-white">
              {m.text}
            </p>
          ) : (
            <div key={i} className="mr-6 rounded-2xl rounded-tl-sm bg-slate-100 px-3 py-2 text-slate-800">
              <p>{m.text}</p>
              {m.place && landmarkById.has(m.place) && (
                <button
                  type="button"
                  onClick={() => goTo(m.place!)}
                  className="mt-2 cursor-pointer rounded-full bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  Take me to {landmarkById.get(m.place)!.title} →
                </button>
              )}
            </div>
          ),
        )}
        {busy && (
          <p className="mr-6 inline-flex gap-1 rounded-2xl rounded-tl-sm bg-slate-100 px-3 py-3" aria-label="Tok is thinking">
            {[0, 1, 2].map((d) => (
              <span
                key={d}
                className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
                style={{ animationDelay: `${d * 0.15}s` }}
              />
            ))}
          </p>
        )}
      </div>

      {chips.length > 0 && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-2">
          {chips.map((s) => (
            <button
              key={s.q}
              type="button"
              onClick={() => askSuggested(s.i)}
              className="shrink-0 cursor-pointer rounded-full border border-sky-300 bg-white px-3 py-1 text-xs font-medium text-sky-800 hover:bg-sky-50"
            >
              {s.q}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
        className="flex gap-2 border-t border-slate-200 p-3"
      >
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder={enabled === false ? 'Pick a suggested question' : 'Ask Tok a question…'}
          aria-label="Your question"
          className="min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="cursor-pointer rounded-full bg-sky-700 px-4 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </section>
  )
}
