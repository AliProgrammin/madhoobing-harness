// The app tells the agent when the user sent a page: one line, one time for each answer, never
// into a session that works, and never into a session of another project.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Pane } from '../src/shared/types'

const herdr = vi.hoisted(() => ({
  panes: new Map<string, Pane[]>(),
  typed: [] as { pane: string; text: string }[],
}))
vi.mock('../src/core/herdr', () => ({
  panesFor: async (root: string) => herdr.panes.get(root) ?? [],
  sendKeys: async (pane: string, text: string) => {
    herdr.typed.push({ pane, text })
  },
}))

const { answeredLine, answeredSeen, answeredWait, continueAgent, decideAnswered, forget, tellAgent } = await import('../src/core/wake')
const { setHost } = await import('../src/core/host')
const { nodeHost, sent } = await import('./host')

const pane = (id: string, state: Pane['state'], agent: string | null = 'claude'): Pane => ({ id, title: id, state, agent, message: null })
const roots: string[] = []

async function project(): Promise<{ root: string; file: string }> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-wake-'))
  roots.push(root)
  await fs.mkdir(path.join(root, '.factory', 'state'), { recursive: true })
  return { root, file: path.join(root, '.factory', 'state', 'answered.json') }
}

async function answer(file: string, at = new Date().toISOString(), title = 'The checkout plan'): Promise<string> {
  await fs.writeFile(file, JSON.stringify({ at, kind: 'plan', title, file: '.factory/plans/checkout.md', session: 'abc' }))
  return at
}

beforeEach(() => {
  setHost(nodeHost())
  forget()
  herdr.panes.clear()
  herdr.typed.length = 0
  sent.length = 0
})
afterEach(async () => {
  while (roots.length) await fs.rm(roots.pop()!, { recursive: true, force: true })
})

describe('the user sent a page', () => {
  it('types one line into the one agent session that waits at its prompt', async () => {
    const { root, file } = await project()
    herdr.panes.set(root, [pane('a', 'idle'), pane('shell', 'unknown', null)])
    await answer(file)
    await answeredSeen('p', root, file, 0)
    expect(herdr.typed).toEqual([{ pane: 'a', text: 'The user sent the page "The checkout plan". Read the answers and continue.' }])
    expect(answeredWait('p')).toBeNull()
  })

  it('types one time for each answer: a second event of the same write does nothing', async () => {
    const { root, file } = await project()
    herdr.panes.set(root, [pane('a', 'idle')])
    await answer(file, '2099-01-01T00:00:00.000Z')
    await Promise.all([answeredSeen('p', root, file, 0), answeredSeen('p', root, file, 0)])
    await answeredSeen('p', root, file, 0)
    expect(herdr.typed).toHaveLength(1)
    // A new answer is a new event.
    await answer(file)
    await answeredSeen('p', root, file, 0)
    expect(herdr.typed).toHaveLength(2)
  })

  it('never types into a session that works: the agent continued by itself', async () => {
    const { root, file } = await project()
    herdr.panes.set(root, [pane('a', 'working')])
    await answer(file)
    await answeredSeen('p', root, file, 0)
    expect(herdr.typed).toEqual([])
    expect(answeredWait('p')).toBeNull()
  })

  it('looks again after the wait: an agent that woke in the meantime gets nothing', async () => {
    const { root, file } = await project()
    herdr.panes.set(root, [pane('a', 'idle')])
    await answer(file)
    const seen = answeredSeen('p', root, file, 30)
    herdr.panes.set(root, [pane('a', 'working')])
    await seen
    expect(herdr.typed).toEqual([])
  })

  it('shows the chip when it cannot know which session waits, and a click types the line', async () => {
    const { root, file } = await project()
    herdr.panes.set(root, [pane('a', 'idle'), pane('b', 'working', 'codex')])
    const at = await answer(file)
    await answeredSeen('p', root, file, 0)
    expect(herdr.typed).toEqual([])
    expect(answeredWait('p')).toEqual({ at, kind: 'plan', title: 'The checkout plan' })
    expect(sent.some((s) => s.channel === 'project:changed' && s.payload === 'p')).toBe(true)
    await tellAgent('p', root)
    expect(herdr.typed).toEqual([{ pane: 'a', text: answeredLine('The checkout plan') }])
    expect(answeredWait('p')).toBeNull()
    await expect(tellAgent('p', root)).rejects.toThrow('No answer waits')
  })

  it('shows the chip for an agent that waits on a question of its own, and for no agent', async () => {
    const { root, file } = await project()
    herdr.panes.set(root, [pane('a', 'blocked')])
    await answer(file)
    await answeredSeen('p', root, file, 0)
    expect(herdr.typed).toEqual([])
    expect(answeredWait('p')).not.toBeNull()
    // The click refuses too: typing would answer the question of the agent.
    await expect(tellAgent('p', root)).rejects.toThrow('No agent of this project waits at its prompt')
    expect(decideAnswered([])).toEqual({ ask: true })
  })

  it('reads only the sessions of its own project', async () => {
    const one = await project()
    const two = await project()
    herdr.panes.set(two.root, [pane('other', 'idle')])
    await answer(one.file)
    await answeredSeen('one', one.root, one.file, 0)
    expect(herdr.typed).toEqual([])
    expect(answeredWait('one')).not.toBeNull()
  })

  it('does nothing for an old answer or a file that is not an answer', async () => {
    const { root, file } = await project()
    herdr.panes.set(root, [pane('a', 'idle')])
    await answer(file, '2020-01-01T00:00:00.000Z')
    await answeredSeen('p', root, file, 0)
    await fs.writeFile(file, '{"at":"soon"}')
    await answeredSeen('p', root, file, 0)
    expect(herdr.typed).toEqual([])
    expect(answeredWait('p')).toBeNull()
  })

  it('types one line with no line break in it', () => {
    expect(answeredLine('Two\nlines "quoted"')).toBe('The user sent the page "Two lines \'quoted\'". Read the answers and continue.')
  })
})

describe('Continue on a session that stopped by an error', () => {
  it('types continue into the agent pane of that host that waits at its prompt', async () => {
    const { root } = await project()
    herdr.panes.set(root, [pane('a', 'idle', 'claude'), pane('b', 'idle', 'codex')])
    await continueAgent(root, 'codex')
    expect(herdr.typed).toEqual([{ pane: 'b', text: 'continue' }])
  })

  it('refuses when no agent pane waits, or when it cannot know which one', async () => {
    const { root } = await project()
    herdr.panes.set(root, [pane('a', 'working')])
    await expect(continueAgent(root, 'claude')).rejects.toThrow('No agent of this project waits')
    herdr.panes.set(root, [pane('a', 'idle'), pane('b', 'done')])
    await expect(continueAgent(root, '')).rejects.toThrow('More than one agent')
    herdr.panes.set(root, [])
    await expect(continueAgent(root, 'claude')).rejects.toThrow('No agent session of this project')
    expect(herdr.typed).toEqual([])
  })
})
