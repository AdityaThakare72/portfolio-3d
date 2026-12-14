import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

// The physics engine (Rapier) ships its WebAssembly as one huge base64 string
// inside its JavaScript: ~800 KB gzipped that phones must download, parse and
// decode before the island can start. The same bytes sit next to it as a
// .wasm file, so at build time point its loader at that file instead: it is
// smaller, cached on its own and compiled while it streams in. The file's
// address is also importable as 'virtual:rapier-wasm', so the page can start
// fetching it alongside the island's JavaScript (see hooks/preloadWorld.ts).
// Rapier is the copy @react-three/rapier uses, which may sit in its own folder.
const require = createRequire(import.meta.url)
const rapierDir = dirname(createRequire(require.resolve('@react-three/rapier')).resolve('@dimforge/rapier3d-compat'))
const rapierWasm = join(rapierDir, 'rapier_wasm3d_bg.wasm').replace(/\\/g, '/')

function rapierWasmFile(): Plugin {
  let build = false
  return {
    name: 'rapier-wasm-file',
    enforce: 'pre',
    configResolved(config) {
      build = config.command === 'build'
    },
    resolveId(id) {
      if (id === 'virtual:rapier-wasm') return '\0virtual:rapier-wasm'
    },
    load(id) {
      if (id === '\0virtual:rapier-wasm') return `export { default } from ${JSON.stringify(rapierWasm + '?url')}`
    },
    transform(code, id) {
      const file = id.split('?')[0]
      // The dev server keeps Rapier as it is
      if (!build || !/rapier3d-compat[\\/]rapier\.mjs$/.test(file)) return
      const re = /[A-Za-z_$][\w$]*\.toByteArray\("[A-Za-z0-9+/=]{100000,}"\)\.buffer/
      if (!re.test(code)) this.error('rapier-wasm-file: embedded wasm not found, check the Rapier version')
      return {
        code: `import __rapierWasm from 'virtual:rapier-wasm';\n` + code.replace(re, 'new URL(__rapierWasm, import.meta.url)'),
        map: null,
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), rapierWasmFile()],
})
