// @vitest-environment jsdom
// The work of Claude on the screen, with a real recorded turn: the compact work block opens to
// each tool line with its input, diff and result, an edit opens in Files and Changes, a
// permission card shows only the agent's own options, Skip takes the card away at once, a
// draft sent while Claude works waits for the end of the turn, and the Terminal panel shows
// the commands of Claude and opens the shell of the chat.
import React, { act } from 'react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Workspace } from '../src/renderer/src/workspace/Workspace'
import { useChats } from '../src/renderer/src/workspace/chats'
import { defaultLayout, setTerminal } from '../src/shared/layout'
import { session } from '../src/renderer/src/editor/model'
import { useStore } from '../src/renderer/src/store'
import { applyUpdate, cardFromElicitation, permissionCard, type ChatItem, type ChatView } from '../src/shared/chat'
import type { Project } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
vi.mock('../src/renderer/src/components/FilesPanel', () => ({ FilesPanel: () => <div className="t-files">files</div> }))
vi.mock('../src/renderer/src/components/BrowserPanel', () => ({ BrowserPanel: () => <div className="t-browser">browser</div> }))
vi.mock('../src/renderer/src/workspace/WorkPanel', () => ({ WorkPanel: () => <div className="t-work">work</div> }))
vi.mock('../src/renderer/src/editor/Changes', () => ({ ChangesTool: () => <div className="t-changes">changes</div>, ChangeCount: () => null }))
vi.mock('../src/renderer/src/components/TerminalView', () => ({ TerminalView: () => <div className="t-terminal">terminal</div>, themeColors: () => ({}) }))
// xterm draws on a canvas that jsdom does not have. The shell of a chat is checked live.
vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    cols = 80
    rows = 24
    loadAddon(): void {}
    open(): void {}
    write(): void {}
    focus(): void {}
    onData(): void {}
    dispose(): void {}
  },
}))
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { fit(): void {} } }))
vi.mock('@xterm/addon-web-links', () => ({ WebLinksAddon: class {} }))
globalThis.ResizeObserver ??= class { observe(): void {} disconnect(): void {} } as any

const work = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'fixtures/acp-work-turn.json'), 'utf8'))
const question = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'fixtures/acp-question-turn.json'), 'utf8'))
const ledger: Project = { id: 'ledger', name: 'Ledger', path: '/project', addedAt: 0 }
const items: ChatItem[] = work.edit.updates.reduce((acc: ChatItem[], u: unknown) => applyUpdate(acc, u), [] as ChatItem[])
const commandItems: ChatItem[] = work.command.updates.reduce((acc: ChatItem[], u: unknown) => applyUpdate(acc, u), [] as ChatItem[])
const chat: ChatView = { key: 'ledger:c1', projectId: 'ledger', chatId: 'c1', title: 'Claude chat 1', cwd: '/project', status: 'ready', error: null, items: [{ kind: 'user', text: 'Edit fruit.txt' }, ...items], ask: null }

const calls: string[] = []
const ok = <T,>(data: T) => ({ ok: true as const, data })
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  calls.length = 0
  ;(window as any).harness = {
    projects: { logo: async () => ({ ok: true, data: null }) },
    platform: 'darwin',
    on: () => () => undefined,
    preview: { hide: vi.fn(async () => ok(true)) },
    browser: { open: vi.fn(async () => ok(true)) },
    // F175: T3 Code is not installed here: the chat is the Harness chat.
    t3: { snapshot: async () => ({ ok: false, error: 'no T3 Code in this test' }), viewing: async () => ok(true) },
    project: { state: vi.fn(async () => ({ ok: false, error: 'no state in this test' })) },
    git: {
      changes: async () => ok({ repository: true, branch: 'main', head: 'abc', files: [{ path: 'fruit.txt', status: 'M', plus: 1, minus: 1, binary: false }], commits: [] }),
      textAt: async () => ok({ text: 'apples\npears\n', binary: false }),
    },
    files: {
      list: async () => ok({ paths: ['fruit.txt'], capped: false }),
      stamps: async () => ok({ 'fruit.txt': 1 }),
      read: async () => ok({ text: 'apples\nplums\n', kind: 'text', ext: 'txt', url: '', size: 13 }),
    },
    chat: {
      list: async () => ok([] as ChatView[]),
      memory: async () => ok({ drafts: {}, current: {}, layouts: {} }),
      setLayout: async () => ok(true),
      setDraft: async () => ok(true),
      setCurrent: async () => ok(true),
      viewing: async () => ok(true),
      create: async () => ok(chat),
      send: async (key: string, text: string) => (calls.push(`send:${text}`), ok({ ...useChats.getState().views[key], status: 'starting' })),
      // The main process answers late: the card must go before it does.
      answer: (_key: string, askId: string) => (calls.push(`answer:${askId}`), new Promise(() => undefined)),
      cancel: async () => (calls.push('cancel'), ok(true)),
    },
    chatTerminal: {
      open: async (key: string) => (calls.push(`shell:${key}`), ok({ backlog: '', cwd: '/project' })),
      write: async () => ok(true),
      resize: async () => ok(true),
    },
  }
  useStore.setState({ projects: [ledger], states: {}, openId: 'ledger', pendingFile: null })
  useChats.setState({ views: { [chat.key]: chat }, current: { ledger: chat.key }, drafts: {}, replies: {}, errors: {}, layouts: {}, focus: 'chat', follow: false, hints: {}, queued: {}, answered: {}, termTab: {} })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const show = async (): Promise<void> => {
  await act(async () => root.render(<Workspace project={ledger} />))
}
const $ = <T extends Element = HTMLElement>(sel: string): T | null => container.querySelector<T>(sel)
const button = (text: string, scope: ParentNode = container): HTMLButtonElement =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(text))!
const settle = (): Promise<void> => act(async () => new Promise((r) => setTimeout(r, 30)))

