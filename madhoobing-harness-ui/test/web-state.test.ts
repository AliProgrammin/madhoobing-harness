// @vitest-environment jsdom
// The page reads each project one time for each change, and what waits comes from the same read.
import { beforeEach, expect, it, vi } from 'vitest'
import { useStore } from '../src/renderer/src/store'
import { needsYou } from '../src/shared/needs'
import type { Project, ProjectState } from '../src/shared/types'

const project: Project = { id: 'one', name: 'One', path: '/one', addedAt: 0 }
const snapshot = (review = true): ProjectState => ({
  id: 'one', old: false, work: [], questions: { asks: [], readyAt: null }, review: review ? { url: 'http://127.0.0.1:4555', title: 'The plan' } : null,
  handy: { notes: [], hasCredentials: false }, panes: [], agent: 'unknown', error: null,
})
const waits = (): string[] => needsYou([project], useStore.getState().states, []).map((n) => n.kind)
beforeEach(() => {
  useStore.setState({ projects: [project], states: {} })
  window.harness = {
    projects: { list: vi.fn(async () => ({ ok: true, data: [project] })) },
    project: { state: vi.fn(async () => ({ ok: true, data: snapshot() })) },
    herdr: { status: vi.fn(async () => ({ ok: true, data: { running: true, installed: true } })), panes: vi.fn(async () => ({ ok: true, data: {} })) },
  } as never
})

it('joins refreshes that overlap, and reads again for a change during the read', async () => {
  let finish!: (value: unknown) => void
  vi.mocked(window.harness.project.state).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve as never }))
  const first = useStore.getState().refresh('one')
  const second = useStore.getState().refresh('one')
  expect(window.harness.project.state).toHaveBeenCalledTimes(1)
  vi.mocked(window.harness.project.state).mockResolvedValue({ ok: true, data: snapshot(false) })
  finish({ ok: true, data: snapshot() })
  await Promise.all([first, second])
  expect(window.harness.project.state).toHaveBeenCalledTimes(2)
  expect(waits()).toEqual([])
})

it('reads each project one time at the start, and a wait that ended leaves the list', async () => {
  await useStore.getState().load()
  expect(window.harness.project.state).toHaveBeenCalledTimes(1)
  expect(waits()).toEqual(['plan'])
  vi.mocked(window.harness.project.state).mockResolvedValue({ ok: true, data: snapshot(false) })
  await useStore.getState().refresh('one')
  expect(waits()).toEqual([])
})

it('asks herdr one time at a time, and shows an agent that stopped to ask', async () => {
  await useStore.getState().refresh('one')
  let finish!: (value: unknown) => void
  vi.mocked(window.harness.herdr.panes).mockImplementation(() => new Promise((resolve) => { finish = resolve as never }))
  const first = useStore.getState().pollPanes()
  await useStore.getState().pollPanes()
  expect(window.harness.herdr.panes).toHaveBeenCalledTimes(1)
  finish({ ok: true, data: { one: [{ id: 'p', state: 'blocked', title: 'Claude', agent: 'claude', message: 'Need input' }] } })
  await first
  expect(waits()).toContain('terminal')
})
