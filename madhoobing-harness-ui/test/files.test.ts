import { describe, expect, it, beforeAll } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MAX_PASTE, PASTE_DIR, realInside, savePastedImage, write, read } from '../src/core/files'
import { MAX_TEXT, create, entry, list, makeWritable, rename } from '../src/core/files'
import { READ_ONLY } from '../src/shared/types'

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
  it('write a file again, folder and all, after it was deleted on disk', async () => {
    await write(root, 'gone/deep/notes.md', 'mine')
    expect(await fs.readFile(path.join(root, 'gone/deep/notes.md'), 'utf8')).toBe('mine')
  })
  it('name a read-only file in plain words, and make it writable on request', async () => {
    const file = path.join(root, 'locked.md')
    await fs.writeFile(file, 'old')
    await fs.chmod(file, 0o444)
    await expect(write(root, 'locked.md', 'new')).rejects.toThrow(READ_ONLY)
    await makeWritable(root, 'locked.md')
    await write(root, 'locked.md', 'new')
    expect(await fs.readFile(file, 'utf8')).toBe('new')
  })
  it('never read a file with no text viewer', async () => {
    await fs.writeFile(path.join(root, 'huge.zip'), Buffer.alloc(MAX_TEXT * 2, 0))
    expect((await read(root, 'huge.zip')).text).toBeNull()
  })
})

describe('new files and folders, and other names', () => {
  it('makes a file with its folders, and never replaces one', async () => {
    await create(root, 'plans/new/idea.md')
    expect(await fs.readFile(path.join(root, 'plans/new/idea.md'), 'utf8')).toBe('')
    await fs.writeFile(path.join(root, 'plans/new/idea.md'), 'text')
    await expect(create(root, 'plans/new/idea.md')).rejects.toThrow('idea.md exists already.')
    await expect(create(root, 'plans/new', true)).rejects.toThrow('new exists already.')
    await expect(create(root, 'plans/new/idea.md/below.md')).rejects.toThrow('A file has the name of a folder in this path.')
    expect(await fs.readFile(path.join(root, 'plans/new/idea.md'), 'utf8')).toBe('text')
  })
  it('gives another name, also when only the capitals change, and never replaces a file', async () => {
    await write(root, 'names/one.md', 'one'); await write(root, 'names/two.md', 'two')
    await expect(rename(root, 'names/one.md', 'names/two.md')).rejects.toThrow('two.md exists already.')
    await rename(root, 'names/one.md', 'names/ONE.md')
    await rename(root, 'names', 'words')
    expect((await fs.readdir(path.join(root, 'words'))).sort()).toEqual(['ONE.md', 'two.md'])
    await expect(rename(root, 'words', 'words/inside')).rejects.toThrow('A folder cannot go into itself.')
  })
  it('stays in the project, and takes a link as the link, not as its target', async () => {
    for (const bad of ['', '.', '../outside/new.md', 'linkdir/new.md']) await expect(create(root, bad), bad).rejects.toThrow()
    expect(await entry(root, 'link.md')).toBe(path.join(await fs.realpath(root), 'link.md'))
    await rename(root, 'link.md', 'other-link.md')
    await rename(root, 'other-link.md', 'link.md')
    expect(await fs.readdir(outside)).toEqual(['secret.md'])
  })
  it('lists the files of the user before the files of the tools', async () => {
    await write(root, '.tool/a.md', 'a'); await write(root, 'zoo.md', 'z')
    const { paths } = await list(root)
    expect(paths.indexOf('zoo.md')).toBeLessThan(paths.indexOf('.tool/a.md'))
  })
})

describe('an image pasted on the terminal', () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
  const url = (bytes: Buffer, type = 'image/png') => `data:${type};base64,${bytes.toString('base64')}`
  it('lands in the state folder of the harness, named by day and count, and the path comes back absolute', async () => {
    const first = await savePastedImage(root, url(png))
    const second = await savePastedImage(root, url(png, 'image/jpeg'))
    const day = new Date().toISOString().slice(0, 10)
    expect(path.isAbsolute(first)).toBe(true)
    expect(path.relative(await fs.realpath(root), first)).toBe(path.join(PASTE_DIR, `${day}-1.png`))
    expect(path.basename(second)).toBe(`${day}-2.jpg`)
    expect(await fs.readFile(first)).toEqual(png)
  })
  it('refuses what is not an image and what is over the cap', async () => {
    await expect(savePastedImage(root, url(png, 'text/plain'))).rejects.toThrow('not an image')
    await expect(savePastedImage(root, 'hello')).rejects.toThrow('not an image')
    await expect(savePastedImage(root, url(Buffer.alloc(MAX_PASTE + 1, 1)))).rejects.toThrow('under 10 MB')
  })
  it('never writes through a link', async () => {
    await fs.mkdir(path.join(root, '.harness', 'state'), { recursive: true })
    await fs.rm(path.join(root, PASTE_DIR), { recursive: true, force: true })
    await fs.symlink(outside, path.join(root, PASTE_DIR))
    await expect(savePastedImage(root, url(png))).rejects.toThrow('outside')
    await fs.unlink(path.join(root, PASTE_DIR))
  })
})
