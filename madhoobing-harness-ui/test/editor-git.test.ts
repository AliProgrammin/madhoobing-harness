import { afterEach, beforeEach, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'
import * as source from '../src/core/git'
import * as files from '../src/core/files'
import { diffLines, lines } from '../src/renderer/src/editor/diff'

let repo: string
let dir: string // the project sits one folder below the repository root
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const put = (name: string, text: string) => fs.writeFile(path.join(dir, name), text)
const read = (name: string) => fs.readFile(path.join(dir, name), 'utf8')

beforeEach(async () => {
  repo = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'harness-editor-')))
  dir = path.join(repo, 'app')
  await fs.mkdir(dir)
  git('init', '-b', 'main'); git('config', 'user.name', 'Test User'); git('config', 'user.email', 'test@example.test'); git('config', 'commit.gpgsign', 'false')
  await put('gate.py', 'a\nb\nc\nd\ne\n')
  await fs.writeFile(path.join(repo, 'outside.txt'), 'not in the project\n')
  git('add', '-A'); git('commit', '-m', 'F031 Eval gate: first version')
  await put('gate.py', 'a\nB\nc\nd\ne\nf\n')
  git('commit', '-am', 'Tidy comments')
})
afterEach(async () => { await fs.rm(repo, { recursive: true, force: true }) })

it('lists changed files of the project folder only, with git line counts and the slice of each commit', async () => {
  await put('gate.py', 'a\nB\nc\nD\ne\nf\ng\n')
  await put('new.md', 'one\ntwo\n')
  await fs.writeFile(path.join(repo, 'outside.txt'), 'changed\n')
  // A commit that starts with the name of a slice belongs to it.
  await fs.mkdir(path.join(dir, '.harness/slices'), { recursive: true })
  await put('.harness/slices/tidy.md', '# Tidy\n')
  git('add', '.'); git('reset', '-q', 'app/gate.py', 'app/new.md', 'outside.txt'); git('commit', '-m', 'tidy: write the slice')
  const c = await source.editorChanges(dir)
  expect(c.repository).toBe(true)
  expect(c.branch).toBe('main')
  expect(c.files).toEqual([
    { path: 'gate.py', status: 'M', plus: 2, minus: 1, binary: false },
    { path: 'new.md', status: 'A', plus: 2, minus: 0, binary: false },
  ])
  expect(c.commits!.map((x) => [x.subject, x.task])).toEqual([['tidy: write the slice', 'tidy'], ['Tidy comments', null], ['F031 Eval gate: first version', 'F031']])
  expect(c.commits![2].files).toEqual([{ path: 'gate.py', plus: 5, minus: 0, binary: false }])
  // HEAD did not move: the log is not read again.
  expect((await source.editorChanges(dir, c.head)).commits).toBeNull()
})

it('reverts one hunk and keeps the others, and refuses when the file changed since', async () => {
  await put('gate.py', 'a\nX\nc\nd\ne\nf\nnew\n')
  const head = lines((await source.textAt(dir, 'gate.py', 'HEAD')).text)
  const now = lines(await read('gate.py'))
  const hs = diffLines(head, now)
  expect(hs.length).toBe(2)
  const h = hs[1]
  const hunk = { ...h, old: head.slice(h.a0, h.a1), now: now.slice(h.b0, h.b1) }
  await put('gate.py', 'a\nY\nc\nd\ne\nf\nnew\n') // an agent writes again: the hunk lines still match
  await source.revertHunk(dir, 'gate.py', hunk)
  expect(await read('gate.py')).toBe('a\nY\nc\nd\ne\nf\n')
  await expect(source.revertHunk(dir, 'gate.py', hunk)).rejects.toThrow('changed on disk')
  expect(await read('gate.py')).toBe('a\nY\nc\nd\ne\nf\n')
})

