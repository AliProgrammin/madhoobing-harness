// Which waits get a notification, what it says, and that one wait gives one notification.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askOf, bundle, decide, topicLines } from '../src/shared/notify'
import type { Host } from '../src/core/host'
import type { SliceAsk } from '../src/shared/ask'
import type { Pane, Project, ProjectState, Questions, WaitNote } from '../src/shared/types'
import { nodeHost } from './host'

const project: Project = { id: 'p', name: 'Lunch', path: '/tmp/lunch', addedAt: 0 }
const pane = (id: string, state: Pane['state'], message: string | null = null): Pane => ({ id, title: `pane ${id}`, state, agent: 'claude', message })
const state = (extra: Partial<ProjectState> = {}): ProjectState => ({
  id: 'p', old: false, work: [], questions: { asks: [], readyAt: null }, review: null, handy: { notes: [], hasCredentials: false }, panes: [], agent: 'idle', error: null, ...extra,
})
const ask = (head: string): SliceAsk => ({ item: 'a', title: '', question: head, head, text: '', choices: [], fallback: '', about: '', recommended: '', plan: '', topic: '' }) as unknown as SliceAsk
const TOPICS = ['The logo of the order form', 'The price of the lunch box', 'The host of the app']
const page = (readyAt: string | null = null, topics = TOPICS): Questions => ({ asks: topics.map(ask), readyAt })
const READY = '2026-12-04T10:00:00.000Z'
const review = { url: 'http://127.0.0.1:4555', title: 'The checkout plan', startedAt: '2026-12-02T09:00:00.000Z' }
const blocked = state({ agent: 'blocked', panes: [pane('1', 'blocked', 'Allow the push?')] })
const run = (s: ProjectState, seen: string[] | null, over: { viewing?: string | null; finished?: boolean } = {}) =>
  decide({ project, state: s, seen: seen && new Set(seen), viewing: over.viewing ?? null, finished: over.finished ?? false })

describe('which waits get a notification', () => {
  it('shows nothing at the first look at a project, and remembers what waits', () => {
    const r = run(blocked, null)
    expect(r.notes).toEqual([])
    expect([...r.seen]).toEqual(['p:blocked'])
  })

  it('shows one for an agent that waits and one for a plan, and none for a question while agents still work', () => {
    const s = state({ panes: [pane('1', 'blocked', 'Allow the push?')], review, questions: page() })
    expect(run(s, []).notes.map((n) => [n.kind, n.id])).toEqual([['blocked', 'p:blocked'], ['plan', `p:plan:${review.startedAt}`]])
  })

  it('never shows a second notification for the same wait, and a wait that starts again is new', () => {
    const first = run(blocked, [])
    expect(first.notes).toHaveLength(1)
    expect(run(blocked, [...first.seen]).notes).toEqual([])
    const gone = run(state(), [...first.seen])
    expect([...gone.seen]).toEqual([])
    expect(run(blocked, [...gone.seen]).notes.map((n) => n.id)).toEqual(['p:blocked'])
  })

  it('shows nothing for the project that the user looks at, now or after the user leaves', () => {
    const there = run(blocked, [], { viewing: 'p' })
    expect(there.notes).toEqual([])
    expect(run(blocked, [...there.seen]).notes).toEqual([])
    expect(run(blocked, [], { viewing: 'other' }).notes).toHaveLength(1)
  })

  it('a finished agent shows one only with the setting on, and the setting brings back no old news', () => {
    const s = state({ panes: [pane('1', 'done')] })
    const off = run(s, [])
    expect(off.notes).toEqual([])
    expect(run(s, [...off.seen], { finished: true }).notes).toEqual([])
    expect(run(s, [], { finished: true }).notes.map((n) => [n.kind, n.question])).toEqual([['finished', 'pane 1 finished. Nothing waits on you.']])
  })
})

