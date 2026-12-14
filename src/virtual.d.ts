// Address of the physics engine's .wasm file (see rapierWasmFile in vite.config.ts)
declare module 'virtual:rapier-wasm' {
  const url: string
  export default url
}
