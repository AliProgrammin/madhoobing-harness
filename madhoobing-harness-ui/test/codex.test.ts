// The Codex chats of the main process, against a stand-in for `codex app-server` that plays the
// recorded real turns of fixtures/codex-turns.json: the chat starts the app server in the
// project folder with no API key, a question and the approvals show as cards, each answer
// reaches the same turn, Stop interrupts the turn, and a chat that stopped continues its thread.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setHost } from '../src/core/host'
import * as registry from '../src/core/registry'
import * as acp from '../src/core/acp'
import * as disk from '../src/core/chat-disk'
import { CODEX_ARGS, codexEnv, versionOf } from '../src/core/codex'
import type { ChatView, ToolItem } from '../src/shared/chat'
import { asProject, nodeHost } from './host'

setHost(nodeHost())
const FAKE = path.resolve(import.meta.dirname, 'fixtures/fake-codex-app-server.mjs')

async function until<T>(fn: () => Promise<T | undefined | null | false> | T | undefined | null | false, ms = 10_000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 20))
  }
}
const view = async (key: string): Promise<ChatView> => (await acp.list()).find((v) => v.key === key)!
const idle = (key: string): Promise<ChatView> => until(async () => ((await view(key)).status === 'ready' ? view(key) : null))
const json = (file: string): any => JSON.parse(readFileSync(path.join(dir, file), 'utf8'))
const notices = (v: ChatView): string[] => v.items.filter((i) => i.kind === 'notice').map((i) => (i as { text: string }).text)

let dir: string
let projectId: string
beforeAll(async () => {
  process.env.HARNESS_CODEX_BIN = FAKE
  process.env.OPENAI_API_KEY = 'sk-test-not-for-codex'
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'codex-pj-')))
  asProject(dir)
  projectId = (await registry.add(dir)).id
})
afterAll(() => {
  acp.stopAll()
  delete process.env.HARNESS_CODEX_BIN
  delete process.env.OPENAI_API_KEY
  delete process.env.FAKE_CODEX_ACCOUNT
  delete process.env.FAKE_CODEX_RESUME
  rmSync(dir, { recursive: true, force: true })
})

