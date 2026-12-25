// The captain: which chats are its orders, and what it hears when one ends.
import { afterEach, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { CAPTAIN, CAPTAIN_MEMORY, CAPTAIN_RULES, endMessage, endOf, endedOrders, fromAgent, senderOf } from '../src/shared/captain'
import type { ShellThread } from '../src/shared/t3'
import { setHost } from '../src/core/host'
import { captain, prepare } from '../src/core/captain'
import * as registry from '../src/core/registry'

const thread = (over: Partial<ShellThread> = {}): ShellThread => ({
  id: 'a', projectId: 'p', title: 'Opening hours', status: 'completed', pendingRuntimeRequest: null, updatedAt: '2026-12-25T10:00:09Z',
  latestUserMessageAt: '2026-12-25T10:00:00Z', latestUserAuthoredMessageAt: null, latestRunId: 'run:1', latestRunCompletedAt: '2026-12-25T10:00:09Z', ...over,
})
const list = (...all: ShellThread[]): Map<string, ShellThread> => new Map(all.map((t) => [t.id, t]))

describe('the orders of the captain', () => {
  it('knows a message of an agent from a message of the user', () => {
    expect(fromAgent(thread())).toBe(true)
    expect(fromAgent(thread({ latestUserAuthoredMessageAt: '2026-12-25T10:00:00Z' }))).toBe(false)
    expect(fromAgent(thread({ latestUserMessageAt: null }))).toBe(false)
    const said = (createdBy: string, senderThreadId?: string) => ({ role: 'user', createdBy, senderThreadId })
    expect(senderOf([said('user'), { role: 'assistant' }, said('agent', 'boss')])).toBe('boss')
    // The user wrote last, so the chat is not on an order now.
    expect(senderOf([said('agent', 'boss'), said('user')])).toBeNull()
    expect(senderOf(undefined)).toBeNull()
  })

  it('sees the end of a run one time, and each later end again', () => {
    const orders = { a: { by: 'boss', told: '' } }
    expect(endedOrders(orders, list(thread({ status: 'running' })))).toEqual([])
    expect(endedOrders(orders, list(thread())).map((t) => t.id)).toEqual(['a'])
    const told = { a: { by: 'boss', told: endOf(thread())! } }
    expect(endedOrders(told, list(thread()))).toEqual([])
    expect(endedOrders(told, list(thread({ latestRunId: 'run:2' }))).length).toBe(1)
    // A chat that left the list has no end to tell.
    expect(endedOrders(orders, list())).toEqual([])
  })

  it('does not take the end of an older run for the end of the new message', () => {
    expect(endOf(thread({ latestUserMessageAt: '2026-12-25T10:05:00Z' }))).toBeNull()
    expect(endOf(thread({ pendingRuntimeRequest: { id: 'q', kind: 'user-input' } }))).toBeNull()
    // The app closed while the agent worked: that is an end too.
    expect(endOf(thread({ status: 'interrupted', latestRunCompletedAt: null }))).toBe('run:1 interrupted')
  })

  it('says which chats ended and which ones still work', () => {
    const text = endMessage(
      [{ title: 'Opening [hours]', project: 'bakery', link: 't3-thread://v2/e/a', status: 'completed' }, { title: 'Trees', project: 'garden', link: 't3-thread://v2/e/b', status: 'failed' }],
      [{ title: 'Oven', project: 'bakery', link: 't3-thread://v2/e/c' }],
    )
    expect(text.split('\n')).toEqual([
      'The Harness app writes this, not the user.',
      '- [Opening hours](t3-thread://v2/e/a) in bakery ended its turn.',
      '- [Trees](t3-thread://v2/e/b) in garden stopped before it was done (failed).',
      '',
      'Still at work: [Oven](t3-thread://v2/e/c) in bakery.',
    ])
    expect(endMessage([], [])).toContain('No other chat works now.')
  })
})

describe('the folder of the captain', () => {
  const made: string[] = []
  afterEach(() => made.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

  it('has rules of the app and a memory of its own, and it is no project of the list', async () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'captain-'))
    made.push(userData)
    setHost({ userData, harness: '', node: process.execPath, nodeEnv: {}, send: () => undefined, openUrl: () => false })
    expect(captain()).toBeNull()
    const { path: dir } = prepare()
    const read = (rel: string): string => fs.readFileSync(path.join(dir, rel), 'utf8')
    expect(read('AGENTS.md')).toBe(CAPTAIN_RULES)
    expect(read('docs/MEMORY.md')).toBe(CAPTAIN_MEMORY)
    fs.writeFileSync(path.join(dir, 'docs/MEMORY.md'), 'The bakery is the shop.\n')
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'old rules')
    prepare()
    expect(read('AGENTS.md')).toBe(CAPTAIN_RULES)
    expect(read('docs/MEMORY.md')).toBe('The bakery is the shop.\n')
    expect(JSON.parse(read('.claude/settings.json')).permissions.deny).toEqual(['mcp__t3-code__t3_pending_request'])
    // The guard lets it write its memory and ask the graph, and nothing else.
    const asks = (tool_name: string, tool_input: object): number | null => spawnSync(process.execPath, [path.join(dir, '.claude/guard.mjs')], { input: JSON.stringify({ tool_name, tool_input, cwd: dir }) }).status
    expect(asks('Write', { file_path: path.join(fs.realpathSync(dir), 'docs/MEMORY.md') })).toBe(0)
    expect(asks('Edit', { file_path: 'docs/MEMORY.md' })).toBe(asks('Bash', { command: 'graphify query "who met the bakery?" --graph /g/graph.json' }))
    expect(asks('Write', { file_path: path.join(dir, 'water.txt') })).toBe(2)
    expect(asks('Bash', { command: 'sleep 45 && echo watered > water.txt' })).toBe(2)
    expect(asks('Bash', { command: 'graphify query "x"; rm -r ../bakery' })).toBe(2)
    expect(await registry.list()).toEqual([])
    expect((await registry.get(CAPTAIN))?.path).toBe(dir)
  })
})
