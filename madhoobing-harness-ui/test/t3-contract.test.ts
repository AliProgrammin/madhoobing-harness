// F175: the contract between Harness and the pinned T3 Code binary. It starts a real T3 Code
// server on a scratch state folder, as core/t3.ts does, and checks the messages that Harness
// reads: the settings written before the first start, a session token, the WebSocket ticket,
// the shell stream, a project and a thread. Run it against each new version before the pin
// moves. It needs the binary: HARNESS_T3_BIN=<path to t3> npx vitest run test/t3-contract.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { T3Socket } from '../src/core/t3-rpc'
import { T3_THEME_ID, T3_VERSION, agentsFrom, applyShell, archivedFrom, emptyShell, firstSettings, midnightTheme, oldTokens, projectFolders, scopeFlags, textAgentOf, trackCommand, untrackCommand, type Shell } from '../src/shared/t3'

const run = promisify(execFile)
const BIN = process.env.HARNESS_T3_BIN ?? ''
const has = !!BIN && fs.existsSync(BIN)
if (!has) console.warn(`[t3-contract] skipped: set HARNESS_T3_BIN to the T3 Code ${T3_VERSION} binary to run the contract test.`)

const env = { ...process.env, T3CODE_TELEMETRY_ENABLED: 'false', DO_NOT_TRACK: '1' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port
      s.close(() => resolve(port))
    })
  })

