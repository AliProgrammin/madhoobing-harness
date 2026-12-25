// A new question of a chat that is not on the screen makes one notification, and the
// notification names the chat, so a click opens it. The chat on the screen gets none.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setHost } from '../src/core/host'
import * as registry from '../src/core/registry'
import * as acp from '../src/core/acp'
import type { WaitNote } from '../src/shared/types'
import { asProject, nodeHost } from './host'

const notes: WaitNote[] = []
let looking: string | null = null
setHost({ ...nodeHost(), notify: (n) => void notes.push(n), viewing: () => looking })
const FAKE = path.resolve(import.meta.dirname, 'fixtures/fake-acp-agent.mjs')

async function until<T>(fn: () => Promise<T | undefined | null | false> | T | undefined | null | false, ms = 10_000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 25))
  }
}
const askOf = async (key: string) => (await acp.list()).find((v) => v.key === key)?.ask

let projectId = ''
beforeAll(async () => {
  process.env.HARNESS_ACP_ENTRY = FAKE
  const dir = mkdtempSync(path.join(os.tmpdir(), 'chat-notify-'))
  asProject(dir)
  projectId = (await registry.add(dir)).id
})
afterAll(() => {
  acp.stopAll()
  delete process.env.HARNESS_ACP_ENTRY
})

describe('a notification for a chat question', () => {
  it('comes once for a chat that is not on the screen, and names the chat', async () => {
    const chat = await acp.create(projectId)
    looking = projectId
    acp.setViewing(null)
    acp.send(chat.key, 'Ask me a color')
    const ask = await until(() => askOf(chat.key))
    await until(() => notes.length > 0)
    await new Promise((r) => setTimeout(r, 100))
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({
      id: `${chat.key}:${ask.id}`,
      projectId,
      kind: 'chat',
      chat: chat.key,
      work: 'Claude chat 1',
      question: 'Which accent color do you want to use?',
    })
    expect(notes[0].project).toMatch(/: Claude asks$/)
    acp.answer(chat.key, ask.id, null)
    await until(async () => (await acp.list()).find((v) => v.key === chat.key)?.status === 'ready')
  })

  it('does not come for the chat on the screen while the window is in front', async () => {
    notes.length = 0
    const chat = await acp.create(projectId)
    acp.setViewing(chat.key)
    looking = projectId
    acp.send(chat.key, 'Ask me a color')
    const ask = await until(() => askOf(chat.key))
    await new Promise((r) => setTimeout(r, 150))
    expect(notes).toEqual([])
    acp.answer(chat.key, ask.id, null)
    await until(async () => (await acp.list()).find((v) => v.key === chat.key)?.status === 'ready')
  })

  it('comes for the chat on the screen when the window is not in front', async () => {
    notes.length = 0
    const chat = await acp.create(projectId)
    acp.setViewing(chat.key)
    looking = null
    acp.send(chat.key, 'Ask me a color')
    await until(() => askOf(chat.key))
    await until(() => notes.length === 1)
    expect(notes[0].chat).toBe(chat.key)
  })
})
