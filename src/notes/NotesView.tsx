import { useCallback, useEffect, useState } from 'react'
import { card, muted, primaryButton, secondaryButton, strong, body, textLink } from '../components/page/ui'
import { useView } from '../hooks/useView'

// Private page at #notes: the notes visitors left, for Aditya only. It asks
// for the key set in the NOTES_ADMIN_KEY variable on Vercel and keeps it for
// this browser tab only.

interface Note {
  id: string
  at: string
  name: string
  email: string
  message: string
  from: 'page' | 'island'
  country: string
}

const KEY_STORE = 'notes-key'

function readKey() {
  try {
    return sessionStorage.getItem(KEY_STORE) ?? ''
  } catch {
    return ''
  }
}

function storeKey(k: string) {
  try {
    if (k) sessionStorage.setItem(KEY_STORE, k)
    else sessionStorage.removeItem(KEY_STORE)
  } catch {
    // ignore: the key just won't be remembered
  }
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function NotesView() {
  const [key, setKey] = useState(readKey)
  const [typed, setTyped] = useState('')
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (k: string) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/notes', { headers: { 'x-notes-key': k } })
      const data = (await res.json().catch(() => ({}))) as { notes?: Note[]; error?: string }
      if (res.status === 401) {
        storeKey('')
        setKey('')
        throw new Error('That key is not right.')
      }
      if (!res.ok) throw new Error(data.error ?? 'Could not load notes.')
      setNotes(data.notes ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load notes.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const before = document.title
    document.title = 'Notes · Aditya Thakare'
    return () => {
      document.title = before
    }
  }, [])

  useEffect(() => {
    if (key) void load(key)
  }, [key, load])

  const remove = async (id: string) => {
    if (!confirm('Delete this note for good?')) return
    const res = await fetch(`/api/notes?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-notes-key': key },
    })
    if (res.ok) setNotes((n) => n?.filter((x) => x.id !== id) ?? null)
    else setError('Could not delete that note.')
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-[#030712] dark:text-slate-100">
      <main className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between gap-3">
          <h1 className={`text-2xl font-bold ${strong}`}>Notes from visitors</h1>
          <button type="button" onClick={() => useView.getState().setView('page')} className={`cursor-pointer text-sm ${textLink}`}>
            ← Back to the site
          </button>
        </div>

        {!key ? (
          <form
            className={`${card} mt-6 space-y-3`}
            onSubmit={(e) => {
              e.preventDefault()
              const k = typed.trim()
              if (!k) return
              storeKey(k)
              setKey(k)
              setTyped('')
            }}
          >
            <label htmlFor="notes-key" className={`block text-sm ${body}`}>
              Enter your notes key (the <code>NOTES_ADMIN_KEY</code> you set in Vercel).
            </label>
            <input
              id="notes-key"
              type="password"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="current-password"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
            />
            {error && <p className="text-sm text-amber-800 dark:text-amber-300">{error}</p>}
            <button type="submit" className={`cursor-pointer ${primaryButton}`}>
              Show notes
            </button>
          </form>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => load(key)} disabled={loading} className={`cursor-pointer ${secondaryButton}`}>
                {loading ? 'Loading…' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={() => {
                  storeKey('')
                  setKey('')
                  setNotes(null)
                }}
                className={`cursor-pointer text-sm ${textLink}`}
              >
                Lock
              </button>
              {notes && <span className={`text-sm ${muted}`}>{notes.length} notes</span>}
            </div>
            {error && <p className="mt-4 text-sm text-amber-800 dark:text-amber-300">{error}</p>}
            {notes && notes.length === 0 && <p className={`mt-6 text-sm ${muted}`}>No notes yet.</p>}
            <ul className="mt-6 space-y-4">
              {notes?.map((n) => (
                <li key={n.id} className={card}>
                  <div className={`flex flex-wrap items-baseline justify-between gap-2 text-xs ${muted}`}>
                    <span>
                      {when(n.at)}
                      {n.country && ` · ${n.country}`} · from the {n.from === 'island' ? '3D island' : 'page'}
                    </span>
                    <button type="button" onClick={() => remove(n.id)} className="cursor-pointer text-rose-600 hover:underline dark:text-rose-400">
                      Delete
                    </button>
                  </div>
                  <p className={`mt-2 whitespace-pre-wrap text-sm leading-relaxed ${body}`}>{n.message}</p>
                  {(n.name || n.email) && (
                    <p className={`mt-2 text-sm ${strong}`}>
                      — {n.name || 'Anonymous'}
                      {n.email && (
                        <>
                          {' · '}
                          <a href={`mailto:${n.email}`} className={textLink}>
                            {n.email}
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  )
}
