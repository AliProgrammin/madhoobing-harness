// @vitest-environment jsdom
// The new workspace across a project switch: the chat, its draft and its open question stay,
// the rail says what waits on you, and nothing asks the main process to stop the session.
import React, { act } from 'react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultParts } from '../src/shared/parts'
import { Workspace } from '../src/renderer/src/workspace/Workspace'
import { defaultLayout, pinTab, showTool } from '../src/shared/layout'
import { layoutOf, openInChanges, openTarget, reveal, shownKey, useChats } from '../src/renderer/src/workspace/chats'
import { Search } from '../src/renderer/src/workspace/Search'
import { useStore } from '../src/renderer/src/store'
import { useT3 } from '../src/renderer/src/workspace/t3'
import type { Res } from '../src/shared/api'
import type { T3Snapshot, T3Thread } from '../src/shared/t3'
import { cardFromElicitation, type ChatView } from '../src/shared/chat'
import type { Project, ProjectState } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
// jsdom has no layout: the stage measures its width with a ResizeObserver.
globalThis.ResizeObserver ??= class { observe(): void {} disconnect(): void {} } as any
// The tools of the panels have their own tests and checks. Here each one is a mark, so the
// test sees which panel mounts and which one stays.
vi.mock('../src/renderer/src/components/FilesPanel', () => ({ FilesPanel: ({ project }: { project: Project }) => <div className="t-files" data-project={project.id}>files</div> }))
vi.mock('../src/renderer/src/components/BrowserPanel', () => ({ BrowserPanel: () => <div className="t-browser">browser</div> }))
vi.mock('../src/renderer/src/workspace/WorkPanel', () => ({ WorkPanel: () => <div className="t-work">work</div> }))
vi.mock('../src/renderer/src/editor/Changes', () => ({ ChangesTool: () => <div className="t-changes">changes</div>, ChangeCount: () => null }))
vi.mock('../src/renderer/src/components/TerminalView', () => ({ TerminalView: () => <div className="t-terminal">terminal</div>, themeColors: () => ({}) }))
const turn = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'fixtures/acp-question-turn.json'), 'utf8'))
const ledger: Project = { id: 'ledger', name: 'Ledger', path: '/ledger', addedAt: 0 }
const beacon: Project = { id: 'beacon', name: 'Beacon', path: '/beacon', addedAt: 0 }
const chat: ChatView = { key: 'ledger:c1', projectId: 'ledger', chatId: 'c1', title: 'Claude chat 1', cwd: '/ledger', status: 'idle', error: null, items: [], ask: null }

const calls: string[] = []
// F175: T3 Code as the chat. Ledger has a thread that waits for a permission; Beacon has none.
const approval: T3Thread = {
  id: 'th1',
  projectId: 'ledger',
  title: 'Write the invoice PDF',
  status: 'running',
  agent: 'Claude',
  updatedAt: '2026-12-15T10:00:00Z',
  wait: { threadId: 'th1', requestId: 'r1', kind: 'permission', head: 'Edit invoice.ts', choices: [{ id: 'accept', label: 'Allow' }, { id: 'acceptForSession', label: 'Allow for this chat' }, { id: 'decline', label: 'Decline' }], shown: [] },
}
const older: T3Thread = { id: 'th0', projectId: 'ledger', title: 'Fix the totals', status: 'completed', agent: 'Claude', updatedAt: '2026-12-14T10:00:00Z', wait: null }
const t3snap = (): T3Snapshot => ({
  status: { state: 'ready', version: '0.1.16', progress: null, message: null, defaultChat: 't3', origin: 'http://127.0.0.1:4555', environmentId: 'env1' },
  threads: [approval, older],
  current: {},
  // F168: the agents of New chat. Cursor is not signed in on this Mac.
  agents: [
    { id: 'claudeAgent', label: 'Claude', ready: true, note: null },
    { id: 'codex', label: 'Codex', ready: true, note: null },
    { id: 'opencode', label: 'OpenCode', ready: true, note: null },
    { id: 'cursor', label: 'Cursor', ready: false, note: 'Not signed in. Sign in with Grok Build or add CURSOR_API_KEY in provider settings.' },
  ],
  folders: {},
})
const ok = <T,>(data: T) => ({ ok: true as const, data })
// F177: what the main process answers when the page asks for the thread of a project.
let ensureResult: () => { ok: true; data: string } | { ok: false; error: string } = () => ok('th-auto')
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  calls.length = 0
  ensureResult = () => ok('th-auto')
  ;(window as any).harness = {
    projects: { logo: async () => ({ ok: true, data: null }) },
    platform: 'darwin',
    on: () => () => undefined,
    preview: { hide: vi.fn(async () => ok(true)) },
    browser: { open: vi.fn(async (url: string) => (calls.push(`open:${url}`), ok(true))) },
    project: { state: vi.fn(async () => ({ ok: false, error: 'no state in this test' })) },
    git: { changes: async () => ok({ repository: true, branch: 'feat/pdf', head: 'abc', files: [], commits: [] }), textAt: async () => ok({ text: null, binary: false }), unpushed: async () => ok({ remote: false, count: 0, commits: [] }) },
    files: {
      list: async () => ok({ paths: ['billing/invoice.ts', '.harness/slices/pay.md'], capped: false }),
      read: async () => ok({ text: 'a\nc\n', kind: 'text', ext: 'ts', url: '', size: 4 }),
      stamps: async () => ok({ 'billing/invoice.ts': 1 }),
    },
    t3: {
      start: async () => (calls.push('t3:start'), ok(useT3.getState().snap ?? t3snap())),
      snapshot: async () => ok(t3snap()),
      create: async (projectId: string, agent?: string) => (calls.push(agent ? `t3:create:${projectId}:${agent}` : `t3:create:${projectId}`), ok('th-new')),
      ensure: async (projectId: string) => (calls.push(`t3:ensure:${projectId}`), ensureResult()),
      setCurrent: async (projectId: string, threadId: string) => (calls.push(`t3:setCurrent:${projectId}:${threadId}`), ok(true)),
      viewing: async (threadId: string | null) => (calls.push(`t3:viewing:${threadId}`), ok(true)),
      answer: async (threadId: string, requestId: string, choiceId: string) => (calls.push(`t3:answer:${threadId}:${requestId}:${choiceId}`), ok(true)),
      page: async (threadId: string) => ok(`http://127.0.0.1:4555/env1/${threadId}`),
    },
    chat: {
      list: async () => (calls.push('list'), ok([] as ChatView[])),
      memory: async () => (calls.push('memory'), ok({ drafts: {}, current: {}, layouts: {} })),
      setLayout: async (key: string) => (calls.push(`setLayout:${key}`), ok(true)),
      setDraft: async () => (calls.push('setDraft'), ok(true)),
      setCurrent: async () => (calls.push('setCurrent'), ok(true)),
      viewing: async (key: string | null) => (calls.push(`viewing:${key}`), ok(true)),
      create: async () => (calls.push('create'), ok(chat)),
      send: async () => (calls.push('send'), ok(chat)),
      answer: async () => (calls.push('answer'), ok(true)),
      cancel: async () => (calls.push('cancel'), ok(true)),
    },
  }
  useStore.setState({ projects: [ledger, beacon], states: {}, openId: 'ledger' })
  useT3.setState({ snap: null, answered: {}, error: null, auto: {}, folderOf: {} })
  localStorage.clear()
  useChats.setState({ parts: defaultParts(), chatView: 'harness', views: {}, current: {}, drafts: {}, replies: {}, errors: {}, layouts: {}, focus: 'chat', follow: false, hints: {}, queued: {}, answered: {}, termTab: {}, workView: {}, trying: {} })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const show = async (p: Project): Promise<void> => {
  await act(async () => root.render(<Workspace project={p} />))
}
const button = (text: string): HTMLButtonElement =>
  [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(text))!

