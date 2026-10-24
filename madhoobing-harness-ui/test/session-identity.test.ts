import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { setHost } from '../src/core/host.js'
import { nodeHost } from './host.js'
import { insideProject, legacySessionName, namedSocket, sessionName, sessionSocket } from '../src/core/session-identity.js'

vi.mock('node-pty', () => ({ spawn: vi.fn(() => ({ kill: vi.fn(), onData: vi.fn(), onExit: vi.fn() })) }))
vi.mock('node:child_process', () => ({ execFileSync: vi.fn(() => '/fake/herdr') }))

const root = mkdtempSync('/tmp/h-')
const servers: net.Server[] = []
const requests: { socket: string; method: string; params: any }[] = []
const oldSocket = process.env.HERDR_SOCKET_PATH
let herdr: typeof import('../src/core/herdr.js')
let active = 0
let peak = 0

async function serve(socket: string, panes: any[], delay = 0): Promise<void> {
  mkdirSync(path.dirname(socket), { recursive: true })
  const server = net.createServer((client) => {
    let buffer = ''
    client.on('data', (chunk) => {
      buffer += chunk
      if (!buffer.includes('\n')) return
      const request = JSON.parse(buffer.trim())
      requests.push({ socket, method: request.method, params: request.params })
      active++
      peak = Math.max(peak, active)
      setTimeout(() => {
        active--
        client.end(JSON.stringify({ id: request.id, result: request.method === 'pane.list'
          ? { panes } : { read: { text: socket }, root_pane: { pane_id: 'new' } } }) + '\n')
      }, delay)
    })
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(socket, resolve))
}

beforeAll(async () => {
  setHost(nodeHost())
  vi.spyOn(os, 'homedir').mockReturnValue(root)
  process.env.HERDR_SOCKET_PATH = path.join(root, 'default.sock')
  herdr = await import('../src/core/herdr.js')
  await serve(process.env.HERDR_SOCKET_PATH, [{ pane_id: 'default', cwd: '/fallback/a' }])
})

afterAll(async () => {
  await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))))
  vi.restoreAllMocks()
  if (oldSocket === undefined) delete process.env.HERDR_SOCKET_PATH
  else process.env.HERDR_SOCKET_PATH = oldSocket
  rmSync(root, { recursive: true, force: true })
})