describe('the notification of the question page', () => {
  it('comes when the agents have no more work, one time, also when a question is added', () => {
    const working = run(state({ questions: page() }), [])
    expect(working.notes).toEqual([])
    const ready = run(state({ questions: page(READY) }), [...working.seen])
    expect(ready.notes).toEqual([{
      id: `p:questions:${READY}`, projectId: 'p', kind: 'question', project: 'Lunch: 3 questions wait for you',
      question: '- The logo of the order form\n- The price of the lunch box\n- The host of the app',
    }])
    expect(run(state({ questions: page(READY, [...TOPICS, 'One more']) }), [...ready.seen]).notes).toEqual([])
    // Ready again at a later time is a new wait.
    expect(run(state({ questions: page('2026-12-05T08:00:00.000Z', ['Which bank?']) }), [...ready.seen]).notes.map((n) => n.project)).toEqual(['Lunch: 1 question waits for you'])
  })

  it('lists at most 4 topics, each cut to 60 characters, then the count of the rest', () => {
    expect(topicLines(['A'.repeat(80), 'Two', 'Three', 'Four', 'Five', 'Six'])).toBe(`- ${'A'.repeat(59)}…\n- Two\n- Three\n- Four\nand 2 more`)
    expect(topicLines(['One'])).toBe('- One')
  })

  it('stays its own notification next to other new waits, which become one', () => {
    const notes = bundle(project, run(state({ panes: [pane('1', 'blocked', 'Allow the push?')], review, questions: page(READY) }), []).notes)
    expect(notes.map((n) => [n.kind, n.project])).toEqual([['blocked', 'Lunch: 2 things wait for you'], ['question', 'Lunch: 3 questions wait for you']])
    expect(notes[0].question).toBe('- Allow the push?\n- The checkout plan')
    expect(bundle(project, run(blocked, []).notes)).toHaveLength(1)
  })
})

describe('the text of a notification', () => {
  it('starts a long text at its question, on one line of at most 200 characters', () => {
    const long = `${'The sign-in needs two registrations from the IT team. '.repeat(3)}Can you ask them? Or give me a contact.`
    expect(askOf(long, 120)).toBe('Can you ask them? Or give me a contact.')
    expect(askOf('Which logo?', 120)).toBe('Which logo?')
    const [n] = run(state({ panes: [pane('1', 'blocked', 'Allow\nthe   push?')] }), []).notes
    expect([n.question, n.project]).toEqual(['Allow the push?', 'Lunch: an agent stopped and waits for you'])
    const [cut] = run(state({ panes: [pane('1', 'blocked', 'word '.repeat(100))] }), []).notes
    expect(cut.question.length).toBeLessThanOrEqual(200)
    expect(cut.question.endsWith('…')).toBe(true)
  })
})

describe('the core, with a host that shows notifications', () => {
  beforeEach(() => vi.resetModules())
  // A fresh copy of the module for each test: it keeps what it saw.
  const core = async (host: Host): Promise<typeof import('../src/core/notify')> => {
    ;(await import('../src/core/host')).setHost(host)
    return import('../src/core/notify')
  }

  it('shows the ready question page once, and none for the project on the screen', async () => {
    const shown: WaitNote[] = []
    let viewing: string | null = null
    const { observe } = await core({ ...nodeHost(), notify: (n) => shown.push(n), viewing: () => viewing })
    await observe(project, state({ questions: page() }))
    expect(shown).toEqual([])
    await observe(project, state({ questions: page(READY) }))
    await observe(project, state({ questions: page(READY) }))
    expect(shown.map((n) => n.project)).toEqual(['Lunch: 3 questions wait for you'])
    await observe(project, state({ questions: page() }))
    viewing = 'p'
    await observe(project, state({ questions: page('2026-12-04T12:00:00.000Z') }))
    expect(shown).toHaveLength(1)
  })

  it('keeps the panes of the last read when herdr does not answer', async () => {
    const shown: WaitNote[] = []
    const { observe } = await core({ ...nodeHost(), notify: (n) => shown.push(n) })
    await observe(project, state())
    await observe(project, blocked)
    await observe(project, state(), false)
    await observe(project, blocked)
    expect(shown.map((n) => n.id)).toEqual(['p:blocked'])
  })

  it('does nothing on a host that shows no notification', async () => {
    const { observe } = await core(nodeHost())
    await expect(observe(project, blocked)).resolves.toBeUndefined()
  })
})
