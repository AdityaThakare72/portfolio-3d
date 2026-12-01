// The 3D island is a separate download, fetched only when someone shows
// interest: hovering, focusing or touching an "Explore in 3D" button starts
// it, so by the time they click it is often already there. The main page
// never waits for it.
let island: Promise<typeof import('../world/WorldView')> | null = null

export function loadWorld() {
  island ??= import('../world/WorldView')
  return island
}

// Spread onto any button that opens the island
export const preloadProps = {
  onPointerEnter: () => void loadWorld(),
  onFocus: () => void loadWorld(),
  onTouchStart: () => void loadWorld(),
}
