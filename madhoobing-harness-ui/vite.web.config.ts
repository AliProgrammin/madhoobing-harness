// The web build of the renderer: the same source as the desktop's, entered through
// web.html, which installs the socket bridge before the app renders. Served by the
// server in src/server.
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  root: 'src/renderer',
  resolve: { alias: { '@shared': resolve('src/shared'), '@': resolve('src/renderer/src') } },
  build: {
    // Match tsconfig.web.json (ES2022) so esbuild does not lower ES2021 logical
    // assignment (||=) in @xterm/xterm's requestMode, which triggers an esbuild
    // 0.25 minifier bug that drops the let declaration and throws at runtime.
    target: 'es2022',
    outDir: resolve('out/web'),
    emptyOutDir: true,
    rollupOptions: { input: resolve('src/renderer/web.html') },
  },
  plugins: [react(), tailwind()],
})
