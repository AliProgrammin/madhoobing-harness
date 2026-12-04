import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askOf, ageText, bundle, decide, noteOf, topicLines, workLine } from '../src/shared/notify'
import { attentionOf } from '../src/shared/attention'
import type { Host } from '../src/core/host'
import { nodeHost } from './host'
import type { Pane, Project, ProjectState, Questions, Ticket, WaitNote } from '../src/shared/types'

const project = { id: 'p', name: 'Lunch', path: '/tmp/lunch' } as Project
const ticket = (id: string, status: Ticket['status'], title = `Ticket ${id}`): Ticket =>
  ({ id, title, status, path: '', body: '', blockedBy: [], milestone: null })
const pane = (id: string, state: Pane['state'], message: string | null = null): Pane =>
  ({ id, title: `pane ${id}`, state, agent: 'claude', message })
const state = (extra: Partial<ProjectState> = {}): ProjectState =>
  ({ id: 'p', agent: 'idle', panes: [], tickets: [ticket('F001', 'in-progress', 'The order form')], gates: false, next: null, ...extra }) as unknown as ProjectState

const question = { item: 'Q3', on: 'Install the app? - default: I wait', since: '2026-12-02T09:00:00.000Z' }
const page = (extra: Partial<Questions> = {}): Questions => ({
  open: 3, page: '.factory/plans/questions.md', ready: false, readyAt: null,
  topics: ['The logo of the order form', 'The price of the lunch box', 'The host of the app'], ...extra,
})
const READY = '2026-12-04T10:00:00.000Z'
const blocked = state({ agent: 'blocked', panes: [pane('1', 'blocked', 'Allow the push?')] })
const run = (s: ProjectState, seen: string[] | null, over: { viewing?: string | null; finished?: boolean } = {}) =>
  decide({ project, state: s, seen: seen && new Set(seen), viewing: over.viewing ?? null, finished: over.finished ?? false })

