import { afterEach, beforeEach, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'
import * as source from '../src/core/git'
import { oneLine, writeLine } from '../src/core/commit-line'
import { stamps } from '../src/core/files'

let dir: string
function git(...args: string[]) { return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() }
async function write(name: string, text: string | Buffer) {
  await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true })
  await fs.writeFile(path.join(dir, name), text)
}
async function hook(text: string) {
  await write('.git/hooks/pre-commit', `#!/bin/sh\n${text}\n`)
  await fs.chmod(path.join(dir, '.git/hooks/pre-commit'), 0o755)
}
/** What the page holds for a file: its path, and the time of the last write that it showed. */
const seen = async (...names: string[]) => Object.entries(await stamps(dir, names)).map(([p, stamp]) => ({ path: p, stamp }))
const inHead = () => git('ls-tree', '-r', '--name-only', 'HEAD').split('\n')
async function first() { await write('first', 'one\n'); git('add', 'first'); git('commit', '-m', 'First') }

beforeEach(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'harness-git-')))
  git('init', '-b', 'main'); git('config', 'user.name', 'Test User'); git('config', 'user.email', 'test@example.test'); git('config', 'commit.gpgsign', 'false')
})
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }) })

it('commits only the checked files, as the user, with no other line in the message', async () => {
  await write('a.ts', 'a\n'); await write('b.ts', 'b\n'); await write('old.ts', 'old\n')
  git('add', '.'); git('commit', '-m', 'Start')
  await write('a.ts', 'A\n'); await write('b.ts', 'B\n'); await write('new.ts', 'new\n'); await fs.rm(path.join(dir, 'old.ts'))
  const made = await source.commit(dir, '  Say hello  ', await seen('a.ts', 'new.ts', 'old.ts'))
  expect(made).toEqual({ hash: git('rev-parse', 'HEAD'), files: 3 })
  expect(git('log', '-1', '--format=%an|%cn|%B')).toBe('Test User|Test User|Say hello')
  expect(git('show', '--name-status', '--format=', 'HEAD').split('\n').sort()).toEqual(['A\tnew.ts', 'D\told.ts', 'M\ta.ts'])
  expect(git('status', '--porcelain')).toBe('M b.ts')
})

it('commits the first file of an empty repository, and a project in a folder of a repository', async () => {
  await write('new', 'hello\n')
  await source.commit(dir, 'New file', await seen('new'))
  expect(git('status', '--porcelain')).toBe('')
  await write('app/in.ts', 'in\n'); await write('out.ts', 'out\n')
  const app = path.join(dir, 'app')
  await source.commit(app, 'In the app', Object.entries(await stamps(app, ['in.ts'])).map(([p, stamp]) => ({ path: p, stamp })))
  expect(git('show', '--name-only', '--format=', 'HEAD')).toBe('app/in.ts')
  expect(git('status', '--porcelain')).toBe('?? out.ts')
})

it('stops when a checked file changed after the page showed it, and commits nothing', async () => {
  await first(); await write('first', 'two\n')
  const shown = await seen('first')
  await write('first', 'three\n'); await fs.utimes(path.join(dir, 'first'), new Date(), new Date(Date.now() + 5000))
  await expect(source.commit(dir, 'Late', shown)).rejects.toThrow('first changed while you pressed Commit')
  expect(git('log', '--format=%s')).toBe('First')
  expect(git('status', '--porcelain')).toBe('M first')
  await write('gone', 'x'); const there = await seen('gone'); await fs.rm(path.join(dir, 'gone'))
  await expect(source.commit(dir, 'Gone', there)).rejects.toThrow('has no change any more')
})

it('keeps what an agent staged out of the commit, and leaves it staged', async () => {
  await first(); await write('first', 'two\n'); await write('agent', 'work of an agent\n'); git('add', 'agent')
  await source.commit(dir, 'Mine', await seen('first'))
  expect(inHead()).toEqual(['first'])
  expect(git('status', '--porcelain')).toBe('A  agent')
  // A staged older version of a checked file does not go in: the file on disk does.
  await write('first', 'staged\n'); git('add', 'first'); await write('first', 'on disk\n')
  await source.commit(dir, 'From disk', await seen('first'))
  expect(git('show', 'HEAD:first')).toBe('on disk')
  expect(git('status', '--porcelain')).toBe('A  agent')
})

it('lets no other process stage or commit while it works', async () => {
  await first(); await write('first', 'mine\n'); await write('other', 'not checked')
  const marker = path.join(dir, '..', `${path.basename(dir)}-marker`)
  await hook(`GIT_INDEX_FILE='${path.join(dir, '.git/index')}' git add -- other 2>'${marker}'\nexit 0`)
  await source.commit(dir, 'Mine only', await seen('first'))
  expect(await fs.readFile(marker, 'utf8')).toContain('index.lock')
  await fs.rm(marker)
  expect(inHead()).toEqual(['first'])
  await write('.git/index.lock', 'owned'); await write('first', 'again\n')
  await expect(source.commit(dir, 'Busy', await seen('first'))).rejects.toThrow('busy')
  expect(await fs.readFile(path.join(dir, '.git/index.lock'), 'utf8')).toBe('owned')
})

