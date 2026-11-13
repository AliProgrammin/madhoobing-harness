// The strip under the project header: the recipe and the feature map of verify.md (or the
// "Try it yourself" section of memory.md in an older project) and the whole of
// credentials.md, each note saying which file it came from.
import { describe, expect, it } from 'vitest'
import { createCredentials, readHandy } from '../src/core/factory'
import { setHost } from '../src/core/host'
import { nodeHost } from './host'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

setHost(nodeHost())

async function project(memory: string, credentials?: string, verify?: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'handy-'))
  await fs.mkdir(path.join(dir, '.factory'), { recursive: true })
  await fs.writeFile(path.join(dir, '.factory/memory.md'), memory)
  if (credentials !== undefined) await fs.writeFile(path.join(dir, '.factory/credentials.md'), credentials)
  if (verify !== undefined) await fs.writeFile(path.join(dir, '.factory/verify.md'), verify)
  return dir
}

const verifyTemplate = await fs.readFile(
  path.resolve(import.meta.dirname, '../resources/harness/templates/basic/.factory/verify.md'),
  'utf8',
)
// The template with the recipe's first line and one feature filled in, the rest left as
// placeholders.
const filledVerify = verifyTemplate
  .replace('- Start from zero: <the commands that install and start it on a clean checkout>', '- Start from zero: npm ci && npm run dev')
  .replace('- Drive: <how a user uses it: a url and an account, or a command and its input>', '- Drive: https://staging.example.test as admin')
  .replace(
    '### <feature> (<ticket ids>)',
    '### Login (F012)\n- Get to it: the Sign in button on the home page\n- Traps: a wrong password shows "Try again"\n\n### <feature> (<ticket ids>)',
  )
const memorySection = '# Memory\n\n## Entries\n\n# Try it yourself\n- Staging: https://old.example.test\n'

describe('the source of the Try it yourself group', () => {
  it('shows the recipe and the feature map when only verify.md has content', async () => {
    const handy = await readHandy(await project('# Memory\n', undefined, filledVerify))
    expect(handy.source).toBe('.factory/verify.md')
    expect(handy.notes.map((n) => (n.heading ? `# ${n.label}` : `${n.label}: ${n.body}`))).toEqual([
      '# Recipe',
      'Start from zero: npm ci && npm run dev',
      'Drive: https://staging.example.test as admin',
      '# Feature map',
      '# Login (F012)',
      'Get to it: the Sign in button on the home page',
      'Traps: a wrong password shows "Try again"',
    ])
    expect(handy.notes[2].url).toBe('https://staging.example.test')
    expect(handy.notes.every((n) => !n.local)).toBe(true)
  })

  it('falls back to the memory section when only memory.md has content', async () => {
    const handy = await readHandy(await project(memorySection))
    expect(handy.source).toBe('.factory/memory.md')
    expect(handy.notes.map((n) => n.body)).toEqual(['https://old.example.test'])
  })

  it('falls back to the memory section when verify.md is still the empty template', async () => {
    const handy = await readHandy(await project(memorySection, undefined, verifyTemplate))
    expect(handy.source).toBe('.factory/memory.md')
    expect(handy.notes.map((n) => n.body)).toEqual(['https://old.example.test'])
  })

  it('takes verify.md, and nothing of the memory section, when both have content', async () => {
    const handy = await readHandy(await project(memorySection, undefined, filledVerify))
    expect(handy.source).toBe('.factory/verify.md')
    expect(handy.notes.some((n) => /old\.example/.test(n.body))).toBe(false)
    expect(handy.notes.some((n) => /npm ci/.test(n.body))).toBe(true)
  })

  it('reads the empty template as empty, and names verify.md as the place to write', async () => {
    const handy = await readHandy(await project('# Memory\n', undefined, verifyTemplate))
    expect(handy.source).toBe('.factory/verify.md')
    expect(handy.notes).toEqual([])
  })
})

