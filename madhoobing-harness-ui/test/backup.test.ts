import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { sessionSocket } from '../src/core/session-identity.js'
import { setHost } from '../src/core/host.js'

// The F053 shapes: `factory session limited` writes .factory/state/limited/<session> and a
// `## Hand-off` section into each freed ticket, and empties its session field.
const home = mkdtempSync('/tmp/hb-')
const project = path.join(home, 'proj')
const requests: { method: string; params: any }[] = []
const sent: { channel: string; payload: unknown }[] = []
let panes: any[] = []
let server: net.Server
let backup: typeof import('../src/core/backup.js')
let registry: typeof import('../src/core/registry.js')
let factory: typeof import('../src/core/factory.js')
let watcher: typeof import('../src/core/watch.js')

const soon = new Date(Date.now() + 3_600_000).toISOString()
const later = new Date(Date.now() + 7_200_000).toISOString()

function ticket(status: string, id: string, session: string, handoff: boolean): void {
  writeFileSync(path.join(project, '.factory/tickets', status, `${id}-work.md`),
    `---\nid: ${id}\ntitle: Work ${id}\nsession: ${session}\n---\n\n## Goal\n\nBuild it.\n` +
    (handoff ? `\n## Hand-off\n\n- 2026-10-20T10:00:00Z: session s1 hit its usage limit.\n` : ''))
}

function limited(session: string, until: string | null): void {
  mkdirSync(path.join(project, '.factory/state/limited'), { recursive: true })
  writeFileSync(path.join(project, '.factory/state/limited', session),
    JSON.stringify({ session, at: new Date().toISOString(), until, note: '', freed: ['F001'] }) + '\n')
}

/** The account folder that ran a session: Claude Code keeps its transcript there. */
function transcript(folder: string, session: string): void {
  mkdirSync(path.join(home, folder, 'projects', '-proj'), { recursive: true })
  writeFileSync(path.join(home, folder, 'projects', '-proj', `${session}.jsonl`), '{}\n')
}

const methods = (): string[] => requests.map((r) => r.method)

beforeAll(async () => {
  vi.spyOn(os, 'homedir').mockReturnValue(home)
  process.env.HERDR_SOCKET_PATH = path.join(home, 'default.sock')
  for (const status of ['todo', 'in-progress', 'in-review', 'done'])
    mkdirSync(path.join(project, '.factory/tickets', status), { recursive: true })
  setHost({ userData: path.join(home, 'user'), harnessCli: '', node: process.execPath, nodeEnv: {},
    send: (channel, payload) => { sent.push({ channel, payload }) }, openUrl: () => {} })
  const socket = sessionSocket(project)
  mkdirSync(path.dirname(socket), { recursive: true })
  server = net.createServer((client) => {
    let buffer = ''
    client.on('data', (chunk) => {
      buffer += chunk
      if (!buffer.includes('\n')) return
      const request = JSON.parse(buffer.trim())
      requests.push({ method: request.method, params: request.params })
      const result = request.method === 'pane.list' ? { panes }
        : ['tab.create', 'workspace.create'].includes(request.method) ? { root_pane: { pane_id: 'fresh' } } : {}
      client.end(JSON.stringify({ id: request.id, result }) + '\n')
    })
  })
  await new Promise<void>((resolve) => server.listen(socket, resolve))
  backup = await import('../src/core/backup.js')
  registry = await import('../src/core/registry.js')
  factory = await import('../src/core/factory.js')
  watcher = await import('../src/core/watch.js')
})

afterAll(async () => {
  watcher.unwatchAll()
  backup.reset()
  await new Promise<void>((resolve) => server.close(() => resolve()))
  vi.restoreAllMocks()
  delete process.env.HERDR_SOCKET_PATH
  rmSync(home, { recursive: true, force: true })
})

beforeEach(async () => {
  backup.reset()
  requests.length = 0
  sent.length = 0
  panes = []
  rmSync(path.join(project, '.factory/state'), { recursive: true, force: true })
  rmSync(path.join(home, '.claude'), { recursive: true, force: true })
  rmSync(path.join(home, '.claude-personal'), { recursive: true, force: true })
  for (const status of ['todo', 'in-progress', 'in-review', 'done']) {
    rmSync(path.join(project, '.factory/tickets', status), { recursive: true, force: true })
    mkdirSync(path.join(project, '.factory/tickets', status), { recursive: true })
  }
  ticket('in-progress', 'F001', '', true)
  await registry.setBackups('p', [])
})

describe('the backup agents list', () => {
  it('is empty by default, saved per project, in order, and refuses an unknown agent', async () => {
    expect(await registry.backups('other')).toEqual([])
    const list = [
      { agent: 'claude', account: '~/.claude-personal' },
      { agent: 'codex', account: '' },
      { agent: 'opencode', account: '' },
    ] as const
    expect(await registry.setBackups('p', [...list])).toEqual(list)
    expect(await registry.backups('p')).toEqual(list)
    expect(await registry.backups('other')).toEqual([])
    await expect(registry.setBackups('p', [{ agent: 'vim', account: '' } as any])).rejects.toThrow('vim')
  })
})

