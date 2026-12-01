import * as THREE from 'three'

// One clock shared by every swaying shader (grass blades, tree tops), so
// the whole island moves in the same breeze. Updated each frame in Life.tsx.
export const windTime = { value: 0 }

// Leaf material whose tops sway gently; the lower the vertex, the less it moves
export function swayingLeaves(color: string) {
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float lift = max(position.y + 1.0, 0.0);
        transformed.x += sin(uTime * 1.1 + root.x * 0.15 + root.z * 0.1) * 0.06 * lift;
        transformed.z += cos(uTime * 0.9 + root.z * 0.15) * 0.04 * lift;`,
      )
  }
  return m
}
