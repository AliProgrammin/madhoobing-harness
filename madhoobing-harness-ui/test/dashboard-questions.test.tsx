// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '../src/renderer/src/components/Dashboard'
import { useStore } from '../src/renderer/src/store'
import { attentionOf } from '../src/shared/attention'
import type { Project, ProjectState, Questions } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'one', name: 'Lunch', path: '/one', kind: 'develop', color: '#6B5CFF', addedAt: 0 }
const PAGE = '.factory/plans/questions.md'
const questions = (extra: Partial<Questions> = {}): Questions =>
  ({ open: 3, page: PAGE, ready: false, readyAt: null, topics: ['The logo', 'The price', 'The host'], ...extra })
const state = (extra: Partial<ProjectState> = {}): ProjectState => ({
  id: 'one', tickets: [], milestones: [], board: { todo: 0, prog: 0, review: 0, done: 0 }, next: null, panes: [],
  agent: 'idle', handy: { notes: [], source: '.factory/verify.md', hasCredentials: false }, error: null, ...extra,
})

const write = vi.fn(async () => ({ ok: true, data: PAGE }))
const browserOpen = vi.fn(async () => ({ ok: true, data: true }))
const unpark = vi.fn(async (_id: string, _item: string) => ({ ok: true, data: { status: 'ok' } }))
let current = state()
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

function show(s: ProjectState): void {
  current = s
  useStore.setState({
    projects: [project], states: { one: s }, attention: attentionOf([project], { one: s }),
    view: 'lanes', filter: null, behind: {}, openId: null, tab: 'board', pendingPlan: null, openLane: null, asked: null,
  })
  act(() => root.render(<Dashboard />))
}
const chip = (text: string): HTMLElement | undefined =>
  [...container.querySelectorAll<HTMLElement>('.lane-need .need-pill')].find((e) => e.textContent?.includes(text))

