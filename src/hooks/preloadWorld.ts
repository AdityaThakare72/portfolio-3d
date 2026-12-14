import physicsWasm from 'virtual:rapier-wasm'

// The 3D island is a separate download, fetched only when someone shows
// interest: hovering, focusing or touching an "Explore in 3D" button starts
// it, so by the time they click it is often already there. The main page
// never waits for it.
let island: Promise<typeof import('../world/WorldView')> | null = null

export function loadWorld() {
  if (!island) {
    island = import('../world/WorldView')
    preloadPhysics()
  }
  return island
}

// The physics engine's .wasm is the island's biggest file. It is normally
// requested only once the island's code has arrived and started, so ask for
// it now, alongside that code (the browser hands the same download over).
function preloadPhysics() {
  if (!import.meta.env.PROD) return
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'fetch'
  link.type = 'application/wasm'
  link.crossOrigin = 'anonymous'
  link.href = physicsWasm
  document.head.appendChild(link)
}

// Spread onto any button that opens the island
export const preloadProps = {
  onPointerEnter: () => void loadWorld(),
  onFocus: () => void loadWorld(),
  onTouchStart: () => void loadWorld(),
}
