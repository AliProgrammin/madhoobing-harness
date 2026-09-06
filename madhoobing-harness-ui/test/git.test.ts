import { afterEach, beforeEach, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'
import * as source from '../src/core/git'

let dir: string
function git(...args: string[]) { return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() }
async function write(name: string, text: string | Buffer) { await fs.writeFile(path.join(dir, name), text) }
async function first() { await write('first', 'one\n'); git('add', 'first'); git('commit', '-m', 'First') }
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-git-'))
  git('init', '-b', 'main'); git('config', 'user.name', 'Test User'); git('config', 'user.email', 'test@example.test'); git('config', 'commit.gpgsign', 'false')
})
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }) })

it('stages, previews, unstages and commits on an unborn branch', async () => {
  await write('new', 'hello\n')
  expect((await source.status(dir)).head).toBeNull()
  expect((await source.diff(dir, 'new', false)).text).toContain('+hello')
  await source.stage(dir, ['new'])
  expect((await source.diff(dir, 'new', true)).text).toContain('+hello')
  await source.unstage(dir, ['new'])
  expect((await source.status(dir)).changes[0].index).toBe('?')
  await source.stage(dir, ['new'])
  const status = await source.status(dir)
  const committed = await source.commit(dir, 'New file', status.indexToken)
  expect(committed.hash).toBe(git('rev-parse', 'HEAD'))
  expect(git('log', '-1', '--format=%an')).toBe('Test User')
  expect((await source.status(dir)).changes).toEqual([])
})
it('handles partial staging, deleted files, and stale commit snapshots', async () => {
  await first(); await write('first', 'two\n'); await source.stage(dir, ['first'])
  const reviewed = await source.status(dir)
  await write('other', 'other'); git('add', 'other')
  await expect(source.commit(dir, 'Stale', reviewed.indexToken)).rejects.toThrow('changed')
  expect(git('diff', '--cached', '--name-only')).toBe('first\nother')
  await source.unstage(dir, ['other']); await write('first', 'three\n')
  const current = await source.status(dir)
  await source.commit(dir, 'Only staged', current.indexToken)
  expect(git('show', 'HEAD:first')).toBe('two')
  expect((await source.diff(dir, 'first', false)).text).toContain('+three')
  await fs.rm(path.join(dir, 'first')); await source.stage(dir, ['first']); await source.unstage(dir, ['first'])
  expect((await source.status(dir)).changes.find((row) => row.path === 'first')?.worktree).toBe('D')
})
it('treats Unicode, newlines, and pathspec metacharacters literally', async () => {
  for (const name of ['*.txt', 'other.txt', ':file', 'عربي\nfile']) await write(name, name)
  await source.stage(dir, ['*.txt', ':file', 'عربي\nfile'])
  const rows = (await source.status(dir)).changes
  expect(rows.find((row) => row.path === 'other.txt')?.index).toBe('?')
  expect(rows.find((row) => row.path === 'عربي\nfile')?.index).toBe('A')
  await expect(source.stage(dir, ['../escape'])).rejects.toThrow('Invalid')
  await expect(source.stage(dir, ['.git/config'])).rejects.toThrow('Invalid')
  await expect(source.stage(dir, ['gone'])).rejects.toThrow('no longer')
})
it('parses renamed paths and unstages both sides', async () => {
  await first(); git('mv', 'first', 'new\nname')
  expect((await source.status(dir)).changes).toEqual([{ path: 'new\nname', originalPath: 'first', index: 'R', worktree: ' ', conflict: false }])
  expect((await source.diff(dir, 'new\nname', true)).text).toContain('rename')
  await write('new\nname', 'one\ntwo\n'); await source.stage(dir, ['new\nname'])
  expect((await source.diff(dir, 'new\nname', true)).text).toContain('+two')
  await source.unstage(dir, ['new\nname'])
  expect(git('diff', '--cached', '--name-only')).toBe('')
})
it('shows binary and bounded untracked content without following links', async () => {
  await write('binary', Buffer.from([0, 1, 2])); await write('large', 'a'.repeat(300000))
  await fs.symlink('/etc/passwd', path.join(dir, 'link'))
  expect((await source.diff(dir, 'binary', false)).binary).toBe(true)
  expect((await source.diff(dir, 'large', false)).truncated).toBe(true)
  expect((await source.diff(dir, 'link', false)).text).toBe('+/etc/passwd')
  await source.stage(dir, ['binary'])
  expect((await source.diff(dir, 'binary', true)).binary).toBe(true)
})
it('reports repository root for nested projects and nonrepository state', async () => {
  await fs.mkdir(path.join(dir, 'child'))
  expect((await source.status(path.join(dir, 'child'))).root).toBe(await fs.realpath(dir))
  await fs.rm(path.join(dir, '.git'), { recursive: true })
  expect((await source.status(dir)).repository).toBe(false)
  await expect(source.stage(dir, ['file'])).rejects.toThrow('not in a Git')
})
it('reports outgoing commits with configured upstream and no-upstream state', async () => {
  await first(); expect((await source.status(dir)).upstream).toBeNull()
  git('branch', 'upstream'); git('branch', '--set-upstream-to=upstream')
  await write('first', 'two'); git('commit', '-am', 'Second')
  const status = await source.status(dir)
  expect(status.ahead).toBe(1); expect(status.behind).toBe(0)
  expect(status.outgoing).toEqual([{ hash: git('rev-parse', 'HEAD'), subject: 'Second', author: 'Test User', date: git('log', '-1', '--format=%aI') }])
})
it('reports conflicts and refuses a commit', async () => {
  await first(); git('checkout', '-b', 'other'); await write('first', 'other\n'); git('commit', '-am', 'Other')
  git('checkout', 'main'); await write('first', 'main\n'); git('commit', '-am', 'Main')
  try { git('merge', 'other') } catch {}
  const status = await source.status(dir)
  expect(status.changes[0].conflict).toBe(true)
  await expect(source.commit(dir, 'Unresolved', status.indexToken)).rejects.toThrow('conflicts')
})
it('honors hooks and leaves the real index intact when a hook rejects', async () => {
  await first(); await write('first', 'two'); await source.stage(dir, ['first'])
  await write('.git/hooks/pre-commit', '#!/bin/sh\necho "Hook rejected" >&2\nexit 1\n'); await fs.chmod(path.join(dir, '.git/hooks/pre-commit'), 0o755)
  const status = await source.status(dir)
  await expect(source.commit(dir, 'Rejected', status.indexToken)).rejects.toThrow('Hook rejected')
  expect((await source.status(dir)).indexToken).toBe(status.indexToken)
  expect(git('log', '-1', '--format=%s')).toBe('First')
})
it('refuses a locked index and does not remove another process lock', async () => {
  await first(); await write('first', 'two'); await source.stage(dir, ['first'])
  const status = await source.status(dir)
  await write('.git/index.lock', 'owned')
  await expect(source.commit(dir, 'Busy', status.indexToken)).rejects.toThrow('busy')
  expect(await fs.readFile(path.join(dir, '.git/index.lock'), 'utf8')).toBe('owned')
})
it('keeps concurrent staging out of a reviewed commit', async () => {
  await first(); await write('first', 'reviewed'); await source.stage(dir, ['first']); await write('other', 'not reviewed')
  const index = path.join(dir, '.git/index')
  const marker = path.join(dir, 'concurrent-result')
  await write('.git/hooks/pre-commit', `#!/bin/sh\nGIT_INDEX_FILE='${index}' git add -- other 2>'${marker}'\nexit 0\n`)
  await fs.chmod(path.join(dir, '.git/hooks/pre-commit'), 0o755)
  await source.commit(dir, 'Reviewed only', (await source.status(dir)).indexToken)
  expect(git('ls-tree', '--name-only', 'HEAD')).toBe('first')
  expect(await fs.readFile(marker, 'utf8')).toContain('index.lock')
  expect((await source.status(dir)).changes.find((row) => row.path === 'other')?.index).toBe('?')
})
it('rejects an unchanged index after HEAD moves', async () => {
  await first(); await write('first', 'reviewed'); await source.stage(dir, ['first'])
  const status = await source.status(dir)
  git('commit', '--allow-empty', '--only', '-m', 'Other agent')
  await expect(source.commit(dir, 'Old view', status.indexToken)).rejects.toThrow('changed')
})
it('bounds tracked text diffs', async () => {
  await first(); await write('first', 'x'.repeat(300000))
  const result = await source.diff(dir, 'first', false)
  expect(result.truncated).toBe(true)
  expect(result.text.length).toBeLessThanOrEqual(256 * 1024)
})

it('reports access and missing-directory errors instead of nonrepository state', async () => {
  await expect(source.status(path.join(dir, 'missing'))).rejects.toThrow()
})

it.each([' ', '\n'])('preserves a repository path ending with %j', async (suffix) => {
  const renamed = `${dir}${suffix}`
  await fs.rename(dir, renamed)
  dir = renamed
  await write('new', 'hello\n')
  expect((await source.status(dir)).root).toBe(await fs.realpath(dir))
  await source.stage(dir, ['new'])
  expect((await source.diff(dir, 'new', true)).text).toContain('+hello')
  await source.commit(dir, 'Preserve path', (await source.status(dir)).indexToken)
  expect((await source.status(dir)).changes).toEqual([])
})