describe('drafts during a send', () => {
  const { key } = chat
  const delay = () => {
    let reply!: (result: Res<ChatView>) => void
    const response = new Promise<Res<ChatView>>(resolve => { reply = resolve })
    vi.spyOn(window.harness.chat, 'send').mockReturnValueOnce(response)
    return reply
  }

  it.each(['next message', 'first', null])('keeps a later edit of %s and clears only an untouched draft', async next => {
    const store = useChats.getState()
    const acknowledge = delay()
    store.setDraft(key, 'first')
    const sending = store.send(key)
    if (next !== null) store.setDraft(key, next)
    store.select('ledger', 'ledger:c2')
    store.setDraft('ledger:c2', 'second chat')
    store.select('beacon', 'beacon:c1')
    store.setDraft('beacon:c1', 'other project')
    acknowledge(ok(chat))
    await sending
    expect(useChats.getState().drafts).toEqual({ [key]: next ?? '', 'ledger:c2': 'second chat', 'beacon:c1': 'other project' })
  })

  it('keeps the latest turn and draft when an older window snapshot arrives late', async () => {
    const store = useChats.getState()
    vi.spyOn(window.harness.chat, 'list').mockResolvedValueOnce(ok([chat]))
    vi.spyOn(window.harness.chat, 'memory').mockResolvedValueOnce(ok({ drafts: { [key]: 'old' }, current: {}, layouts: {} }))
    const loading = store.load()
    store.apply({ ...chat, status: 'working' })
    store.setDraft(key, 'new')
    await loading
    expect(useChats.getState().drafts[key]).toBe('new')
    expect(useChats.getState().views[key].status).toBe('working')
  })

  it('applies the send result even when a stale snapshot finishes first', async () => {
    const store = useChats.getState()
    vi.spyOn(window.harness.chat, 'list').mockResolvedValueOnce(ok([chat]))
    const loading = store.load()
    const acknowledge = delay()
    store.setDraft(key, 'first')
    const sending = store.send(key)
    await loading
    acknowledge(ok({ ...chat, status: 'starting' }))
    await sending
    expect(useChats.getState().views[key].status).toBe('starting')
  })

  it('restores a failed question with its typed answer and clears it after retry', async () => {
    const store = useChats.getState()
    const reply = { picks: {}, other: { answer: 'my choice' } }
    store.setReply('a', reply)
    vi.spyOn(window.harness.chat, 'answer').mockResolvedValueOnce({ ok: false, error: 'Try again' })
    await store.answer(key, 'a', reply)
    expect(useChats.getState().answered.a).toBeUndefined()
    expect(useChats.getState().replies.a).toEqual(reply)
    await store.answer(key, 'a', reply)
    expect(useChats.getState().replies.a).toBeUndefined()
    expect(useChats.getState().errors[key]).toBeUndefined()
  })

  it('keeps an edit queued while the previous send returns', async () => {
    const store = useChats.getState()
    const acknowledge = delay()
    store.setDraft(key, 'first')
    const sending = store.send(key)
    store.apply({ ...chat, status: 'working' })
    store.setDraft(key, 'second')
    await store.send(key)
    acknowledge(ok({ ...chat, status: 'starting' }))
    await sending
    expect(useChats.getState().views[key].status).toBe('working')
    expect(useChats.getState().drafts[key]).toBe('second')
    store.apply({ ...chat, status: 'ready' })
    expect(window.harness.chat.send).toHaveBeenLastCalledWith(key, 'second')
    expect(window.harness.chat.send).toHaveBeenCalledTimes(2)
  })

  it('keeps the error and draft when a newer send fails before the first returns', async () => {
    const store = useChats.getState()
    const acknowledge = delay()
    store.setDraft(key, 'first')
    const sending = store.send(key)
    store.setDraft(key, 'second')
    vi.mocked(window.harness.chat.send).mockResolvedValueOnce({ ok: false, error: 'Busy' })
    await store.send(key)
    acknowledge(ok(chat))
    await sending
    expect(useChats.getState().drafts[key]).toBe('second')
    expect(useChats.getState().errors[key]).toBe('Busy')
  })

  it('keeps a rejected draft for retry without double sending', async () => {
    const store = useChats.getState()
    const send = vi.spyOn(window.harness.chat, 'send').mockRejectedValueOnce(new Error('Window closed'))
    store.setDraft(key, 'first')
    await Promise.all([store.send(key), store.send(key)])
    expect(send).toHaveBeenCalledTimes(1)
    expect(useChats.getState().drafts[key]).toBe('first')
    expect(useChats.getState().errors[key]).toBe('Window closed')
    await store.send(key)
    expect(useChats.getState().drafts[key]).toBe('')
    expect(useChats.getState().errors[key]).toBeUndefined()
  })
})

