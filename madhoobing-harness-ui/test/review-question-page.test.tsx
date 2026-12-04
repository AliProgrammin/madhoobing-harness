// @vitest-environment jsdom
// The Review tab never draws the question page: its entry opens the real page, written fresh
// by the CLI, as the chip does. A normal plan with question cards keeps its answer pickers, and
// shows no fence line as text.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReviewPanel } from '../src/renderer/src/components/ReviewPanel'
import { useStore } from '../src/renderer/src/store'
import type { PlanSummary, Project, ProjectState } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'one', name: 'Lunch', path: '/one', kind: 'develop', color: '#6B5CFF', addedAt: 0 }
const PAGE = '.factory/plans/questions.md'
const PLAN = '.factory/plans/checkout.md'
const summary = (relPath: string, title: string, mtime: number): PlanSummary => ({
  name: relPath.split('/').pop()!.replace(/\.md$/, ''), path: `/one/${relPath}`, relPath, title, mtime,
  waiting: false, decision: null, answered: null, reviewFile: relPath.replace(/\.md$/, '.review.json'),
})
const CARD = [':::question', 'Which logo do we use?', '', '- [ ] The old one - no work', '- [ ] A new one - a day of design', '', 'Recommended: The old one', ':::'].join('\n')
const content: Record<string, string> = {
  [PAGE]: `# Questions for you\n\n${CARD}\n`,
  [PLAN]: `# The checkout plan\n\n## The logo\n\nThe page needs a logo.\n\n${CARD}\n`,
}
const state: ProjectState = {
  id: 'one', tickets: [], milestones: [], board: { todo: 0, prog: 0, review: 0, done: 0 }, next: null, panes: [], agent: 'idle',
  handy: { notes: [], source: '.factory/verify.md', hasCredentials: false }, error: null,
  questions: { open: 1, page: PAGE, ready: false, readyAt: null, topics: ['Which logo do we use?'] },
}

const read = vi.fn(async (_id: string, rel: string) => ({
  ok: true, data: { relPath: rel, title: rel, content: content[rel], review: null, assetsBaseUrl: '', waiting: false },
}))
const questions = vi.fn(async () => ({ ok: true, data: { url: 'http://127.0.0.1:4390', mode: 'questions' } }))
const open = vi.fn(async () => ({ ok: true, data: true }))
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  read.mockClear()
  questions.mockClear()
  open.mockClear()
  vi.stubGlobal('harness', {
    platform: 'desktop',
    // The question page is the newest file: it was the first in the list before the fix.
    plans: { list: async () => ({ ok: true, data: [summary(PAGE, 'Questions for you', 2), summary(PLAN, 'The checkout plan', 1)] }), read },
    plannotator: { questions },
    questions: { write: async () => ({ ok: true, data: PAGE }) },
    browser: { open },
    on: () => () => {},
  })
  useStore.setState({ projects: [project], states: { one: state }, openId: 'one', tab: 'review', pendingPlan: null })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render(): Promise<void> {
  await act(async () => root.render(<ReviewPanel project={project} />))
  await act(async () => new Promise((r) => setTimeout(r, 20)))
}

describe('the question page in the Review tab', () => {
  it('is never drawn by the tab: its entry opens the real page in Interrogator', async () => {
    await render()
    expect(read.mock.calls.map((c) => c[1])).not.toContain(PAGE)
    const entry = [...container.querySelectorAll<HTMLButtonElement>('.rv-plan-item')].find((b) => b.textContent?.includes('Questions for you'))!
    await act(async () => entry.click())
    await act(async () => new Promise((r) => setTimeout(r, 20)))
    expect(questions).toHaveBeenCalledWith('one')
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:4390', 'one')
    expect(read.mock.calls.map((c) => c[1])).not.toContain(PAGE)
    expect(container.textContent).not.toContain(':::question')
  })

  it('shows a button to the real page when it is opened on that page', async () => {
    useStore.setState({ pendingPlan: PAGE })
    await render()
    expect(read).not.toHaveBeenCalled()
    expect(container.textContent).toContain('The question page')
    expect(container.textContent).not.toContain(':::')
    const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Open the question page'))!
    await act(async () => button.click())
    expect(questions).toHaveBeenCalledWith('one')
  })
})

describe('a normal plan with a question card', () => {
  it('keeps the answer picker and shows no fence line as text', async () => {
    await render()
    expect(read.mock.calls.map((c) => c[1])).toContain(PLAN)
    expect(container.textContent).toContain('Which logo do we use?')
    expect(container.textContent).not.toContain(':::')
    expect(container.textContent).toContain('The old one')
    expect(container.textContent).toContain('A new one')
  })
})
