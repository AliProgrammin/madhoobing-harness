import { defineConfig } from 'vitest/config'

// resources/harness is a vendored copy of the harness, its own tests included. Those are
// run by the harness's runner, not this one.
export default defineConfig({
  test: { exclude: ['node_modules/**', 'dist/**', 'out/**', 'resources/**'] },
})
