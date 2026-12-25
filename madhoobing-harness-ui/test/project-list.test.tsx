// @vitest-environment jsdom
// The list on the left: fold a project, see a new answer, rename and archive a chat, move a project.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ArchivedChats } from '../src/renderer/src/components/ArchivedChats'
import { ProjectMenu } from '../src/renderer/src/components/ProjectMenu'
import { useChats } from '../src/renderer/src/workspace/chats'
import { FoldAll, ProjectList } from '../src/renderer/src/workspace/ProjectList'
import { stepChat, useRail, watchNews } from '../src/renderer/src/workspace/rail'
import { useT3 } from '../src/renderer/src/workspace/t3'
import { useStore } from '../src/renderer/src/store'
import type { Need } from '../src/shared/needs'
import type { T3Snapshot, T3Thread } from '../src/shared/t3'
import type { Project } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project = (id: string): Project => ({ id, name: id, path: `/${id}`, addedAt: 0 })
const [cafe, shop] = [project('cafe'), project('shop')]
const thread = (id: string, projectId: string, status: string, day = 1): T3Thread => ({ id, projectId, title: `Chat ${id}`, status, agent: 'Claude', updatedAt: `2026-12-0${day}T10:00:00Z`, wait: null })
const snapOf = (threads: T3Thread[], current: Record<string, string> = {}): T3Snapshot => ({ status: { state: 'ready', defaultChat: 't3' }, threads, current, agents: [], folders: {} }) as unknown as T3Snapshot

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let off = (): void => {}
const ok = (data: unknown) => vi.fn(async () => ({ ok: true, data }))
const calls = { order: ok(null), rename: ok(true), archive: ok(true), archived: ok([{ id: 'old', title: 'Last month', agent: 'Codex', updatedAt: '2026-11-01T10:00:00Z' }]) }
const $ = (q: string): HTMLElement[] => [...container.querySelectorAll<HTMLElement>(q)]
const rows = (): string[] => $('.mw-session[data-thread]').map((e) => e.dataset.thread!)
const row = (id: string): HTMLElement => $(`.mw-session[data-thread="${id}"]`)[0]
const click = (el: HTMLElement): Promise<void> => act(async () => el.click())
const named = (label: string): HTMLElement => $('button').find((b) => (b.getAttribute('aria-label') ?? b.textContent) === label)!
const menu = async (el: HTMLElement): Promise<void> => act(async () => void el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })))
const key = (el: HTMLElement, k: string): Promise<void> => act(async () => void el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })))
const show = (): void => act(() => root.render(<><FoldAll /><ProjectList project={cafe} needs={[]} t3on /><ProjectMenu /><ArchivedChats /></>))

