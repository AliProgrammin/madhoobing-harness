import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askOf, ageText, bundle, decide, noteOf, workLine } from '../src/shared/notify'
import { attentionOf } from '../src/shared/attention'
import type { Host } from '../src/core/host'
import { nodeHost } from './host'
import type { Pane, Project, ProjectState, Ticket, WaitNote } from '../src/shared/types'

const project = { id: 'p', name: 'Lunch', path: '/tmp/lunch' } as Project
const ticket = (id: string, status: Ticket['status'], title = `Ticket ${id}`): Ticket =>
  ({ id, title, status, path: '', body: '', blockedBy: [], milestone: null })
const pane = (id: string, state: Pane['state'], message: string | null = null): Pane =>
  ({ id, title: `pane ${id}`, state, agent: 'claude', message })
const state = (extra: Partial<ProjectState> = {}): ProjectState =>
  ({ id: 'p', agent: 'idle', panes: [], tickets: [ticket('F001', 'in-progress', 'The order form')], gates: false, next: null, ...extra }) as unknown as ProjectState

const question = { item: 'Q3', on: 'Install the app? - default: I wait', since: '2026-12-02T09:00:00.000Z' }
const run = (s: ProjectState, seen: string[] | null, over: { viewing?: string | null; finished?: boolean } = {}) =>
  decide({ project, state: s, seen: seen && new Set(seen), viewing: over.viewing ?? null, finished: over.finished ?? false })

describe('which waits get a notification', () => {
  it('shows nothing at the first look at a project, and remembers what waits', () => {
    const r = run(state({ waiting: [question] }), null)
    expect(r.notes).toEqual([])
    expect([...r.seen]).toEqual(['p:wait:Q3'])
  })

  it('shows one notification for a new question, a ticket wait, a plan review, an agent that waits, and a ticket in review', () => {
    const s = state({
      gates: true,
      agent: 'blocked',
      panes: [pane('1', 'blocked', 'Allow the push?')],
      tickets: [ticket('F001', 'in-progress'), ticket('F002', 'in-review')],
      review: { url: '', title: 'The checkout plan', plan: '.factory/plans/checkout.md' },
      waiting: [question, { item: 'F001', on: 'Which logo?' }],
    })
    expect(run(s, []).notes.map((n) => [n.kind, n.id])).toEqual([
      ['blocked', 'p:blocked'],
      ['plan', 'p:plan'],
      ['question', 'p:wait:Q3'],
      ['question', 'p:wait:F001'],
      ['review', 'p:F002'],
    ])
  })

  it('never shows a second notification for the same wait', () => {
    const s = state({ waiting: [question] })
    const first = run(s, [])
    expect(first.notes).toHaveLength(1)
    expect(run(s, [...first.seen]).notes).toEqual([])
  })

  it('a wait that ended and starts again is a new wait', () => {
    const waits = state({ agent: 'blocked', panes: [pane('1', 'blocked')] })
    const first = run(waits, [])
    const gone = run(state(), [...first.seen])
    expect(gone.notes).toEqual([])
    expect([...gone.seen]).toEqual([])
    expect(run(waits, [...gone.seen]).notes.map((n) => n.id)).toEqual(['p:blocked'])
  })

  it('shows nothing for the project that the user looks at, now or after the user leaves', () => {
    const s = state({ waiting: [question] })
    const there = run(s, [], { viewing: 'p' })
    expect(there.notes).toEqual([])
    expect(run(s, [...there.seen], { viewing: null }).notes).toEqual([])
  })

  it('shows the wait when the user looks at a different project or the window is not in front', () => {
    const s = state({ waiting: [question] })
    expect(run(s, [], { viewing: 'other' }).notes).toHaveLength(1)
    expect(run(s, [], { viewing: null }).notes).toHaveLength(1)
  })

  it('a ready feature and a finished agent show nothing by default', () => {
    const s = state({ panes: [pane('1', 'done')], ready: [{ feature: 'Checkout', getTo: 'open it', url: null, at: '2026-12-02' }] })
    const off = run(s, [])
    expect(off.notes).toEqual([])
    // The setting turned on later does not bring back old news.
    expect(run(s, [...off.seen], { finished: true }).notes).toEqual([])
  })

  it('with the setting on, a ready feature and a finished agent show one each', () => {
    const s = state({ panes: [pane('1', 'done')], ready: [{ feature: 'Checkout', getTo: 'open it', url: null, at: '2026-12-02' }] })
    const on = run(s, [], { finished: true })
    expect(on.notes.map((n) => n.kind)).toEqual(['ready', 'finished'])
    expect(run(s, [...on.seen], { finished: true }).notes).toEqual([])
  })
})