describe.skipIf(!has)(`the T3 Code ${T3_VERSION} contract`, () => {
  let scratch = ''
  let base = ''
  let project = ''
  let child: ChildProcess | null = null
  let origin = ''
  let socket: T3Socket | null = null
  let shell: Shell = emptyShell()
  const t3 = async (...args: string[]) => (await run(BIN, [...args, '--base-dir', base], { env, timeout: 60_000 })).stdout.trim()

  beforeAll(async () => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 't3-contract-'))
    base = path.join(scratch, 'home')
    fs.mkdirSync(path.join(scratch, 'orchard'))
    project = fs.realpathSync(path.join(scratch, 'orchard'))
    fs.mkdirSync(path.join(base, 'userdata', 'themes'), { recursive: true })
    fs.writeFileSync(path.join(base, 'userdata', 'settings.json'), JSON.stringify(firstSettings(new Date()), null, 2))
    fs.writeFileSync(path.join(base, 'userdata', 'themes', `${T3_THEME_ID}.json`), JSON.stringify(midnightTheme(), null, 2))
    const port = await freePort()
    origin = `http://127.0.0.1:${port}`
    child = spawn(BIN, ['serve', '--port', String(port), '--host', '127.0.0.1', '--no-browser', '--base-dir', base], { env: { ...env, T3CODE_HOME: base }, stdio: 'ignore', detached: true })
    const end = Date.now() + 120_000
    for (;;) {
      const d = await fetch(`${origin}/.well-known/t3/environment`).then((r) => r.json(), () => null)
      if (d?.environmentId) break
      if (Date.now() > end) throw new Error('T3 Code did not start in 120 s.')
      await sleep(400)
    }
  }, 150_000)

  afterAll(async () => {
    socket?.close()
    if (child?.pid) {
      try {
        process.kill(-child.pid, 'SIGTERM')
      } catch {
        /* it stopped */
      }
      await sleep(1500)
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        /* it stopped */
      }
    }
    if (scratch) fs.rmSync(scratch, { recursive: true, force: true })
  })

  it('is the pinned version', async () => {
    const { stdout } = await run(BIN, ['--version'], { env, timeout: 30_000 })
    expect(stdout.trim()).toBe(`t3 v${T3_VERSION}`)
  })

  it('issues a token, opens the socket and keeps the settings that Harness wrote', async () => {
    const token = await t3('auth', 'session', 'issue', ...scopeFlags(), '--label', 'Harness', '--ttl', '1d', '--token-only')
    expect(token.length).toBeGreaterThan(20)
    socket = new T3Socket(origin, token)
    await socket.open()
    const settings = await socket.call<any>('server.getSettings')
    expect(settings.defaultRuntimeMode).toBe('full-access')
    expect(settings.defaultTheme).toBe(T3_THEME_ID)
    // B089: the text model that Harness writes holds; without it, T3 Code uses Codex.
    expect(settings.textGenerationModelSelection).toMatchObject({ instanceId: 'claudeAgent', model: 'claude-haiku-5-5' })
    expect(textAgentOf(settings)).toBe('claudeAgent')
    expect(settings.sourceControlWriterModelSelection).toBeNull()
    const config = await socket.call<any>('server.getConfig')
    expect(typeof config.environment.environmentId).toBe('string')
    expect(Array.isArray(config.providers)).toBe(true)
    // F168: the settings turn OpenCode and Cursor on, and T3 Code lists them with the fields that
    // New chat reads. Whether each one is ready depends on this Mac.
    expect(settings.providerInstances).toMatchObject({ opencode: { driver: 'opencode', enabled: true }, cursor: { driver: 'cursor', enabled: true } })
    for (const id of ['opencode', 'cursor']) {
      const p = config.providers.find((x: any) => x.instanceId === id)
      expect(p).toMatchObject({ driver: id, enabled: true, installed: expect.any(Boolean), status: expect.any(String), auth: { status: expect.any(String) }, models: expect.any(Array) })
    }
    expect(agentsFrom(config.providers).map((a) => a.label)).toEqual(['Claude', 'Codex', 'OpenCode', 'Cursor'])
  }, 90_000)

  it('streams the shell: a snapshot, then a new project and a new thread', async () => {
    const s = socket!
    let snapshots = 0
    void s.stream('orchestration.subscribeShell', {}, (item: any) => {
      if (item?.kind === 'snapshot') snapshots++
      shell = applyShell(shell, item)
    }).catch(() => undefined)
    const until = async (ok: () => boolean, what: string) => {
      const end = Date.now() + 20_000
      while (!ok()) {
        if (Date.now() > end) throw new Error(`timed out: ${what}`)
        await sleep(200)
      }
    }
    await until(() => snapshots > 0, 'the snapshot')

    await t3('project', 'add', project)
    await until(() => [...shell.projects.values()].some((p) => p.workspaceRoot === project), 'the project')
    const p = [...shell.projects.values()].find((x) => x.workspaceRoot === project)!
    expect(p).toMatchObject({ id: expect.any(String), title: 'orchard' })
    await expect(t3('project', 'add', project)).rejects.toThrow(/already exists/i)

    const threadId = randomUUID()
    await s.call('orchestration.dispatchCommand', {
      type: 'thread.create',
      commandId: randomUUID(),
      createdBy: 'user',
      creationSource: 'web',
      threadId,
      projectId: p.id,
      title: 'New thread',
      titleRenamed: true,
      modelSelection: { instanceId: 'claudeAgent', model: 'claude-opus-5-5' },
      runtimeMode: 'approval-required',
      interactionMode: 'default',
      branch: null,
      worktreePath: null,
    })
    await until(() => shell.threads.has(threadId), 'the thread')
    const t = shell.threads.get(threadId)!
    expect(t).toMatchObject({ id: threadId, projectId: p.id, title: 'New thread', pendingRuntimeRequest: null, runtimeMode: 'approval-required' })
    // A thread of an earlier version gets full access.
    await s.call('orchestration.dispatchCommand', { type: 'thread.runtime-mode.set', commandId: randomUUID(), threadId, runtimeMode: 'full-access' })
    await until(() => shell.threads.get(threadId)?.runtimeMode === 'full-access', 'full access')
    expect(typeof t.status).toBe('string')
    expect(typeof t.updatedAt).toBe('string')
    expect(t.modelSelection?.instanceId ?? t.providerInstanceId).toBe('claudeAgent')
    // B089: the fields that tell Harness when and how to name the thread.
    expect(t.latestUserMessageAt).toBeNull()
    expect(t.providerInstanceHistory).toEqual(expect.any(Array))
    expect(t).toHaveProperty('titleRegeneration', null)
    expect(t).toHaveProperty('lastTitleRegeneration', null)

    const projection = await s.call<any>('orchestration.getThreadProjection', { threadId, fields: ['runtimeRequests', 'turnItems', 'messages'] })
    expect(Array.isArray(projection.turnItems)).toBe(true)
    expect(Array.isArray(projection.runtimeRequests)).toBe(true)
    expect(Array.isArray(projection.messages)).toBe(true)
    expect(projection.thread.titleRenamed).toBe(true)

    // B089: Harness writes a plain title.
    await s.call('orchestration.dispatchCommand', { type: 'thread.metadata.update', commandId: randomUUID(), threadId, title: 'Create a file' })
    await until(() => shell.threads.get(threadId)?.title === 'Create a file', 'the plain title')

    // The user archives a chat and takes it back: it leaves the list, the server names it among the
    // archived ones, and it comes back with its title.
    await s.call('orchestration.dispatchCommand', { type: 'thread.archive', commandId: randomUUID(), threadId })
    await until(() => !shell.threads.has(threadId), 'the archive')
    const kept = await s.call<any>('orchestration.getArchivedShellSnapshot', {})
    const row = kept.threads.find((x: any) => x.id === threadId)
    expect(row).toMatchObject({ projectId: p.id, title: 'Create a file', archivedAt: expect.any(String) })
    expect(archivedFrom({ threads: [{ ...row, latestUserMessageAt: row.updatedAt }] }, p.id)).toEqual([{ id: threadId, title: 'Create a file', agent: 'Claude', updatedAt: row.updatedAt }])
    await s.call('orchestration.dispatchCommand', { type: 'thread.unarchive', commandId: randomUUID(), threadId })
    await until(() => shell.threads.get(threadId)?.title === 'Create a file', 'the thread to come back')

    // F169: a second folder of the project (T3 Code "tracked folders"). The project of the
    // thread gets the folder; the shell shows it; workspace.listFolders lists both; a removal
    // takes it away again.
    const atlas = path.join(scratch, 'atlas')
    fs.mkdirSync(atlas)
    const atlasReal = fs.realpathSync(atlas)
    await s.call('projects.mutate', trackCommand(p.id, randomUUID(), { path: atlasReal, name: 'atlas' }))
    await until(() => projectFolders(shell.projects.get(p.id)).some((f) => f.path === atlasReal), 'the tracked folder in the shell')
    expect(projectFolders(shell.projects.get(p.id))).toEqual([{ path: atlasReal, name: 'atlas' }])
    const listed = await s.call<any>('workspace.listFolders', { projectId: p.id })
    expect(listed.folders.map((f: any) => f.path)).toContain(atlasReal)
    await s.call('projects.mutate', untrackCommand(p.id, randomUUID(), atlasReal))
    await until(() => projectFolders(shell.projects.get(p.id)).length === 0, 'the folder to go')
  }, 90_000)

  it('lists the tokens of Harness and revokes an old one', async () => {
    const before = oldTokens(JSON.parse(await t3('auth', 'session', 'list', '--json')))
    await t3('auth', 'session', 'issue', '--scope', 'orchestration:read', '--label', 'Harness', '--ttl', '1d', '--token-only')
    const after = oldTokens(JSON.parse(await t3('auth', 'session', 'list', '--json')))
    expect(after.length).toBe(before.length + 1)
    const fresh = after.find((id) => !before.includes(id))!
    await t3('auth', 'session', 'revoke', fresh)
    expect(oldTokens(JSON.parse(await t3('auth', 'session', 'list', '--json')))).not.toContain(fresh)
  }, 60_000)

  it('signs a page in with a pairing credential', async () => {
    const pairing = JSON.parse(await t3('auth', 'pairing', 'create', '--ttl', '5m', '--base-url', origin, '--json'))
    expect(typeof pairing.credential).toBe('string')
    const res = await fetch(`${origin}/api/auth/browser-session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: pairing.credential }) })
    expect(res.ok).toBe(true)
    expect(res.headers.get('set-cookie')).toBeTruthy()
  }, 60_000)
})