describe('a Codex chat', () => {
  it('starts the app server in the project folder with the user login, no API key and the question flag', async () => {
    const chat = await acp.create(projectId, undefined, 'codex')
    expect(chat).toMatchObject({ agent: 'codex', title: expect.stringMatching(/^Codex chat \d+$/), status: 'idle' })
    acp.send(chat.key, 'echo: hello')
    const done = await idle(chat.key)
    expect(done.items.at(-1)).toMatchObject({ kind: 'agent', text: 'hello' })
    expect(json('argv.json')).toEqual(CODEX_ARGS)
    expect(json('env.json')).toEqual({ OPENAI_API_KEY: null, CODEX_API_KEY: null })
    expect(json('init.json')).toMatchObject({ clientInfo: { name: 'harness' }, capabilities: { experimentalApi: true } })
    expect(json('thread.json')).toMatchObject({ method: 'thread/start', params: { cwd: dir, approvalPolicy: 'untrusted', sandbox: 'workspace-write', developerInstructions: expect.stringMatching(/sleep tool/) } })
    // The pinned version runs: the chat says nothing about it.
    expect(notices(done)).toEqual([])
  })

  it('asks the recorded question and the approvals as cards, and each answer reaches the same turn', async () => {
    const chat = await acp.create(projectId, undefined, 'codex')
    acp.send(chat.key, 'blocking: ask, edit, run')
    const q = await until(async () => (await view(chat.key)).ask)
    if (q.kind !== 'question') throw new Error('not a question')
    expect(q.card.questions[0]).toMatchObject({ text: 'Which fruit should I add?', options: [{ label: 'Kiwi' }, { label: 'Mango' }], otherKey: 'fruit:other' })
    acp.answer(chat.key, q.id, { picks: { fruit: ['Mango'] }, other: { 'fruit:other': 'a ripe one' } })
    await until(() => existsSync(path.join(dir, 'response-0.json')))
    expect(json('response-0.json')).toEqual({ method: 'item/tool/requestUserInput', result: { answers: { fruit: { answers: ['Mango', 'user_note: a ripe one'] } } } })

    const edit = await until(async () => { const a = (await view(chat.key)).ask; return a && a.id !== q.id ? a : null })
    if (edit.kind !== 'permission') throw new Error('not a permission')
    expect(edit.card.tool?.diffs).toEqual([{ path: '/project/fruit.txt', oldText: 'pears\n', newText: 'pears\nMango\n', line: 2 }])
    acp.answer(chat.key, edit.id, 'accept')
    const run = await until(async () => { const a = (await view(chat.key)).ask; return a && a.id !== edit.id ? a : null })
    if (run.kind !== 'permission') throw new Error('not a permission')
    expect(run.card.options.map((o) => o.name)).toEqual(['Allow', 'Decline', 'Decline and stop'])
    acp.answer(chat.key, run.id, 'accept')
    const touch = await until(async () => { const a = (await view(chat.key)).ask; return a && a.id !== run.id ? a : null })
    acp.answer(chat.key, touch.id, 'decline')

    const done = await idle(chat.key)
    expect([0, 1, 2, 3].map((n) => json(`response-${n}.json`).result)).toEqual([
      { answers: { fruit: { answers: ['Mango', 'user_note: a ripe one'] } } },
      { decision: 'accept' },
      { decision: 'accept' },
      { decision: 'decline' },
    ])
    expect(done.items.filter((i) => i.kind === 'answer').map((i) => (i as { text: string }).text)).toEqual(['Mango - a ripe one', 'Allow', 'Allow', 'Decline'])
    const tools = done.items.filter((i): i is ToolItem => i.kind === 'tool')
    expect(tools.map((t) => [t.title, t.status])).toEqual([['Edit fruit.txt', 'completed'], ['wc -l fruit.txt', 'completed'], ['touch extra.txt', 'refused']])
    // The warning about the question flag stays out of the chat.
    expect(notices(done)).toEqual([])
    rmSync(path.join(dir, 'response-0.json'))
  })

  it('sends the answer of an async question into the turn that waits for it', async () => {
    const chat = await acp.create(projectId, undefined, 'codex')
    acp.send(chat.key, 'async: ask me')
    const q = await until(async () => (await view(chat.key)).ask)
    if (q.kind !== 'question') throw new Error('not a question')
    expect(q.card.questions[0]).toMatchObject({ text: 'Which fruit do you like?', options: [{ label: 'apple' }, { label: 'pear' }] })
    expect((await view(chat.key)).status).toBe('working')
    acp.answer(chat.key, q.id, { picks: { q0: ['pear'] }, other: {} })
    await until(() => existsSync(path.join(dir, 'steer.json')))
    const steer = json('steer.json')
    expect(steer.expectedTurnId).toBe('01a276b5-68bb-7bf0-9a00-b4527f67ed77')
    expect(steer.input[0].text).toBe('My answer to your question:\n\nWhich fruit do you like?\npear')
    const cmd = await until(async () => { const a = (await view(chat.key)).ask; return a && a.id !== q.id ? a : null })
    acp.answer(chat.key, cmd.id, 'decline')
    const done = await idle(chat.key)
    expect(done.items.filter((i) => i.kind === 'answer').map((i) => (i as { text: string }).text)).toEqual(['pear', 'Decline'])
  })

  it('Stop interrupts the turn, and the command line stops with it', async () => {
    const chat = await acp.create(projectId, undefined, 'codex')
    acp.send(chat.key, 'stopped: run the ticks')
    const ask = await until(async () => (await view(chat.key)).ask)
    acp.answer(chat.key, ask.id, 'accept')
    await until(async () => (await view(chat.key)).items.some((i) => i.kind === 'tool' && i.term?.text.includes('tick 8')))
    await acp.cancel(chat.key)
    expect(json('interrupt.json')).toEqual({ threadId: 'thread-fake-1', turnId: '01a276b5-6883-7902-aab9-dc7936ee5efb' })
    const done = await idle(chat.key)
    expect(done.items.find((i) => i.kind === 'tool')).toMatchObject({ status: 'stopped' })
    expect(done.items.at(-1)).toEqual({ kind: 'notice', text: 'You stopped Codex. Send a message to continue.' })
    acp.send(chat.key, 'echo: still here')
    expect(((await idle(chat.key)).items.at(-1) as { text: string }).text).toBe('still here')
  })

  it('continues its thread after the app server stopped, or says plainly that it cannot', async () => {
    const chat = await acp.create(projectId, undefined, 'codex')
    acp.send(chat.key, 'echo: first')
    await idle(chat.key)
    acp.send(chat.key, 'crash: now')
    const failed = await until(async () => ((await view(chat.key)).status === 'failed' ? view(chat.key) : null))
    expect(failed.error).toMatch(/The Codex app server stopped \(exit code 3\)/)

    acp.send(chat.key, 'echo: back again')
    const back = await idle(chat.key)
    expect(json('thread.json')).toMatchObject({ method: 'thread/resume', params: { threadId: 'thread-fake-1', cwd: dir, approvalPolicy: 'untrusted' } })
    expect(notices(back)).toContain('Codex continues the earlier conversation.')

    acp.send(chat.key, 'crash: again')
    await until(async () => (await view(chat.key)).status === 'failed')
    process.env.FAKE_CODEX_RESUME = 'fail'
    acp.send(chat.key, 'echo: new thread')
    const fresh = await idle(chat.key)
    delete process.env.FAKE_CODEX_RESUME
    expect(json('thread.json').method).toBe('thread/start')
    expect(notices(fresh).at(-1)).toBe('Codex could not continue the earlier conversation: no rollout found for thread id thread-fake-1. This chat starts a new conversation. The messages above stay, but Codex does not know them.')
  })

  it('does not start without the user login, or with an API key login', async () => {
    process.env.FAKE_CODEX_ACCOUNT = 'none'
    const chat = await acp.create(projectId, undefined, 'codex')
    acp.send(chat.key, 'echo: hi')
    const none = await until(async () => ((await view(chat.key)).status === 'failed' ? view(chat.key) : null))
    expect(none.error).toMatch(/Codex is not signed in\. Run `codex login`/)
    process.env.FAKE_CODEX_ACCOUNT = 'apikey'
    acp.send(chat.key, 'echo: hi')
    const key = await until(async () => { const v = await view(chat.key); return v.status === 'failed' && /API key/.test(v.error ?? '') ? v : null })
    expect(key.error).toMatch(/only with your own Codex login/)
    delete process.env.FAKE_CODEX_ACCOUNT
  })

  it('keeps the agent and the thread of each chat on disk', async () => {
    acp.flush()
    const saved = await disk.read(dir)
    expect(saved.chats.length).toBeGreaterThan(0)
    expect(saved.chats.every((c) => c.agent === 'codex' && /^Codex chat/.test(c.title))).toBe(true)
    expect(saved.chats.some((c) => c.sessionId === 'thread-fake-1')).toBe(true)
    // A file from before Codex chats is a Claude chat.
    expect(disk.savedFrom({ path: dir, chats: [{ chatId: 'c1', title: '', items: [] }] }, dir).chats[0]).toMatchObject({ agent: 'claude', title: 'Claude chat' })
  })
})

describe('the Codex process', () => {
  it('runs with no API key and finds node next to codex', () => {
    const env = codexEnv({ PATH: '/usr/bin:/bin', OPENAI_API_KEY: 'x', CODEX_API_KEY: 'y', HOME: '/h' }, '/opt/tools/bin/codex')
    expect(env.OPENAI_API_KEY).toBeUndefined()
    expect(env.CODEX_API_KEY).toBeUndefined()
    expect(env.PATH?.split(':').slice(0, 2)).toEqual(['/opt/tools/bin', '/opt/homebrew/bin'])
    expect(env.HOME).toBe('/h')
  })

  it('reads the Codex version from the user agent', () => {
    expect(versionOf('harness/0.177.3 (Mac OS 15.7.5; arm64) ghostty/1.3.2 (harness; 1)')).toBe('0.177.3')
    expect(versionOf('nothing')).toBeNull()
  })
})
