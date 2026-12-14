import type { ReactNode } from 'react'
import { nodes } from '../data/portfolio'
import ArchiveTower from './buildings/ArchiveTower'
import GreenhouseLab from './buildings/GreenhouseLab'
import Harbour from './buildings/Harbour'
import Mill from './buildings/Mill'
import RaceTrack from './buildings/RaceTrack'
import RestStop from './buildings/RestStop'
import TeaHouse from './buildings/TeaHouse'
import Windmill from './buildings/Windmill'
import { landmarks, type Landmark } from './landmarks'
import { Beacon, Label } from './parts'
import { heightAt } from './terrain'

// Every place is built with its front facing +z, then turned to face the
// road. Each building lives in its own file under buildings/, sharing the
// painted materials and parts in buildings/kit.tsx.

function Building({ landmark }: { landmark: Landmark }): ReactNode {
  switch (landmark.id) {
    case 'home':
      return <TeaHouse />
    case 'neon':
      return <Windmill />
    case 'library':
      return <ArchiveTower id={landmark.id} />
    case 'track':
      return <RaceTrack />
    case 'lab':
      return <GreenhouseLab />
    case 'factory':
      return <Mill />
    case 'harbor':
      return <Harbour landmark={landmark} />
    case 'workshop':
      return <RestStop landmark={landmark} />
    default:
      return null
  }
}

// How high each place's name tag floats
const LABEL_HEIGHT: Record<string, number> = { neon: 17.5, library: 15, home: 8, lab: 6.5, factory: 11.5, track: 7, harbor: 7.5, workshop: 6.5 }

export default function Landmarks() {
  // Keep `nodes` referenced so new projects added to the data show up after a reload
  void nodes
  return (
    <>
      {landmarks.map((l) => {
        const [x, z] = l.position
        // Each place stands on its flat pad, its front (+z) facing the road
        return (
          <group key={l.id} position={[x, heightAt(x, z), z]} rotation={[0, l.yaw, 0]}>
            <Building landmark={l} />
            <Label id={l.id} title={l.title} y={LABEL_HEIGHT[l.id] ?? 7} />
            <Beacon id={l.id} />
          </group>
        )
      })}
    </>
  )
}
