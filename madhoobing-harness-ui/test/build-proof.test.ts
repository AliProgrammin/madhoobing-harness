import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
// @ts-expect-error build helper is also a standalone Node CLI
import { proof, inputs } from '../scripts/build-proof.mjs'

describe('web build reuse', () => {
  it('accepts unchanged output and rejects changed input, changed output and interrupted builds', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'web-build-proof-'))
    try {
      fs.mkdirSync(path.join(root, 'src'))
      fs.mkdirSync(path.join(root, 'out/web'), { recursive: true })
      fs.mkdirSync(path.join(root, 'out/server'), { recursive: true })
      fs.writeFileSync(path.join(root, 'src/app.ts'), 'first')
      fs.writeFileSync(path.join(root, 'out/web/web.html'), 'page')
      fs.writeFileSync(path.join(root, 'out/server/index.mjs'), 'server')
      expect(() => proof(root, 'check')).toThrow()
      proof(root, 'start')
      proof(root, 'finish')
      expect(() => proof(root, 'check')).not.toThrow()
      fs.writeFileSync(path.join(root, 'src/app.ts'), 'changed')
      expect(() => proof(root, 'check')).toThrow(/inputs changed/)
      proof(root, 'start')
      proof(root, 'finish')
      fs.writeFileSync(path.join(root, 'out/web/web.html'), 'changed page')
      expect(() => proof(root, 'check')).toThrow(/output changed/)
      proof(root, 'start')
      fs.writeFileSync(path.join(root, 'src/app.ts'), 'changed mid-build')
      expect(() => proof(root, 'finish')).toThrow(/inputs changed/)
      expect(() => proof(root, 'check')).toThrow()
      expect(inputs(root, { VITE_TARGET: 'a' }).environment).not.toBe(inputs(root, { VITE_TARGET: 'b' }).environment)
    } finally { fs.rmSync(root, { recursive: true, force: true }) }
  })
})
