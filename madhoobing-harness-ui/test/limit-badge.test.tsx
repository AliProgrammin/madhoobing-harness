// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BoardPanel } from '../src/renderer/src/components/BoardPanel'
import { Backups } from '../src/renderer/src/components/Backups'
import { useStore } from '../src/renderer/src/store'
import type { Project, ProjectState, Ticket } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'one', name: 'One', path: '/one', kind: 'develop', color: '#6B5CFF', addedAt: 0 }
const ticket = (id: string, status: Ticket['status'], limited: boolean): Ticket =>
  ({ id, title: id, milestone: null, status, path: '', body: '', blockedBy: [], limited })
const state = (limitWait: ProjectState['limitWait']): ProjectState => ({
  id: 'one', tickets: [ticket('F001', 'in-progress', true), ticket('F002', 'in-progress', false)], milestones: [],
  board: { todo: 0, prog: 2, review: 0, done: 0 }, next: null, panes: [], agent: 'idle',
  handy: { notes: [], hasCredentials: false }, error: null, limitWait,
})
const container = document.createElement('div')
document.body.append(container)
let root: ReturnType<typeof createRoot>
afterEach(() => { act(() => root.unmount()) })

const card = (id: string): Element => [...container.querySelectorAll('.card')].find((c) => c.querySelector('.card-id')?.textContent === id)!

describe('the limit badge', () => {
  it('shows on a ticket a limit freed, and the reset time while every agent waits', () => {
    useStore.setState({ states: { one: state(null) }, milestoneFilters: {} })
    root = createRoot(container)
    act(() => root.render(<BoardPanel project={project} />))
    expect(card('F001').querySelector('.chip-limit')?.textContent).toBe('limit')
    expect(card('F002').querySelector('.chip-limit')).toBeNull()
    expect(container.querySelector('.card-wait')).toBeNull()
    const until = '2026-10-20T17:30:00.000Z'
    act(() => useStore.setState({ states: { one: state({ until }) } }))
    const time = new Date(until).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
    expect(card('F001').querySelector('.card-wait')?.textContent).toBe(`waiting for limit reset, ${time}`)
    expect(card('F002').querySelector('.card-wait')).toBeNull()
  })
})

describe('the backup agents list', () => {
  it('adds, orders and removes entries, and saves each change for the project', async () => {
    const saved: unknown[] = []
    ;(window as any).harness = { backups: {
      get: vi.fn(async () => ({ ok: true, data: [{ agent: 'codex', account: '' }] })),
      set: vi.fn(async (_id: string, list: unknown) => { saved.push(list); return { ok: true, data: list } }),
    } }
    root = createRoot(container)
    await act(async () => root.render(<Backups projectId="one" onClose={() => {}} />))
    const rows = (): string[] => [...container.querySelectorAll('.backups li')].map((li) =>
      `${li.querySelector('select')!.value}:${li.querySelector('input')!.value}`)
    expect(rows()).toEqual(['codex:'])
    await act(async () => container.querySelector<HTMLButtonElement>('.btn-sm')!.click())
    expect(rows()).toEqual(['codex:', 'claude:'])
    await act(async () => container.querySelectorAll<HTMLButtonElement>('.backups .up')[1].click())
    expect(rows()).toEqual(['claude:', 'codex:'])
    await act(async () => container.querySelector<HTMLButtonElement>('.backups [aria-label="Remove"]')!.click())
    expect(rows()).toEqual(['codex:'])
    expect(saved.at(-1)).toEqual([{ agent: 'codex', account: '' }])
    expect((window as any).harness.backups.set).toHaveBeenCalledWith('one', expect.anything())
  })
})
