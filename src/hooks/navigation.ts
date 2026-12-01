import { landmarkFor } from '../world/landmarks'
import { useWorld } from '../world/store'
import { useView } from './useView'

// Open the 3D island with the rover parked at the landmark that shows this
// node (a project, job or open-source PR)
export function openInWorld(nodeId: string) {
  const landmark = landmarkFor(nodeId)
  if (landmark) useWorld.getState().teleport(landmark)
  useView.getState().setView('graph')
}

// Open the island with a light beam over every landmark that shows one of
// these nodes (used by the job matcher)
export function highlightInWorld(nodeIds: string[]) {
  const ids = [...new Set(nodeIds.map(landmarkFor).filter((l): l is string => !!l))]
  useWorld.getState().setHighlighted(ids)
  useView.getState().setView('graph')
}
