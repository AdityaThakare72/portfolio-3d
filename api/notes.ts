// Vercel serverless function: private notes from visitors.
//
// Visitors POST a short note; only Aditya can read them, on the site's
// private #notes page, with the key in the NOTES_ADMIN_KEY variable.
// Notes are stored in Upstash Redis (added through the Vercel Marketplace),
// talking to its REST API directly.

import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { clip, guard, json, makeRateLimiter } from './_shared.js'

const LIST = 'notes'
const KEEP = 1000
const SHOW = 200

const sendLimit = makeRateLimiter(3, 10)
// Wrong keys on the private page are throttled too
const keyLimit = makeRateLimiter(10, 50)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface Note {
  id: string
  at: string
  name: string
  email: string
  message: string
  from: 'page' | 'island'
  country: string
}

function storage() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
  return url && token ? { url: url.replace(/\/$/, ''), token } : null
}

async function redis(command: (string | number)[]) {
  const s = storage()
  if (!s) throw new Error('storage not configured')
  const res = await fetch(s.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  const data = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string }
  if (!res.ok || data.error) throw new Error(`redis ${res.status} ${data.error ?? ''}`)
  return data.result
}

const digest = (s: string) => createHash('sha256').update(s).digest()

// Constant-time check of the private page's key
function isOwner(request: Request) {
  const expected = process.env.NOTES_ADMIN_KEY
  const given = request.headers.get('x-notes-key')
  if (!expected || expected.length < 12 || !given) return false
  return timingSafeEqual(digest(expected), digest(given))
}

// Checks for the private page: not too many tries, right key. No same-site
// check here: browsers don't send an Origin header on same-site GET
// requests, and the key is what protects these routes anyway.
function ownerCheck(request: Request): Response | null {
  const ip = (request.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()
  if (keyLimit(ip)) return json({ error: 'Too many tries. Please wait a while.' }, 429)
  if (!isOwner(request)) return json({ error: 'Wrong key.' }, 401)
  return null
}

async function readNotes(count: number): Promise<{ raw: string; note: Note }[]> {
  const raw = ((await redis(['LRANGE', LIST, 0, count - 1])) as string[] | null) ?? []
  return raw.flatMap((r) => {
    try {
      return [{ raw: r, note: JSON.parse(r) as Note }]
    } catch {
      return []
    }
  })
}

// GET without a key: is the form available? With the owner's key: the notes.
export async function GET(request: Request) {
  if (!request.headers.get('x-notes-key')) return json({ enabled: Boolean(storage()) })
  if (!storage()) return json({ error: 'Notes storage is not set up yet.' }, 503)
  const denied = ownerCheck(request)
  if (denied) return denied
  try {
    const notes = await readNotes(SHOW)
    return json({ notes: notes.map((n) => n.note) })
  } catch (err) {
    console.error('Notes read failed', err)
    return json({ error: 'Could not load notes.' }, 502)
  }
}

export async function POST(request: Request) {
  if (!storage()) return json({ error: 'Notes are not available right now.' }, 503)
  const blocked = guard(request, sendLimit)
  if (blocked) return blocked

  let body: { message?: unknown; name?: unknown; email?: unknown; from?: unknown; website?: unknown }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return json({ error: 'Invalid request.' }, 400)
  }
  // Hidden field only bots fill in: say thanks, store nothing
  if (typeof body.website === 'string' && body.website.trim()) return json({ ok: true })

  const message = typeof body.message === 'string' ? body.message.trim() : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  if (message.length < 5) return json({ error: 'Please write a little more.' }, 400)
  if (message.length > 1000) return json({ error: 'Please keep it under 1000 characters.' }, 413)
  if (name.length > 80) return json({ error: 'That name is too long.' }, 400)
  if (email && (email.length > 120 || !EMAIL_RE.test(email))) {
    return json({ error: 'That email address doesn\'t look right.' }, 400)
  }

  const note: Note = {
    id: randomUUID(),
    at: new Date().toISOString(),
    name,
    email,
    message,
    from: body.from === 'island' ? 'island' : 'page',
    country: clip(request.headers.get('x-vercel-ip-country'), 8),
  }
  try {
    await redis(['LPUSH', LIST, JSON.stringify(note)])
    await redis(['LTRIM', LIST, 0, KEEP - 1])
    return json({ ok: true })
  } catch (err) {
    console.error('Note save failed', err)
    return json({ error: 'Could not send your note right now. Please try again later.' }, 502)
  }
}

// Owner only: delete one note by id
export async function DELETE(request: Request) {
  if (!storage()) return json({ error: 'Notes storage is not set up yet.' }, 503)
  const denied = ownerCheck(request)
  if (denied) return denied
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!id) return json({ error: 'Missing id.' }, 400)
  try {
    const match = (await readNotes(KEEP)).find((n) => n.note.id === id)
    if (match) await redis(['LREM', LIST, 1, match.raw])
    return json({ ok: true })
  } catch (err) {
    console.error('Note delete failed', err)
    return json({ error: 'Could not delete the note.' }, 502)
  }
}