describe('the Try it yourself group', () => {
  // A wrapped bullet used to lose every line after the first, so the panel showed a
  // fragment and Copy handed over that same fragment.
  it('keeps every line of a bullet that wraps', async () => {
    const dir = await project(
      '# Try it yourself\n' +
        '- Version history is visible in workspace "F027 Versions":\n' +
        '  four versions of the hero image, one Current.\n' +
        '  Local only.\n' +
        '- Staging: https://example.test\n',
    )
    const { notes } = await readHandy(dir)
    expect(notes).toHaveLength(2)
    expect(notes[0].body).toContain('four versions of the hero image')
    expect(notes[0].body).toContain('Local only.')
  })

  it('still reads a label and a url off a single-line bullet', async () => {
    const dir = await project('# Try it yourself\n- Staging: https://example.test\n')
    const [note] = (await readHandy(dir)).notes
    expect(note.label).toBe('Staging')
    expect(note.url).toBe('https://example.test')
    expect(note.local).toBe(false)
  })

  it('stops at the next heading', async () => {
    const dir = await project('# Try it yourself\n- Staging: https://example.test\n\n# Decisions\n- Not a note.\n')
    expect((await readHandy(dir)).notes).toHaveLength(1)
  })
})

describe('the Credentials group', () => {
  it('says when the file is missing, and reads nothing from it', async () => {
    const handy = await readHandy(await project('# Try it yourself\n'))
    expect(handy.hasCredentials).toBe(false)
    expect(handy.notes).toEqual([])
  })

  it('shows every non-empty line, bullet or not, and splits label from value', async () => {
    const dir = await project(
      '# Try it yourself\n',
      '# Credentials\n\n- Staging admin: admin@example.test / hunter2\nAPI key: sk-test-123\n\nplain note without a colon\n',
    )
    const { notes, hasCredentials } = await readHandy(dir)
    expect(hasCredentials).toBe(true)
    expect(notes.map((n) => [n.label, n.body])).toEqual([
      ['Staging admin', 'admin@example.test / hunter2'],
      ['API key', 'sk-test-123'],
      ['', 'plain note without a colon'],
    ])
    expect(notes.every((n) => n.local && !n.heading)).toBe(true)
  })

  it('reads a heading as a title over the lines under it, and never as a value', async () => {
    const dir = await project('# Try it yourself\n', '# Credentials\n\n## Staging\nadmin: hunter2\n\n## Production\nadmin: hunter3\n')
    const { notes } = await readHandy(dir)
    expect(notes.map((n) => (n.heading ? `# ${n.label}` : n.body))).toEqual([
      '# Staging',
      'hunter2',
      '# Production',
      'hunter3',
    ])
  })

  it('skips the template prose, a comment line and the file title', async () => {
    const template = await fs.readFile(
      path.resolve(import.meta.dirname, '../resources/harness/templates/basic/.factory/credentials.md'),
      'utf8',
    )
    const dir = await project('# Try it yourself\n', template + '\n<!-- a note to self -->\n- Real one: me@example.test / pw\n')
    const { notes } = await readHandy(dir)
    expect(notes.map((n) => n.body)).toEqual(['me@example.test / pw'])
  })
})

describe('createCredentials', () => {
  it('writes the file with its one-line comment header, and shows nothing yet', async () => {
    const dir = await project('# Try it yourself\n')
    await createCredentials(dir)
    const text = await fs.readFile(path.join(dir, '.factory/credentials.md'), 'utf8')
    expect(text.split('\n').filter(Boolean)).toHaveLength(1)
    expect(text).toMatch(/^<!--.*-->\n$/)
    const handy = await readHandy(dir)
    expect(handy.hasCredentials).toBe(true)
    expect(handy.notes).toEqual([])
  })

  it('never replaces a file that exists', async () => {
    const dir = await project('# Try it yourself\n', 'admin: keep-me\n')
    await expect(createCredentials(dir)).rejects.toThrow()
    expect(await fs.readFile(path.join(dir, '.factory/credentials.md'), 'utf8')).toBe('admin: keep-me\n')
  })

  it('refuses a .factory that is a link outside the project', async () => {
    const base = await fs.mkdtemp(path.join(os.tmpdir(), 'handy-link-'))
    const dir = path.join(base, 'project')
    const outside = path.join(base, 'outside')
    await fs.mkdir(dir)
    await fs.mkdir(outside)
    await fs.symlink(outside, path.join(dir, '.factory'))
    await expect(createCredentials(dir)).rejects.toThrow('outside')
    expect(await fs.readdir(outside)).toEqual([])
  })
})