describe('the new workspace', () => {
  it('keeps the chat, the draft and the question across a project switch', async () => {
    // The user split the stage before the first chat: the new chat still starts with the chat
    // and Work only (F172, F173).
    useChats.setState({ layouts: { ledger: pinTab(showTool(defaultLayout(), 'changes')) } })
    await show(ledger)
    await act(async () => button('Start a Claude chat').click())
    expect(useChats.getState().current.ledger).toBe('ledger:c1')
    expect(useChats.getState().layouts['ledger:c1']).toEqual(defaultLayout())
    act(() => useChats.getState().setDraft('ledger:c1', 'half a thought'))
    // The main process pushes the chat with Claude's question.
    act(() => useChats.getState().apply({ ...chat, status: 'working', ask: { id: 'a1', kind: 'question', card: cardFromElicitation(turn.request) } }))
    await show(ledger)
    expect(container.querySelector('.mw-question h3')?.textContent).toContain('Which accent color do you want to use?')

    // Switch to Beacon: the rail says Ledger waits on you.
    await act(async () => useStore.getState().open('beacon'))
    await show(beacon)
    expect(container.querySelector('.mw-counter')?.textContent).toBe('1')
    expect(container.querySelector('.mw-need')?.textContent).toContain('Ledger')
    expect(container.querySelector('.mw-need')?.textContent).toContain('Ledger · Claude asks')
    expect(container.querySelector('.mw-need b')?.textContent).toBe('Which accent color do you want to use?')
    expect([...container.querySelectorAll('.mw-need .mw-chip')].map((c) => c.textContent)).toEqual(['Blue', 'Green'])
    expect(container.querySelector('.mw-question')).toBeNull()

    // Back through Needs you: the same chat, the same draft, the same card.
    await act(async () => (container.querySelector('.mw-need') as HTMLButtonElement).click())
    expect(useStore.getState().openId).toBe('ledger')
    await show(ledger)
    expect(container.querySelector<HTMLTextAreaElement>('.mw-prompt')?.value).toBe('half a thought')
    const options = [...container.querySelectorAll('.mw-option')].map((o) => o.textContent)
    expect(options).toEqual(['1BlueUse blue as the accent color.', '2GreenUse green as the accent color.'])
    expect(container.querySelector('input[aria-label="Other"]')).not.toBeNull()
    expect(button('Skip')).toBeTruthy()

    // Nothing stopped or restarted the session.
    expect(calls.filter((c) => c === 'create' || c === 'send' || c === 'cancel')).toEqual(['create'])
  })

  it('answers with the pick and the note', async () => {
    useChats.setState({ views: { 'ledger:c1': { ...chat, ask: { id: 'a1', kind: 'question', card: cardFromElicitation(turn.request) } } } })
    const answer = vi.spyOn((window as any).harness.chat, 'answer')
    await show(ledger)
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>('.mw-question .mw-option')].find((b) => b.textContent?.includes('Blue'))!.click())
    act(() => useChats.getState().setReply('a1', { ...useChats.getState().replies.a1, other: { question_0_custom: 'a dark blue' } }))
    await act(async () => button('Send').click())
    expect(answer).toHaveBeenCalledWith('ledger:c1', 'a1', { picks: { question_0: ['Blue'] }, other: { question_0_custom: 'a dark blue' } })
  })

  it('says why Claude cannot run and shows the Terminal panel', async () => {
    useChats.setState({
      views: { 'ledger:c1': { ...chat, status: 'failed', error: 'The Claude adapter stopped (exit code 1).' } },
      layouts: { 'ledger:c1': defaultLayout() },
    })
    await show(ledger)
    expect(container.querySelector('.t-terminal')).toBeNull()
    expect(container.querySelector('.mw-failed')?.textContent).toContain('The Claude adapter stopped (exit code 1).')
    await act(async () => button('Open the terminal').click())
    expect(useChats.getState().layouts['ledger:c1'].terminal).toBe('open')
    expect(useChats.getState().focus).toBe('terminal')
    expect(container.querySelector('[data-panel-frame="terminal"] .t-terminal')).not.toBeNull()
  })

  it('opens with the chat and Work, shows one tool at a time, pins a second, and each chat keeps its own stage (F173)', async () => {
    const two: ChatView = { ...chat, key: 'ledger:c2', chatId: 'c2', title: 'Claude chat 2' }
    useChats.setState({ views: { 'ledger:c1': chat, 'ledger:c2': two }, current: { ledger: 'ledger:c1' } })
    await show(ledger)
    const frames = () => [...container.querySelectorAll<HTMLElement>('.mw-desk > [data-panel-frame], .mw-panes > [data-panel-frame], .mw-stage > [data-panel-frame]')].map((f) => f.dataset.panelFrame)
    const tabs = () => [...container.querySelectorAll<HTMLButtonElement>('.mw-live .mw-stage-tab')].map((b) => `${b.textContent?.trim()}:${b.getAttribute('aria-selected')}`)
    const tab = (name: string) => [...container.querySelectorAll<HTMLButtonElement>('.mw-stage-tab')].find((b) => b.textContent?.trim() === name)!
    // A chat with no saved stage shows the chat and Work. The other tools do not mount until
    // they show. "Show all" is gone: the tabs reach each tool.
    expect(frames()).toEqual(['chat', 'work'])
    expect(tabs()).toEqual(['Work:true', 'Files:false', 'Changes:false', 'Browser:false'])
    expect(container.querySelector('.mw-show-all')).toBeNull()
    for (const tool of ['files', 'browser', 'changes', 'terminal']) expect(container.querySelector(`.t-${tool}`)).toBeNull()

    // A tab shows its tool in place of Work; Work unmounts, Files stays mounted once it showed.
    await act(async () => tab('Files').click())
    expect(frames()).toEqual(['chat', 'files'])
    expect(container.querySelector('.t-work')).toBeNull()
    const files = container.querySelector('.t-files')
    // An edit that the user opens from the chat shows Changes; Files stays mounted, out of view.
    await act(async () => openInChanges('ledger', '/ledger/billing/invoice.ts'))
    expect(frames()).toEqual(['chat', 'changes'])
    expect(useChats.getState().focus).toBe('changes')
    expect(container.querySelector('[data-panel-frame="changes"] .t-changes')).not.toBeNull()
    expect(container.querySelector('.t-files')).toBe(files)
    expect(container.querySelector('.mw-park .t-files')).toBe(files)

    // The pin keeps Changes on the left and shows the tab before (Files) beside it.
    await act(async () => (container.querySelector('[aria-label^="Pin Changes"]') as HTMLButtonElement).click())
    expect(frames()).toEqual(['chat', 'changes', 'files'])
    expect(container.querySelector('.mw-pinned')?.textContent).toContain('Pinned')
    expect(tabs()).toEqual(['Work:false', 'Files:true', 'Browser:false'])
    expect(container.querySelector('.t-files')).toBe(files)
    // A third tool: Browser in the tab pane, then its pin swaps out Changes. Never more than two.
    await act(async () => tab('Browser').click())
    expect(frames()).toEqual(['chat', 'changes', 'browser'])
    await act(async () => (container.querySelector('[aria-label^="Pin Browser in place of Changes"]') as HTMLButtonElement).click())
    expect(frames()).toEqual(['chat', 'browser', 'changes'])
    expect(useStore.getState().toast).toContain('Browser is pinned now. Changes went back to the tabs.')
    await act(async () => button('Unpin').click())
    expect(frames()).toEqual(['chat', 'browser'])

    // Ctrl+` opens the Terminal at the bottom of the stage, on the commands of the agent.
    await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '`', code: 'Backquote', ctrlKey: true, bubbles: true, cancelable: true })))
    expect(frames()).toEqual(['chat', 'browser', 'terminal'])
    expect(container.querySelector('[data-panel-frame="terminal"] .mw-terminal [role=tab][aria-selected=true]')?.textContent).toBe('Agent')
    const terminal = container.querySelector('.mw-terminal')

    // The chat folds to a strip and comes back. It stays mounted.
    const prompt = container.querySelector('.mw-prompt')
    const labelled = (name: string) => container.querySelector(`button[aria-label="${name}"]`) as HTMLButtonElement
    await act(async () => labelled('Hide Chat').click())
    expect(container.querySelector('[data-part=chat]')?.getAttribute('data-folded')).toBe('true')
    await act(async () => labelled('Show Chat').click())
    expect(container.querySelector('[data-part=chat]')?.hasAttribute('data-folded')).toBe(false)
    expect(container.querySelector('.mw-prompt')).toBe(prompt)

    // The arrow keys move a part, and the choice is saved. No part mounts again.
    const order = () => [...container.querySelectorAll<HTMLElement>('[data-part]')].sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((e) => e.dataset.part)
    await act(async () => void labelled('Move Chat').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
    expect(order()).toEqual(['rail', 'stage', 'chat'])
    expect(JSON.parse(localStorage.getItem('harness:parts')!).order).toEqual(['rail', 'stage', 'chat'])
    expect(container.querySelector('.mw-prompt')).toBe(prompt)
    await act(async () => void labelled('Move Chat').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })))

    // The Terminal tab of the chat part takes the one terminal, and gives it back.
    await act(async () => (container.querySelector('.mw-chatpane [role=tab]:nth-child(2)') as HTMLButtonElement).click())
    expect(container.querySelector('.mw-chatpane .mw-terminal')).toBe(terminal)
    expect(frames()).toEqual(['chat', 'browser'])
    await act(async () => (container.querySelector('.mw-chatpane [role=tab]:nth-child(1)') as HTMLButtonElement).click())
    expect(frames()).toEqual(['chat', 'browser', 'terminal'])
    expect(container.querySelector('.mw-terminal')).toBe(terminal)

    // The second chat has its own stage; the first one comes back with its own.
    await act(async () => useChats.getState().select('ledger', 'ledger:c2'))
    expect(frames()).toEqual(['chat', 'work'])
    await act(async () => tab('Changes').click())
    expect(frames()).toEqual(['chat', 'changes'])
    await act(async () => useChats.getState().select('ledger', 'ledger:c1'))
    expect(frames()).toEqual(['chat', 'browser', 'terminal'])
    expect(container.querySelector('.mw-terminal')).toBe(terminal)
    // The main process gets the stage of each chat once the changes settle.
    await act(async () => new Promise((r) => setTimeout(r, 300)))
    expect(calls).toContain('setLayout:ledger:c1')
    expect(calls).toContain('setLayout:ledger:c2')
  })

  it('names the tool that shows an edit in a chip (F173)', async () => {
    const editing = (status: string): ChatView => ({
      ...chat,
      status: 'working',
      items: [{ kind: 'user', text: 'Go' }, { kind: 'tool', id: 'e1', title: 'Edit invoice.ts', status, tool: 'edit', name: 'Edit', diffs: [{ path: '/ledger/billing/invoice.ts', oldText: 'a\nb\n', newText: 'a\nc\n', line: 1 }] }],
    })
    const frames = () => [...container.querySelectorAll<HTMLElement>('.mw-desk > [data-panel-frame], .mw-panes > [data-panel-frame], .mw-stage > [data-panel-frame]')].map((f) => f.dataset.panelFrame)
    useChats.setState({ views: { 'ledger:c1': editing('in_progress') }, current: { ledger: 'ledger:c1' } })
    await show(ledger)
    // The stage stays on Work, and a chip says what the agent edited.
    await act(async () => useChats.getState().apply(editing('completed')))
    expect(frames()).toEqual(['chat', 'work'])
    expect(container.querySelector('.mw-hint[data-kind="changes"]')?.textContent).toContain('Claude edited invoice.ts - open Changes')
    // The card of the edit in the chat: the file, the counts, the changed lines, Open in Changes.
    const card = container.querySelector('.mw-edit-card')!
    expect(card.querySelector('.mw-card-path')?.textContent).toBe('billing/invoice.ts')
    expect(card.textContent).toContain('+1')
    expect(card.textContent).toContain('-1')
    expect([...card.querySelectorAll('.mw-line')].map((l) => l.textContent)).toEqual(['2-b', '2+c'])
    await act(async () => (container.querySelector('.mw-hint-open') as HTMLButtonElement).click())
    expect(frames()).toEqual(['chat', 'changes'])
    expect(container.querySelector('.mw-hint')).toBeNull()
    expect(container.querySelector('.mw-autobar')).toBeNull()
  })

  it('switches projects with Cmd+1 to Cmd+9 and chats with Ctrl+Tab, and each project opens its last chat', async () => {
    const view = (projectId: string, chatId: string, title: string): ChatView => ({ ...chat, key: `${projectId}:${chatId}`, projectId, chatId, title, cwd: `/${projectId}` })
    useChats.setState({
      views: { 'ledger:c1': view('ledger', 'c1', 'Ledger one'), 'ledger:c2': view('ledger', 'c2', 'Ledger two'), 'beacon:c3': view('beacon', 'c3', 'Beacon one') },
      current: { ledger: 'ledger:c2' },
      drafts: { 'ledger:c2': 'draft in ledger two' },
    })
    const key = (init: KeyboardEventInit): void => {
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })))
    }
    const shownChat = () => container.querySelector('.mw-session[aria-current] .mw-session-text')?.firstChild?.textContent
    await show(ledger)
    expect(shownChat()).toBe('Ledger two')
    expect(container.querySelector<HTMLTextAreaElement>('.mw-prompt')?.value).toBe('draft in ledger two')
    // Every project lists its chats in the rail.
    expect([...container.querySelectorAll('.mw-session-text')].map((e) => e.firstChild?.textContent)).toEqual(['Ledger one', 'Ledger two', 'Beacon one'])

    key({ key: '2', code: 'Digit2', metaKey: true })
    expect(useStore.getState().openId).toBe('beacon')
    await show(beacon)
    expect(shownChat()).toBe('Beacon one')
    key({ key: '1', code: 'Digit1', metaKey: true })
    expect(useStore.getState().openId).toBe('ledger')
    await show(ledger)
    expect(shownChat()).toBe('Ledger two')

    // Ctrl+Tab goes to the next chat in the rail, across projects; Ctrl+Shift+Tab goes back.
    key({ key: 'Tab', code: 'Tab', ctrlKey: true })
    expect(useStore.getState().openId).toBe('beacon')
    expect(useChats.getState().current.beacon).toBe('beacon:c3')
    key({ key: 'Tab', code: 'Tab', ctrlKey: true })
    expect(useStore.getState().openId).toBe('ledger')
    expect(useChats.getState().current.ledger).toBe('ledger:c1')
    key({ key: 'Tab', code: 'Tab', ctrlKey: true, shiftKey: true })
    expect(useStore.getState().openId).toBe('beacon')
    // A key with no project does nothing.
    key({ key: '9', code: 'Digit9', metaKey: true })
    expect(useStore.getState().openId).toBe('beacon')
    expect(calls).toContain('setCurrent')
  })

  it('lists what waits in every project, and opens the chat, the review page and the page of questions', async () => {
    const base = (id: string): ProjectState => ({
      id, old: false, work: [], questions: { asks: [], readyAt: null }, review: null, handy: { notes: [], hasCredentials: false }, panes: [], agent: 'idle', error: null,
    })
    const ask = { item: 'pay', title: 'Pay by card', question: 'Which bank?', head: 'Which bank?', text: '', choices: [], fallback: 'No bank.', about: '', recommended: '', plan: '', topic: '' }
    ;(window as any).harness.interrogator = { questions: async (id: string) => (calls.push(`questions:${id}`), ok({ url: 'http://127.0.0.1:4391', mode: 'questions' })) }
    ;(window as any).harness.preview.current = async () => ok('')
    useStore.setState({ states: { ledger: base('ledger'), beacon: { ...base('beacon'), review: { url: 'http://127.0.0.1:4390', title: 'Launch email plan' }, questions: { asks: [ask, { ...ask, question: 'Which day?', head: 'Which day?' }], readyAt: null } } } })
    useChats.setState({ views: { 'ledger:c1': { ...chat, ask: { id: 'a1', kind: 'question', card: cardFromElicitation(turn.request) } } } })
    await show(ledger)
    expect(container.querySelector('.mw-counter')?.textContent).toBe('3')
    const items = () => [...container.querySelectorAll<HTMLButtonElement>('.mw-need')]
    expect(items().map((b) => b.querySelector('.mw-need-meta')?.textContent)).toEqual(['Ledger · Claude asks', 'Beacon · Plan review', 'Beacon · 2 questions'])
    expect(items()[2].textContent).toContain('Then: Which day?')

    // The review page: in the Browser panel, which was closed.
    useChats.setState({ layouts: { beacon: defaultLayout() } })
    await act(async () => items()[1].click())
    expect(useStore.getState().openId).toBe('beacon')
    expect(calls).toContain('open:http://127.0.0.1:4390')
    expect(useChats.getState().layouts.beacon.tab).toBe('browser')
    expect(useChats.getState().focus).toBe('browser')

    // The questions: one page with all of them.
    await show(beacon)
    await act(async () => items()[2].click())
    expect(calls).toContain('questions:beacon')
    expect(calls).toContain('open:http://127.0.0.1:4391')

    // The chat: a click on its notification opens the chat.
    await act(async () => openTarget({ id: 'ledger:c1:a1', projectId: 'ledger', kind: 'chat', chat: 'ledger:c1' }))
    expect(useStore.getState().openId).toBe('ledger')
    expect(useChats.getState().current.ledger).toBe('ledger:c1')
    await show(ledger)
    expect(container.querySelector('.mw-question h3')?.textContent).toContain('Which accent color do you want to use?')
    expect(calls).toContain('viewing:ledger:c1')

    // A notification of a plan review or of a waiting terminal opens its panel.
    useChats.setState({ layouts: { beacon: defaultLayout() } })
    await act(async () => openTarget({ id: 'beacon:plan', projectId: 'beacon', kind: 'plan' }))
    expect(useStore.getState().openId).toBe('beacon')
    expect(useChats.getState().layouts.beacon.tab).toBe('browser')
    expect(calls.filter((c) => c === 'open:http://127.0.0.1:4390')).toHaveLength(2)
    await act(async () => openTarget({ id: 'beacon:blocked', projectId: 'beacon', kind: 'blocked' }))
    expect(useChats.getState().focus).toBe('terminal')
  })

  it('shows T3 Code in the chat column, lists its threads, and answers its wait from Needs you (F175)', async () => {
    useChats.setState({ chatView: null, views: { 'ledger:c1': chat }, current: { ledger: 'ledger:c1' } })
    useT3.setState({ snap: t3snap() })
    await show(ledger)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    // T3 Code is the default where it runs, and its server starts.
    expect(calls).toContain('t3:start')
    expect(container.querySelector('.t3-label')?.textContent).toContain('T3 Code - third-party chat, not affiliated')
    expect(container.querySelector('[data-panel-frame="chat"] webview')?.getAttribute('src')).toBe('http://127.0.0.1:4555/env1/th1')
    expect(container.querySelector('.mw-prompt')).toBeNull()
    expect(calls).toContain('t3:viewing:th1')
    // The rail lists the threads of the project, not the Harness chats.
    const rail = [...container.querySelectorAll('.mw-session[data-thread]')].map((e) => e.textContent)
    expect(rail).toEqual(['Write the invoice PDFWaiting on you', expect.stringMatching(/^Fix the totals.* ago$/)])
    expect(button('New Claude chat')).toBeUndefined()
    await act(async () => (container.querySelector('.mw-session[data-thread="th0"]') as HTMLButtonElement).click())
    expect(calls).toContain('t3:setCurrent:ledger:th0')
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(container.querySelector('[data-panel-frame="chat"] webview')?.getAttribute('src')).toBe('http://127.0.0.1:4555/env1/th0')
    await act(async () => button('New chat').click())
    expect(calls).toContain('t3:create:ledger')

    // In Beacon, Needs you shows the wait of Ledger with its choices, and answers it.
    await act(async () => useStore.getState().open('beacon'))
    await show(beacon)
    const item = container.querySelector('.mw-need-item[data-kind="agent-permission"]')!
    expect(item.querySelector('.mw-need-meta')?.textContent).toBe('Ledger · Claude asks for permission')
    expect(item.querySelector('.mw-need b')?.textContent).toBe('Edit invoice.ts')
    const answers = [...item.querySelectorAll<HTMLButtonElement>('.mw-need-answer button')]
    expect(answers.map((b) => b.textContent)).toEqual(['Allow', 'Allow for this chat', 'Decline'])
    await act(async () => answers[0].click())
    expect(calls).toContain('t3:answer:th1:r1:accept')
    expect(container.querySelector('.mw-need-item')).toBeNull()
    expect(container.querySelector('.mw-counter')).toBeNull()
  })

  it('starts a thread by itself in a project with no thread, once, and only in the project that opens (F177)', async () => {
    useChats.setState({ chatView: null })
    useT3.setState({ snap: t3snap() })
    // Ledger has threads: it opens on its thread and asks for none.
    await show(ledger)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(calls.filter((c) => c.startsWith('t3:ensure'))).toEqual([])

    // Beacon has no thread: the column asks once, and says that the chat starts.
    await act(async () => useStore.getState().open('beacon'))
    await show(beacon)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    await show(beacon)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(calls.filter((c) => c.startsWith('t3:ensure'))).toEqual(['t3:ensure:beacon'])
    expect(container.querySelector('.t3-chat .t3-wait')?.textContent).toContain('Starting a chat in Beacon')
    expect(container.querySelector('.t3-chat button')).toBeNull()

    // The user opens a page while the chat starts.
    await act(async () => reveal('beacon', 'browser'))
    // The main process pushes the new thread: the composer of T3 Code shows, with no click.
    const fresh: T3Thread = { id: 'th-auto', projectId: 'beacon', title: 'New thread', status: 'idle', agent: 'Claude', updatedAt: '2026-12-15T11:00:00Z', wait: null }
    const snap = t3snap()
    await act(async () => useT3.getState().apply({ ...snap, threads: [fresh, ...snap.threads], current: { beacon: 'th-auto' } }))
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(container.querySelector('[data-panel-frame="chat"] webview')?.getAttribute('src')).toBe('http://127.0.0.1:4555/env1/th-auto')
    // That page stays, and the next chat of the project starts with its own tools.
    const tab = (): string => layoutOf(useChats.getState(), shownKey(useChats.getState(), 'beacon')).tab
    expect(tab()).toBe('browser')
    await act(async () => useT3.getState().apply({ ...snap, threads: [{ ...fresh, id: 'th-2' }, fresh, ...snap.threads], current: { beacon: 'th-2' } }))
    expect(tab()).toBe('work')
    expect(calls.filter((c) => c.startsWith('t3:ensure'))).toEqual(['t3:ensure:beacon'])
    expect(calls.some((c) => c.startsWith('t3:create'))).toBe(false)
  })

  it('offers Claude, Codex, OpenCode and Cursor for a new chat, and says why one cannot start (F168)', async () => {
    useChats.setState({ chatView: null })
    const snap = t3snap()
    const opencode: T3Thread = { id: 'th-oc', projectId: 'ledger', title: 'Write hello', status: 'running', agent: 'OpenCode', updatedAt: '2026-12-15T12:00:00Z', wait: { threadId: 'th-oc', requestId: 'r-oc', kind: 'permission', head: 'Edit hello.txt', choices: [{ id: 'cancel', label: 'Cancel' }, { id: 'decline', label: 'Decline' }, { id: 'acceptForSession', label: 'Allow every edit request this session' }, { id: 'accept', label: 'Approve' }], shown: [] } }
    useT3.setState({ snap: { ...snap, threads: [opencode, ...snap.threads] } })
    await show(ledger)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(container.querySelector('.mw-session[data-thread="th-oc"]')?.textContent).toBe('Write helloWaiting on you')

    // New chat keeps the default agent; the arrow beside it opens the choice of agents.
    const pick = container.querySelector<HTMLButtonElement>('button[aria-label="Pick the agent of a new chat"]')!
    expect(pick.getAttribute('aria-expanded')).toBe('false')
    await act(async () => pick.click())
    const items = [...container.querySelectorAll<HTMLButtonElement>('.mw-agent-menu button')]
    expect(items.map((b) => b.textContent)).toEqual(['Claude', 'Codex', 'OpenCode', 'CursorNot signed in. Sign in with Grok Build or add CURSOR_API_KEY in provider settings.'])
    expect(items.map((b) => b.disabled)).toEqual([false, false, false, true])
    expect(calls).toContain('t3:start')
    await act(async () => items[2].click())
    expect(calls).toContain('t3:create:ledger:opencode')
    expect(container.querySelector('.mw-agent-menu')).toBeNull()

    // The permission of the OpenCode thread shows in Needs you, and an answer goes to it.
    await act(async () => useStore.getState().open('beacon'))
    await show(beacon)
    const item = [...container.querySelectorAll('.mw-need-item[data-kind="agent-permission"]')].find((e) => e.textContent?.includes('hello.txt'))!
    expect(item.querySelector('.mw-need-meta')?.textContent).toBe('Ledger · OpenCode asks for permission')
    // The choice that allows once stands out, also when it is not the first (OpenCode puts it last).
    const primary = item.querySelectorAll<HTMLButtonElement>('.mw-need-answer button[data-primary]')
    expect([...primary].map((b) => b.textContent)).toEqual(['Approve'])
    await act(async () => primary[0].click())
    expect(calls).toContain('t3:answer:th-oc:r-oc:accept')
  })

  it('shows New chat while T3 Code has sent no state yet, as after a restart (F168)', async () => {
    useChats.setState({ chatView: 't3' })
    ;(window as any).harness.t3.snapshot = async () => ({ ok: false, error: 'not yet' })
    ;(window as any).harness.t3.start = async () => (calls.push('t3:start'), { ok: false, error: 'not yet' })
    await show(ledger)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(useT3.getState().snap).toBeNull()
    expect(button('New chat')).toBeDefined()
    expect(container.querySelector('.t3-chat .t3-wait')?.textContent).toContain('Starting T3 Code')
  })

  it('adds a folder to the chats of a project, shows it, opens it in Files, and removes it (F169)', async () => {
    useChats.setState({ chatView: null, layouts: { 't3:th1': showTool(defaultLayout(), 'files') } })
    const atlas = { id: 'folder-atlas1', name: 'atlas', path: '/work/atlas', project: false }
    const asBeacon = { id: 'beacon', name: 'Beacon', path: '/beacon', project: true }
    let folders: T3Snapshot['folders'] = {}
    let refuse: string | null = null
    const harness = (window as any).harness
    harness.t3.addFolder = async (projectId: string, from: { project: string } | 'pick') => {
      calls.push(`t3:addFolder:${projectId}:${from === 'pick' ? 'pick' : from.project}`)
      if (refuse) return { ok: false, error: refuse }
      folders = { [projectId]: [...(folders[projectId] ?? []), from === 'pick' ? atlas : asBeacon] }
      return ok({ ...t3snap(), folders })
    }
    harness.t3.removeFolder = async (projectId: string, folderId: string) => {
      calls.push(`t3:removeFolder:${projectId}:${folderId}`)
      folders = { [projectId]: (folders[projectId] ?? []).filter((f) => f.id !== folderId) }
      return ok({ ...t3snap(), folders })
    }
    useT3.setState({ snap: t3snap() })
    await show(ledger)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    const chips = (): string[] => [...container.querySelectorAll('.t3-folder')].map((e) => e.textContent ?? '')
    expect(chips()).toEqual(['Ledger'])
    // With no added folder, Files shows the project and has no folder switch.
    expect(container.querySelector('.t-files')?.getAttribute('data-project')).toBe('ledger')
    expect(container.querySelector('select[aria-label="Folder"]')).toBeNull()

    // Add a folder lists the other projects of the rail and the folder dialog.
    await act(async () => button('Add a folder').click())
    const menu = [...container.querySelectorAll('.t3-folder-menu button')].map((b) => b.textContent)
    expect(menu).toEqual(['BeaconProject in Harness', 'Choose a folderA folder on this Mac, from the folder dialog'])
    await act(async () => (container.querySelector('.t3-folder-menu button') as HTMLButtonElement).click())
    expect(calls).toContain('t3:addFolder:ledger:beacon')
    expect(chips()).toEqual(['Ledger', 'Beacon'])
    await act(async () => button('Add a folder').click())
    expect([...container.querySelectorAll('.t3-folder-menu button')].map((b) => b.textContent?.split('A folder')[0])).toEqual(['Choose a folder'])
    await act(async () => button('Choose a folder').click())
    expect(calls).toContain('t3:addFolder:ledger:pick')
    expect(chips()).toEqual(['Ledger', 'Beacon', 'atlas'])

    // Files has a switch between the folders; a folder that is a project opens as that project.
    const pick = async (value: string): Promise<void> => {
      const select = container.querySelector<HTMLSelectElement>('select[aria-label="Folder"]')!
      await act(async () => {
        select.value = value
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    expect([...container.querySelectorAll('select[aria-label="Folder"] option')].map((o) => o.textContent)).toEqual(['Ledger (this project)', 'Beacon', 'atlas'])
    await pick('folder-atlas1')
    expect(container.querySelector('.t-files')?.getAttribute('data-project')).toBe('folder-atlas1')
    await pick('beacon')
    expect(container.querySelector('.t-files')?.getAttribute('data-project')).toBe('beacon')
    await pick('folder-atlas1')

    // A refused folder says why, in the chat column.
    refuse = 'That folder holds this project and much more. Pick a project folder.'
    await act(async () => button('Add a folder').click())
    await act(async () => button('Choose a folder').click())
    expect(container.querySelector('.t3-folder-error')?.textContent).toBe(refuse)
    refuse = null

    // Remove takes the folder from the chats, and Files goes back to the project.
    await act(async () => (container.querySelector('button[aria-label="Remove atlas from the chats of Ledger"]') as HTMLButtonElement).click())
    expect(calls).toContain('t3:removeFolder:ledger:folder-atlas1')
    expect(chips()).toEqual(['Ledger', 'Beacon'])
    expect(container.querySelector('.t-files')?.getAttribute('data-project')).toBe('ledger')
  })

  it('shows why the thread did not start, with New chat, and does not ask again by itself (F177)', async () => {
    ensureResult = () => ({ ok: false, error: 'T3 Code does not have this project folder.' })
    useChats.setState({ chatView: null })
    useT3.setState({ snap: t3snap() })
    useStore.setState({ openId: 'beacon' })
    await show(beacon)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    await show(beacon)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(calls.filter((c) => c.startsWith('t3:ensure'))).toEqual(['t3:ensure:beacon'])
    expect(container.querySelector('.t3-chat .mw-error')?.textContent).toBe('T3 Code does not have this project folder.')
    await act(async () => (container.querySelector('.t3-chat button.mw-primary') as HTMLButtonElement).click())
    expect(calls).toContain('t3:create:beacon')
  })

  it('starts no T3 Code thread when the chat is the Harness chat (F177)', async () => {
    useChats.setState({ chatView: 'harness' })
    useT3.setState({ snap: t3snap() })
    useStore.setState({ openId: 'beacon' })
    await show(beacon)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(calls.filter((c) => c.startsWith('t3:'))).toEqual([])
    expect(button('Start a Claude chat')).toBeDefined()
  })

  it('goes back to the Harness chat on the setting, and says why when T3 Code cannot run (F175)', async () => {
    useChats.setState({ chatView: null, views: { 'ledger:c1': chat }, current: { ledger: 'ledger:c1' } })
    useT3.setState({ snap: t3snap() })
    await show(ledger)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    await act(async () => useChats.getState().setChatView('harness'))
    expect(localStorage.getItem('harness:chat')).toBe('harness')
    expect(container.querySelector('webview')).toBeNull()
    expect(container.querySelector('.mw-prompt')).not.toBeNull()
    expect(button('New Claude chat')).toBeDefined()

    // An Intel Mac: the setting T3 Code shows the Harness chat, with the reason over it.
    const snap = t3snap()
    useT3.setState({ snap: { ...snap, status: { ...snap.status, state: 'unsupported', defaultChat: 'harness', message: 'T3 Code has no build for Intel Macs. The chat is the Harness chat.' } } })
    await act(async () => useChats.getState().setChatView('t3'))
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(container.querySelector('.t3-fallback')?.textContent).toContain('no build for Intel Macs')
    expect(container.querySelector('.mw-prompt')).not.toBeNull()
    expect(container.querySelector('webview')).toBeNull()
  })

  it('shows the status bar, the keys of the rail while Cmd is held, and opens what Cmd K finds', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    await show(ledger)
    await act(async () => new Promise((done) => setTimeout(done, 0)))
    const status = container.querySelector('.mw-status')?.textContent ?? ''
    expect(status).toContain('feat/pdf')
    expect(status).toContain('Nothing waits')
    expect(status).toContain('No chat')

    // The key of a project names Cmd, and shows only while Cmd is held.
    expect([...container.querySelectorAll('.mw-key')].map((e) => e.textContent)).toEqual(['⌘1', '⌘2'])
    const mw = container.querySelector('.mw')!
    expect(mw.hasAttribute('data-keys')).toBe(false)
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Meta', metaKey: true })))
    expect(mw.hasAttribute('data-keys')).toBe(true)
    act(() => void window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Meta', metaKey: false })))
    expect(mw.hasAttribute('data-keys')).toBe(false)

    const find = async (text: string): Promise<void> => {
      await act(async () => root.render(<><Workspace project={ledger} /><Search projectId="ledger" /></>))
      useStore.setState({ palette: true })
      await act(async () => new Promise((done) => setTimeout(done, 0)))
      const input = container.querySelector<HTMLInputElement>('.mw-search input')!
      expect(document.activeElement).toBe(input)
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await act(async () => void input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
      expect(useStore.getState().palette).toBe(false)
      await show(ledger)
    }
    await find('harness/slices')
    expect(useStore.getState().pendingFolder).toBe('.harness/slices')
    expect(useChats.getState().focus).toBe('files')
    useStore.setState({ pendingFolder: null })
    await find('invoice')
    expect(useStore.getState().pendingFile).toEqual({ path: 'billing/invoice.ts', line: undefined })
    await find('bea')
    expect(useStore.getState().openId).toBe('beacon')
  })
})
