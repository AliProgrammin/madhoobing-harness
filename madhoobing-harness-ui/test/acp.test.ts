// The chat sessions of the main process, against a stand-in for the Claude ACP adapter: the
// client says it shows forms, a question waits for the user, the answer goes back to the same
// session, and an adapter that does not start leaves a reason.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setHost } from '../src/core/host'
import * as registry from '../src/core/registry'
import * as acp from '../src/core/acp'
import type { ChatView } from '../src/shared/chat'
import { asProject, nodeHost, sent } from './host'

setHost(nodeHost())
const FAKE = path.resolve(import.meta.dirname, 'fixtures/fake-acp-agent.mjs')

function project(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'acp-pj-'))
  asProject(dir)
  return dir
}

async function until<T>(fn: () => Promise<T | undefined | null | false> | T | undefined | null | false, ms = 10_000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 25))
  }
}
const view = async (key: string): Promise<ChatView> => (await acp.list()).find((v) => v.key === key)!

let a: string
let b: string
beforeAll(async () => {
  process.env.HARNESS_ACP_ENTRY = FAKE
  a = project()
  b = project()
  await registry.add(a)
  await registry.add(b)
})
afterAll(() => {
  acp.stopAll()
  delete process.env.HARNESS_ACP_ENTRY
})

describe('a chat session', () => {
  it('asks the question and gives the answer back to the same session', async () => {
    const [pa, pb] = await registry.list()
    const chat = await acp.create(pa.id)
    const other = await acp.create(pb.id)
    expect(chat.status).toBe('idle')

    acp.send(chat.key, 'Ask me a color')
    const asked = await until(async () => (await view(chat.key)).ask)
    expect(asked.kind).toBe('question')
    if (asked.kind !== 'question') return
    expect(asked.card.questions[0].options.map((o) => o.label)).toEqual(['Blue', 'Green'])
    expect(JSON.parse(readFileSync(path.join(a, 'init.json'), 'utf8')).clientCapabilities.elicitation).toEqual({ form: {} })
    await until(() => sent.some((s) => s.channel === 'chat:changed' && (s.payload as ChatView).ask?.id === asked.id))

    // Another chat in another project changes nothing for this one.
    expect((await view(other.key)).status).toBe('idle')
    expect((await view(chat.key)).ask?.id).toBe(asked.id)

    acp.answer(chat.key, asked.id, { picks: { question_0: ['Blue'] }, other: { question_0_custom: 'a dark blue' } })
    await until(() => existsSync(path.join(a, 'answer.json')))
    expect(JSON.parse(readFileSync(path.join(a, 'answer.json'), 'utf8'))).toEqual({
      action: 'accept',
      content: { question_0: 'Blue', question_0_custom: 'a dark blue' },
    })
    const done = await until(async () => ((await view(chat.key)).status === 'ready' ? view(chat.key) : null))
    expect(done.ask).toBeNull()
    expect(done.items.map((i) => i.kind)).toEqual(['user', 'tool', 'answer', 'agent'])
    expect(done.items[2]).toEqual({ kind: 'answer', text: 'Blue - a dark blue' })
    expect(() => acp.answer(chat.key, asked.id, null)).toThrow('no longer open')
  })

  it('shows the work of a recorded turn: the edit with its diff, and the permission cards with the agent’s own options', async () => {
    const [pa] = await registry.list()
    const chat = await acp.create(pa.id)
    acp.send(chat.key, 'work: edit fruit.txt, then run the tick loop')
    expect(JSON.parse(readFileSync(path.join(a, 'init.json'), 'utf8')).clientCapabilities._meta).toEqual({ terminal_output_delta: true })

    const first = await until(async () => (await view(chat.key)).ask)
    expect(first.kind).toBe('permission')
    if (first.kind !== 'permission') return
    expect(first.card.options.map((o) => o.name)).toEqual(['Yes', 'Yes, allow all edits during this session', 'No'])
    expect(first.card.tool).toMatchObject({ title: 'Edit fruit.txt', name: 'Edit', tool: 'edit', diffs: [{ path: '/project/fruit.txt', oldText: 'pears', newText: 'plums' }] })
    acp.answer(chat.key, first.id, 'allow-once')
    await until(() => existsSync(path.join(a, 'permission-0.json')))
    expect(JSON.parse(readFileSync(path.join(a, 'permission-0.json'), 'utf8'))).toEqual({ outcome: { outcome: 'selected', optionId: 'allow-once' } })

    // The second request: refuse it. The card goes at once.
    const second = await until(async () => {
      const v = await view(chat.key)
      return v.ask && v.ask.id !== first.id ? v.ask : null
    })
    if (second.kind !== 'permission') throw new Error('not a permission')
    expect(second.card.tool?.command).toBe('for i in 1 2 3; do echo tick $i; sleep 1; done')
    const pushed = sent.length
    acp.answer(chat.key, second.id, 'reject')
    expect(sent.slice(pushed).some((s) => s.channel === 'chat:changed' && (s.payload as ChatView).key === chat.key && (s.payload as ChatView).ask === null)).toBe(true)
    await until(() => existsSync(path.join(a, 'permission-1.json')))
    expect(JSON.parse(readFileSync(path.join(a, 'permission-1.json'), 'utf8'))).toEqual({ outcome: { outcome: 'selected', optionId: 'reject' } })

    const done = await until(async () => ((await view(chat.key)).status === 'ready' ? view(chat.key) : null))
    const tools = done.items.filter((i) => i.kind === 'tool')
    expect(tools.map((t) => [t.title, t.status])).toEqual([
      ['Read fruit.txt', 'completed'],
      ['Edit fruit.txt', 'completed'],
      ['for i in 1 2 3; do echo tick $i; sleep 1; done', 'refused'],
    ])
    expect(tools[1]).toMatchObject({ diffs: [{ path: '/project/fruit.txt', oldText: 'apples\npears', newText: 'apples\nplums', line: 1 }] })
    expect(done.items.filter((i) => i.kind === 'answer').map((i) => (i as { text: string }).text)).toEqual(['Yes', 'No'])
  })

  it('streams the output of a command into its tool line', async () => {
    const [pa] = await registry.list()
    const chat = await acp.create(pa.id)
    acp.send(chat.key, 'command: run the five ticks')
    const ask = await until(async () => (await view(chat.key)).ask)
    acp.answer(chat.key, ask.id, 'allow-once')
    const done = await until(async () => ((await view(chat.key)).status === 'ready' ? view(chat.key) : null))
    const tool = done.items.find((i) => i.kind === 'tool')
    expect(tool).toMatchObject({ tool: 'execute', name: 'Bash', status: 'completed', command: 'for i in 1 2 3 4 5; do echo tick $i; sleep 1; done', term: { text: 'tick 1\ntick 2\ntick 3\ntick 4\ntick 5', exit: 0, ended: true } })
    // The output came while the command ran, before its end.
    const live = sent.map((s) => s.payload as ChatView).filter((v) => v?.key === chat.key).map((v) => v.items.find((i) => i.kind === 'tool'))
    expect(live.some((t) => t?.kind === 'tool' && t.status === 'pending' && t.term?.text.startsWith('tick 1'))).toBe(true)
  })

  it('Stop ends the turn at once, and the next message continues the same session', async () => {
    const [pa] = await registry.list()
    const chat = await acp.create(pa.id)
    acp.send(chat.key, 'stop: run the long command')
    const ask = await until(async () => (await view(chat.key)).ask)
    acp.answer(chat.key, ask.id, 'allow-once')
    await until(async () => (await view(chat.key)).items.some((i) => i.kind === 'tool' && i.term?.text.includes('wait 11')))
    expect((await view(chat.key)).status).toBe('working')
    await acp.cancel(chat.key)
    const stopped = await until(async () => ((await view(chat.key)).status === 'ready' ? view(chat.key) : null), 2000)
    expect(stopped.items.find((i) => i.kind === 'tool')).toMatchObject({ status: 'stopped' })
    expect(stopped.items[stopped.items.length - 1]).toEqual({ kind: 'notice', text: 'You stopped Claude. Send a message to continue.' })

    acp.send(chat.key, 'echo: still here')
    await until(async () => ((await view(chat.key)).items.at(-1) as { text?: string })?.text === 'still here')
    const prompts = readFileSync(path.join(a, 'prompts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const last = prompts.slice(-2)
    expect(last.map((p) => p.text)).toEqual(['stop: run the long command', 'echo: still here'])
    expect(last[0].sessionId).toBe(last[1].sessionId)
  })

  it('Stop closes a permission card that waits, as cancelled', async () => {
    const [pa] = await registry.list()
    const chat = await acp.create(pa.id)
    acp.send(chat.key, 'hold: ask and wait')
    await until(async () => (await view(chat.key)).ask)
    await acp.cancel(chat.key)
    await until(() => existsSync(path.join(a, 'permission-hold.json')))
    expect(JSON.parse(readFileSync(path.join(a, 'permission-hold.json'), 'utf8'))).toEqual({ outcome: { outcome: 'cancelled' } })
    const done = await until(async () => ((await view(chat.key)).status === 'ready' ? view(chat.key) : null))
    expect(done.ask).toBeNull()
    expect(done.items.find((i) => i.kind === 'tool')).toMatchObject({ title: 'Edit fruit.txt', status: 'stopped' })
    expect(done.items.some((i) => i.kind === 'answer')).toBe(false)
  })

  it('says why when the adapter does not start', async () => {
    process.env.HARNESS_ACP_ENTRY = path.join(a, 'missing-adapter.js')
    const [pa] = await registry.list()
    const chat = await acp.create(pa.id)
    acp.send(chat.key, 'Hello')
    const failed = await until(async () => ((await view(chat.key)).status === 'failed' ? view(chat.key) : null))
    expect(failed.error).toMatch(/The Claude adapter stopped \(exit code 1\)/)
    expect(failed.error).toMatch(/missing-adapter\.js/)
    process.env.HARNESS_ACP_ENTRY = FAKE
  })
})
