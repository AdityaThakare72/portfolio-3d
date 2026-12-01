import { nodes } from '../data/portfolio'

// Where each place sits on the island and which site content it shows.
// Content comes from portfolio.ts, so editing a project there updates its
// card here too. Positions are [x, z] on the ground; rotation faces the
// building's front towards home base.

export interface Landmark {
  id: string
  title: string
  // One line under the title in the card and the label
  tagline: string
  position: [number, number]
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

export const landmarks: Landmark[] = [
  {
    id: 'home',
    title: 'Home base',
    tagline: 'Who I am, where I work, what I studied',
    position: [0, 0],
    nodeIds: ['experience', 'edu-cdac', 'edu-sppu'],
    zone: 13,
  },
  {
    id: 'neon',
    title: 'Neon AI Tower',
    tagline: 'Contract work, running in production',
    position: [0, -32],
    nodeIds: ['neon-ai'],
    zone: 9,
    view: { back: 24, height: 9, lookY: 10 },
  },
  {
    id: 'library',
    title: 'The Law Library',
    tagline: 'Conversational Legal Agent',
    position: [28, -16],
    nodeIds: ['legal-agent'],
    zone: 9,
    view: { back: 16, height: 6, lookY: 4 },
  },
  {
    id: 'track',
    title: 'Router Race Track',
    tagline: 'Typed Decision Models: small model vs LLM router',
    position: [31, 16],
    nodeIds: ['typed-decision-models'],
    zone: 12,
    view: { back: 17, height: 10, lookY: 1.5 },
  },
  {
    id: 'lab',
    title: 'Research Lab',
    tagline: 'Agentic Research System',
    position: [0, 33],
    nodeIds: ['research-agent'],
    zone: 9,
  },
  {
    id: 'factory',
    title: 'The Factory',
    tagline: 'Industrial Equipment Maintenance (MLOps)',
    position: [-30, 15],
    nodeIds: ['equipment-maintenance'],
    zone: 10,
    view: { back: 16, height: 7, lookY: 4.5 },
  },
  {
    id: 'harbor',
    title: 'Open Source Harbour',
    tagline: 'Docked boats are merged PRs; the others wait for review',
    position: [-40, -27],
    nodeIds: ids((n) => n.kind === 'oss'),
    zone: 11,
    view: { back: 15, height: 7, lookY: 1 },
  },
  {
    id: 'workshop',
    title: 'The Workshop',
    tagline: 'Smaller builds and experiments',
    position: [18, -42],
    nodeIds: workshopIds,
    zone: 8,
  },
]

export const landmarkById = new Map(landmarks.map((l) => [l.id, l]))

// Which landmark shows a given site node (for "See it in 3D" buttons)
export function landmarkFor(nodeId: string): string | undefined {
  return landmarks.find((l) => l.nodeIds.includes(nodeId))?.id
}

export const ISLAND_RADIUS = 58
