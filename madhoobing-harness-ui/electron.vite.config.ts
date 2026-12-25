import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()] },
  preload: {
    plugins: [externalizeDepsPlugin()],
    // CommonJS, because the Browser tab's page runs its preload sandboxed and a sandboxed
    // preload cannot be an ES module. The app window's preload follows, so both build alike.
    build: {
      rollupOptions: {
        // t3-guest: the preload of the T3 Code page in the chat column.
        input: { index: resolve('src/preload/index.ts'), preview: resolve('src/preload/preview.ts'), 't3-guest': resolve('src/preload/t3-guest.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: 'src/renderer',
    resolve: { alias: { '@shared': resolve('src/shared'), '@': resolve('src/renderer/src') } },
    build: { rollupOptions: { input: resolve('src/renderer/index.html') } },
    plugins: [react()],
  },
})
