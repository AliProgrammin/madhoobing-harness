// A wrapped bullet in memory.md's "Try it yourself" section lost every line after the
// first, so the panel showed a fragment and Copy handed over that same fragment.
import { describe, expect, it } from 'vitest'
import { readHandy } from '../src/core/factory'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

async function project(memory: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'handy-'))
  await fs.mkdir(path.join(dir, '.factory'), { recursive: true })
  await fs.writeFile(path.join(dir, '.factory/memory.md'), memory)
  return dir
}

describe('the Try it yourself panel', () => {
  it('keeps every line of a bullet that wraps', async () => {
    const dir = await project(
      '# Try it yourself\n' +
        '- Version history is visible in workspace "F027 Versions":\n' +
        '  four versions of the hero image, one Current.\n' +
        '  Local only.\n' +
        '- Staging: https://example.test\n',
    )
    const notes = await readHandy(dir)
    expect(notes).toHaveLength(2)
    expect(notes[0].body).toContain('four versions of the hero image')
    expect(notes[0].body).toContain('Local only.')
  })

  it('still reads a label and a url off a single-line bullet', async () => {
    const dir = await project('# Try it yourself\n- Staging: https://example.test\n')
    const [note] = await readHandy(dir)
    expect(note.label).toBe('Staging')
    expect(note.url).toBe('https://example.test')
  })

  it('stops at the next heading', async () => {
    const dir = await project('# Try it yourself\n- Staging: https://example.test\n\n# Decisions\n- Not a note.\n')
    expect(await readHandy(dir)).toHaveLength(1)
  })
})
