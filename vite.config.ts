import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { dirname, join } from 'node:path'

// The physics engine (Rapier) ships its WebAssembly as one huge base64 string
// inside its JavaScript: ~800 KB gzipped that phones must download, parse and
// decode before the island can start. The same bytes sit next to it as a
// .wasm file, so at build time point its loader at that file instead: it is
// smaller, cached on its own and compiled while it streams in.
function rapierWasmFile(): Plugin {
  return {
    name: 'rapier-wasm-file',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0]
      if (!/rapier3d-compat[\\/]rapier\.mjs$/.test(file)) return
      const re = /[A-Za-z_$][\w$]*\.toByteArray\("[A-Za-z0-9+/=]{100000,}"\)\.buffer/
      if (!re.test(code)) this.error('rapier-wasm-file: embedded wasm not found, check the Rapier version')
      const wasm = join(dirname(file), 'rapier_wasm3d_bg.wasm').replace(/\\/g, '/')
      return {
        code: `import __rapierWasm from ${JSON.stringify(wasm + '?url')};\n` + code.replace(re, 'new URL(__rapierWasm, import.meta.url)'),
        map: null,
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), rapierWasmFile()],
})
