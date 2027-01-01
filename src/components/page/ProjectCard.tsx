import type { Node } from '../../data/portfolio'
import { openInWorld } from '../../hooks/navigation'
import { preloadProps } from '../../hooks/preloadWorld'
import { useEffect, useRef, useState } from 'react'
import { Badge, body, card, chip, muted, primaryButton, secondaryButton, strong, textLink } from './ui'

// A demo recording: shows a still frame first and only downloads and plays
// the video while it is on screen (the three demos are ~2 MB together, and
// phones shouldn't fetch them before the page itself). With reduced motion
// it waits for a tap on play instead.
function DemoVideo({ src, label }: { src: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const v = ref.current
    if (!v || reduced || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) void v.play().catch(() => {})
        else v.pause()
      },
      { threshold: 0.25 },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [reduced])
  return (
    <video
      ref={ref}
      src={src}
      poster={src.replace(/\.mp4$/, '.webp')}
      preload="none"
      width={1024}
      height={640}
      aria-label={`${label} demo video`}
      loop
      muted
      playsInline
      controls={reduced}
      className="h-auto w-full rounded-xl border border-slate-200 dark:border-white/[0.08]"
    />
  )
}

export function ProjectCard({ project: p }: { project: Node }) {
  const isStreamlit = p.links?.live?.includes('streamlit.app')
  return (
    <article id={`project-${p.id}`} className={`${card} scroll-mt-20`}>
      {p.media &&
        (p.media.endsWith('.mp4') ? (
          <DemoVideo src={p.media} label={p.label} />
        ) : (
          <img
            src={p.media}
            alt={`${p.label} demo`}
            loading="lazy"
            className="w-full rounded-xl border border-slate-200 dark:border-white/[0.08]"
          />
        ))}
      {p.media && (
        <p className={`mb-5 mt-1.5 text-xs ${muted}`}>{p.mediaNote ?? ''}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={`text-lg font-semibold sm:text-xl ${strong}`}>{p.label}</h3>
        {!p.links && <Badge tone="amber">Client project · in production</Badge>}
      </div>
      <p className={`mt-2 text-sm leading-relaxed ${body}`}>{p.description}</p>

      {p.story && (
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          {(
            [
              ['The bottleneck', p.story.problem],
              ['The architecture', p.story.decision],
              ['The proof', p.story.outcome],
            ] as const
          ).map(([term, text]) => (
            <div
              key={term}
              className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]"
            >
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {term}
              </dt>
              <dd className={`mt-1 leading-relaxed ${body}`}>{text}</dd>
            </div>
          ))}
        </dl>
      )}

      {p.tags && (
        <div className="mt-4 flex flex-wrap gap-2">
          {p.tags.map((t) => (
            <span key={t} className={chip}>
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {p.links?.live && (
          <a href={p.links.live} target="_blank" rel="noreferrer" className={primaryButton}>
            Live demo
          </a>
        )}
        {p.links?.source && (
          <a href={p.links.source} target="_blank" rel="noreferrer" className={secondaryButton}>
            Source code
          </a>
        )}
        <button
          type="button"
          onClick={() => openInWorld(p.id)}
          {...preloadProps}
          className={`cursor-pointer text-sm ${textLink}`}
        >
          Visit it on the 3D island →
        </button>
      </div>
      {isStreamlit && (
        <p className={`mt-2 text-xs ${muted}`}>
          The demo may take ~30s to wake up on first visit.
        </p>
      )}
    </article>
  )
}

// Compact row for projects without a write-up yet
export function ProjectRow({ project: p }: { project: Node }) {
  return (
    <li
      id={`project-${p.id}`}
      className="flex scroll-mt-20 flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:gap-4"
    >
      <div className="flex shrink-0 items-center gap-2 sm:w-56">
        <span className={`font-semibold ${strong}`}>{p.label}</span>
        {p.status === 'in-progress' && <Badge tone="amber">In progress</Badge>}
      </div>
      <p className={`flex-1 text-sm ${body}`}>{p.description}</p>
      {p.links?.source && (
        <a href={p.links.source} target="_blank" rel="noreferrer" className={`text-sm ${textLink}`}>
          Source
        </a>
      )}
    </li>
  )
}
