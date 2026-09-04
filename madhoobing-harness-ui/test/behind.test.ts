// A project keeps whatever harness it was adopted with, so the app has to be able to say
// which projects are on an older one than it carries, what each lacks, and what an update
// would write - all in the harness's own words, from the harness the app embeds.
import { test, expect } from 'vitest'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { behind, dirtyFiles, update } from '../src/core/factory.js'
import { setHost } from '../src/core/host.js'
import { nodeHost } from './host.js'

setHost(nodeHost())

const CLI = path.resolve(import.meta.dirname, '../resources/harness/bin/factory.mjs')

async function project(): Promise<string> {
  const dir = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'behind-')), 'app')
  execFileSync(process.execPath, [CLI, 'create', dir, '--json'], { stdio: 'ignore' })
  return dir
}

const version = (dir: string): Promise<string> => fs.readFile(path.join(dir, '.factory', 'version'), 'utf8')

test('a project the app just created is not behind', async () => {
  expect(await behind(CLI, await project())).toBeNull()
})

test('a project on an older version is behind, and the answer says what it lacks', async () => {
  const dir = await project()
  await fs.writeFile(path.join(dir, '.factory', 'version'), '1\n')
  await fs.rm(path.join(dir, '.factory', 'hooks', 'board-commit.mjs'))
  const b = await behind(CLI, dir)
  expect(b?.have).toBe(1)
  expect(b?.latest).toBeGreaterThan(1)
  expect(b?.since.join(' ')).toMatch(/hooks/)
  expect(b?.missing).toContain('.factory/hooks/board-commit.mjs')
})

test('a project with no version file predates version 1', async () => {
  const dir = await project()
  await fs.rm(path.join(dir, '.factory', 'version'))
  expect((await behind(CLI, dir))?.have).toBeNull()
})

test('a folder the CLI cannot answer about is a broken install, not a stale one', async () => {
  expect(await behind(CLI, await fs.mkdtemp(path.join(os.tmpdir(), 'behind-')))).toBeNull()
})

test('a dry run names what update would write and writes none of it; the real run writes it', async () => {
  const dir = await project()
  await fs.writeFile(path.join(dir, '.factory', 'version'), '1\n')

  const plan = await update(CLI, dir, true)
  expect(plan.dryRun).toBe(true)
  expect(plan.updated).toBe(true)
  expect(plan.files).toContain('.factory/version')
  expect(await version(dir)).toBe('1\n')

  const done = await update(CLI, dir)
  expect(done.dryRun).toBe(false)
  expect(done.files).toEqual(plan.files)
  expect(await version(dir)).toBe(`${done.version}\n`)
  expect(await behind(CLI, dir)).toBeNull()
})

test('the warning about a board the project buries comes through whole', async () => {
  const dir = await project()
  await fs.writeFile(path.join(dir, '.gitignore'), 'node_modules/\n.factory/\n')
  execFileSync('git', ['init', '-q'], { cwd: dir })
  expect((await update(CLI, dir, true)).warning).toMatch(/NOT durable/)
})

test('dirty files are what git status lists, and nothing outside a repository', async () => {
  const dir = await project()
  expect(await dirtyFiles(dir)).toEqual([])
  execFileSync('git', ['init', '-q'], { cwd: dir })
  await fs.writeFile(path.join(dir, 'notes.txt'), 'in flight\n')
  expect(await dirtyFiles(dir)).toContain('notes.txt')
})