describe('the work of Claude in the chat', () => {
  it('shows a compact block that opens to each tool call with its input, diff and result', async () => {
    await show()
    const sum = $('[data-panel-frame="chat"] .mw-work-sum')!
    expect(sum.textContent).toBe('Edited 1 file · Ran 1 command · Read 1 file · 1 not allowed')
    expect($('.mw-call')).toBeNull()
    await act(async () => sum.click())
    const lines = [...container.querySelectorAll('.mw-call')]
    expect(lines.map((l) => [l.querySelector('.mw-call-title')?.textContent, l.querySelector('.mw-call-state')?.textContent])).toEqual([
      ['Read fruit.txt', 'Done'],
      ['Edit fruit.txt', 'Done'],
      ['for i in 1 2 3; do echo tick $i; sleep 1; done', 'Not allowed'],
    ])
    // The edit opens to its diff.
    const edit = lines[1]
    expect([...edit.querySelectorAll('.mw-line')].map((l) => l.className.replace('mw-line ', '') + ':' + l.querySelector('code')?.textContent)).toEqual(['ctx:apples', 'del:pears', 'add:plums'])
    // A read opens to its input and its result.
    await act(async () => (lines[0].querySelector('.mw-call-head') as HTMLButtonElement).click())
    expect(lines[0].querySelector('.mw-call-body')?.textContent).toContain('"file_path": "/project/fruit.txt"')
    expect(lines[0].querySelector('.mw-call-body')?.textContent).toContain('2\tpears')

    // Open in Files and Open in Changes.
    await act(async () => button('Open in Files', edit).click())
    expect(useStore.getState().pendingFile).toEqual({ path: 'fruit.txt', line: 1 })
    await act(async () => button('Open in Changes', edit).click())
    await settle()
    expect(session('ledger').listed).toBe('changes')
    expect(session('ledger').look).toMatchObject({ path: 'fruit.txt' })
    expect(useChats.getState().focus).toBe('changes')
    expect($('[data-panel-frame="changes"] .t-changes')).not.toBeNull()
  })

  it('shows a permission card with the agent’s own options only', async () => {
    const card = permissionCard(work.edit.permissions[1].params)
    useChats.setState({ views: { [chat.key]: { ...chat, status: 'working', ask: { id: 'p1', kind: 'permission', card } } } })
    await show()
    const box = $('[aria-label="Claude asks for permission"]')!
    expect([...box.querySelectorAll('.mw-row button')].map((b) => b.textContent)).toEqual(['Yes', 'No'])
    expect(box.querySelector('.mw-cmd')?.textContent).toBe('$ for i in 1 2 3; do echo tick $i; sleep 1; done')
    await act(async () => button('No', box).click())
    expect(calls).toContain('answer:p1')
    expect($('[aria-label="Claude asks for permission"]')).toBeNull()
  })

  it('shows the diff of an edit that asks for permission, with no guessed line numbers', async () => {
    const card = permissionCard(work.edit.permissions[0].params)
    useChats.setState({ views: { [chat.key]: { ...chat, status: 'working', ask: { id: 'p0', kind: 'permission', card } } } })
    await show()
    const box = $('[aria-label="Claude asks for permission"]')!
    expect([...box.querySelectorAll('.mw-line')].map((l) => [...l.querySelectorAll('span, code')].map((e) => e.textContent).join('|'))).toEqual(['|-|pears', '|+|plums'])
    expect([...box.querySelectorAll('.mw-row button')].map((b) => b.textContent).filter((t) => !t?.trim().startsWith('Open'))).toEqual(['Yes', 'Yes, allow all edits during this session', 'No'])
  })

  it('takes the question card away at once after Skip', async () => {
    useChats.setState({ views: { [chat.key]: { ...chat, status: 'working', ask: { id: 'q1', kind: 'question', card: cardFromElicitation(question.request) } } } })
    await show()
    expect($('.mw-question')).not.toBeNull()
    await act(async () => button('Skip').click())
    // The main process did not answer yet.
    expect(calls).toContain('answer:q1')
    expect($('.mw-question')).toBeNull()
    expect($('.mw-state')?.textContent).toBe('Claude · Working')
  })

  it('queues the draft while Claude works, and sends it when the turn ends', async () => {
    useChats.setState({ views: { [chat.key]: { ...chat, status: 'working' } }, drafts: { [chat.key]: 'Then add kiwis' } })
    await show()
    const prompt = $<HTMLTextAreaElement>('.mw-prompt')!
    expect(prompt.placeholder).toBe('Claude is working. Write the next message: Enter queues it.')
    expect($('.mw-state')?.textContent).toBe('Claude · Working')
    await act(async () => prompt.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(calls.filter((c) => c.startsWith('send'))).toEqual([])
    expect($('.mw-queued')?.textContent).toContain('Queued. This message sends when Claude finishes.')
    expect(prompt.value).toBe('Then add kiwis')
    // The turn ends: the draft goes.
    await act(async () => useChats.getState().apply({ ...chat, status: 'ready' }))
    await settle()
    expect(calls).toContain('send:Then add kiwis')
    expect(useChats.getState().drafts[chat.key]).toBe('')
    expect($('.mw-queued')).toBeNull()
  })

  it('keeps a queued draft when the chat cannot run, and Do not send keeps it too', async () => {
    useChats.setState({ views: { [chat.key]: { ...chat, status: 'working' } }, drafts: { [chat.key]: 'Kept' }, queued: { [chat.key]: true } })
    await show()
    await act(async () => button('Do not send').click())
    expect(useChats.getState().queued[chat.key]).toBeUndefined()
    useChats.setState({ queued: { [chat.key]: true } })
    await act(async () => useChats.getState().apply({ ...chat, status: 'failed', error: 'The adapter stopped.' }))
    expect(calls.filter((c) => c.startsWith('send'))).toEqual([])
    expect(useChats.getState().drafts[chat.key]).toBe('Kept')
  })

  it('Stop asks the main process to cancel the turn', async () => {
    useChats.setState({ views: { [chat.key]: { ...chat, status: 'working' } } })
    await show()
    await act(async () => button('Stop').click())
    expect(calls).toContain('cancel')
  })
})

describe('the Terminal panel', () => {
  it('says that a command waits for you while its permission card shows', async () => {
    const at = work.edit.permissions[1].at
    const before: ChatItem[] = work.edit.updates.slice(0, at).reduce((acc: ChatItem[], u: unknown) => applyUpdate(acc, u), [] as ChatItem[])
    const card = permissionCard(work.edit.permissions[1].params)
    // F172: the Terminal panel starts closed; the user opened it.
    useChats.setState({ views: { [chat.key]: { ...chat, status: 'working', items: before, ask: { id: 'p1', kind: 'permission', card } } }, layouts: { [chat.key]: setTerminal(defaultLayout(), true) } })
    await show()
    const cmd = $('[data-panel-frame="terminal"] .mw-agentcmd')!
    expect(cmd.querySelector('div')?.textContent).toBe('$ for i in 1 2 3; do echo tick $i; sleep 1; done')
    expect(cmd.querySelector('small')?.textContent).toBe('Waits for you')
  })


  it('shows the commands of Claude with their output, and opens the shell of the chat in its folder', async () => {
    useChats.setState({ views: { [chat.key]: { ...chat, items: [...chat.items, ...commandItems] } }, layouts: { [chat.key]: setTerminal(defaultLayout(), true) } })
    await show()
    const panel = $('[data-panel-frame="terminal"]')!
    expect([...panel.querySelectorAll('[role=tab]')].map((t) => t.textContent)).toEqual(['Agent', 'Shell', 'Project'])
    expect(panel.querySelector('[aria-selected=true]')?.textContent).toBe('Agent')
    const cmds = [...panel.querySelectorAll('.mw-agentcmd')]
    expect(cmds.map((c) => c.querySelector('small')?.textContent)).toEqual(['Not allowed', 'Done'])
    expect(cmds[1].querySelector('pre')?.textContent).toBe('tick 1\ntick 2\ntick 3\ntick 4\ntick 5')
    expect(calls.filter((c) => c.startsWith('shell:'))).toEqual([])

    // The Terminal button of the chat opens the shell of the chat.
    await act(async () => button('Terminal', $('.mw-composer')!).click())
    await settle()
    expect(panel.querySelector('[aria-selected=true]')?.textContent).toBe('Shell')
    expect(calls).toContain('shell:ledger:c1')
    expect(panel.querySelector('.mw-subbar-path')?.textContent).toBe('/project')
    expect(panel.querySelector('.t-terminal')).toBeNull()
    await act(async () => button('Project', panel).click())
    expect(panel.querySelector('.t-terminal')).not.toBeNull()
  })
})
