import { create } from 'zustand'

// Top-level views: the readable page (default), the 3D island at #explore
// (so it can be linked to and the back button returns to the page), and
// the owner's private notes page at #notes (not linked anywhere).
export type View = 'page' | 'graph' | 'notes'

const GRAPH_HASH = '#explore'
const NOTES_HASH = '#notes'

const fromHash = (): View => {
  if (typeof window === 'undefined') return 'page'
  if (window.location.hash === GRAPH_HASH) return 'graph'
  if (window.location.hash === NOTES_HASH) return 'notes'
  return 'page'
}

interface ViewState {
  view: View
  // Open a view; for the page, optionally scroll to a section id
  setView: (view: View, section?: string) => void
}

export const useView = create<ViewState>((set) => ({
  view: fromHash(),
  setView: (view, section) => {
    const hash =
      view === 'graph' ? GRAPH_HASH : view === 'notes' ? NOTES_HASH : section ? `#${section}` : ''
    if (window.location.hash !== hash) {
      history.pushState(null, '', hash || window.location.pathname)
    }
    set({ view })
    if (view === 'page') {
      requestAnimationFrame(() => {
        if (section) document.getElementById(section)?.scrollIntoView()
        else window.scrollTo(0, 0)
      })
    }
  },
}))

if (typeof window !== 'undefined') {
  // Back/forward and hand-edited hashes
  window.addEventListener('popstate', () => useView.setState({ view: fromHash() }))
}
