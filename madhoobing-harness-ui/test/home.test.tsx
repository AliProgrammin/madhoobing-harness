// @vitest-environment jsdom
// The home page: the real question at the top, one row for each project, and no file name of a slice.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '../src/renderer/src/components/Dashboard'
import { agentsNow, rank, summary, workNow } from '../src/renderer/src/home'
import { useChats } from '../src/renderer/src/workspace/chats'
import { useT3 } from '../src/renderer/src/workspace/t3'
import { useStore } from '../src/renderer/src/store'
import type { SliceAsk } from '../src/shared/ask'
import type { T3Snapshot, T3Thread } from '../src/shared/t3'
import type { Project, ProjectState } from '../src/shared/types'
import type { WorkItem } from '../src/shared/work'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project = (id: string, name: string): Project => ({ id, name, path: `/${id}`, addedAt: 0 })
const slice = (id: string, title: string, lane: WorkItem['lane'], waitingOn = ''): WorkItem => ({
  id, title, lane, path: `/x/${id}.md`, body: '', waitingOn, changedAt: '',
})
const state = (extra: Partial<ProjectState> = {}): ProjectState => ({
  id: 'one', old: false, work: [], questions: { asks: [], readyAt: null }, review: null, handy: { notes: [], hasCredentials: false },
  panes: [], agent: 'unknown', error: null, ...extra,
})
const thread = (id: string, status: string, extra: Partial<T3Thread> = {}): T3Thread => ({
  id, projectId: 'one', title: `Chat ${id}`, status, agent: 'Claude', updatedAt: '', wait: null, ...extra,
})
const SLUG = 'commit-this-change-and-run-the-aws-check'
const ask: SliceAsk = { item: SLUG, title: 'Run the AWS check', question: 'May I commit?', head: 'May I commit?', text: '', choices: [], fallback: 'I wait.', about: '', recommended: '', plan: '', topic: '' }
const asking = state({
  work: [
    slice(SLUG, 'Run the AWS check', 'building', 'May I commit?'), slice('b', 'Build the page', 'building'),
    slice('c', 'Write the guide', 'todo'), slice('d', 'Ship it', 'todo'), slice('e', 'Old idea', 'backlog'), slice('f', 'First page', 'done'),
  ],
  questions: { asks: [ask], readyAt: null },
})

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
const open = vi.fn(async () => {})
const answer = vi.fn(async () => ({ ok: true, data: true }))
const questions = vi.fn(async () => ({ ok: true, data: { url: 'http://127.0.0.1:4390', mode: 'questions' } }))
const tell = vi.fn(async () => ({ ok: true, data: 'thread' }))
const openUrl = vi.fn(async () => ({ ok: true, data: true }))
function show(projects: Project[], states: Record<string, ProjectState>, threads: T3Thread[] = []): void {
  useStore.setState({ projects, states, view: 'lanes', openId: null, openLane: null, asking: null, moving: null, open })
  useChats.setState({ chatView: 't3', views: {} })
  useT3.setState({ snap: { status: { state: 'ready', defaultChat: 't3' }, threads, current: {}, agents: [], folders: {} } as unknown as T3Snapshot, answered: {} })
  act(() => root.render(<Dashboard />))
}
const $ = (q: string): HTMLElement[] => [...container.querySelectorAll<HTMLElement>(q)]

