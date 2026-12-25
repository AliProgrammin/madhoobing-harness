// Delete a project: what the user hears first, when the app refuses, and Undo of a remove.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { deletePlan, deleteProject } from '../src/core/delete'
import { setHost } from '../src/core/host'
import * as registry from '../src/core/registry'
import type { Project } from '../src/shared/types'
import { nodeHost } from './host'

let base = ''
const git = (dir: string, ...args: string[]): void => void execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, stdio: 'ignore' })
const folder = async (name: string): Promise<Project> => {
  const dir = path.join(base, name)
  await fs.mkdir(path.join(dir, '.harness'), { recursive: true })
  await fs.writeFile(path.join(dir, '.harness/setup.mjs'), '')
  return { id: name, name, path: dir, kind: 'develop', color: '#fff', addedAt: 1 } as Project
}

beforeAll(async () => {
  setHost(nodeHost())
  base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'delete-')))
})

describe('delete a project', () => {
  it('says what only this folder holds', async () => {
    const plain = await folder('plain')
    expect((await deletePlan(plain, [plain], false)).facts).toEqual(['This folder has no Git history, so there is no other copy.'])

    const shop = await folder('shop')
    git(shop.path, 'init', '-b', 'main')
    git(shop.path, 'add', '.')
    git(shop.path, 'commit', '-m', 'one')
    expect((await deletePlan(shop, [shop], false)).facts).toEqual(['This project has no copy online.'])

    const remote = path.join(base, 'remote.git')
    git(base, 'init', '--bare', remote)
    git(shop.path, 'remote', 'add', 'origin', remote)
    git(shop.path, 'push', '-u', 'origin', 'main')
    expect((await deletePlan(shop, [shop], false)).facts).toEqual([])

    // A commit on a branch that is not on the screen counts too.
    git(shop.path, 'checkout', '-b', 'side')
    await fs.writeFile(path.join(shop.path, 'a.txt'), 'a')
    git(shop.path, 'add', '.')
    git(shop.path, 'commit', '-m', 'two')
    git(shop.path, 'checkout', 'main')
    await fs.writeFile(path.join(shop.path, 'b.txt'), 'b')
    expect((await deletePlan(shop, [shop], false)).facts).toEqual(['1 commit is only on this computer.', '1 changed file is not committed.'])
  })

  it('refuses while an agent works, and a folder that holds another project or the home folder', async () => {
    const outer = await folder('outer')
    const inner = await folder('outer/inner')
    const trash = vi.fn(async () => undefined)
    expect((await deletePlan(outer, [outer, inner], false)).blocked).toContain('is inside this folder')
    await expect(deleteProject(outer, [outer, inner], false, trash)).rejects.toThrow('is inside this folder')
    await expect(deleteProject(inner, [outer, inner], true, trash)).rejects.toThrow('An agent works')
    await expect(deleteProject({ ...outer, path: path.dirname(os.homedir()) }, [], false, trash)).rejects.toThrow('home folder')
    expect(trash).not.toHaveBeenCalled()
    await deleteProject(inner, [outer, inner], false, trash)
    expect(trash).toHaveBeenCalledWith(inner.path)
  })

  it('keeps the files of a removed project, and Undo puts it back in its place', async () => {
    const [a, b, c] = [await folder('a'), await folder('b'), await folder('c')]
    const added = [await registry.add(a.path), await registry.add(b.path), await registry.add(c.path)]
    await registry.remove(added[1].id)
    expect((await registry.list()).map((p) => p.name)).toEqual(['a', 'c'])
    expect(existsSync(b.path)).toBe(true)
    await registry.restore(added[1].id)
    expect(await registry.list()).toEqual(added)
    // It is on the list of a scan again too, and a second Undo does nothing.
    await expect(registry.restore(added[1].id)).rejects.toThrow()
  })
})
