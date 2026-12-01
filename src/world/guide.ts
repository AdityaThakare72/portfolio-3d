import { AVAILABILITY, HEADLINE, TAGLINE, nodeById, nodes, ossStats } from '../data/portfolio'
import { profile, profileIds } from '../data/profile'
import { landmarkById, landmarkFor, landmarks } from './landmarks'
import type { ChatMessage } from './store'

// Tok, the guide robot. Free-text questions go to /api/guide; the suggested
// questions are answered right here from the site's data, so they are
// instant, free, and work even when the API is off.

export interface GuideAnswer {
  text: string
  place?: string
}

const EMAIL = 'adityathakare72@gmail.com'
const firstSentences = (s: string, n: number) => (s.match(/[^.!?]+[.!?]+/g) ?? [s]).slice(0, n).join('').trim()

export const SUGGESTED: { q: string; answer: () => GuideAnswer }[] = [
  {
    q: 'What does he build?',
    // Written in the third person from the data (the site summary is first person)
    answer: () => {
      const neon = nodeById.get('neon-ai')
      const built = neon?.highlights?.[0]?.split(':')[0].replace(/^Built/, 'built')
      return {
        text:
          `He's an ${HEADLINE} working on ${TAGLINE.charAt(0).toLowerCase()}${TAGLINE.slice(1)}.` +
          (neon && built ? ` Most recently, as ${neon.role} at ${neon.label}, he ${built}.` : '') +
          ` He also has ${ossStats.total} upstream open-source PRs, and each place on this island shows a piece of his work.`,
        place: 'neon',
      }
    },
  },
  {
    q: 'Show me his production work',
    answer: () => {
      const n = nodeById.get('neon-ai')
      if (!n) return { text: 'Head over to the Neon AI Tower to see it.', place: 'neon' }
      return {
        text: `${n.role} at ${n.label} (${n.description}). ${n.highlights?.[0] ?? ''}`.trim(),
        place: 'neon',
      }
    },
  },
  {
    q: 'Any open source?',
    answer: () => {
      const prs = nodes.filter((n) => n.kind === 'oss')
      const list = prs
        .map((n) => `${n.label} #${n.links?.source?.match(/pull\/(\d+)/)?.[1]} (${n.prStatus === 'merged' ? 'merged' : 'open'})`)
        .join(', ')
      return {
        text: `${ossStats.total} upstream PRs so far, ${ossStats.merged} merged and ${ossStats.open} open: ${list}. Docked boats at the harbour are the merged ones.`,
        place: 'harbor',
      }
    },
  },
  {
    q: 'Tell me about the legal agent',
    answer: () => {
      const n = nodeById.get('legal-agent')
      return {
        text: n ? `${firstSentences(n.description, 2)} ${firstSentences(n.story?.outcome ?? '', 1)}`.trim() : '',
        place: 'library',
      }
    },
  },
  {
    q: 'How do I contact him?',
    answer: () => ({ text: `Email him at ${EMAIL}. ${AVAILABILITY}.`, place: 'home' }),
  },
]

export const NOT_ENABLED: GuideAnswer = {
  text: `I can only answer the suggested questions right now. For anything else, email Aditya at ${EMAIL}.`,
}

// Whether the server can answer free-text questions
export async function guideEnabled(): Promise<boolean> {
  try {
    const res = await fetch('/api/guide')
    return res.ok && (await res.json()).enabled === true
  } catch {
    return false
  }
}

const places = landmarks.map((l) => ({ id: l.id, title: l.title, tagline: l.tagline }))

// Ask the server, then keep only what the site's data can back up: unknown
// ids are dropped and the place must be a real one on the island
export async function askGuide(question: string, history: ChatMessage[]): Promise<GuideAnswer> {
  const res = await fetch('/api/guide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      history: history.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      profile,
      places,
    }),
  })
  const data = (await res.json().catch(() => ({}))) as {
    answer?: string
    refs?: string[]
    place?: string
    error?: string
  }
  if (!res.ok || !data.answer) {
    throw new Error(data.error ?? 'Tok is having trouble thinking right now.')
  }
  const refs = (data.refs ?? []).filter((id) => profileIds.has(id))
  const place =
    data.place && landmarkById.has(data.place)
      ? data.place
      : refs.map(landmarkFor).find((l): l is string => !!l)
  return { text: data.answer.slice(0, 700), place }
}