it('runs the hooks of the project, and a hook that refuses leaves all as it was', async () => {
  await first(); await write('first', 'two'); await write('agent', 'x'); git('add', 'agent')
  const before = await fs.readFile(path.join(dir, '.git/index'))
  await hook('echo "Hook rejected" >&2\nexit 1')
  await expect(source.commit(dir, 'Rejected', await seen('first'))).rejects.toThrow('Hook rejected')
  expect((await fs.readFile(path.join(dir, '.git/index'))).equals(before)).toBe(true)
  expect(git('log', '--format=%s')).toBe('First')
  expect((await fs.readdir(path.join(dir, '.git'))).filter((f) => f.startsWith('index'))).toEqual(['index'])
})

it('treats names with stars, colons, new lines and Arabic letters as names, and refuses a path outside', async () => {
  const names = ['*.txt', ':file', 'عربي\nfile']
  for (const name of [...names, 'other.txt']) await write(name, name)
  await source.commit(dir, 'Names', await seen(...names))
  expect(git('status', '--porcelain')).toBe('?? other.txt')
  for (const bad of ['../escape', '.git/config', '/etc/passwd']) await expect(source.commit(dir, 'Bad', [{ path: bad, stamp: 1 }])).rejects.toThrow('Invalid')
})

it('commits hundreds of files at once', async () => {
  const names = Array.from({ length: 450 }, (_, i) => `many/file-${i}.txt`)
  for (const name of names) await write(name, name)
  expect((await source.commit(dir, 'Many', await seen(...names))).files).toBe(450)
  expect(inHead().length).toBe(450)
  expect(git('status', '--porcelain')).toBe('')
})

it('refuses in a merge, with a conflict, with no line and with no file', async () => {
  await first(); git('checkout', '-b', 'other'); await write('first', 'other\n'); git('commit', '-am', 'Other')
  git('checkout', 'main'); await write('first', 'main\n'); git('commit', '-am', 'Main')
  try { git('merge', 'other') } catch { /* the conflict that this test needs */ }
  await expect(source.commit(dir, 'Unresolved', await seen('first'))).rejects.toThrow('conflict')
  await write('first', 'both\n'); git('add', 'first')
  await expect(source.commit(dir, 'Half', await seen('first'))).rejects.toThrow('merge')
  await expect(source.commit(dir, ' ', await seen('first'))).rejects.toThrow('one line')
  await expect(source.commit(dir, 'None', [])).rejects.toThrow('at least one')
})

it('F169: never commits the credentials of a project, also in a folder below the repository', async () => {
  await first()
  await write('atlas/.harness/local/credentials.md', 'token: secret\n'); await write('atlas/readme.md', 'm\n')
  await expect(source.commit(dir, 'Leak', await seen('atlas/.harness/local/credentials.md'))).rejects.toThrow('credentials')
  const atlas = path.join(dir, 'atlas')
  await expect(source.commit(atlas, 'Leak', [{ path: '.harness/local/credentials.md', stamp: 1 }])).rejects.toThrow('credentials')
  await expect(source.changesText(atlas, ['.harness/local/credentials.md'], 1000)).rejects.toThrow('credentials')
  expect(git('log', '--format=%s')).toBe('First')
})

it('lists the commits that are on no server, and sends them', async () => {
  await first()
  expect(await source.unpushed(dir)).toMatchObject({ remote: false, count: 1, commits: [{ subject: 'First' }] })
  await expect(source.push(dir)).rejects.toThrow('no address')
  const server = `${dir}-server.git`
  execFileSync('git', ['init', '--bare', '-b', 'main', server], { stdio: 'ignore' })
  try {
    git('remote', 'add', 'origin', server)
    expect(await source.unpushed(dir)).toMatchObject({ remote: true, count: 1, commits: [{ subject: 'First', author: 'Test User' }] })
    expect(await source.push(dir)).toEqual({ branch: 'main', remote: 'origin' })
    expect((await source.unpushed(dir)).count).toBe(0)
    await write('first', 'two\n'); await source.commit(dir, 'Second', await seen('first'))
    expect((await source.unpushed(dir)).commits.map((c) => c.subject)).toEqual(['Second'])
    await source.push(dir)
    expect(execFileSync('git', ['log', '--format=%s', 'main'], { cwd: server, encoding: 'utf8' }).trim()).toBe('Second\nFirst')
  } finally { await fs.rm(server, { recursive: true, force: true }) }
})

it('asks an agent for the line with the changes of the checked files only', async () => {
  await first(); await write('first', 'two\n'); await write('private.txt', 'not checked\n')
  const bin = path.join(dir, '.git', 'fake-claude'), got = path.join(dir, '.git', 'got')
  await fs.writeFile(bin, `#!/bin/sh\ncat > '${got}'\necho '"The first file says two."'\n`, { mode: 0o755 })
  process.env.HARNESS_CLAUDE_BIN = bin
  try {
    expect(await writeLine(dir, ['first'])).toEqual({ line: 'The first file says two', by: 'Claude' })
    const text = await fs.readFile(got, 'utf8')
    expect(text).toContain('+two')
    expect(text).not.toContain('private.txt')
    // Both agents fail: the page says why, and nothing is written.
    await fs.writeFile(bin, '#!/bin/sh\necho "Please log in" >&2\nexit 1\n', { mode: 0o755 })
    process.env.HARNESS_CODEX_BIN = bin
    await expect(writeLine(dir, ['first'])).rejects.toThrow('Claude: Please log in')
  } finally {
    delete process.env.HARNESS_CLAUDE_BIN
    delete process.env.HARNESS_CODEX_BIN
  }
  expect(oneLine('```\n**Hello there.**\n```')).toBe('Hello there')
})