describe('a ticket freed by a limit', () => {
  it('is marked limited until another session takes it', async () => {
    ticket('in-review', 'F002', 'other-session', true)
    ticket('in-progress', 'F003', '', false)
    ticket('todo', 'F004', '', true)
    const marks = Object.fromEntries((await factory.readTickets(project)).map((t) => [t.id, !!t.limited]))
    expect(marks).toEqual({ F001: true, F002: false, F003: false, F004: false })
  })
})

describe('a usage limit', () => {
  it('nudges an idle agent pane with "continue", but not one on the limited account', async () => {
    transcript('.claude', 's1')
    limited('s1', soon)
    panes = [
      { pane_id: 'mine', cwd: project, agent: 'claude', agent_status: 'idle' },
      { pane_id: 'busy', cwd: project, agent: 'codex', agent_status: 'working' },
      { pane_id: 'free', cwd: project, agent: 'codex', agent_status: 'idle' },
    ]
    await backup.onLimit('p', project)
    const typed = requests.filter((r) => r.method === 'pane.send_text')
    expect(typed).toEqual([{ method: 'pane.send_text', params: { pane_id: 'free', text: 'continue' } }])
    expect(methods()).not.toContain('agent.start')
  })

  it('with no idle pane, starts the first backup that is not limited, with its account folder', async () => {
    transcript('.claude', 's1')
    limited('s1', soon)
    panes = [{ pane_id: 'mine', cwd: project, agent: 'claude', agent_status: 'idle' }]
    await registry.setBackups('p', [
      { agent: 'claude', account: '' },
      { agent: 'claude', account: '~/.claude-personal' },
      { agent: 'codex', account: '' },
    ])
    await backup.onLimit('p', project)
    const tab = requests.find((r) => r.method === 'tab.create')!
    expect(tab.params.env).toMatchObject({ CLAUDE_CONFIG_DIR: path.join(home, '.claude-personal'), HARNESS_UI: '1' })
    expect(requests.find((r) => r.method === 'agent.start')!.params).toMatchObject({ pane_id: 'fresh', kind: 'claude' })
    expect(requests.filter((r) => r.method === 'pane.send_text').map((r) => r.params)).toEqual([{ pane_id: 'fresh', text: 'continue' }])
    expect(methods().indexOf('agent.start')).toBeLessThan(methods().indexOf('pane.send_text'))
  })

  it('skips a backup whose last start hit a limit until its reset, then waits and shows the reset time', async () => {
    transcript('.claude', 's1')
    transcript('.claude-personal', 's2')
    limited('s1', later)
    limited('s2', soon)
    await registry.setBackups('p', [
      { agent: 'claude', account: '' },
      { agent: 'claude', account: '~/.claude-personal' },
    ])
    await backup.onLimit('p', project)
    expect(methods()).not.toContain('agent.start')
    expect(methods()).not.toContain('pane.send_text')
    expect(backup.limitWait('p')).toEqual({ until: soon })
    expect(sent).toContainEqual({ channel: 'project:changed', payload: 'p' })
  })

  it('knows a Codex account at its limit by its session log', async () => {
    mkdirSync(path.join(home, '.codex/sessions/2026/10/20'), { recursive: true })
    writeFileSync(path.join(home, '.codex/sessions/2026/10/20/rollout-2026-10-20T10-00-00-s3.jsonl'), '{}\n')
    limited('s3', soon)
    await registry.setBackups('p', [{ agent: 'codex', account: '' }, { agent: 'opencode', account: '' }])
    await backup.onLimit('p', project)
    expect(requests.find((r) => r.method === 'agent.start')!.params.kind).toBe('opencode')
    rmSync(path.join(home, '.codex'), { recursive: true, force: true })
  })

  it('uses a backup again once its reset time has passed', async () => {
    transcript('.claude-personal', 's2')
    limited('s2', new Date(Date.now() - 60_000).toISOString())
    await registry.setBackups('p', [{ agent: 'claude', account: '~/.claude-personal' }])
    await backup.onLimit('p', project)
    expect(requests.find((r) => r.method === 'agent.start')!.params.kind).toBe('claude')
    expect(backup.limitWait('p')).toBeNull()
  })

  it('does nothing when no ticket is still free', async () => {
    ticket('in-progress', 'F001', 'taken-by-backup', true)
    limited('s1', soon)
    await registry.setBackups('p', [{ agent: 'codex', account: '' }])
    await backup.onLimit('p', project)
    expect(methods()).toEqual([])
  })

  it('reacts to the limited file the moment the CLI writes it, once', async () => {
    transcript('.claude', 's1')
    panes = [{ pane_id: 'free', cwd: project, agent: 'codex', agent_status: 'idle' }]
    mkdirSync(path.join(project, '.factory/state'), { recursive: true })
    watcher.watch('p', project)
    await new Promise((resolve) => setTimeout(resolve, 700))
    limited('s1', soon)
    await vi.waitFor(() => expect(methods()).toContain('pane.send_text'), { timeout: 4000 })
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(requests.filter((r) => r.method === 'pane.send_text')).toHaveLength(1)
  })
})
