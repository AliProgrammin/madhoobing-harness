// The ticket modal lists what `ticket show --json` says proves the ticket. The bridge asks
// the CLI, so a screenshot, a recording and a report come back as the CLI parsed them, with
// the local-only mark on the one file git ignores.
import { describe, expect, it } from 'vitest'
import { ticketEvidence } from '../src/core/factory'
import { setHost } from '../src/core/host'
import { nodeHost } from './host'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

setHost(nodeHost())
const CLI = path.resolve('resources/harness/bin/factory.mjs')

async function project(): Promise<string> {
  const dir = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'evidence-')), 'probe')
  execFileSync('node', [CLI, 'create', dir], { stdio: 'ignore' })
  execFileSync('git', ['init', '-q'], { cwd: dir })
  execFileSync('node', ['.factory/cli.mjs', 'ticket', 'new', 'Evidence probe'], { cwd: dir, stdio: 'ignore' })
  return dir
}

describe("a ticket's evidence", () => {
  it('comes back as the CLI reads it: three kinds, and the local-only mark on the ignored one', async () => {
    const dir = await project()
    await fs.mkdir(path.join(dir, '.factory/artifacts'), { recursive: true })
    const files: [string, string][] = [
      ['F001-form.png', 'the form after submit'],
      ['F001-walk.webm', 'the walkthrough'],
      ['verify-F001.md', 'blind verification'],
    ]
    for (const [file, note] of files) {
      await fs.writeFile(path.join(dir, '.factory/artifacts', file), 'x')
      execFileSync('node', ['.factory/cli.mjs', 'ticket', 'evidence', 'F001', `.factory/artifacts/${file}`, note], {
        cwd: dir,
        stdio: 'ignore',
      })
    }
    const evidence = await ticketEvidence(dir, 'F001')
    expect(evidence.map((e) => [e.path, e.note, e.local])).toEqual([
      ['.factory/artifacts/F001-form.png', 'the form after submit', true],
      ['.factory/artifacts/F001-walk.webm', 'the walkthrough', false],
      ['.factory/artifacts/verify-F001.md', 'blind verification', false],
    ])
    for (const e of evidence) expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('is an empty list for a ticket that names no file', async () => {
    expect(await ticketEvidence(await project(), 'F001')).toEqual([])
  })
})