it('reads blame, line history and file history from real commits', async () => {
  const first = git('rev-parse', 'HEAD~1')
  const blame = await source.blameLine(dir, 'gate.py', 1)
  expect(blame).toMatchObject({ hash: first, author: 'Test User', subject: 'F031 Eval gate: first version', task: 'F031' })
  expect((await source.lineHistory(dir, 'gate.py', 2, 2)).map((c) => c.subject)).toEqual(['Tidy comments', 'F031 Eval gate: first version'])
  expect((await source.lineHistory(dir, 'gate.py', 1, 1)).map((c) => c.hash)).toEqual([first])
  expect((await source.fileHistory(dir, 'gate.py')).length).toBe(2)
  expect((await source.textAt(dir, 'gate.py', `${first}^`)).text).toBeNull()
  expect((await source.textAt(dir, 'gate.py', first)).text).toBe('a\nb\nc\nd\ne\n')
  await expect(source.textAt(dir, '../outside.txt', 'HEAD')).rejects.toThrow('Invalid')
  await expect(source.textAt(dir, 'gate.py', 'HEAD; rm')).rejects.toThrow('Invalid revision')
})

it('reverts a whole file: a changed file comes back, a new file goes', async () => {
  await put('gate.py', 'gone\n')
  await put('new.md', 'x\n')
  await source.revertFile(dir, 'gate.py')
  await source.revertFile(dir, 'new.md')
  expect(await read('gate.py')).toBe('a\nB\nc\nd\ne\nf\n')
  await expect(read('new.md')).rejects.toThrow()
})

it('searches the project text files and loads a deep folder on request', async () => {
  await fs.mkdir(path.join(dir, 'a/b/c/d/e'), { recursive: true })
  await put('a/b/c/d/e/deep.ts', 'const needle = 1\n')
  const r = await files.search(dir, 'NEEDLE')
  expect(r.hits).toEqual([{ path: 'a/b/c/d/e/deep.ts', line: 1, col: 6, text: 'const needle = 1' }])
  expect((await files.search(dir, 'NEEDLE', true)).hits).toEqual([])
  const top = await files.tree(dir)
  const d = top[0].children![0].children![0].children![0]
  expect(d).toEqual({ name: 'd', path: 'a/b/c/d', dir: true })
  expect((await files.tree(dir, 'a/b/c/d'))[0].children).toEqual([{ name: 'deep.ts', path: 'a/b/c/d/e/deep.ts', dir: false }])
  expect((await files.stamps(dir, ['gate.py', 'missing'])).missing).toBeNull()
})

it('marks no change on an ignored file, and reverts the last line of a file with no final break', async () => {
  await fs.writeFile(path.join(repo, '.gitignore'), 'app/scratch.txt\n')
  await put('scratch.txt', 'one\ntwo\n')
  expect(await source.textAt(dir, 'scratch.txt', 'HEAD')).toEqual({ text: null, binary: false, ignored: true })
  expect((await source.textAt(dir, 'new.txt', 'HEAD')).ignored).toBe(false)
  await put('gate.py', 'a\nB\nc\nd\ne\nf')
  const head = lines((await source.textAt(dir, 'gate.py', 'HEAD')).text)
  const now = lines(await read('gate.py'))
  const [h] = diffLines(head, now)
  await source.revertHunk(dir, 'gate.py', { ...h, old: head.slice(h.a0, h.a1), now: now.slice(h.b0, h.b1) })
  expect(await read('gate.py')).toBe('a\nB\nc\nd\ne\nf\n')
})

it('decides text by content: a Dockerfile is text, NUL bytes are binary, and a binary file is not written', async () => {
  await put('Dockerfile', 'FROM node:22\n')
  await fs.writeFile(path.join(dir, 'blob.bin'), Buffer.from([1, 0, 2, 3]))
  expect((await files.read(dir, 'Dockerfile')).text).toBe('FROM node:22\n')
  expect(await files.read(dir, 'blob.bin')).toMatchObject({ text: null, kind: 'binary', size: 4 })
  expect(await files.read(dir, 'blob.bin', true)).toMatchObject({ binary: true })
  await expect(files.write(dir, 'blob.bin', 'x')).rejects.toThrow('not text')
  await files.write(dir, 'Dockerfile', 'FROM node:24\n')
  expect(await read('Dockerfile')).toBe('FROM node:24\n')
})
