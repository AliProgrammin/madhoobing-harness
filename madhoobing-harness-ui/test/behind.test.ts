// A project keeps whatever CLI it was adopted with, so the dashboard has to be able to say
// which projects are on an older one than the app carries.
import { test, expect } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { behind } from '../src/main/factory.js'

async function harness(): Promise<string> {
  const cli = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'harness-')), 'factory.mjs')
  await fs.writeFile(cli, '// current\n')
  return cli
}

async function project(vendored: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'behind-'))
  await fs.mkdir(path.join(dir, '.factory'), { recursive: true })
  if (vendored) await fs.writeFile(path.join(dir, '.factory', 'cli.mjs'), vendored)
  return dir
}

test('a project on the same CLI the app carries is not behind', async () => {
  expect(await behind(await harness(), await project('// current\n'))).toBe(false)
})

test('a project on an older CLI is behind', async () => {
  expect(await behind(await harness(), await project('// old\n'))).toBe(true)
})

test('a project with no CLI at all is a broken install, not a stale one', async () => {
  expect(await behind(await harness(), await project(''))).toBe(false)
})
