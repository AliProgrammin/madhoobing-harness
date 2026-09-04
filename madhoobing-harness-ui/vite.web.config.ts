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
    outDir: resolve('out/web'),
    emptyOutDir: true,
    rollupOptions: { input: resolve('src/renderer/web.html') },
  },
  plugins: [react(), tailwind()],
})