beforeEach(() => {
  write.mockClear()
  browserOpen.mockClear()
  unpark.mockClear()
  localStorage.clear()
  vi.stubGlobal('harness', {
    platform: 'desktop',
    questions: { write },
    ticket: { unpark },
    // The review tool does not start in this test: the Review tab is the fallback.
    plannotator: { questions: vi.fn(async () => ({ ok: false, error: 'no review tool' })) },
    project: { state: async () => ({ ok: true, data: current }) },
    browser: { open: browserOpen },
    preview: { hide: async () => ({ ok: true, data: true }) },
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

describe('the dashboard', () => {
  it('has no Needs you list', () => {
    show(state({ questions: questions(), waiting: [{ item: 'Q1', on: 'Which logo?' }] }))
    expect(container.textContent).not.toMatch(/Needs you/i)
    expect(container.querySelector('.box-attn, .attn-card')).toBeNull()
    // The line of the question is not on the dashboard: only the count.
    expect(container.textContent).not.toContain('Which logo?')
  })

  it('shows the count of open questions on the card, quiet while the agent works', () => {
    show(state({ questions: questions() }))
    const q = chip('3 questions')!
    expect(q).toBeTruthy()
    expect(q.hasAttribute('data-ready')).toBe(false)
    expect(q.title).toContain('- The logo')
  })

  it('marks the count when the agent has no more work that it can do with no answer', () => {
    show(state({ questions: questions({ ready: true, readyAt: '2026-12-04T10:00:00.000Z' }) }))
    expect(chip('3 questions')!.getAttribute('data-ready')).toBe('true')
    const waiting = [...container.querySelectorAll('.stat')].find((e) => e.textContent?.includes('Waiting on you'))
    expect(waiting?.querySelector('.stat-v')?.textContent).toBe('1project')
  })

  it('shows no count with no open question', () => {
    show(state({ questions: questions({ open: 0, topics: [] }) }))
    expect(chip('question')).toBeUndefined()
  })

  it('a click writes the question page fresh, then opens it on the Review tab, and does not open the card', async () => {
    show(state({ questions: questions({ ready: true, readyAt: '2026-12-04T10:00:00.000Z' }) }))
    await act(async () => chip('3 questions')!.click())
    expect(write).toHaveBeenCalledWith('one')
    const s = useStore.getState()
    expect([s.openId, s.tab, s.pendingPlan, s.openLane]).toEqual(['one', 'review', PAGE, null])
  })

  it('a CLI from before the question page shows its waits as old questions, and a click opens the board', async () => {
    show(state({ waiting: [{ item: 'Q1', on: 'Which logo?' }, { item: 'F002', on: 'Which host?' }] }))
    expect(chip('2 old questions')).toBeTruthy()
    await act(async () => chip('2 old questions')!.click())
    expect(write).not.toHaveBeenCalled()
    expect([useStore.getState().openId, useStore.getState().tab]).toEqual(['one', 'board'])
  })

  it('keeps a plan that is ready for review on the card, and a click opens it', async () => {
    show(state({ review: { url: '', title: 'The checkout plan', plan: '.factory/plans/checkout.md' } }))
    await act(async () => chip('A plan is ready for review')!.click())
    const s = useStore.getState()
    expect([s.openId, s.tab, s.pendingPlan]).toEqual(['one', 'review', '.factory/plans/checkout.md'])
  })

  it('keeps an agent that waits in its terminal visible on the card', () => {
    show(state({ agent: 'blocked', panes: [{ id: '1', title: 'claude', state: 'blocked', agent: 'claude', message: 'Allow the push?' }] }))
    expect(chip('1 awaiting you')).toBeTruthy()
    expect(container.querySelector('.lane-state')?.textContent).toBe('Blocked')
  })

  it('keeps a feature that is ready to try as a chip: a click opens it and marks it as seen', async () => {
    show(state({ ready: [{ feature: 'Checkout', getTo: 'open the shop', url: 'http://localhost:5173/', at: '2026-12-04' }] }))
    await act(async () => chip('1 ready to try')!.click())
    expect(browserOpen).toHaveBeenCalledWith('http://localhost:5173/', 'one')
    show(current)
    expect(chip('ready to try')).toBeUndefined()
  })
})

describe('one chip for the question page and its plan', () => {
  const plan = { title: 'The checkout plan', file: '.factory/plans/checkout.md', questions: 2 }
  const review = { url: 'http://127.0.0.1:4391', title: 'The checkout plan', plan: plan.file }

  it('counts the cards and the plan questions in one chip, says that a plan waits, and drops the separate plan chip', async () => {
    show(state({ review, questions: questions({ plan }) }))
    const q = chip('A plan and 5 questions')!
    expect(q).toBeTruthy()
    expect(q.title).toContain('A plan waits for review: The checkout plan')
    expect(chip('A plan is ready for review')).toBeUndefined()
    expect(container.querySelectorAll('.lane-need .need-q').length).toBe(1)
    // The banner of the plan stays.
    expect(useStore.getState().attention.some((a) => a.kind === 'plan')).toBe(true)
    await act(async () => q.click())
    expect(write).toHaveBeenCalledWith('one')
    expect(useStore.getState().pendingPlan).toBe(PAGE)
  })

  it('a plan with no card from the build still gets the chip', () => {
    show(state({ review, questions: questions({ open: 0, topics: [], plan }) }))
    expect(chip('A plan and 2 questions')).toBeTruthy()
    show(state({ review, questions: questions({ open: 0, topics: [], plan: { ...plan, questions: 0 } }) }))
    expect(chip('A plan to review')).toBeTruthy()
  })

  it('keeps the separate plan chip for a CLI with no plan field', () => {
    show(state({ review, questions: questions() }))
    expect(chip('A plan is ready for review')).toBeTruthy()
    expect(chip('3 questions')).toBeTruthy()
  })
})

describe('the parked tickets of a project', () => {
  const parked = [
    { item: 'F003', title: 'Pilot network', since: '2026-12-04T10:00:00.000Z', question: 'May I remove the port rule on pilot?', blocker: 'IT' },
    { item: 'Q2', title: 'The look', since: '2026-12-03T09:00:00.000Z', question: 'Which colour for the main button?', blocker: null },
  ]

  it('shows no chip with nothing parked', () => {
    show(state({ parked: [] }))
    expect(chip('parked')).toBeUndefined()
  })

  it('shows the count, and a click lists each one with its question, its blocker and its date, and does not open the card', async () => {
    show(state({ parked }))
    await act(async () => chip('2 parked')!.click())
    expect(useStore.getState().openLane).toBeNull()
    const dialog = container.querySelector('[role="dialog"]')!
    expect(dialog.getAttribute('aria-label')).toBe('Parked in Lunch')
    const rows = [...dialog.querySelectorAll('li')].map((li) => li.textContent)
    expect(rows[0]).toContain('Pilot network')
    expect(rows[0]).toContain('Question: May I remove the port rule on pilot?')
    expect(rows[0]).toContain('Blocker: IT')
    expect(rows[0]).toContain('Parked on 2026-12-04')
    expect(rows[1]).toContain('The look')
    expect(rows[1]).not.toContain('Blocker')
    // A click in the dialog does not open the card under it.
    await act(async () => (dialog as HTMLElement).click())
    expect(useStore.getState().openLane).toBeNull()
  })

  it('Open again runs the CLI of the project, then the status loads again', async () => {
    show(state({ parked }))
    await act(async () => chip('2 parked')!.click())
    current = state({ parked: parked.slice(1) })
    const button = [...container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) => b.textContent === 'Open again')!
    await act(async () => button.click())
    expect(unpark).toHaveBeenCalledWith('one', 'F003')
    expect(useStore.getState().states.one.parked?.map((p) => p.item)).toEqual(['Q2'])
    expect(chip('1 parked')).toBeTruthy()
    expect([...container.querySelectorAll('[role="dialog"] li')].length).toBe(1)
  })
})

describe('a click on the banner of the question page', () => {
  it('opens the question page of that project', async () => {
    show(state({ questions: questions({ ready: true, readyAt: '2026-12-04T10:00:00.000Z' }) }))
    await act(async () => useStore.getState().openWait({ id: 'one:questions:ready:x', projectId: 'one', kind: 'question', plan: PAGE }))
    expect(write).toHaveBeenCalledWith('one')
    expect([useStore.getState().tab, useStore.getState().pendingPlan]).toEqual(['review', PAGE])
  })
})
