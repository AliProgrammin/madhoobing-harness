// The core modules run under plain node, so a web server can use them: nothing in src/core
// names Electron, every module imports here, and everything host-specific - user data, the
// node that runs the installer, the push to the page - comes through the one Host.
import { describe, expect, it } from 'vitest'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { handlers } from '../src/core/handlers'
import { setHost } from '../src/core/host'
import { createProject } from '../src/core/project'
import * as registry from '../src/core/registry'
import type { ProjectState } from '../src/shared/types'
import { nodeHost } from './host'

const CORE = path.resolve(import.meta.dirname, '../src/core')
const host = nodeHost()
setHost(host)

const project = async (): Promise<string> => createProject(await fs.mkdtemp(path.join(os.tmpdir(), 'core-')), 'app')

describe('the core folder', () => {
  it('names Electron nowhere and imports under node, module by module', async () => {
    expect(process.versions.electron).toBeUndefined()
    const modules = (await fs.readdir(CORE)).filter((f) => f.endsWith('.ts'))
    expect(modules.length).toBeGreaterThanOrEqual(9)
    for (const file of modules) {
      const source = await fs.readFile(path.join(CORE, file), 'utf8')
      expect(source, file).not.toMatch(/electron/i)
      const mod = await import(path.join(CORE, file))
      expect(Object.keys(mod).length, file).toBeGreaterThan(0)
    }
  })
})

describe('the project list', () => {
  it('keeps a removed project out of the next scans, deletes no file, and takes it back on an add', async () => {
    const dir = await project()
    const root = path.dirname(dir)
    const added = await registry.add(dir)
    expect(existsSync(path.join(host.userData, 'projects.json'))).toBe(true)
    await registry.remove(added.id)
    expect(await registry.scan(root)).toEqual([])
    expect(await registry.scan(root)).toEqual([])
    expect((await registry.list()).some((p) => p.id === added.id)).toBe(false)
    expect(existsSync(path.join(dir, 'AGENTS.md'))).toBe(true)
    // Where pages open is one more key of the same file: the app's browser until the user says otherwise.
    expect(await registry.browserOutside()).toBe(false)
    expect(await registry.setBrowserOutside(true)).toBe(true)
    expect(await registry.browserOutside()).toBe(true)
    await registry.setBrowserOutside(false)
    await registry.remove('missing-project')
    const restored = await registry.add(dir)
    expect(restored.id).toBe(added.id)
    expect((await registry.scan(root)).map((p) => p.id)).toContain(added.id)
  })
})

describe('the handler table', () => {
  it('carries every channel a host answers without Electron, and nothing Electron-only', () => {
    expect(Object.keys(handlers()).sort()).toEqual(
      [
        'projects:list', 'projects:logo', 'projects:remove', 'projects:order', 'projects:restore', 'projects:undo',
        'projects:plan', 'projects:init', 'projects:move', 'projects:create', 'project:state', 'questions:answer',
        'browser:outside', 'browser:setOutside',
        'git:commit', 'git:push', 'git:unpushed', 'git:writeLine',
        'git:changes', 'git:textAt', 'git:fileHistory', 'git:blame', 'git:lineHistory', 'git:revertHunk', 'git:revertFile',
        'files:tree', 'files:list', 'files:stamps', 'files:search', 'files:read', 'files:write', 'files:makeWritable', 'files:pasteImage', 'files:office', 'files:canEdit', 'files:edit', 'files:createCredentials', 'files:create', 'files:rename',
        'checks:commands', 'checks:run', 'checks:stop', 'checks:state',
        'herdr:status', 'herdr:panes', 'herdr:answer', 'herdr:focus',
        'terminal:open', 'terminal:write', 'terminal:resize',
        'interrogator:annotate', 'interrogator:review', 'interrogator:questions', 'questions:again',
      ].sort(),
    )
  })

  it('answers the same way as the IPC surface: a bad id is a thrown error', async () => {
    await expect(handlers()['files:tree']('nope')).rejects.toThrow('Unknown project')
  })

  it('moves a project of the first harness, and gives its new state', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'old-'))
    await fs.mkdir(path.join(dir, '.factory/tickets/todo'), { recursive: true })
    await fs.writeFile(path.join(dir, '.factory/config'), 'profile: standard\n')
    await fs.writeFile(path.join(dir, '.factory/tickets/todo/F001-cart.md'), '---\nid: F001\ntitle: Cart\nowner: agent\n---\n\n## Goal\n\nIt works.\n')
    const { id } = await registry.add(dir)
    expect((await handlers()['project:state'](id)) as ProjectState).toMatchObject({ old: true, work: [] })
    const moved = (await handlers()['projects:move'](id)) as ProjectState
    expect(moved).toMatchObject({ old: false, error: null })
    expect(moved.work.map((w) => w.id)).toContain('cart')
  })

  it('F169: opens a folder that the user added to a chat by its id, through the host, and only that folder', async () => {
    const atlas = await fs.mkdtemp(path.join(os.tmpdir(), 'atlas-'))
    await fs.writeFile(path.join(atlas, 'a.txt'), 'hi\n')
    const asked: string[] = []
    setHost({
      ...host,
      folder: (id) => {
        asked.push(id)
        return id === 'folder-1' ? { id, name: 'atlas', path: atlas, addedAt: 0 } : null
      },
    })
    try {
      const tree: any[] = (await handlers()['files:tree']('folder-1')) as any[]
      expect(tree.map((n) => n.name)).toEqual(['a.txt'])
      await expect(handlers()['files:read']('folder-1', '../outside.txt', true)).rejects.toThrow(/outside/)
      await expect(handlers()['files:tree']('folder-2')).rejects.toThrow('Unknown project')
      expect(asked).toEqual(['folder-1', 'folder-1', 'folder-2'])
    } finally {
      setHost(host)
      await fs.rm(atlas, { recursive: true, force: true })
    }
  })
})

describe('the order of the projects', () => {
  it('keeps the order of the user, and a project whose folder is not there now', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'order-'))
    const dirs = ['one', 'two', 'three'].map((n) => path.join(root, `order-${n}`))
    for (const d of dirs) {
      await fs.mkdir(path.join(d, '.harness'), { recursive: true })
      await fs.writeFile(path.join(d, '.harness', 'setup.mjs'), '')
    }
    const made = []
    for (const d of dirs) made.push(await registry.add(d))
    const [one, two, three] = made
    await fs.rename(dirs[1], `${dirs[1]}-away`)
    await registry.order([three.id, one.id])
    const names = async () => (await registry.list()).map((p) => p.name).filter((n) => n.startsWith('order-'))
    expect(await names()).toEqual(['order-three', 'order-one'])
    await fs.rename(`${dirs[1]}-away`, dirs[1])
    expect(await names()).toEqual(['order-three', 'order-one', 'order-two'])
    for (const p of [one, two, three]) await registry.remove(p.id)
  })
})
