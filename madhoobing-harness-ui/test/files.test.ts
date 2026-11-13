import { describe, expect, it, beforeAll } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MAX_PASTE, PASTE_DIR, realInside, savePastedImage, write, read } from '../src/core/files'
import { MAX_TEXT, artifacts, makeWritable } from '../src/core/files'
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

describe('an image pasted on the terminal', () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
  const url = (bytes: Buffer, type = 'image/png') => `data:${type};base64,${bytes.toString('base64')}`
  it('lands under .factory/artifacts/pasted, named by day and count, and the path comes back absolute', async () => {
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
    await fs.mkdir(path.join(root, '.factory', 'artifacts'), { recursive: true })
    await fs.rm(path.join(root, PASTE_DIR), { recursive: true, force: true })
    await fs.symlink(outside, path.join(root, PASTE_DIR))
    await expect(savePastedImage(root, url(png))).rejects.toThrow('outside')
    await fs.unlink(path.join(root, PASTE_DIR))
  })
})

describe('F058 artifacts come from the whole project', () => {
  it('finds a viewable file anywhere, also in an ignored folder, and nothing that is not one', async () => {
    const proj = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-arts-'))
    const put = async (rel: string): Promise<void> => {
      await fs.mkdir(path.dirname(path.join(proj, rel)), { recursive: true })
      await fs.writeFile(path.join(proj, rel), 'x')
    }
    for (const rel of [
      '.factory/artifacts/F001-notes.md',
      '.factory/artifacts/C031-walkthrough.mp4',
      '.factory/plans/plan.html',
      'videos/iProcess-30s.mp4',
      'docs/guide/deep/er/shot.png',
      'exports/report.pdf',
      'src/app/page.tsx',
      'README.md',
      'node_modules/pkg/demo.mp4',
      'dist/index.html',
      'coverage/index.html',
      '.git/thumb.png',
      '.cache/clip.webm',
    ])
      await put(rel)
    await fs.writeFile(path.join(proj, '.gitignore'), '/videos/\n')
    await fs.symlink(path.join(outside, 'secret.md'), path.join(proj, 'linked.png'))
    await fs.symlink(path.join(outside, 'gone.mp4'), path.join(proj, 'dangling.mp4'))

    const found = (await artifacts(proj)).map((a) => a.path).sort()
    expect(found).toEqual(
      [
        '.factory/artifacts/C031-walkthrough.mp4',
        '.factory/artifacts/F001-notes.md',
        'docs/guide/deep/er/shot.png',
        'exports/report.pdf',
        'videos/iProcess-30s.mp4',
      ].sort(),
    )
    const video = (await artifacts(proj)).find((a) => a.path === 'videos/iProcess-30s.mp4')
    expect(video?.kind).toBe('video')
  })
})
