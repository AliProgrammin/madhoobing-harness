// The core modules run under plain node, so a web server can use them: nothing in src/core
// names Electron, every module imports here, and everything host-specific - user data, the
// node that runs the CLI, the push to the page - comes through the one Host.
import { describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { setHost } from '../src/core/host'
import { createProject, initProject } from '../src/core/factory'
import { handlers } from '../src/core/handlers'
import * as registry from '../src/core/registry'
import { watch, unwatchAll } from '../src/core/watch'
import { nodeHost, opened, sent } from './host'

const CORE = path.resolve(import.meta.dirname, '../src/core')
const host = nodeHost()
setHost(host)

async function project(): Promise<string> {
  const dir = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'core-')), 'app')
  execFileSync(process.execPath, [host.harnessCli, 'create', dir, '--json'], { stdio: 'ignore' })
  return dir
}

describe('the core folder', () => {
  it('hands market projects to the marketing template for create and init', async () => {
    const sourceCli = path.resolve(import.meta.dirname, '../../madhoob-harness/bin/factory.mjs')
    const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'marketing-'))
    const initDir = path.join(parent, 'existing')
    await fs.mkdir(initDir)
    await fs.writeFile(path.join(initDir, 'README.md'), '# Existing\n')
    const sourceHost = { ...host, harnessCli: sourceCli }
    setHost(sourceHost)

    const created = await createProject(sourceCli, parent, 'campaigns', 'market')
    await initProject(sourceCli, initDir, 'market')
    for (const dir of [created, initDir]) {
      const memory = await fs.readFile(path.join(dir, '.factory', 'memory.md'), 'utf8')
      expect(memory.match(/^---$/gm)?.length).toBe(2)
      expect(memory).toMatch(/^kind: market$/m)
      expect(await fs.readFile(path.join(dir, '.factory', 'config'), 'utf8')).toMatch(/template:\s*marketing/)
      await expect(fs.stat(path.join(dir, '.claude', 'skills', 'marketing-setup', 'SKILL.md'))).resolves.toBeTruthy()
    }
    setHost(host)
  })

  it('runs under node, not Electron', () => {
    expect(process.versions.electron).toBeUndefined()
  })

  it('names Electron nowhere and imports under node, module by module', async () => {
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

describe('the host', () => {
  it('keeps removed projects hidden across scans without deleting files, and restores an explicit add', async () => {
    const dir = await project()
    const root = path.dirname(dir)
    const added = await registry.add(dir)
    await registry.setSkillDefaults(['unslop'])
    await registry.remove(added.id)
    expect(await registry.scan(root)).toEqual([])
    expect(await registry.scan(root)).toEqual([])
    expect((await registry.list()).some((p) => p.id === added.id)).toBe(false)
    await expect(fs.stat(path.join(dir, 'AGENTS.md'))).resolves.toBeTruthy()
    expect(await registry.skillDefaults()).toEqual(['unslop'])
    // Where pages open is one more key of the same file: the app's browser until the user says otherwise.
    expect(await registry.browserOutside()).toBe(false)
    expect(await registry.setBrowserOutside(true)).toBe(true)
    expect(await registry.browserOutside()).toBe(true)
    expect(await registry.skillDefaults()).toEqual(['unslop'])
    await registry.setBrowserOutside(false)
    await registry.remove('missing-project')
    const restored = await registry.add(dir)
    expect(restored.id).toBe(added.id)
    expect((await registry.scan(root)).map((p) => p.id)).toContain(added.id)
  })

  it('says where user data lives', async () => {
    const dir = await project()
    const added = await registry.add(dir)
    expect((await registry.list()).map((p) => p.id)).toContain(added.id)
    await expect(fs.stat(path.join(host.userData, 'projects.json'))).resolves.toBeTruthy()
  })

  it('runs the vendored CLI with the node it names', async () => {
    const dir = await project()
    const { id } = await registry.add(dir)
    const state: any = await handlers()['project:state'](id)
    expect(state.error).toBeNull()
    expect(state.tickets).toEqual([])
    // `next` is what ./factory next said, so it is only there when the CLI actually ran.
    expect(state.next?.action).toBeTruthy()
  })

  it('gets every push: a handoff url reaches the page and the browser through it', async () => {
    const dir = await project()
    const { id } = await registry.add(dir)
    watch(id, dir)
    // The watcher polls, so give it one interval to settle before the handoff is written.
    await new Promise((r) => setTimeout(r, 800))
    // A page that is served: the handoff waits for its port to take a connection.
    const server = http.createServer((_q, r) => r.end('page'))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`
    await fs.mkdir(path.join(dir, '.factory', 'state'), { recursive: true })
    await fs.writeFile(path.join(dir, '.factory', 'state', 'browser.url'), url + '\n')
    for (let i = 0; i < 50 && !opened.length; i++) await new Promise((r) => setTimeout(r, 100))
    unwatchAll()
    server.close()
    expect(opened).toEqual([url])
    expect(sent.find((s) => s.channel === 'project:openUrl')?.payload).toEqual({ projectId: id, url, outside: false })
  }, 10_000)
})

describe('the handler table', () => {
  it('carries every channel a host answers without Electron, and nothing Electron-only', () => {
    const channels = Object.keys(handlers()).sort()
    expect(channels).toEqual(
      [
        'projects:list', 'projects:remove', 'projects:uninstallPlan', 'projects:uninstall',
        'projects:behind', 'projects:update', 'projects:dirty', 'projects:notNow',
        'projects:skills', 'projects:init', 'projects:create',
        'skills:defaults', 'skills:setDefaults', 'skills:of', 'skills:drift', 'skills:set',
        'backups:get', 'backups:set', 'browser:outside', 'browser:setOutside',
        'project:state', 'project:attention',
        'git:status', 'git:diff', 'git:stage', 'git:unstage', 'git:commit',
        'git:changes', 'git:textAt', 'git:fileHistory', 'git:blame', 'git:lineHistory', 'git:revertHunk', 'git:revertFile',
        'ticket:move', 'ticket:new', 'ticket:evidence', 'ticket:unpark', 'ticket:short', 'ticket:proof', 'ticket:now',
        'agent:continue', 'agent:tell',
        'plans:list', 'plans:read', 'plans:submit', 'questions:write',
        'plannotator:annotate', 'plannotator:review', 'plannotator:questions',
        'files:tree', 'files:list', 'files:stamps', 'files:search', 'files:read', 'files:write', 'files:makeWritable', 'files:pasteImage', 'files:artifacts', 'files:office', 'files:createCredentials',
        'checks:commands', 'checks:run', 'checks:stop', 'checks:state',
        'herdr:status', 'herdr:pane', 'herdr:panes', 'herdr:send', 'herdr:workspace',
        'herdr:newPane', 'herdr:startAgent',
        'terminal:open', 'terminal:write', 'terminal:resize', 'terminal:scrollSettings',
        'terminal:configureScrolling',
      ].sort(),
    )
    expect(channels.length).toBe(77)
    expect(channels.some((c) => c.startsWith('preview:'))).toBe(false)
  })

  it('answers the same way as the IPC surface: a bad id is a thrown error', async () => {
    await expect(handlers()['files:tree']('nope')).rejects.toThrow('Unknown project')
  })
})