beforeEach(() => {
  localStorage.clear()
  Object.values(calls).forEach((c) => c.mockClear())
  vi.stubGlobal('harness', {
    platform: 'darwin',
    projects: { logo: ok(null), order: calls.order },
    project: { state: async () => ({ ok: false, error: '' }) },
    t3: { rename: calls.rename, archive: calls.archive, archived: calls.archived, setCurrent: ok(true), start: ok(null) },
  })
  useStore.setState({ projects: [cafe, shop], states: {}, openId: 'cafe', projectMenu: null, archivedOf: null, toast: null, toastAction: null })
  useChats.setState({ chatView: 't3', views: {}, parts: { order: ['rail', 'chat', 'stage'], folded: [], chatTab: 'chat' } })
  useRail.setState({ folded: [], width: null, working: [], news: [], renaming: null })
  useT3.setState({ answered: {}, error: null, snap: snapOf([thread('c1', 'cafe', 'completed'), thread('s1', 'shop', 'running'), thread('s2', 'shop', 'completed')]) })
  off = watchNews()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  off()
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('the list of projects', () => {
  it('folds a project to a count and a dot, and keeps the choice', async () => {
    show()
    expect(rows()).toEqual(['c1', 's1', 's2'])
    await click(named('Fold the chats of shop'))
    expect(rows()).toEqual(['c1'])
    expect($('.mw-sum')[0].textContent).toBe('2')
    expect($('.mw-sum .mw-session-dot')[0].dataset.status).toBe('working')
    expect(JSON.parse(localStorage.getItem('harness:rail')!).folded).toEqual(['shop'])
    // A click on the name of the open project folds it too, and the arrow keys do the same.
    await click($('.mw-project')[0])
    expect(rows()).toEqual([])
    await key($('.mw-project')[0], 'ArrowRight')
    expect(rows()).toEqual(['c1'])
    await click(named('Fold all projects'))
    expect(rows()).toEqual([])
    await click(named('Show the chats of all projects'))
    expect(rows()).toEqual(['c1', 's1', 's2'])
  })

  it('opens a folded project with its chats', async () => {
    useRail.setState({ folded: ['shop'] })
    show()
    await click($('.mw-project')[1])
    expect(useStore.getState().openId).toBe('shop')
    expect(useRail.getState().folded).toEqual([])
  })

  it('says "New answer" for a chat that ended while it was not on the screen, until it opens', async () => {
    show()
    expect(row('s1').textContent).toContain('Working')
    act(() => useT3.getState().apply(snapOf([thread('c1', 'cafe', 'completed'), thread('s1', 'shop', 'completed'), thread('s2', 'shop', 'completed')])))
    expect(row('s1').textContent).toContain('New answer')
    expect(row('s2').querySelector('.mw-session-dot')).toBeNull()
    await click(row('s1'))
    expect(row('s1').textContent).not.toContain('New answer')
  })

  it('shows the five last chats, and the rest with one click', async () => {
    useT3.setState({ snap: snapOf([1, 2, 3, 4, 5, 6, 7].map((n) => thread(`c${n}`, 'cafe', 'completed', n)), { cafe: 'c1' }) })
    show()
    // The chat on the screen always shows.
    expect(rows()).toEqual(['c1', 'c3', 'c4', 'c5', 'c6', 'c7'])
    await click(named('Show 1 more'))
    expect(rows()).toHaveLength(7)
  })

  it('renames a chat in its row, and Escape keeps the old name', async () => {
    show()
    await key(row('c1'), 'F2')
    const box = (): HTMLInputElement => $('.mw-rename')[0] as HTMLInputElement
    const type = (text: string): void => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box(), text)
      box().dispatchEvent(new Event('input', { bubbles: true }))
    })
    type('Menu')
    await key(box(), 'Escape')
    expect(calls.rename).not.toHaveBeenCalled()
    await menu(row('c1'))
    await click(named('Rename'))
    type('Menu of the week')
    await key(box(), 'Enter')
    expect(calls.rename.mock.calls).toEqual([['c1', 'Menu of the week']])
  })

  it('archives a chat with an Undo, and not while its agent works', async () => {
    show()
    await menu(row('s1'))
    expect((named('Archive') as HTMLButtonElement).disabled).toBe(true)
    await key(named('Open'), 'Escape')
    await menu(row('s2'))
    await click(named('Archive'))
    expect(calls.archive.mock.calls).toEqual([['s2', true]])
    await act(async () => useStore.getState().toastAction!.run())
    expect(calls.archive.mock.calls[1]).toEqual(['s2', false])
    await menu($('.mw-project-row')[1])
    await click(named('Archived chats'))
    await act(async () => {})
    expect($('.parch li')[0].textContent).toContain('Last month')
    await click(named('Put it back'))
    expect(calls.archive.mock.calls[2]).toEqual(['old', false])
    expect($('.parch')).toHaveLength(0)
  })

  it('has the captain above all, and marks its chats and its plans', async () => {
    const t = (over: Partial<T3Thread>): T3Thread => ({ ...thread('s2', 'shop', 'completed'), captain: true, ...over })
    const put = (threads: T3Thread[]): void => act(() => useT3.setState({ snap: { ...snapOf(threads), captain: '/data/captain' } }))
    show()
    expect($('.mw-captain')).toEqual([])
    put([t({}), thread('k', 'captain', 'running')])
    expect($('.mw-captain')[0].compareDocumentPosition($('.mw-label')[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect($('.mw-captain')[0].textContent).toContain('Captain')
    expect($('.mw-captain small')[0].dataset.status).toBe('working')
    // The captain is no project of the list, and its own chat is no row.
    expect($('.mw-project')).toHaveLength(2)
    expect(rows()).toEqual(['s2'])
    expect(row('s2').querySelector('small')!.textContent).toMatch(/, from the captain$/)
    // A plan of the project shows at the last chat that the captain started there.
    const plan = { id: 'n', projectId: 'shop', project: 'shop', kind: 'plan', head: 'A shop', why: '', choices: [] } as unknown as Need
    act(() => root.render(<ProjectList project={cafe} needs={[plan]} t3on />))
    expect(row('s2').querySelector('small')!.textContent).toBe('Has a plan for you')
    await click($('.mw-captain')[0])
    expect(useStore.getState().openId).toBe('captain')
  })

  it('moves a project from its menu', async () => {
    show()
    await menu($('.mw-project-row')[1])
    expect(named('Move down')).toBeUndefined()
    await click(named('Move up'))
    expect($('.mw-project-name').map((e) => e.textContent)).toEqual(['shop', 'cafe'])
    expect(calls.order.mock.calls).toEqual([[['shop', 'cafe']]])
  })

  it('goes to the next chat of all projects', async () => {
    act(() => stepChat(1))
    expect(useStore.getState().openId).toBe('shop')
    expect(useT3.getState().snap!.current.shop).toBe('s1')
    act(() => stepChat(-1))
    expect(useStore.getState().openId).toBe('cafe')
  })
})