describe('the text of the notification', () => {
  const note = (s: ProjectState, id: string): WaitNote => run(s, []).notes.find((n) => n.id === id)!

  it('says what the project needs, the question, and what occurs with no answer', () => {
    const n = note(state({ waiting: [question] }), 'p:wait:Q3')
    expect(n).toEqual({
      id: 'p:wait:Q3', projectId: 'p', kind: 'question',
      project: 'Lunch: needs your answer', work: '', question: 'Install the app?\nWith no answer: I wait',
    })
  })

  it('starts a long text at its question', () => {
    const long = `${'The sign-in needs two registrations from the IT team. '.repeat(3)}Can you ask them? Or give me a contact.`
    expect(askOf(long, 120)).toBe('Can you ask them? Or give me a contact.')
    expect(askOf('Which logo?', 120)).toBe('Which logo?')
  })

  it('makes one notification of 2 or more new waits of a project', () => {
    const s = state({ tickets: [ticket('F009', 'todo', 'The logo')], waiting: [question, { item: 'F009', on: 'Which logo?' }] })
    const one = bundle(project, run(s, []).notes)
    expect(one).toEqual([{ id: 'p:wait:Q3', projectId: 'p', kind: 'question', project: 'Lunch: 2 things wait for you', work: '', question: '- Install the app?\n- The logo' }])
    expect(bundle(project, run(state({ waiting: [question] }), []).notes)).toHaveLength(1)
  })

  it('names the ticket that waits, not a different ticket in progress', () => {
    const s = state({ tickets: [ticket('F001', 'in-progress'), ticket('F009', 'todo', 'The logo')], waiting: [{ item: 'F009', on: 'Which logo?' }] })
    expect(note(s, 'p:wait:F009').work).toBe('The logo')
  })

  it('carries the plan of a plan review, and its title is the question', () => {
    const n = note(state({ review: { url: '', title: 'The checkout plan', plan: '.factory/plans/checkout.md' } }), 'p:plan')
    expect(n.plan).toBe('.factory/plans/checkout.md')
    expect(n.question).toBe('The checkout plan')
    expect(n.project).toBe('Lunch: a plan is ready for your review')
  })

  it('says what the agent asks when an agent waits in its terminal', () => {
    const n = note(state({ agent: 'blocked', panes: [pane('1', 'blocked', 'Allow\nthe   push?')] }), 'p:blocked')
    expect(n.question).toBe('Allow the push?')
  })

  it('the topic is empty when the wait names no ticket: a count of tickets says nothing', () => {
    expect(workLine(state({ tickets: [ticket('F001', 'in-progress'), ticket('F002', 'in-progress')] }), null)).toBe('')
  })

  it('cuts a long question to one line of 200 characters', () => {
    const s = state({ waiting: [{ item: 'Q1', on: 'word '.repeat(100) }] })
    const row = attentionOf([project], { p: s })[0]
    const q = noteOf(project, s, row).question
    expect(q.length).toBeLessThanOrEqual(200)
    expect(q.endsWith('…')).toBe(true)
  })
})

describe('the age of a wait', () => {
  const start = '2026-12-02T09:00:00.000Z'
  const after = (ms: number): number => Date.parse(start) + ms
  const MIN = 60_000

  it('counts minutes, then hours, then days', () => {
    expect(ageText(start, after(20_000))).toBe('waiting less than 1 min')
    expect(ageText(start, after(2 * MIN + 30_000))).toBe('waiting 2 min')
    expect(ageText(start, after(59 * MIN))).toBe('waiting 59 min')
    expect(ageText(start, after(3 * 60 * MIN))).toBe('waiting 3 h')
    expect(ageText(start, after(24 * 60 * MIN))).toBe('waiting 1 day')
    expect(ageText(start, after(3 * 24 * 60 * MIN))).toBe('waiting 3 days')
  })

  it('is empty with no start time or a bad one, and never negative', () => {
    expect(ageText(undefined, after(0))).toBe('')
    expect(ageText('soon', after(0))).toBe('')
    expect(ageText(start, after(-5 * MIN))).toBe('waiting less than 1 min')
  })

  it('each row of the attention list carries the start time of its wait', () => {
    const s = state({ review: { url: '', title: 'Plan', startedAt: start }, waiting: [question, { item: 'F001', on: 'Which logo?' }] })
    expect(attentionOf([project], { p: s }).map((a) => [a.id, a.since])).toEqual([
      ['p:plan', start],
      ['p:wait:Q3', question.since],
      ['p:wait:F001', undefined],
    ])
  })
})

describe('the core, with a host that shows notifications', () => {
  beforeEach(() => vi.resetModules())
  // A fresh copy of the module for each test: it keeps what it saw.
  const core = async (host: Host): Promise<typeof import('../src/core/notify')> => {
    ;(await import('../src/core/host')).setHost(host)
    return import('../src/core/notify')
  }

  it('shows a new wait once, and none for the project on the screen', async () => {
    const shown: WaitNote[] = []
    let viewing: string | null = null
    const { observe } = await core({ ...nodeHost(), notify: (n) => shown.push(n), viewing: () => viewing })
    await observe(project, state())
    await observe(project, state({ waiting: [question] }))
    await observe(project, state({ waiting: [question] }))
    expect(shown.map((n) => n.id)).toEqual(['p:wait:Q3'])
    viewing = 'p'
    await observe(project, state({ waiting: [question, { item: 'Q4', on: 'Push it?' }] }))
    expect(shown).toHaveLength(1)
  })

  it('keeps the panes of the last read when herdr does not answer', async () => {
    const shown: WaitNote[] = []
    const { observe } = await core({ ...nodeHost(), notify: (n) => shown.push(n) })
    const waits = state({ agent: 'blocked', panes: [pane('1', 'blocked')] })
    await observe(project, state())
    await observe(project, waits)
    await observe(project, state(), false)
    await observe(project, waits)
    expect(shown.map((n) => n.id)).toEqual(['p:blocked'])
  })

  it('does nothing on a host that shows no notification', async () => {
    const { observe } = await core(nodeHost())
    await expect(observe(project, state({ waiting: [question] }))).resolves.toBeUndefined()
  })
})
