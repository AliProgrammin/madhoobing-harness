// @vitest-environment jsdom
// The board beside the captain's chat: what a person reads on an order, and what its buttons do.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Board, BoardSum } from '../src/renderer/src/workspace/Board'
import { CaptainRow } from '../src/renderer/src/workspace/Captain'
import { useChats } from '../src/renderer/src/workspace/chats'
import { useRail } from '../src/renderer/src/workspace/rail'
import { useT3 } from '../src/renderer/src/workspace/t3'
import { useStore } from '../src/renderer/src/store'
import type { Need } from '../src/shared/needs'
import type { T3Snapshot, T3Thread } from '../src/shared/t3'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const ago = (min: number): string => new Date(Date.now() - min * 60_000).toISOString()
const order = (id: string, over: Partial<T3Thread>): T3Thread => ({ id, projectId: id, title: `Work ${id}`, status: 'running', agent: 'Claude', updatedAt: ago(0), wait: null, captain: true, ...over })
const ok = (data: unknown) => vi.fn(async () => ({ ok: true, data }))
const calls = { said: ok([{ text: 'I read the page.', at: ago(3) }, { text: 'I write the test.', at: ago(1) }]), stop: vi.fn(async () => ({ ok: true, data: null })), open: ok({ url: 'http://x/', id: 'r' }) }

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
const card = (id: string): HTMLElement => container.querySelector<HTMLElement>(`[data-order="${id}"]`)!
const text = (el: Element | null): string => [...el!.querySelectorAll('b, .mb-state, .mb-title, .mb-words, .mb-head > small')].map((e) => e.textContent).join(' | ')
const buttons = (el: Element): string[] => [...el.querySelectorAll('.mb-acts button')].map((b) => b.textContent!)
const click = (el: Element): Promise<void> => act(async () => (el as HTMLElement).click())
const put = async (threads: T3Thread[], needs: Need[] = []): Promise<void> => {
  await act(async () => useT3.setState({ snap: { status: { state: 'ready', defaultChat: 't3' }, threads, current: {}, agents: [], folders: {}, captain: '/data/captain' } as unknown as T3Snapshot }))
  await act(async () => root.render(<><CaptainRow open={false} needs={needs} /><BoardSum needs={needs} /><Board needs={needs} /></>))
}

beforeEach(() => {
  localStorage.clear()
  Object.values(calls).forEach((c) => c.mockClear())
  vi.stubGlobal('harness', { platform: 'darwin', projects: { logo: ok(null) }, t3: { said: calls.said, stop: calls.stop } })
  useStore.setState({ projects: ['cafe', 'mill', 'shop'].map((id) => ({ id, name: id, path: `/${id}`, addedAt: 0 })), openId: null, toast: null })
  useChats.setState({ chatView: 't3' })
  useRail.setState({ news: [] })
  useT3.setState({ answered: {}, error: null })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('says that nothing runs, and shows an order while an agent works on it', async () => {
  await put([])
  expect(container.querySelector('.mb-none')!.textContent).toMatch(/^Nothing runs/)
  expect(container.querySelector('.mw-captain small')).toBeNull()
  await put([order('cafe', {})])
  expect(text(card('cafe'))).toBe('cafe | Works | Work cafe | No words yet')
  await put([order('cafe', { said: { text: 'I read the page.', at: ago(2) }, stepAt: ago(0) })])
  expect(text(card('cafe'))).toBe('cafe | Works | Work cafe | I read the page. | 2 min ago')
  // No step for some minutes is said, because "Works" alone hides it.
  await put([order('cafe', { said: { text: 'I read the page.', at: ago(9) }, stepAt: ago(9) })])
  expect(text(card('cafe'))).toContain('Quiet for 9 min')
})

it('has what needs the user on top with its button, and says the same in the list', async () => {
  const plan = { id: 'n', projectId: 'mill', project: 'mill', kind: 'plan', head: 'New hours for the mill', why: '', choices: [] } as unknown as Need
  await put([order('cafe', {}), order('mill', { status: 'completed' }), order('shop', { status: 'completed', said: { text: 'The shop is open.', at: ago(4) } })], [plan])
  expect([...container.querySelectorAll('[data-order]')].map((e) => (e as HTMLElement).dataset.order)).toEqual(['mill', 'cafe', 'shop'])
  expect(card('mill').querySelector('.mb-words')!.textContent).toBe('New hours for the mill')
  expect(buttons(card('mill'))).toEqual(['Answer'])
  expect(buttons(card('cafe'))).toEqual([])
  expect(container.querySelector('h4')!.textContent).toBe('Ended today 1')
  expect(container.querySelector('.mb-sum')!.textContent).toBe('1 needs you, 1 at work')
  expect(container.querySelector('.mw-captain small')!.textContent).toBe('1 needs you, 1 at work')
})

it('opens an order: what the agent said, its chat, and Stop only while it works', async () => {
  await put([order('cafe', {}), order('shop', { status: 'completed' })])
  await click(card('cafe').querySelector('.mb-head')!)
  expect([...card('cafe').querySelectorAll('.mb-log span')].map((e) => e.textContent)).toEqual(['I read the page.', 'I write the test.'])
  expect(buttons(card('cafe'))).toEqual(['Open the chat', 'Stop'])
  await click(card('cafe').querySelector('.mb-acts button:last-child')!)
  expect(calls.stop.mock.calls).toEqual([['cafe']])
  // One order is open at a time.
  await click(card('shop').querySelector('.mb-head')!)
  expect(buttons(card('cafe'))).toEqual([])
  expect(buttons(card('shop'))).toEqual(['Open the chat'])
})
