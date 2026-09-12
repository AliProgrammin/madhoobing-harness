// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { useStore } from '../src/renderer/src/store'
import type { ProjectState } from '../src/shared/types'

const project = { id: 'one', name: 'One', path: '/one', kind: 'develop', color: '', addedAt: 0 }
const snapshot = (status = 'in-review'): ProjectState => ({
  id: 'one', tickets: [{ id: 'B001', title: 'Review me', status, path: '', body: '', blockedBy: [], milestone: null }],
  milestones: [], board: { todo: 0, prog: 0, review: 1, done: 0 }, next: null,
  panes: [], agent: 'unknown', handy: { notes: [], hasCredentials: false },
} as ProjectState)
beforeEach(() => {
  useStore.setState({ projects: [project], states: {}, attention: [] })
  window.harness = {
    projects: { list: vi.fn(async () => ({ ok: true, data: [project] })), behind: vi.fn(async () => ({ ok: true, data: {} })) },
    project: { state: vi.fn(async () => ({ ok: true, data: snapshot() })), attention: vi.fn(async () => ({ ok: true, data: [] })) },
    herdr: { status: vi.fn(async () => ({ ok: true, data: { running: true, installed: true } })), panes: vi.fn(async () => ({ ok: true, data: {} })) },
    lavish: { sessions: vi.fn(async () => ({ ok: true, data: [] })) },
  } as any
})
afterEach(() => vi.restoreAllMocks())
it('coalesces overlapping refreshes and reads again for a change during the read', async () => {
  let finish!: (value: any) => void
  vi.mocked(window.harness.project.state).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  const first = useStore.getState().refresh('one')
  const second = useStore.getState().refresh('one')
  expect(window.harness.project.state).toHaveBeenCalledTimes(1)
  vi.mocked(window.harness.project.state).mockResolvedValue({ ok: true, data: snapshot('done') })
  finish({ ok: true, data: snapshot() })
  await Promise.all([first, second])
  expect(window.harness.project.state).toHaveBeenCalledTimes(2)
  expect(useStore.getState().attention).toHaveLength(0)
})
it('startup reads each project once and derives attention from the same snapshot', async () => {
  await useStore.getState().load()
  expect(window.harness.project.state).toHaveBeenCalledTimes(1)
  expect(window.harness.project.attention).not.toHaveBeenCalled()
  expect(useStore.getState().attention[0]?.ticket).toBe('B001')
})
it('external refresh clears resolved review attention', async () => {
  await useStore.getState().refresh('one')
  expect(useStore.getState().attention).toHaveLength(1)
  vi.mocked(window.harness.project.state).mockResolvedValue({ ok: true, data: snapshot('done') })
  await useStore.getState().refresh('one')
  expect(useStore.getState().attention).toHaveLength(0)
})
it('does not overlap pane or Lavish polls, and updates blocked attention', async () => {
  await useStore.getState().refresh('one')
  let finish!: (value: any) => void
  vi.mocked(window.harness.herdr.panes).mockImplementation(() => new Promise((resolve) => { finish = resolve }))
  const first = useStore.getState().pollPanes()
  await useStore.getState().pollPanes()
  expect(window.harness.herdr.panes).toHaveBeenCalledTimes(1)
  finish({ ok: true, data: { one: [{ state: 'blocked', title: 'Claude', message: 'Need input' }] } })
  await first
  expect(useStore.getState().attention.some((a) => a.kind === 'blocked')).toBe(true)
  vi.mocked(window.harness.lavish.sessions).mockImplementation(() => new Promise((resolve) => { finish = resolve }))
  const lavish = useStore.getState().pollLavish()
  await useStore.getState().pollLavish()
  expect(window.harness.lavish.sessions).toHaveBeenCalledTimes(1)
  finish({ ok: true, data: [] })
  await lavish
})