beforeEach(() => {
  open.mockClear()
  vi.stubGlobal('harness', {
    platform: 'darwin',
    projects: { logo: async () => ({ ok: true, data: null }) },
    chat: { list: async () => ({ ok: true, data: [] }), memory: async () => ({ ok: false, error: '' }) },
    herdr: { answer },
    interrogator: { questions },
    t3: { tell },
    browser: { open: openUrl },
    preview: { current: async () => ({ ok: true, data: '' }) },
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

describe('the home page', () => {
  it('shows the real question, what happens with no answer, and opens the question page', async () => {
    show([project('one', 'Lunch')], { one: asking })
    expect($('.hneed b')[0].textContent).toBe('May I commit?')
    expect($('.hneed')[0].textContent).toContain('With no answer: I wait.')
    await act(async () => $('.hneed-text')[0].click())
    expect(questions).toHaveBeenCalledWith('one')
    expect(openUrl).toHaveBeenCalledWith('http://127.0.0.1:4390', 'one')
    expect(useStore.getState().asking).toBeNull()
    // One question alone has no plan yet: an agent makes it, and the question leaves the list.
    expect($('.hneed-act button').map((b) => b.textContent)).toEqual(['Get the plan'])
    await act(async () => $('.hneed-act button')[0].click())
    expect(tell).toHaveBeenCalledWith('one', expect.stringContaining('Make one plan of this project'))
    expect($('.hneed')).toEqual([])
  })

  it('has one item for each project, and the answer view when the page cannot open', async () => {
    const two = [ask, { ...ask, item: 'b', question: 'Is it red?', head: 'Is it red?' }]
    questions.mockResolvedValueOnce({ ok: false, error: 'Interrogator is not installed.' } as never)
    show([project('one', 'Lunch')], { one: { ...asking, questions: { asks: two, readyAt: null } } })
    expect($('.hneed').length).toBe(1)
    expect($('.hneed')[0].textContent).toContain('2 questions')
    expect($('.hneed')[0].textContent).toContain('Then: Is it red?')
    await act(async () => $('.hneed-act button')[0].click())
    expect(useStore.getState().asking).toEqual({ projectId: 'one' })
  })

  it('shows a project of the old harness with one way on: the move, and none of its work', () => {
    show([project('one', 'Lunch')], { one: state({ old: true }) })
    expect($('.lane-need')[0].textContent).toContain('Old harness - move it')
    act(() => $('.lane-need button')[0].click())
    expect(useStore.getState().moving).toBe('one')
    expect(open).not.toHaveBeenCalled()
    act(() => $('.lane-more')[0].click())
    expect($('.lane-none')[0].textContent).toBe('The work shows here after the move.')
    expect($('.lane-drawer button').map((b) => b.textContent).join()).not.toContain('Remove')
  })

  it('shows no Needs you part when nothing waits', () => {
    show([project('one', 'Lunch')], { one: state() })
    expect($('.hneeds')).toEqual([])
    expect($('.dash-sum')[0].textContent).toContain('Nothing waits for you')
  })

  it('lists three waits, and the rest on a click', () => {
    const ids = ['a', 'b', 'c', 'd', 'e']
    show(ids.map((id) => project(id, id)), Object.fromEntries(ids.map((id) => [id, { ...asking, id }])))
    expect($('.hneed').length).toBe(3)
    expect($('.hneeds-more')[0].textContent).toBe('Show 2 more')
    act(() => $('.hneeds-more')[0].click())
    expect($('.hneed').length).toBe(5)
  })

  it('a row says what the agent does, the slice of now and the counts, and a click opens the project', () => {
    show([project('one', 'Lunch')], { one: asking }, [thread('1', 'running')])
    expect($('.lane-agent')[0].textContent).toBe('Claude works on Chat 1')
    expect($('.lane-work')[0].textContent).toBe('In progressBuild the page')
    expect($('.lane-count')[0].textContent).toBe('2 to do1 later')
    expect($('.dash-sum')[0].textContent).toContain('1 agent works')
    act(() => $('.lane-name')[0].click())
    expect(open).toHaveBeenCalledWith('one')
  })

  it('the arrow shows the titles of the open slices, never their file names, and does not open the project', () => {
    show([project('one', 'Lunch')], { one: asking })
    act(() => $('.lane-more')[0].click())
    expect($('.lane-slices li').map((l) => l.textContent)).toEqual(['Waits for youRun the AWS check', 'In progressBuild the page', 'To doWrite the guide', 'To doShip it'])
    expect(open).not.toHaveBeenCalled()
    expect(container.textContent).not.toContain(SLUG)
  })

  it('one board has the five groups, with the full project name on each card', () => {
    show([project('one', 'alpha-lab'), project('two', 'alpha-infra')], { one: asking, two: { ...asking, id: 'two' } })
    act(() => $('.seg button').find((b) => b.textContent === 'One board')!.click())
    expect($('.col-title').map((c) => c.textContent)).toEqual(['Waits for you', 'In progress', 'To do', 'Later', 'Done'])
    expect($('.col')[0].textContent).toContain('alpha-lab')
    expect($('.col')[0].textContent).toContain('alpha-infra')
    expect(container.textContent).not.toContain(SLUG)
  })
})

describe('the order of the projects', () => {
  it('puts moving work first, then work to do, and keeps the order of the user in each group', () => {
    const work = (...items: WorkItem[]): ProjectState => state({ work: items })
    const states = { idle: work(slice('a', 'A', 'done')), todo: work(slice('b', 'B', 'todo')), later: work(slice('c', 'C', 'backlog')), asks: asking, doing: work(slice('d', 'D', 'building')) }
    show(Object.keys(states).map((id) => project(id, id)), states)
    expect($('.lane-name').map((n) => n.textContent)).toEqual(['asks', 'doing', 'todo', 'idle', 'later'])
    expect(rank(undefined, [])).toBe(2)
  })

  it('no project fills a column of the board', () => {
    show([project('one', 'big'), project('two', 'small')], { one: state({ work: ['a', 'b', 'c', 'd', 'e'].map((x) => slice(x, x, 'todo')) }), two: state({ id: 'two', work: [slice('z', 'z', 'todo')] }) })
    act(() => $('.seg button').find((b) => b.textContent === 'One board')!.click())
    const todo = $('.col')[2]
    expect(todo.querySelector('.count')?.textContent).toBe('6')
    expect(todo.querySelectorAll('.hcard').length).toBe(4)
    expect(todo.textContent).toContain('2 more in big')
  })
})

describe('what the agents of a project do', () => {
  it('puts a wait first, and keeps an old failure out', () => {
    const threads = [thread('1', 'completed'), thread('2', 'failed'), thread('3', 'running'), thread('4', 'waiting', { wait: { requestId: 'r' } as T3Thread['wait'] })]
    expect(agentsNow('one', state(), [], threads).map((a) => a.state)).toEqual(['waiting', 'working'])
    expect(agentsNow('one', state(), [], [thread('9', 'failed')]).map((a) => a.state)).toEqual(['failed'])
    expect(agentsNow('two', state(), [], threads)).toEqual([])
    // A new answer comes before an agent that still works.
    expect(agentsNow('one', state(), [], threads, ['1'])[1]).toEqual({ agent: 'Claude', chat: 't3:1', title: 'Chat 1', state: 'new' })
    expect(summary(0, 1, 0, 0, 2)[1]).toBe('2 new answers')
  })

  it('counts an agent in a terminal, and not one at its prompt', () => {
    const panes = [{ id: 'p', title: 'claude', state: 'working', agent: 'claude', message: null }, { id: 'q', title: 'zsh', state: 'idle', agent: null, message: null }] as ProjectState['panes']
    expect(agentsNow('one', state({ panes }), [], [])).toEqual([{ agent: 'Claude', pane: 'p', title: 'claude', state: 'working' }])
  })

  it('names the next slice, and says when there is none', () => {
    expect(workNow(state({ work: [slice('d', 'Ship it', 'todo'), slice('c', 'Write the guide', 'todo')] }))).toEqual({ word: 'Next', title: 'Write the guide' })
    expect(workNow(state({ work: [slice('f', 'First page', 'done')] })).word).toBe('All work is done')
    expect(workNow(state()).word).toBe('No slices yet')
    expect(summary(2, 0, 1, 3)).toEqual(['2 things wait for you', 'no agent works here now', '1 in progress', '3 slices to do'])
  })
})
