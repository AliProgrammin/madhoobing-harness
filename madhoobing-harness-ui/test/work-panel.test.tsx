// @vitest-environment jsdom
// The Work tab shows the slices as a list or a board, a row opens its file in Files, and Try it shows
// the steps beside the Browser.
import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WorkPanel } from '../src/renderer/src/workspace/WorkPanel'
import { useChats } from '../src/renderer/src/workspace/chats'
import { useStore } from '../src/renderer/src/store'
import type { Project, ProjectState } from '../src/shared/types'
import type { WorkItem } from '../src/shared/work'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'p', name: 'ledger', path: '/ledger', addedAt: 0 }
const item = (id: string, title: string, lane: WorkItem['lane'], waitingOn = ''): WorkItem => ({
  id, title, lane, path: `/ledger/.harness/slices/${id}.md`, body: '', waitingOn, changedAt: '',
})
const state = (work: WorkItem[], extra: Partial<ProjectState> = {}): ProjectState => ({
  id: 'p', old: false, work, questions: { asks: [], readyAt: null }, review: null, handy: { notes: [], hasCredentials: false }, panes: [], agent: 'idle', error: null, ...extra,
})

let root: Root | null = null
let container: HTMLElement
function render(node: React.ReactNode): HTMLElement {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root!.render(node))
  return container
}
const show = (s: ProjectState, onFiles = () => undefined): HTMLElement => {
  useStore.setState({ projects: [project], states: { p: s }, pendingFile: null, moving: null })
  useChats.setState({ workView: {}, trying: {}, layouts: {} })
  return render(<WorkPanel project={project} onFiles={onFiles} />)
}
const ids = (from: ParentNode): (string | null)[] => [...from.querySelectorAll('.mw-work-row')].map((r) => r.getAttribute('data-id'))
afterEach(() => {
  vi.unstubAllGlobals()
  act(() => root?.unmount())
  root = null
  container?.remove()
})

describe('the Work tab', () => {
  const work = [item('invoices', 'Show invoices', 'done'), item('pdf', 'Download a PDF', 'building'), item('mail', 'Email the PDF', 'todo'), item('bulk', 'Bulk export', 'backlog'), item('bank', 'Pick the bank', 'building', 'Which bank? - default: none')]

  it('lists the slices with their state, what waits first, and switches to the board', () => {
    const el = show(state(work))
    expect(el.querySelector('.mw-work-nav')?.textContent).toContain('1 of 5 done')
    const rows = [...el.querySelectorAll('.mw-work-row')].map((r) => `${r.getAttribute('data-id')}:${r.querySelector('.mw-work-state')?.textContent}`)
    expect(rows).toEqual(['bank:Waits for you', 'pdf:In progress', 'mail:To do', 'bulk:Later', 'invoices:Done'])
    act(() => el.querySelector<HTMLButtonElement>('button[aria-label="Board"]')!.click())
    const lanes = [...el.querySelectorAll('.mw-lane')].map((l) => `${l.getAttribute('aria-label')}:${ids(l).join(',')}`)
    expect(lanes).toEqual(['Waits for you:bank', 'Later:bulk', 'To do:mail', 'In progress:pdf', 'Done:invoices'])
    expect(useChats.getState().workView.p).toBe('board')
  })

  it('opens a slice in Files, and Try it shows the steps beside the Browser', () => {
    const el = show(state(work))
    act(() => el.querySelector<HTMLButtonElement>('[data-id="pdf"] .mw-work-open')!.click())
    expect(useStore.getState().pendingFile).toEqual({ path: '.harness/slices/pdf.md' })
    act(() => el.querySelector<HTMLButtonElement>('[data-id="pdf"] .mw-work-try')!.click())
    expect(useChats.getState().trying.p).toBe('pdf')
    expect(useChats.getState().layouts.p.tab).toBe('browser')
  })

  it('shows the question of a slice that waits, and Answer opens the page of all questions', async () => {
    const questions = vi.fn(async () => ({ ok: true, data: { url: 'http://127.0.0.1:4390', mode: 'questions' } }))
    const open = vi.fn(async () => ({ ok: true, data: true }))
    vi.stubGlobal('harness', { platform: 'darwin', interrogator: { questions }, preview: { current: async () => ({ ok: true, data: '' }) }, browser: { open } })
    const el = show(state(work))
    const row = el.querySelector('[data-id="bank"]')!
    expect(row.querySelector('.mw-work-title small')?.textContent).toBe('Which bank?')
    await act(async () => row.querySelector<HTMLButtonElement>('.mw-work-answer')!.click())
    expect(questions).toHaveBeenCalledWith('p')
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:4390', 'p')
  })

  it('filters by title and state, and shows a change of a slice at once', () => {
    const el = show(state(work))
    const input = el.querySelector<HTMLInputElement>('input[type="search"]')!
    const type = (value: string): void => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    type('PDF')
    expect(ids(el)).toEqual(['pdf', 'mail'])
    const select = el.querySelector('select')!
    act(() => {
      select.value = 'To do'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(ids(el)).toEqual(['mail'])
    act(() => useStore.setState({ states: { p: state(work.map((w) => (w.id === 'pdf' ? { ...w, lane: 'todo' as const } : w))) } }))
    expect(ids(el)).toEqual(['mail', 'pdf'])
    type('missing')
    expect(el.textContent).toContain('No slice matches.')
  })

  it('says what to do for a project with no work, and offers the move for the old harness', () => {
    const files = vi.fn()
    const el = show(state([]), files)
    expect(el.querySelector('h3')?.textContent).toBe('No work yet')
    act(() => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Open files'))!.click())
    expect(files).toHaveBeenCalled()
    act(() => useStore.setState({ states: { p: state([], { old: true }) } }))
    expect(el.querySelector('h3')?.textContent).toBe('This project has the old harness')
    act(() => el.querySelector<HTMLButtonElement>('.mw-primary')!.click())
    expect(useStore.getState().moving).toBe('p')
  })
})
