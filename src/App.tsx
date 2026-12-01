import { lazy, Suspense, useEffect } from 'react'
import ReadablePage from './components/page/ReadablePage'
import { useView } from './hooks/useView'

import { loadWorld } from './hooks/preloadWorld'

const WorldView = lazy(loadWorld)
const NotesView = lazy(() => import('./notes/NotesView'))

function GraphLoading() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-[#bfe3f5] px-6 text-center">
      <div className="bg-gradient-to-r from-sky-600 to-violet-600 bg-clip-text text-2xl font-extrabold text-transparent">
        AT.
      </div>
      <div className="island-loader h-1.5 w-56 overflow-hidden rounded-full bg-white/70" role="progressbar" aria-label="Loading the island">
        <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-sky-500 to-violet-500" />
      </div>
      <p className="text-sm text-slate-600">Loading the island (about 1 MB)…</p>
      <button
        type="button"
        onClick={() => useView.getState().setView('page')}
        className="cursor-pointer text-xs font-semibold text-sky-700 hover:underline"
      >
        ← Back to the page
      </button>
    </div>
  )
}

export default function App() {
  const view = useView((s) => s.view)

  // The graph is a fixed full-screen canvas; the page scrolls normally
  useEffect(() => {
    document.documentElement.classList.toggle('graph-mode', view === 'graph')
  }, [view])

  if (view === 'graph') {
    return (
      <Suspense fallback={<GraphLoading />}>
        <WorldView />
      </Suspense>
    )
  }
  if (view === 'notes') {
    return (
      <Suspense fallback={null}>
        <NotesView />
      </Suspense>
    )
  }
  return <ReadablePage />
}
