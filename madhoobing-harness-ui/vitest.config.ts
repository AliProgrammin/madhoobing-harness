import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// resources/harness is a vendored copy of the harness, its own tests included. Those are
// run by the harness's runner, not this one. The aliases are the ones of the renderer build,
// so a test can render a component that imports from them.
export default defineConfig({
  resolve: { alias: { '@shared': resolve(import.meta.dirname, 'src/shared'), '@': resolve(import.meta.dirname, 'src/renderer/src') } },
  test: { exclude: ['node_modules/**', 'dist/**', 'out/**', 'resources/**'] },
})
