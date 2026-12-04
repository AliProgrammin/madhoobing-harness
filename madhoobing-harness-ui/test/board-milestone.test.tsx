// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { BoardPanel } from '../src/renderer/src/components/BoardPanel'
import { useStore } from '../src/renderer/src/store'
import type { Project, ProjectState, Ticket } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'one', name: 'One', path: '/one', kind: 'develop', color: '#6B5CFF', addedAt: 0 }
const ticket = (id: string, milestone: string | null, status: Ticket['status']): Ticket =>
  ({ id, title: id, milestone, status, path: '', body: '', blockedBy: [] })
const state: ProjectState = {
  id: 'one', tickets: [ticket('F001', 'M2', 'todo'), ticket('F002', 'M2', 'done'), ticket('F003', 'M10', 'done'), ticket('F004', null, 'todo'), ticket('F005', 'M99', 'todo')],
  milestones: [{ id: 'M2', title: 'Studio', path: '', body: '## Goal\nShip previews.\n<script>alert(1)</script>' }, { id: 'M10', title: 'Empty', path: '', body: '' }],
  board: { todo: 3, prog: 0, review: 0, done: 2 }, next: null, panes: [], agent: 'idle', handy: { notes: [], source: '.factory/verify.md', hasCredentials: false },
}
const container = document.createElement('div')
document.body.append(container)
let root: ReturnType<typeof createRoot>
afterEach(() => { act(() => root.unmount()) })
const choose = (...values: string[]): void => {
  act(() => container.querySelector<HTMLButtonElement>('.milestone-options button')!.click())
  for (const value of values.filter(Boolean)) {
    act(() => container.querySelector<HTMLInputElement>(`input[value="${value}"]`)!.click())
  }
}
const selected = (): string[] => [...container.querySelectorAll<HTMLInputElement>('.milestone-options input:checked')].map((input) => input.value)

describe('milestone board', () => {
  it('filters all columns, preserves history, reads descriptions, and handles missing files', () => {
    useStore.setState({ states: { one: state }, milestoneFilters: {} })
    root = createRoot(container)
    act(() => root.render(<BoardPanel project={project} />))
    expect([...container.querySelectorAll('.milestone-options label')].map((e) => e.textContent)).toEqual(['No milestone', 'M2 - Studio', 'M10 - Empty', 'M99'])
    choose('M2')
    expect(container.querySelectorAll('.card')).toHaveLength(2)
    // The first column is Later.
    expect([...container.querySelectorAll('.col-count')].map((e) => e.textContent)).toEqual(['0', '1', '0', '0', '1'])
    expect(container.querySelector('.milestone-about h2')?.textContent).toBe('Goal')
    expect(container.querySelector('.milestone-about script')).toBeNull()
    choose('M2', 'M10')
    expect(container.querySelectorAll('.card')).toHaveLength(3)
    expect([...container.querySelectorAll('.col-count')].map((e) => e.textContent)).toEqual(['0', '1', '0', '0', '2'])
    expect(container.querySelectorAll('.milestone-about')).toHaveLength(2)
    choose('M2', '__none__')
    expect(container.querySelectorAll('.card')).toHaveLength(3)
    expect(container.querySelectorAll('.milestone-about')).toHaveLength(1)
    act(() => container.querySelector<HTMLInputElement>('input[value="M2"]')!.click())
    expect(container.querySelectorAll('.card')).toHaveLength(1)
    choose('M10')
    expect(container.textContent).toContain('This milestone has no description yet.')
    choose('M99')
    expect(container.textContent).toContain('No milestone file was found')
    choose('__none__')
    expect(container.querySelectorAll('.card')).toHaveLength(1)
    expect(container.querySelector('.card-id')?.textContent).toBe('F004')
    choose('')
    expect(container.querySelectorAll('.card')).toHaveLength(5)
    expect(useStore.getState().states.one.tickets).toBe(state.tickets)
  })

  it('keeps selections per project across remounts and resets a missing ID to All', () => {
    useStore.setState({ states: { one: state, two: { ...state, id: 'two', milestones: [], tickets: [ticket('F006', null, 'todo')] } }, milestoneFilters: {} })
    root = createRoot(container)
    act(() => root.render(<BoardPanel project={project} />))
    choose('M2', 'M10')
    act(() => root.render(<BoardPanel project={{ ...project, id: 'two' }} />))
    expect(selected()).toEqual([])
    act(() => root.render(<BoardPanel project={project} />))
    expect(selected()).toEqual(['M2', 'M10'])
    act(() => root.render(null))
    act(() => root.render(<BoardPanel project={project} />))
    expect(selected()).toEqual(['M2', 'M10'])
    act(() => useStore.setState({ milestoneFilters: { one: ['M404'] } }))
    expect(selected()).toEqual([])
    expect(container.querySelectorAll('.card')).toHaveLength(5)
  })
})
