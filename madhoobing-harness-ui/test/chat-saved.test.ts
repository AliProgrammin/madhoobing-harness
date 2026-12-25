// The saved chats across a restart of the app: the chat list, the lines, the drafts and the
// last chat of each project come back from the user data folder, and the first message
// resumes the same ACP session. When the adapter cannot resume it, the chat says so and
// starts a new conversation under the old lines.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ChatView } from '../src/shared/chat'
import { defaultLayout, pinTab, setTerminal, showTool } from '../src/shared/layout'
import { asProject, nodeHost } from './host'

const FAKE = path.resolve(import.meta.dirname, 'fixtures/fake-acp-agent.mjs')
const host = nodeHost()

/** The app after a start: fresh modules over the same user data folder. */
async function boot() {
  vi.resetModules()
  ;(await import('../src/core/host')).setHost(host)
  return { acp: await import('../src/core/acp'), registry: await import('../src/core/registry'), disk: await import('../src/core/chat-disk') }
}
type App = Awaited<ReturnType<typeof boot>>

async function until<T>(fn: () => Promise<T | undefined | null | false> | T | undefined | null | false, ms = 10_000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 25))
  }
}
const view = async (app: App, key: string): Promise<ChatView> => (await app.acp.list()).find((v) => v.key === key)!
const ready = (app: App, key: string) => until(async () => ((await view(app, key)).status === 'ready' ? view(app, key) : null))
const prompts = (dir: string) => readFileSync(path.join(dir, 'prompts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))

let dir: string
let app: App
let key = ''
const layout = pinTab(showTool(setTerminal(defaultLayout(), true), 'changes'))
beforeAll(async () => {
  process.env.HARNESS_ACP_ENTRY = FAKE
  dir = mkdtempSync(path.join(os.tmpdir(), 'chat-saved-'))
  asProject(dir)
  app = await boot()
  await app.registry.add(dir)
})
afterAll(() => {
  app.acp.stopAll()
  delete process.env.HARNESS_ACP_ENTRY
  delete process.env.FAKE_ACP_RESUME
})

describe('saved chats', () => {
  it('keeps the chat, its lines, its draft and the last chat in the user data folder', async () => {
    const [p] = await app.registry.list()
    const first = await app.acp.create(p.id)
    const second = await app.acp.create(p.id)
    expect(second.title).toBe('Claude chat 2')
    expect(second.cwd).toBe(p.path)
    key = first.key
    app.acp.send(key, 'echo: hello')
    await ready(app, key)
    app.acp.setDraft(key, 'a draft for later')
    app.acp.setCurrent(p.id, key)
    app.acp.setLayout(key, layout)
    app.acp.stopAll()

    // The file is in the user data folder, not in the project.
    expect(readdirSync(path.join(host.userData, 'chats'))).toHaveLength(1)
    expect(existsSync(path.join(dir, '.harness', 'chats'))).toBe(false)
    const saved = JSON.parse(readFileSync(app.disk.fileFor(p.path), 'utf8'))
    expect(saved.path).toBe(p.path)
    expect(saved.chats.map((c: any) => c.title)).toEqual(['Claude chat 1', 'Claude chat 2'])
    expect(saved.chats[0].sessionId).toMatch(/^fake-session-\d+$/)
    expect(saved.chats[0].layout).toEqual(layout)
    expect(saved.chats[1].layout).toBeNull()
    // Only the user can read the chats.
    expect(statSync(app.disk.fileFor(p.path)).mode & 0o777).toBe(0o600)
    expect(statSync(path.join(host.userData, 'chats')).mode & 0o777).toBe(0o700)
  })

  it('brings them back after a restart and resumes the same session', async () => {
    const before = prompts(dir)[0].sessionId
    app = await boot()
    const [p] = await app.registry.list()
    const views = await app.acp.list()
    expect(views.map((v) => v.title)).toEqual(['Claude chat 1', 'Claude chat 2'])
    const back = views.find((v) => v.key === key)!
    expect(back.status).toBe('idle')
    expect(back.items).toEqual([{ kind: 'user', text: 'echo: hello' }, { kind: 'agent', id: expect.any(String), text: 'hello' }])
    expect(await app.acp.memory()).toEqual({ drafts: { [key]: 'a draft for later' }, current: { [p.id]: key }, layouts: { [key]: layout } })

    app.acp.send(key, 'echo: again')
    const done = await ready(app, key)
    expect(JSON.parse(readFileSync(path.join(dir, 'resumed.json'), 'utf8'))).toMatchObject({ sessionId: before, cwd: p.path })
    expect(prompts(dir).map((x) => x.sessionId)).toEqual([before, before])
    expect(done.items.some((i) => i.kind === 'notice' && /continues the earlier conversation/.test(i.text))).toBe(true)
    expect((await app.acp.memory()).drafts[key]).toBeUndefined()
    app.acp.stopAll()
  })

  it('says plainly when it cannot resume, and starts a new conversation under the old lines', async () => {
    process.env.FAKE_ACP_RESUME = 'fail'
    app = await boot()
    await app.acp.list()
    app.acp.send(key, 'echo: third')
    const done = await ready(app, key)
    const notice = done.items.find((i) => i.kind === 'notice' && /could not continue/.test(i.text))
    expect(notice && 'text' in notice && notice.text).toMatch(/Resource not found.*This chat starts a new conversation\. The messages above stay, but Claude does not know them\./)
    expect(done.items.filter((i) => i.kind === 'user').map((i) => 'text' in i && i.text)).toEqual(['echo: hello', 'echo: again', 'echo: third'])
    const ids = prompts(dir).map((x) => x.sessionId)
    expect(ids[2]).not.toBe(ids[1])
    app.acp.stopAll()
  })

  it('says why when the adapter offers no resume', async () => {
    process.env.FAKE_ACP_RESUME = 'none'
    app = await boot()
    await app.acp.list()
    app.acp.send(key, 'echo: fourth')
    const done = await ready(app, key)
    expect(done.items.some((i) => i.kind === 'notice' && /this Claude adapter cannot resume a conversation/.test(i.text))).toBe(true)
  })

  it('saves an identical new draft written during the turn and restores it after restart', async () => {
    const [project] = await app.registry.list()
    const fresh = await app.acp.create(project.id)
    const text = 'echo: repeat'
    app.acp.setDraft(fresh.key, text)
    app.acp.send(fresh.key, text)
    app.acp.setDraft(fresh.key, text)
    await ready(app, fresh.key)
    app.acp.stopAll()
    app = await boot()
    expect((await app.acp.memory()).drafts[fresh.key]).toBe(text)
  })
})
