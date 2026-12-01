import { lazy, Suspense, useEffect } from 'react'
import ReadablePage from './components/page/ReadablePage'
import { useView } from './hooks/useView'

const WorldView = lazy(() => import('./world/WorldView'))
const NotesView = lazy(() => import('./notes/NotesView'))

function GraphLoading() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-2 bg-[#bfe3f5]">
      <div className="bg-gradient-to-r from-sky-600 to-violet-600 bg-clip-text text-2xl font-extrabold text-transparent">
        AT.
      </div>
      <p className="text-sm text-slate-600">Loading the island…</p>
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
