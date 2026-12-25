// How to run a project: the Commands section of README.md, and the logins of the user, which stay on
// this computer.
import { describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setHost } from '../src/core/host'
import { createCredentials, createProject, readHandy } from '../src/core/project'
import { nodeHost } from './host'

setHost(nodeHost())

const LOGINS = '.harness/local/credentials.md'

async function project(readme: string, credentials?: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'handy-'))
  await fs.mkdir(path.join(dir, '.harness/local'), { recursive: true })
  await fs.writeFile(path.join(dir, 'README.md'), readme)
  if (credentials !== undefined) await fs.writeFile(path.join(dir, LOGINS), credentials)
  return dir
}

describe('the commands of README.md', () => {
  it('shows the lines of the section, with their label and address, and stops at the next heading', async () => {
    const { notes } = await readHandy(await project('# Shop\n\n## Commands\n\n- Start: `npm run dev`\n- Staging: https://staging.example.test as admin\n\n## Files\n\n- Not a command.\n'))
    expect(notes.map((n) => [n.label, n.body, n.url, n.local])).toEqual([
      ['Start', '`npm run dev`', null, false],
      ['Staging', 'https://staging.example.test as admin', 'https://staging.example.test', false],
    ])
  })

  // A wrapped bullet used to lose every line after the first, so Copy handed over a fragment.
  it('keeps every line of a bullet that wraps, and leaves out a gap of a form', async () => {
    const { notes } = await readHandy(await project('## Commands\n\n- Start: npm ci, then\n  npm run dev on port 3000.\n- Test: <the command that tests it>\n'))
    expect(notes.map((n) => n.body)).toEqual(['npm ci, then npm run dev on port 3000.'])
  })

  it('shows nothing for the README of a new project, and for no README', async () => {
    expect((await readHandy(await createProject(await fs.mkdtemp(path.join(os.tmpdir(), 'handy-')), 'new'))).notes).toEqual([])
    expect(await readHandy(await fs.mkdtemp(path.join(os.tmpdir(), 'handy-')))).toEqual({ notes: [], hasCredentials: false })
  })
})

describe('the logins of the user', () => {
  it('shows every non-empty line, bullet or not, and splits label from value', async () => {
    const { notes, hasCredentials } = await readHandy(await project('# Shop\n', '# Credentials\n\n- Staging admin: admin@example.test / hunter2\nAPI key: sk-test-123\n\nplain note without a colon\n'))
    expect(hasCredentials).toBe(true)
    expect(notes.map((n) => [n.label, n.body])).toEqual([
      ['Staging admin', 'admin@example.test / hunter2'],
      ['API key', 'sk-test-123'],
      ['', 'plain note without a colon'],
    ])
    expect(notes.every((n) => n.local && !n.heading)).toBe(true)
  })

  it('reads a heading as a title over the lines under it, and leaves out a comment', async () => {
    const { notes } = await readHandy(await project('# Shop\n', '# Credentials\n\n<!-- a note to self -->\n## Staging\nadmin: hunter2\n\n## Production\nadmin: hunter3\n'))
    expect(notes.map((n) => (n.heading ? `# ${n.label}` : n.body))).toEqual(['# Staging', 'hunter2', '# Production', 'hunter3'])
  })
})

describe('createCredentials', () => {
  it('writes the file with its one-line comment, and shows nothing yet', async () => {
    const dir = await project('# Shop\n')
    await createCredentials(dir)
    expect(await fs.readFile(path.join(dir, LOGINS), 'utf8')).toMatch(/^<!--.*-->\n$/)
    expect(await readHandy(dir)).toEqual({ notes: [], hasCredentials: true })
  })

  it('never replaces a file that exists', async () => {
    const dir = await project('# Shop\n', 'admin: keep-me\n')
    await expect(createCredentials(dir)).rejects.toThrow()
    expect(await fs.readFile(path.join(dir, LOGINS), 'utf8')).toBe('admin: keep-me\n')
  })

  it('refuses a .harness that is a link outside the project', async () => {
    const base = await fs.mkdtemp(path.join(os.tmpdir(), 'handy-link-'))
    const dir = path.join(base, 'project')
    const outside = path.join(base, 'outside')
    await fs.mkdir(dir)
    await fs.mkdir(outside)
    await fs.symlink(outside, path.join(dir, '.harness'))
    await expect(createCredentials(dir)).rejects.toThrow('outside')
    expect(await fs.readdir(outside)).toEqual([])
  })
})