describe('which waits get a notification', () => {
  it('shows nothing at the first look at a project, and remembers what waits', () => {
    const r = run(blocked, null)
    expect(r.notes).toEqual([])
    expect([...r.seen]).toEqual(['p:blocked'])
  })

  it('shows one notification for a plan review, an agent that waits, and a ticket in review', () => {
    const s = state({
      gates: true,
      agent: 'blocked',
      panes: [pane('1', 'blocked', 'Allow the push?')],
      tickets: [ticket('F001', 'in-progress'), ticket('F002', 'in-review')],
      review: { url: '', title: 'The checkout plan', plan: '.factory/plans/checkout.md' },
      waiting: [question, { item: 'F001', on: 'Which logo?' }],
      questions: page(),
    })
    expect(run(s, []).notes.map((n) => [n.kind, n.id])).toEqual([
      ['blocked', 'p:blocked'],
      ['plan', 'p:plan'],
      ['review', 'p:F002'],
    ])
  })

  it('never shows a second notification for the same wait', () => {
    const first = run(blocked, [])
    expect(first.notes).toHaveLength(1)
    expect(run(blocked, [...first.seen]).notes).toEqual([])
  })

  it('a wait that ended and starts again is a new wait', () => {
    const first = run(blocked, [])
    const gone = run(state(), [...first.seen])
    expect(gone.notes).toEqual([])
    expect([...gone.seen]).toEqual([])
    expect(run(blocked, [...gone.seen]).notes.map((n) => n.id)).toEqual(['p:blocked'])
  })

  it('shows nothing for the project that the user looks at, now or after the user leaves', () => {
    const there = run(blocked, [], { viewing: 'p' })
    expect(there.notes).toEqual([])
    expect(run(blocked, [...there.seen], { viewing: null }).notes).toEqual([])
  })

  it('shows the wait when the user looks at a different project or the window is not in front', () => {
    expect(run(blocked, [], { viewing: 'other' }).notes).toHaveLength(1)
    expect(run(blocked, [], { viewing: null }).notes).toHaveLength(1)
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

describe('the banner of a session that stopped by an error', () => {
  const stalled = (since = '2026-12-04T09:00:00.000Z', minutes = 14) =>
    state({ stalled: [{ session: 'abc', host: 'claude', since, minutes, tickets: ['F001'] }] })

  it('gives one banner when a session becomes stalled, and never the same one again', () => {
    const first = run(state(), [])
    const now = run(stalled(), [...first.seen])
    expect(now.notes).toEqual([{
      id: 'p:stalled:abc:2026-12-04T09:00:00.000Z', projectId: 'p', kind: 'stalled',
      project: 'Lunch: an agent stopped by an error', work: 'The order form',
      question: 'It stopped 14 min ago with work left. Press Continue on the project card.',
    }])
    // More minutes on the same stop is the same event.
    expect(run(stalled(undefined, 30), [...now.seen]).notes).toEqual([])
  })

  it('a session that came back and stopped again is a new banner', () => {
    const now = run(stalled(), [])
    const back = run(state(), [...now.seen])
    expect(back.notes).toEqual([])
    expect(run(stalled('2026-12-04T11:00:00.000Z'), [...back.seen]).notes.map((n) => n.id)).toEqual(['p:stalled:abc:2026-12-04T11:00:00.000Z'])
  })

  it('shows nothing at the first look, and nothing for the project on the screen', () => {
    expect(run(stalled(), null).notes).toEqual([])
    expect(run(stalled(), [], { viewing: 'p' }).notes).toEqual([])
  })
})

describe('the banner of the question page', () => {
  it('gives no banner for a single recorded question', () => {
    // A CLI from before the question page: each wait was one banner before.
    expect(run(state({ waiting: [question] }), []).notes).toEqual([])
    // A new question on the page while the agent continues with other work.
    expect(run(state({ waiting: [question], questions: page({ open: 1, topics: ['Install the app?'] }) }), []).notes).toEqual([])
  })

  it('gives one banner when the page goes from not ready to ready', () => {
    const working = run(state({ questions: page() }), [])
    expect(working.notes).toEqual([])
    const ready = run(state({ questions: page({ ready: true, readyAt: READY }) }), [...working.seen])
    expect(ready.notes).toEqual([{
      id: `p:questions:ready:${READY}`, projectId: 'p', kind: 'question', plan: '.factory/plans/questions.md',
      project: 'Lunch: 3 questions wait for you', work: '',
      question: '- The logo of the order form\n- The price of the lunch box\n- The host of the app',
    }])
  })

  it('the same ready state gives no second banner, also when a question is added to it', () => {
    const first = run(state({ questions: page({ ready: true, readyAt: READY }) }), [])
    expect(first.notes).toHaveLength(1)
    expect(run(state({ questions: page({ ready: true, readyAt: READY }) }), [...first.seen]).notes).toEqual([])
    expect(run(state({ questions: page({ open: 4, ready: true, readyAt: READY }) }), [...first.seen]).notes).toEqual([])
  })

  it('ready, then not ready, then ready again later, is a new banner', () => {
    const first = run(state({ questions: page({ ready: true, readyAt: READY }) }), [])
    const working = run(state({ questions: page() }), [...first.seen])
    expect(working.notes).toEqual([])
    const later = '2026-12-04T12:00:00.000Z'
    expect(run(state({ questions: page({ ready: true, readyAt: later }) }), [...working.seen]).notes.map((n) => n.id))
      .toEqual([`p:questions:ready:${later}`])
  })

  it('a new ready time that the app did not see go false is a new banner too', () => {
    const first = run(state({ questions: page({ ready: true, readyAt: READY }) }), [])
    expect(run(state({ questions: page({ ready: true, readyAt: '2026-12-05T08:00:00.000Z' }) }), [...first.seen]).notes).toHaveLength(1)
  })

  it('a ready page with no open question gives no banner', () => {
    expect(run(state({ questions: page({ open: 0, topics: [], ready: true, readyAt: READY }) }), []).notes).toEqual([])
  })

  it('gives no banner for the project that the user looks at', () => {
    expect(run(state({ questions: page({ ready: true, readyAt: READY }) }), [], { viewing: 'p' }).notes).toEqual([])
  })

  it('lists at most 4 topics, each cut to 60 characters, then the count of the rest', () => {
    const topics = ['A'.repeat(80), 'Two', 'Three', 'Four', 'Five', 'Six']
    expect(topicLines(topics)).toBe(`- ${'A'.repeat(59)}…\n- Two\n- Three\n- Four\nand 2 more`)
    expect(topicLines(['One'])).toBe('- One')
    const n = run(state({ questions: page({ open: 1, topics: ['One'], ready: true, readyAt: READY }) }), []).notes[0]
    expect(n.project).toBe('Lunch: 1 question waits for you')
  })

  it('stays its own banner next to other new waits, which still become one', () => {
    const s = state({ gates: true, agent: 'blocked', panes: [pane('1', 'blocked', 'Allow the push?')],
      tickets: [ticket('F002', 'in-review', 'The logo')], questions: page({ ready: true, readyAt: READY }) })
    const notes = bundle(project, run(s, []).notes)
    expect(notes.map((n) => [n.kind, n.project])).toEqual([
      ['blocked', 'Lunch: 2 things wait for you'],
      ['question', 'Lunch: 3 questions wait for you'],
    ])
    expect(notes[0].question).toBe('- Allow the push?\n- The logo')
  })
})

describe('the text of the notification', () => {
  const note = (s: ProjectState, id: string): WaitNote => run(s, []).notes.find((n) => n.id === id)!

  it('starts a long text at its question', () => {
    const long = `${'The sign-in needs two registrations from the IT team. '.repeat(3)}Can you ask them? Or give me a contact.`
    expect(askOf(long, 120)).toBe('Can you ask them? Or give me a contact.')
    expect(askOf('Which logo?', 120)).toBe('Which logo?')
  })

  it('makes one notification of 2 or more new waits of a project', () => {
    const s = state({ gates: true, agent: 'blocked', panes: [pane('1', 'blocked', 'Allow the push?')], tickets: [ticket('F009', 'in-review', 'The logo')] })
    const one = bundle(project, run(s, []).notes)
    expect(one).toEqual([{ id: 'p:blocked', projectId: 'p', kind: 'blocked', project: 'Lunch: 2 things wait for you', work: '', question: '- Allow the push?\n- The logo' }])
    expect(bundle(project, run(blocked, []).notes)).toHaveLength(1)
  })

  it('names the ticket in review, not a different ticket in progress', () => {
    const s = state({ gates: true, tickets: [ticket('F001', 'in-progress'), ticket('F009', 'in-review', 'The logo')] })
    expect(note(s, 'p:F009').work).toBe('The logo')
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
    expect(n.project).toBe('Lunch: an agent stopped and waits for you')
  })

  it('the topic is empty when the wait names no ticket: a count of tickets says nothing', () => {
    expect(workLine(state({ tickets: [ticket('F001', 'in-progress'), ticket('F002', 'in-progress')] }), null)).toBe('')
  })

  it('cuts a long question to one line of 200 characters', () => {
    const s = state({ agent: 'blocked', panes: [pane('1', 'blocked', 'word '.repeat(100))] })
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

  it('a plan review carries its start time, and the question row the time the page became ready', () => {
    const s = state({ review: { url: '', title: 'Plan', startedAt: start }, questions: page({ ready: true, readyAt: READY }) })
    expect(attentionOf([project], { p: s }).map((a) => [a.id, a.since])).toEqual([
      ['p:plan', start],
      ['p:questions', READY],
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

  it('shows the ready question page once, and none for the project on the screen', async () => {
    const shown: WaitNote[] = []
    let viewing: string | null = null
    const { observe } = await core({ ...nodeHost(), notify: (n) => shown.push(n), viewing: () => viewing })
    await observe(project, state({ questions: page() }))
    await observe(project, state({ questions: page({ open: 4 }) }))
    expect(shown).toEqual([])
    await observe(project, state({ questions: page({ ready: true, readyAt: READY }) }))
    await observe(project, state({ questions: page({ ready: true, readyAt: READY }) }))
    expect(shown.map((n) => n.project)).toEqual(['Lunch: 3 questions wait for you'])
    await observe(project, state({ questions: page() }))
    viewing = 'p'
    await observe(project, state({ questions: page({ ready: true, readyAt: '2026-12-04T12:00:00.000Z' }) }))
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
