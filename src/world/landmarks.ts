import { nodes } from '../data/portfolio'
import { nearestOnRoad, placeBeside } from './roadPath'

// Where each place sits on the island and which site content it shows.
// Content comes from portfolio.ts, so editing a project there updates its
// card here too. Every place sits beside the scenic road (roadPath.ts),
// facing it, with a parking spot on the road in front of it.

export interface Landmark {
  id: string
  title: string
  // One line under the title in the card and the label
  tagline: string
  // Centre of the building on the ground [x, z], worked out from the road
  position: [number, number]
  // Which way the building's front faces (towards the road)
  yaw: number
  // Where the car parks: on the road in front of it, facing it
  parking: { x: number; z: number; yaw: number }
  // Fraction (0..1) along the road loop
  u: number
  // Node ids from portfolio.ts shown in the card, in order
  nodeIds: string[]
  // Radius of the "you are here" zone around it
  zone: number
  // Camera framing while parked here, for tall or wide places: how far
  // behind the rover, how high, and the height on the building to look at
  view?: { back: number; height: number; lookY: number }
}

const ids = (pred: (n: (typeof nodes)[number]) => boolean) => nodes.filter(pred).map((n) => n.id)

// Projects with a full write-up get their own building; the rest share the workshop
const workshopIds = ids((n) => n.type === 'project' && !n.story)

// Place a building beside the road near an anchor point
function beside(ax: number, az: number, side: 'in' | 'out', offset: number) {
  return placeBeside(nearestOnRoad(ax, az).u, side, offset)
}

export const landmarks: Landmark[] = [
  {
    id: 'home',
    title: 'Home base',
    tagline: 'Who I am, where I work, what I studied',
    ...beside(0, 64, 'in', 9),
    nodeIds: ['experience', 'edu-cdac', 'edu-sppu'],
    zone: 13,
  },
  {
    id: 'neon',
    title: 'Neon AI Tower',
    tagline: 'Contract work, running in production',
    ...beside(66, 30, 'in', 8),
    nodeIds: ['neon-ai'],
    zone: 11,
    view: { back: 24, height: 9, lookY: 10 },
  },
  {
    id: 'library',
    title: 'The Law Library',
    tagline: 'Conversational Legal Agent',
    ...beside(70, -26, 'out', 8),
    nodeIds: ['legal-agent'],
    zone: 11,
    view: { back: 16, height: 6, lookY: 4 },
  },
  {
    id: 'track',
    title: 'Router Race Track',
    tagline: 'Typed Decision Models: small model vs LLM router',
    ...beside(40, -66, 'in', 10),
    nodeIds: ['typed-decision-models'],
    zone: 14,
    view: { back: 17, height: 10, lookY: 1.5 },
  },
  {
    id: 'lab',
    title: 'Research Lab',
    tagline: 'Agentic Research System',
    ...beside(4, -56, 'out', 9),
    nodeIds: ['research-agent'],
    zone: 12,
  },
  {
    id: 'factory',
    title: 'The Factory',
    tagline: 'Industrial Equipment Maintenance (MLOps)',
    ...beside(-66, 20, 'in', 9),
    nodeIds: ['equipment-maintenance'],
    zone: 12,
    view: { back: 16, height: 7, lookY: 4.5 },
  },
  {
    id: 'harbor',
    title: 'Open Source Harbour',
    tagline: 'Docked boats are merged PRs; the others wait for review',
    ...beside(-78, -40, 'out', 6),
    nodeIds: ids((n) => n.kind === 'oss'),
    zone: 11,
    view: { back: 16, height: 13, lookY: -4 },
  },
  {
    id: 'workshop',
    title: 'The Workshop',
    tagline: 'Smaller builds and experiments',
    ...beside(-36, 62, 'in', 8),
    nodeIds: workshopIds,
    zone: 10,
  },
]

export const landmarkById = new Map(landmarks.map((l) => [l.id, l]))

// Which landmark shows a given site node (for "See it in 3D" buttons)
export function landmarkFor(nodeId: string): string | undefined {
  return landmarks.find((l) => l.nodeIds.includes(nodeId))?.id
}

export const ISLAND_RADIUS = 100
