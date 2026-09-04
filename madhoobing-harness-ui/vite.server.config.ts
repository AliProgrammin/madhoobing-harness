// The web server, bundled for node: the core modules and the server in one file, its
// dependencies (node-pty, ws, chokidar, gray-matter) left to node_modules.
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    ssr: resolve('src/server/index.ts'),
    outDir: resolve('out/server'),
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: { output: { entryFileNames: 'index.mjs' } },
  },
})
