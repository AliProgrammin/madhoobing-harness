import { describe, expect, it, beforeAll } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MAX_TEXT, realInside, write, read } from '../src/core/files'

// A symlink inside the project is a path that says one thing and points at another. Every
// reader and writer must refuse it the way it refuses `..`.
let root: string, outside: string
beforeAll(async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-files-'))
  root = path.join(base, 'project'); outside = path.join(base, 'outside')
  await fs.mkdir(root); await fs.mkdir(outside)
  await fs.writeFile(path.join(outside, 'secret.md'), 'outside', 'utf8')
  await fs.symlink(path.join(outside, 'secret.md'), path.join(root, 'link.md'))
  await fs.symlink(outside, path.join(root, 'linkdir'))
  await fs.symlink(path.join(outside, 'missing.md'), path.join(root, 'dangling.md'))
})

describe('realInside', () => {
  it('accepts a plain path and a file that does not exist yet', async () => {
    expect(await realInside(root, 'notes.md')).toBe(path.join(await fs.realpath(root), 'notes.md'))
    expect(await realInside(root, 'deep/er/new.md')).toContain(path.join('deep', 'er', 'new.md'))
  })
  it('refuses .. and absolute paths', async () => {
    await expect(realInside(root, '../outside/secret.md')).rejects.toThrow('outside')
    await expect(realInside(root, path.join(outside, 'secret.md'))).rejects.toThrow('outside')
  })
  it('refuses a symlinked file, a symlinked folder and a dangling link', async () => {
    await expect(realInside(root, 'link.md')).rejects.toThrow('outside')
    await expect(realInside(root, 'linkdir/new.md')).rejects.toThrow('outside')
    await expect(realInside(root, 'dangling.md')).rejects.toThrow('outside')
  })
})

describe('write and read', () => {
  it('never write through a link', async () => {
    await expect(write(root, 'link.md', 'x')).rejects.toThrow('outside')
    await expect(write(root, 'linkdir/new.md', 'x')).rejects.toThrow('outside')
    await expect(write(root, 'dangling.md', 'x')).rejects.toThrow('outside')
    expect(await fs.readFile(path.join(outside, 'secret.md'), 'utf8')).toBe('outside')
    await expect(fs.stat(path.join(outside, 'missing.md'))).rejects.toThrow()
  })
  it('never read through a link', async () => {
    await expect(read(root, 'link.md')).rejects.toThrow('outside')
  })
  it('still write and read a real file', async () => {
    await write(root, 'notes.md', 'hello')
    expect((await read(root, 'notes.md')).text).toBe('hello')
  })
  it('refuse a text file over the cap and name Open elsewhere', async () => {
    await fs.writeFile(path.join(root, 'big.log'), Buffer.alloc(MAX_TEXT + 1, 0x61))
    await expect(read(root, 'big.log')).rejects.toThrow('Open elsewhere')
    expect((await read(root, 'big.log').catch((e: Error) => e.message))).toContain('big.log')
  })
  it('never read a file with no text viewer', async () => {
    await fs.writeFile(path.join(root, 'huge.zip'), Buffer.alloc(MAX_TEXT * 2, 0))
    expect((await read(root, 'huge.zip')).text).toBeNull()
  })
})
