import { useState } from 'react'

// "Leave a note": a short private message to Aditya, sent to /api/notes.
// Used on the readable page and on the 3D island; callers hide it with
// useNotesEnabled() when notes storage isn't set up on the server.

type Status = 'idle' | 'sending' | 'sent' | 'error'

export default function NoteForm({ from, light = false }: { from: 'page' | 'island'; light?: boolean }) {
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  // The island is always light; the page follows the site theme
  const d = (cls: string) => (light ? '' : cls)
  const field = `w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none ${d('dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500')}`
  const label = `block text-left text-xs font-medium text-slate-600 ${d('dark:text-slate-400')}`

  if (status === 'sent') {
    return (
      <div role="status" className={`rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 ${d('dark:bg-emerald-400/10 dark:text-emerald-200')}`}>
        Thanks, your note is on its way to Aditya.{' '}
        {email ? 'Aditya can reply to you by email.' : 'Add your email next time if you would like a reply.'}
        <button
          type="button"
          onClick={() => {
            setMessage('')
            setStatus('idle')
          }}
          className="ml-2 cursor-pointer font-semibold underline"
        >
          Send another
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setStatus('sending')
        setError('')
        try {
          const res = await fetch('/api/notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message, name, email, website, from }),
          })
          const data = (await res.json().catch(() => ({}))) as { error?: string }
          if (!res.ok) throw new Error(data.error ?? 'Could not send your note right now.')
          setStatus('sent')
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not send your note right now.')
          setStatus('error')
        }
      }}
      className="relative space-y-3"
    >
      <div>
        <label htmlFor={`note-msg-${from}`} className={label}>
          Your note
        </label>
        <textarea
          id={`note-msg-${from}`}
          required
          minLength={5}
          maxLength={1000}
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Feedback, a question, or just hello…"
          className={`${field} mt-1 resize-y`}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`note-name-${from}`} className={label}>
            Name (optional)
          </label>
          <input
            id={`note-name-${from}`}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            className={`${field} mt-1`}
          />
        </div>
        <div>
          <label htmlFor={`note-email-${from}`} className={label}>
            Email (only if you'd like a reply)
          </label>
          <input
            id={`note-email-${from}`}
            type="email"
            maxLength={120}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className={`${field} mt-1`}
          />
        </div>
      </div>
      {/* Spam trap: hidden from people, filled in by bots */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
        </label>
      </div>
      {status === 'error' && (
        <p role="alert" className={`text-left text-sm text-amber-800 ${d('dark:text-amber-300')}`}>
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-xs text-slate-500 ${d('dark:text-slate-400')}`}>Only Aditya reads these.</p>
        <button
          type="submit"
          disabled={status === 'sending' || message.trim().length < 5}
          className="cursor-pointer rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {status === 'sending' ? 'Sending…' : 'Send note'}
        </button>
      </div>
    </form>
  )
}
