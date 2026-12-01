import { useFrame } from '@react-three/fiber'
import type { RefObject } from 'react'
import * as THREE from 'three'

// HTML labels are drawn even when their point is behind the camera, which
// mirrors them onto the screen; hide them in that case
const toLabel = new THREE.Vector3()
const camDir = new THREE.Vector3()
export function useHideBehindCamera(anchor: RefObject<THREE.Group | null>, el: RefObject<HTMLDivElement | null>) {
  useFrame(({ camera }) => {
    if (!anchor.current || !el.current) return
    anchor.current.getWorldPosition(toLabel).sub(camera.position)
    camera.getWorldDirection(camDir)
    el.current.style.visibility = toLabel.dot(camDir) > 0 ? 'visible' : 'hidden'
  })
}
