// Soft low-poly daytime palette, with the site's sky blue and violet as accents
export const P = {
  sky: '#bfe3f5',
  fog: '#cfe8f3',
  sea: '#5cb8d6',
  seaDeep: '#3d8fb3',
  sand: '#f1dcae',
  grass: '#a8d98a',
  grassDark: '#86c26b',
  path: '#e9d3a3',
  trunk: '#8a5a3b',
  leaf: '#5fae5b',
  leafDark: '#3f8f4a',
  rock: '#a9b2bd',
  wood: '#c08a5b',
  white: '#f8fafc',
  slate: '#475569',
  dark: '#1e293b',
  accent: '#38bdf8', // site sky blue
  violet: '#a78bfa', // site violet
  amber: '#fbbf24',
  emerald: '#34d399',
  rose: '#fb7185',
  glass: '#7dd3fc',
} as const

// Golden-hour sky (see Atmosphere.tsx): gradient from horizon to top, fog
// the color of the horizon so distant things fade softly into it
export const SKY = {
  top: '#8ec3ec',
  horizon: '#fde9d6',
  fog: '#f2e4d4',
  sun: '#ffe1b0',
} as const

// Direction the sunlight comes from: front-left of the starting view, low
export const SUN: [number, number, number] = [-0.55, 0.42, 0.72]
