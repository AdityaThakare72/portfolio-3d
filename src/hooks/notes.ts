import { useEffect, useState } from 'react'

// Whether the server can store notes (checked once per page load)
let enabledCheck: Promise<boolean> | null = null
export function notesEnabled(): Promise<boolean> {
  enabledCheck ??= fetch('/api/notes')
    .then(async (r) => r.ok && (await r.json()).enabled === true)
    .catch(() => false)
  return enabledCheck
}

export function useNotesEnabled() {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    let live = true
    notesEnabled().then((e) => live && setEnabled(e))
    return () => {
      live = false
    }
  }, [])
  return enabled
}
