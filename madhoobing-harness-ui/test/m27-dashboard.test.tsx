// @vitest-environment jsdom
// A project card starts with the 3 lines of `where`, names an expired login, shows a session
// that stopped by an error with a Continue button, and the answers that the agent did not get.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '../src/renderer/src/components/Dashboard'
import { useStore } from '../src/renderer/src/store'
import { attentionOf } from '../src/shared/attention'
import type { Project, ProjectState, Where } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'one', name: 'Lunch', path: '/one', kind: 'develop', color: '#6B5CFF', addedAt: 0 }
const where = (extra: Partial<Where> = {}): Where => ({
  finished: false, goal: 'Lunch orders', linesWork: 3, linesTotal: 5,
  open: [{ env: 'staging', url: 'https://staging.lunch.test/' }, { env: 'local', url: 'http://localhost:3000/' }],
  left: 'The payment step.', expired: [], ...extra,
})
const state = (extra: Partial<ProjectState> = {}): ProjectState => ({
  id: 'one', tickets: [], milestones: [], board: { todo: 0, prog: 0, review: 0, done: 0 }, next: null, panes: [],
  agent: 'idle', handy: { notes: [], source: '.factory/verify.md', hasCredentials: false }, error: null, ...extra,
})

const calls = { open: vi.fn(), cont: vi.fn(), tell: vi.fn() }
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

function show(s: ProjectState): void {
  useStore.setState({
    projects: [project], states: { one: s }, attention: attentionOf([project], { one: s }),
    view: 'lanes', filter: null, behind: {}, openId: null, tab: 'board', openLane: null,
  })
  act(() => root.render(<Dashboard />))
}

beforeEach(() => {
  Object.values(calls).forEach((c) => c.mockClear())
  vi.stubGlobal('harness', {
    platform: 'desktop',
    project: { state: async () => ({ ok: true, data: useStore.getState().states.one }) },
    browser: { open: async (...args: unknown[]) => (calls.open(...args), { ok: true, data: true }) },
    agent: {
      continue: async (...args: unknown[]) => (calls.cont(...args), { ok: true, data: undefined }),
      tell: async (...args: unknown[]) => (calls.tell(...args), { ok: true, data: undefined }),
    },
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

describe('the 3 lines on the project card', () => {
  it('say finished or not, where to open it, and what is left', async () => {
    show(state({ where: where() }))
    const lines = [...container.querySelectorAll('.lane-where > div')].map((d) => d.textContent)
    expect(lines).toEqual([
      'StateNot finished: Lunch orders - 3 of 5 lines work',
      'Open itstaging: https://staging.lunch.test/ and 1 more',
      'LeftThe payment step.',
    ])
    // The address opens in the app browser, and the card stays closed.
    await act(async () => container.querySelector<HTMLButtonElement>('.where-link')!.click())
    expect(calls.open).toHaveBeenCalledWith('https://staging.lunch.test/', 'one')
    expect(useStore.getState().openLane).toBeNull()
  })

  it('leave out the count when the numbers do not exist, and say when no address is written', () => {
    show(state({ where: where({ finished: true, goal: '', linesWork: null, linesTotal: null, open: [], left: '' }) }))
    const lines = [...container.querySelectorAll('.lane-where > div')].map((d) => d.textContent)
    expect(lines).toEqual(['StateFinished', 'Open itNo address is written in the project rules.', 'LeftNothing is left.'])
  })

  it('are not there with a CLI from before them', () => {
    show(state())
    expect(container.querySelector('.lane-where')).toBeNull()
  })

  it('name an expired login in a chip', () => {
    show(state({ where: where({ expired: ['AWS', 'GitHub'] }) }))
    const chips = [...container.querySelectorAll('.need-pill')].map((c) => c.textContent)
    expect(chips).toEqual(['Login expired: AWS', 'Login expired: GitHub'])
  })
})

describe('a session that stopped by an error', () => {
  it('shows a chip with its minutes, and Continue types into its terminal', async () => {
    show(state({ stalled: [{ session: 'abc', host: 'claude', since: '2026-12-04T09:00:00.000Z', minutes: 42, tickets: ['F003'] }] }))
    const chip = container.querySelector<HTMLElement>('.need-stop')!
    expect(chip.textContent).toBe('Stopped by an error - 42 minContinue')
    await act(async () => chip.querySelector<HTMLButtonElement>('.need-act')!.click())
    expect(calls.cont).toHaveBeenCalledWith('one', 'claude')
    // The button acts, and does not open the card under it.
    expect(useStore.getState().openLane).toBeNull()
  })

  it('shows no chip when nothing stopped', () => {
    show(state({ stalled: [] }))
    expect(container.querySelector('.need-stop')).toBeNull()
  })
})

describe('the answers that the agent did not get', () => {
  it('show a chip, and "Tell the agent" types the line', async () => {
    show(state({ answered: { at: '2026-12-04T10:00:00.000Z', kind: 'plan', title: 'The checkout plan' } }))
    const chip = [...container.querySelectorAll<HTMLElement>('.need-pill')].find((c) => c.textContent?.includes('Your answers are in'))!
    expect(chip.textContent).toBe('Your answers are in - the agent did not continueTell the agent')
    await act(async () => chip.querySelector<HTMLButtonElement>('.need-act')!.click())
    expect(calls.tell).toHaveBeenCalledWith('one')
  })
})
