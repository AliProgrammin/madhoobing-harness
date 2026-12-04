// @vitest-environment jsdom
// A ticket opens in its short form, with its proof inside it, and the board has a Later column
// before To do.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BoardPanel } from '../src/renderer/src/components/BoardPanel'
import { useStore } from '../src/renderer/src/store'
import type { LaterItem, Project, ProjectState, ShortTicket, Ticket } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'one', name: 'Lunch', path: '/one', kind: 'develop', color: '#6B5CFF', addedAt: 0 }
const BODY = [
  '## Goal', '', 'People order lunch.', '',
  '## For whom and why', '', 'For the office manager. Orders by mail get lost.', '',
  '## How to try it', '', 'Open [the order page](https://staging.lunch.test/order).', '1. Pick a meal', '2. Press Order', '',
  '## Done when', '', '- [x] A person orders lunch', '- [ ] The manager sees the order', '',
  '## Commits', '', '- abc123 F003: the order form', '',
  '## Hand-off', '', 'The mail step is not started.',
].join('\n')
const ticket = (id: string, status: Ticket['status'], body = BODY): Ticket =>
  ({ id, title: `Ticket ${id}`, status, milestone: null, path: `/one/.factory/tickets/${status}/${id}.md`, body, blockedBy: [] })
const state = (tickets: Ticket[], later: LaterItem[] = []): ProjectState => ({
  id: 'one', tickets, milestones: [], board: { todo: 0, prog: 0, review: 0, done: 0 }, next: null, panes: [], agent: 'idle',
  handy: { notes: [], source: '.factory/verify.md', hasCredentials: false }, error: null, later,
})
const SHORT: ShortTicket = {
  id: 'F003', title: 'Ticket F003', status: 'in-review',
  forWhom: 'For the office manager. Orders by mail get lost.',
  howToTry: 'Open [the order page](https://staging.lunch.test/order).\n1. Pick a meal',
  doneWhen: [{ text: 'A person orders lunch', checked: true }, { text: 'The manager sees the order', checked: false }],
  proof: {
    want: 'screenshot',
    files: [
      { path: '.factory/artifacts/F003-order.png', kind: 'image', exists: true, shows: 'the order form' },
      { path: '.factory/artifacts/F003-order.webm', kind: 'video', exists: true, shows: 'an order from start to end' },
      { path: '.factory/artifacts/F003-gone.png', kind: 'image', exists: false, shows: 'a lost file' },
    ],
  },
  waitingOn: '', parked: '',
}

