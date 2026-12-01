// Helpers shared by the serverless functions in this folder. The leading
// underscore keeps Vercel from turning this file into a route.

export const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite'

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.slice(0, n) : '')

// Per-instance memory: resets on cold starts, so it's a speed bump, not a
// hard cap. The Google Cloud quota is the hard cap. Each route makes its own.
export function makeRateLimiter(perMinute: number, perDay: number) {
  const hits = new Map<string, number[]>()
  return (key: string, now = Date.now()) => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < 86_400_000)
    if (recent.filter((t) => now - t < 60_000).length >= perMinute || recent.length >= perDay) {
      hits.set(key, recent)
      return true
    }
    recent.push(now)
    hits.set(key, recent)
    if (hits.size > 5000) hits.clear()
    return false
  }
}

// Same-origin and rate-limit checks; returns an error response, or null to go on
export function guard(request: Request, limited: (key: string) => boolean): Response | null {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!origin || !host || new URL(origin).host !== host) {
    return json({ error: 'Forbidden.' }, 403)
  }
  const ip = (request.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()
  if (limited(ip)) {
    return json({ error: 'Too many requests. Please try again later.' }, 429)
  }
  return null
}

export class GeminiError extends Error {}

// One structured-output call; returns the parsed JSON or throws
export async function generateJson(opts: {
  key: string
  system: string
  user: string
  schema: unknown
  temperature: number
  maxOutputTokens: number
}): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25_000)
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: [{ role: 'user', parts: [{ text: opts.user }] }],
          generationConfig: {
            temperature: opts.temperature,
            maxOutputTokens: opts.maxOutputTokens,
            responseMimeType: 'application/json',
            responseSchema: opts.schema,
          },
        }),
      },
    )
    if (!res.ok) {
      console.error('Gemini error', res.status, (await res.text()).slice(0, 500))
      throw new GeminiError(`status ${res.status}`)
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[]
    }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
    return JSON.parse(text)
  } finally {
    clearTimeout(timer)
  }
}