describe('project session identity', () => {
  it('reproduces the old collisions and gives each path a distinct stable identity', () => {
    for (const [a, b] of [['/one/app', '/two/app'], ['/one/a b', '/one/a-b'],
      [`/one/${'x'.repeat(40)}a`, `/one/${'x'.repeat(40)}b`]]) {
      expect(legacySessionName(path.basename(a))).toBe(legacySessionName(path.basename(b)))
      expect(sessionName(a)).not.toBe(sessionName(b))
      expect(sessionName(a)).toBe(sessionName(a))
      expect(sessionName(a).length).toBeLessThanOrEqual(40)
    }
  })

  it('resolves aliases and rejects missing or sibling pane folders', () => {
    mkdirSync(path.join(root, 'project'))
    symlinkSync(path.join(root, 'project'), path.join(root, 'alias'))
    expect(sessionName(path.join(root, 'project'))).toBe(sessionName(path.join(root, 'alias')))
    expect(insideProject('', '/one/app')).toBe(false)
    expect(insideProject('/one/application', '/one/app')).toBe(false)
  })

  it('keeps an owned legacy session and refuses mixed, foreign and unknown ownership', async () => {
    for (const [name, panes, accepted] of [
      ['owned', [{ cwd: '/legacy/owned', foreground_cwd: '/legacy/owned/src' }], true],
      ['foreign', [{ cwd: '/another/project' }], false],
      ['mixed', [{ cwd: '/legacy/mixed' }, { cwd: '/another/project' }], false],
      ['empty', [], false],
      ['unknown', [{}], false],
      ['nested', [{ cwd: '/legacy/nested/child/nested' }], false],
    ] as const) {
      await serve(namedSocket(name), [...panes])
      const session = await herdr.projectSession(`/legacy/${name}`, name)
      expect(session.name).toBe(accepted ? name : sessionName(`/legacy/${name}`))
    }
  })

  it('uses the stable session before a legacy session and routes colliding pane IDs correctly', async () => {
    const a = '/client-a/app', b = '/client-b/app'
    for (const dir of [a, b]) await serve(sessionSocket(dir), [{ pane_id: 'same', cwd: dir, workspace_id: 'w' }])
    const left = (await herdr.panesFor(a, 'app'))[0]
    const right = (await herdr.panesFor(b, 'app'))[0]
    expect(left.id).not.toBe(right.id)
    expect(await herdr.readPane(left.id)).toBe(sessionSocket(a))
    await herdr.sendKeys(right.id, 'hello')
    await herdr.startAgent(right.id, 'codex')
    expect(requests.filter((r) => ['pane.send_text', 'pane.send_keys', 'agent.start'].includes(r.method))
      .every((r) => r.socket === sessionSocket(b) && r.params.pane_id === 'same')).toBe(true)
    await herdr.newPane(a, 'app')
    expect(requests.at(-1)?.socket).toBe(sessionSocket(a))
    // F057: a new pane keeps this project's pages in the app, and keeps its server's PATH.
    const env = requests.at(-1)?.params.env
    expect(env).toMatchObject({ HARNESS_PROJECT_ROOT: a, LAVISH_AXI_NO_OPEN: '1' })
    expect(env.ZDOTDIR).toMatch(/shell\/zsh$/)
    expect(env.BROWSER).toMatch(/shell\/bin\/open$/)
    expect(env.PATH).toBeUndefined()
    await expect(herdr.sendKeys('unrecognized', 'no')).rejects.toThrow('Unknown pane')
  })

  it('launches and restores the same selected session without killing or renaming its server', async () => {
    const { spawn } = await import('node-pty')
    const terminal = await import('../src/core/terminal.js')
    await terminal.open('a', '/client-a/app', 'app')
    expect(spawn).toHaveBeenLastCalledWith(expect.any(String), ['--session', sessionName('/client-a/app')], expect.anything())
    const { env } = vi.mocked(spawn).mock.lastCall![2] as { env: Record<string, string> }
    expect(env.HARNESS_PROJECT_ROOT).toBe('/client-a/app')
    expect(env.PATH.split(':')[0]).toBe(env.HARNESS_BIN)
    await terminal.open('owned', '/legacy/owned', 'owned')
    expect(spawn).toHaveBeenLastCalledWith(expect.any(String), ['--session', 'owned'], expect.anything())
    terminal.detachAll()
    expect(requests.some((r) => /kill|rename|destroy/.test(r.method))).toBe(false)
  })

  it('reads shared sockets once and limits concurrent requests to four', async () => {
    const roots = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, path: `/parallel/p${i}`, name: `p${i}` }))
    for (const r of roots) await serve(sessionSocket(r.path), [{ pane_id: r.id, cwd: r.path }], 15)
    roots.push({ id: 'fa', path: '/fallback/a', name: 'fa' }, { id: 'fb', path: '/fallback/b', name: 'fb' })
    requests.length = 0
    peak = 0
    const panes = await herdr.panesByProject(roots)
    expect(requests.filter((r) => r.socket === process.env.HERDR_SOCKET_PATH)).toHaveLength(1)
    expect(peak).toBeLessThanOrEqual(4)
    expect(peak).toBeGreaterThan(1)
    expect(panes.fa).toHaveLength(1)
    expect(panes.fb).toHaveLength(0)
    expect(panes.p6).toHaveLength(1)
  })

  it('reuses the legacy ownership read for all consumers of a shared session in a poll', async () => {
    requests.length = 0
    const panes = await herdr.panesByProject([
      { id: 'one', path: '/legacy/owned', name: 'owned' },
      { id: 'alias', path: '/legacy/owned', name: 'owned' },
    ])
    expect(requests.filter((r) => r.socket === namedSocket('owned'))).toHaveLength(1)
    expect(panes.one).toEqual(panes.alias)
  })
})