let short: ShortTicket | null = SHORT
const calls = { proof: vi.fn(), now: vi.fn(), unpark: vi.fn(), open: vi.fn() }
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.values(calls).forEach((c) => c.mockClear())
  vi.stubGlobal('harness', {
    ticket: {
      evidence: async () => ({ ok: true, data: [] }),
      short: async () => ({ ok: true, data: short }),
      proof: async (...args: unknown[]) => (calls.proof(...args), { ok: true, data: {} }),
      now: async (...args: unknown[]) => (calls.now(...args), { ok: true, data: {} }),
      unpark: async (...args: unknown[]) => (calls.unpark(...args), { ok: true, data: {} }),
    },
    files: { read: async (_id: string, rel: string) => ({ ok: true, data: { url: `file:///one/${rel}`, kind: rel.endsWith('.webm') ? 'video' : 'image', ext: '', text: null, size: 1 } }) },
    browser: { open: async (...args: unknown[]) => (calls.open(...args), { ok: true, data: true }) },
    project: { state: async () => ({ ok: true, data: useStore.getState().states.one }) },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function openTicket(s: ProjectState): Promise<HTMLElement> {
  useStore.setState({ projects: [project], states: { one: s }, milestoneFilters: {}, openId: 'one' })
  act(() => root.render(<BoardPanel project={project} />))
  await act(async () => container.querySelector<HTMLElement>('.col:not(.col-later) .card')!.click())
  await act(async () => new Promise((r) => setTimeout(r, 10)))
  return container.querySelector<HTMLElement>('.sheet-modal')!
}
const parts = (sheet: HTMLElement): string[] => [...sheet.querySelectorAll('.tk-part > .eyebrow')].map((e) => e.textContent ?? '')

describe('the short form of a ticket', () => {
  it('shows for whom, how to try it, Done when and the proof, with the long parts under Details', async () => {
    short = SHORT
    const sheet = await openTicket(state([ticket('F003', 'in-review')]))
    expect(parts(sheet)).toEqual(['For whom and why', 'How to try it', 'Done when', 'Proof'])
    expect(sheet.querySelector('.tk-done li[data-checked]')?.textContent).toContain('A person orders lunch')
    // The image shows and the video plays inside the ticket.
    expect(sheet.querySelector<HTMLImageElement>('img.tk-media')?.src).toBe('file:///one/.factory/artifacts/F003-order.png')
    expect(sheet.querySelector<HTMLVideoElement>('video.tk-media')?.getAttribute('controls')).not.toBeNull()
    expect(sheet.textContent).toContain('The file is not on the disk: .factory/artifacts/F003-gone.png')
    // Commits and the hand-off fold away under one Details control.
    const details = sheet.querySelector('details.tk-details')!
    expect(details.querySelector('summary')?.textContent).toBe('Details')
    expect(details.hasAttribute('open')).toBe(false)
    expect(details.textContent).toContain('abc123 F003: the order form')
    expect(details.textContent).toContain('The mail step is not started.')
    expect([...sheet.querySelectorAll('.tk-part')].some((p) => p.textContent?.includes('abc123'))).toBe(false)
  })

  it('opens a link of How to try it in the app browser', async () => {
    short = SHORT
    const sheet = await openTicket(state([ticket('F003', 'in-review')]))
    await act(async () => sheet.querySelector<HTMLAnchorElement>('.tk-part a')!.click())
    expect(calls.open).toHaveBeenCalledWith('https://staging.lunch.test/order', 'one')
  })

  it('asks the CLI for a screenshot or a video of the ticket', async () => {
    short = SHORT
    const sheet = await openTicket(state([ticket('F003', 'in-review')]))
    const buttons = [...sheet.querySelectorAll<HTMLButtonElement>('.tk-ask button')]
    expect(buttons.map((b) => b.textContent)).toEqual(['Screenshot asked for', 'Ask for a video'])
    expect(buttons[0].disabled).toBe(true)
    await act(async () => buttons[1].click())
    expect(calls.proof).toHaveBeenCalledWith('one', 'F003', 'video')
  })

  it('reads the ticket file itself with a CLI from before the short form', async () => {
    short = null
    useStore.setState({ states: {} })
    vi.stubGlobal('harness', {
      ...window.harness,
      ticket: { ...window.harness.ticket, evidence: async () => ({ ok: true, data: [{ date: '2026-12-01', path: '.factory/artifacts/F003.png', note: 'the form', local: false }] }) },
    })
    const old = ['## Goal', '', 'People order lunch.', '', '## Done when', '- [ ] A person orders lunch', '', '## Commits', '- abc123 the form'].join('\n')
    const sheet = await openTicket(state([ticket('F003', 'todo', old)]))
    // No "For whom and why" in an old ticket: its goal shows in its place.
    expect(parts(sheet)).toEqual(['Goal', 'Done when', 'Proof'])
    expect(sheet.querySelector('.tk-done')?.textContent).toContain('A person orders lunch')
    // Evidence is proof too: the image shows inside the ticket.
    expect(sheet.querySelector<HTMLImageElement>('img.tk-media')?.src).toBe('file:///one/.factory/artifacts/F003.png')
    expect(sheet.querySelector('details.tk-details')?.textContent).toContain('abc123 the form')
  })

  it('says that no proof is there yet', async () => {
    short = { ...SHORT, proof: { want: '', files: [] } }
    const sheet = await openTicket(state([ticket('F003', 'todo')]))
    expect(sheet.querySelector('.tk-none')?.textContent).toBe('No proof is there yet.')
  })
})

describe('the Later column', () => {
  const later: LaterItem[] = [
    { item: 'F007', title: 'Dark mode', why: 'Not for this goal', since: '2026-12-01T10:00:00.000Z', kind: 'later', question: null, blocker: null },
    { item: 'F008', title: 'The logo', why: '', since: '2026-12-02T10:00:00.000Z', kind: 'parked', question: 'Which logo?', blocker: null },
  ]

  it('comes before To do, with the reason and the date of each ticket, and the ticket leaves To do', () => {
    useStore.setState({ states: { one: state([ticket('F001', 'todo'), ticket('F007', 'todo'), ticket('F008', 'todo')], later) }, milestoneFilters: {} })
    act(() => root.render(<BoardPanel project={project} />))
    expect([...container.querySelectorAll('.col-title')].map((e) => e.textContent)).toEqual(['Later', 'To do', 'In progress', 'In review', 'Done'])
    const cards = [...container.querySelectorAll('.col-later .card')]
    expect(cards.map((c) => c.querySelector('.card-title')?.textContent)).toEqual(['Dark mode', 'The logo'])
    expect(cards[0].textContent).toContain('Not for this goal')
    expect(cards[0].textContent).toContain('Moved to later on 2026-12-01')
    expect(cards[1].textContent).toContain('Question: Which logo?')
    expect(cards[1].textContent).toContain('Parked on 2026-12-02')
    const todo = container.querySelectorAll('.col')[1]
    expect([...todo.querySelectorAll('.card-id')].map((e) => e.textContent)).toEqual(['F001'])
  })

  it('"Do it now" runs ticket now, and a parked ticket keeps "Open again"', async () => {
    useStore.setState({ projects: [project], states: { one: state([ticket('F007', 'todo'), ticket('F008', 'todo')], later) }, milestoneFilters: {} })
    act(() => root.render(<BoardPanel project={project} />))
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('.col-later .card-foot button')]
    expect(buttons.map((b) => b.textContent)).toEqual(['Do it now', 'Open again'])
    await act(async () => buttons[0].click())
    expect(calls.now).toHaveBeenCalledWith('one', 'F007')
    await act(async () => buttons[1].click())
    expect(calls.unpark).toHaveBeenCalledWith('one', 'F008')
  })

  it('is there and empty with a CLI from before the Later list', () => {
    useStore.setState({ states: { one: { ...state([ticket('F001', 'todo')]), later: undefined } }, milestoneFilters: {} })
    act(() => root.render(<BoardPanel project={project} />))
    expect(container.querySelector('.col-later')?.textContent).toContain('Nothing here')
  })
})
