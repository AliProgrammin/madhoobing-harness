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
  localStorage.clear()
  vi.stubGlobal('harness', {
    platform: 'desktop',
    questions: { write },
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

describe('a click on the banner of the question page', () => {
  it('opens the question page of that project', async () => {
    show(state({ questions: questions({ ready: true, readyAt: '2026-12-04T10:00:00.000Z' }) }))
    await act(async () => useStore.getState().openWait({ id: 'one:questions:ready:x', projectId: 'one', kind: 'question', plan: PAGE }))
    expect(write).toHaveBeenCalledWith('one')
    expect([useStore.getState().tab, useStore.getState().pendingPlan]).toEqual(['review', PAGE])
  })
})
