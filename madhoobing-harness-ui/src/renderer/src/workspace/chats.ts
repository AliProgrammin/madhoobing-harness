// The page's picture of the agent chats (Claude and Codex). The sessions live in the main process; this keeps
// what the screen needs around them: the chat that shows in each project, the draft of each
// chat, and the picks on an open question card. A project switch changes none of it. The main
// process saves the drafts and the chat that shows, so they come back after a restart.
//
// While the agent works, Enter queues the draft: it stays in the composer, and it sends when the
// turn ends. So a queued message is never lost: until it sends, it is the saved draft.
import { create } from 'zustand'
import { type AgentKind, type ChatView, type QuestionReply } from '@shared/chat'
import type { Res } from '@shared/api'
import type { WaitTarget } from '@shared/types'
import { defaultLayout, layoutFrom, setTerminal, showTool, type Layout, type PanelId } from '@shared/layout'
import { defaultParts, foldPart, isFolded, partsFrom, type Parts } from '@shared/parts'
import { NO_HINT, hintAfter, stageEvents, type Hint, type StageEvent } from '@shared/follow'
import { planMessage, sentMessage, type SentQuestions } from '@shared/ask'
import { chatFrom, type ChatSetting, type PagePlace } from '@shared/t3'
import { CAPTAIN } from '@shared/captain'
import { useStore } from '../store'
import { look, session } from '../editor/model'
import { openThread, shownThread, t3Active, useT3 } from './t3'

const CHAT_VIEW = 'harness:chat'
const PARTS_KEY = 'harness:parts'

function storedParts(): Parts {
  try {
    return partsFrom(JSON.parse(localStorage.getItem(PARTS_KEY) ?? 'null'))
  } catch {
    return defaultParts()
  }
}

function storedChatView(): ChatSetting | null {
  try {
    return chatFrom(localStorage.getItem(CHAT_VIEW))
  } catch {
    return null
  }
}

export interface ChatState {
  /** F175: the setting "Chat", T3 Code or the Harness chat. Null until the user chooses: then
   *  the main process says the default (T3 Code where it can run). */
  chatView: ChatSetting | null
  views: Record<string, ChatView>
  /** The chat that shows, per project id. */
  current: Record<string, string>
  drafts: Record<string, string>
  /** The picks and the Other text on an open question card, per question id. */
  replies: Record<string, QuestionReply>
  /** Why the last call failed, per chat. */
  errors: Record<string, string>
  /** The stage of each chat, by chat key. A project with no chat keeps one under its project
   *  id, for this run of the app only. */
  layouts: Record<string, Layout>
  /** The panel the user works in now. Its frame has the accent color. */
  focus: PanelId
  /** The order of the projects, the chat and the stage, the folded ones, and the tab of the
   *  chat part. */
  parts: Parts
  /** The chip of each chat, by chat key. */
  hints: Record<string, Hint>
  /** The chats whose draft sends when the turn of the agent ends. */
  queued: Record<string, boolean>
  /** The cards that the user answered. They go from the screen at once, before the main
   *  process says so. */
  answered: Record<string, boolean>
  /** The tab of the Terminal panel, per project id. */
  termTab: Record<string, TermTab>
  /** F162: the Work panel shows a list or a board, per project id. A list when none is set. */
  workView: Record<string, 'list' | 'board'>
  /** F162: the slice whose Try it steps show beside the Browser panel, per project id. */
  trying: Record<string, string>

  setChatView: (view: ChatSetting) => void
  setParts: (parts: Parts) => void
  /** Take the chip of a chat away, all of it or the part of one tool. */
  clearHint: (key: string, part?: 'files' | 'run') => void
  load: () => Promise<void>
  apply: (view: ChatView) => void
  /** A new chat with an agent, Claude when none is given. */
  create: (projectId: string, agent?: AgentKind) => Promise<void>
  select: (projectId: string, key: string) => void
  setDraft: (key: string, text: string) => void
  send: (key: string) => Promise<void>
  /** Keep the draft in the composer and do not send it when the turn ends. */
  unqueue: (key: string) => void
  setReply: (askId: string, reply: QuestionReply) => void
  answer: (key: string, askId: string, reply: QuestionReply | string | null) => Promise<void>
  cancel: (key: string) => Promise<void>
  setLayout: (key: string, layout: Layout) => void
}

// Track only outstanding sends. Retyping the same words is still a new draft.
const pendingSends = new Map<string, { edited: boolean }>()

async function chatRequest<T>(request: () => Promise<Res<T>>): Promise<Res<T>> {
  try {
    return await request()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export const useChats = create<ChatState>((set, get) => ({
  chatView: storedChatView(),
  views: {},
  current: {},
  drafts: {},
  replies: {},
  errors: {},
  layouts: {},
  focus: 'chat',
  parts: storedParts(),
  hints: {},
  queued: {},
  answered: {},
  termTab: {},
  workView: {},
  trying: {},

  setParts: (parts) => {
    try {
      localStorage.setItem(PARTS_KEY, JSON.stringify(parts))
    } catch {
      /* a page with no storage keeps the parts for this visit */
    }
    set({ parts })
  },

  clearHint: (key, part) =>
    set((s) => {
      const now = s.hints[key]
      if (!now) return {}
      const next = part ? { ...now, [part]: part === 'files' ? [] : null } : NO_HINT
      const hints = { ...s.hints }
      if (next.files.length || next.run) hints[key] = next
      else delete hints[key]
      return { hints }
    }),

  // The T3 Code server keeps running after a switch to the Harness chat, so a thread that works
  // goes on, and its waits stay in Needs you.
  setChatView: (view) => {
    try {
      localStorage.setItem(CHAT_VIEW, view)
    } catch {
      /* a page with no storage keeps the choice for this visit */
    }
    set({ chatView: view })
  },

  load: async () => {
    const before = get().views
    const [r, saved] = await Promise.all([window.harness.chat.list(), window.harness.chat.memory()])
    if (!r.ok) return
    set((s) => {
      const views = { ...s.views }
      // A reply or streamed change can arrive while this snapshot is in flight.
      for (const v of r.data) {
        if (!pendingSends.has(v.key) && s.views[v.key] === before[v.key]) views[v.key] = v
      }
      // What the user typed in this window wins over the saved copy.
      if (!saved.ok) return { views }
      const layouts = Object.fromEntries(Object.entries(saved.data.layouts ?? {}).map(([k, l]) => [k, layoutFrom(l)]))
      return {
        views,
        drafts: { ...saved.data.drafts, ...s.drafts },
        current: { ...saved.data.current, ...s.current },
        layouts: { ...layouts, ...s.layouts },
      }
    })
  },

  // The turn ended: a queued draft sends now. A chat that cannot run keeps the draft.
  apply: (view) => {
    const was = get().views[view.key]
    set((s) => ({ views: { ...s.views, [view.key]: view } }))
    if (was) nameTools(view, stageEvents(was.items, view.items))
    if (!get().queued[view.key]) return
    if (view.status === 'failed') return get().unqueue(view.key)
    if (was && busy(was) && view.status === 'ready' && !view.ask) {
      get().unqueue(view.key)
      void get().send(view.key)
    }
  },

  // A new chat starts with Chat and Work; the other panels open on a click (F172).
  create: async (projectId, agent = 'claude') => {
    const layout = defaultLayout()
    const r = await window.harness.chat.create(projectId, layout, agent)
    if (!r.ok) {
      set((s) => ({ errors: { ...s.errors, [projectId]: r.error } }))
      return
    }
    get().apply(r.data)
    set((s) => ({ current: { ...s.current, [projectId]: r.data.key }, layouts: { ...s.layouts, [r.data.key]: layout } }))
  },

  select: (projectId, key) => {
    if (get().current[projectId] === key) return
    set((s) => ({ current: { ...s.current, [projectId]: key } }))
    void window.harness.chat.setCurrent(projectId, key)
  },

  setDraft: (key, text) => {
    const pending = pendingSends.get(key)
    if (pending) pending.edited = true
    set((s) => ({ drafts: { ...s.drafts, [key]: text } }))
    void window.harness.chat.setDraft(key, text)
  },

  send: async (key) => {
    const text = (get().drafts[key] ?? '').trim()
    if (!text || pendingSends.get(key)?.edited === false) return
    const view = get().views[key]
    if (view && busy(view)) {
      set((s) => ({ queued: { ...s.queued, [key]: true } }))
      return
    }
    const pending = { edited: false }
    pendingSends.set(key, pending)
    const r = await chatRequest(() => window.harness.chat.send(key, text))
    if (pendingSends.get(key) !== pending) return
    pendingSends.delete(key)
    if (!r.ok) {
      set((s) => ({ errors: { ...s.errors, [key]: r.error } }))
      return
    }
    set((s) => {
      const errors = { ...s.errors }
      delete errors[key]
      return { drafts: pending.edited ? s.drafts : { ...s.drafts, [key]: '' }, errors }
    })
    // A streamed update may already have advanced the turn beyond this reply.
    if (get().views[key] === view) get().apply(r.data)
  },

  unqueue: (key) =>
    set((s) => {
      if (!s.queued[key]) return {}
      const queued = { ...s.queued }
      delete queued[key]
      return { queued }
    }),

  setReply: (askId, reply) => set((s) => ({ replies: { ...s.replies, [askId]: reply } })),

  // The card goes at once. When the main process refuses the answer, it comes back.
  answer: async (key, askId, reply) => {
    set((s) => ({ answered: { ...s.answered, [askId]: true } }))
    const r = await chatRequest(() => window.harness.chat.answer(key, askId, reply))
    set((s) => {
      if (!r.ok) {
        const answered = { ...s.answered }
        delete answered[askId]
        return { answered, errors: { ...s.errors, [key]: r.error } }
      }
      const replies = { ...s.replies }
      const errors = { ...s.errors }
      delete replies[askId]
      delete errors[key]
      return { replies, errors }
    })
  },

  cancel: async (key) => {
    const r = await window.harness.chat.cancel(key)
    if (!r.ok) set((s) => ({ errors: { ...s.errors, [key]: r.error } }))
  },

  // A drag changes the layout many times a second: the main process gets the last one.
  setLayout: (key, layout) => {
    set((s) => ({ layouts: { ...s.layouts, [key]: layout } }))
    if (!get().views[key]) return
    clearTimeout(layoutTimers.get(key))
    layoutTimers.set(key, setTimeout(() => {
      layoutTimers.delete(key)
      void window.harness.chat.setLayout(key, get().layouts[key])
    }, 250))
  },
}))

// A project opens some seconds before its first T3 Code thread is there. A tool that the user opened in
// that time, such as a question page, stays when the thread comes.
useT3.subscribe(({ snap }, before) => {
  if (!snap || snap === before.snap) return
  for (const id of new Set(snap.threads.flatMap((t) => t.projectId ?? []))) {
    const { [`t3:${id}`]: early, ...layouts } = useChats.getState().layouts
    if (early) useChats.setState({ layouts: { [`t3:${shownThread(snap, id)!.id}`]: early, ...layouts } })
  }
})

const layoutTimers = new Map<string, ReturnType<typeof setTimeout>>()
/** When each command of the agent started, by tool id, for the head of the Terminal. */
const runStarts = new Map<string, number>()

/** When a command of the agent started, as this window saw it, or null. */
export function runStartedAt(id: string): number | null {
  return runStarts.get(id) ?? null
}

/** F173: a chip in the chat names the tool that shows what the agent did. */
function nameTools(view: ChatView, events: StageEvent[]): void {
  if (!events.length) return
  for (const e of events) if (e.kind === 'run-start') runStarts.set(e.id, Date.now())
  useChats.setState((s) => ({ hints: { ...s.hints, [view.key]: events.reduce(hintAfter, s.hints[view.key] ?? NO_HINT) } }))
}

/** The tabs of the Terminal panel: the commands of the agent in the chat, the shell of the chat,
 *  and the herdr terminal of the project. */
export type TermTab = 'agent' | 'shell' | 'project'

/** True while the agent starts or works on a message. */
export function busy(view: ChatView): boolean {
  return view.status === 'working' || view.status === 'starting'
}

/** The card that waits on the user, unless the user answered it a moment ago. */
export function askOf(s: Pick<ChatState, 'answered'>, view: ChatView): ChatView['ask'] {
  return view.ask && !s.answered[view.ask.id] ? view.ask : null
}

/** A path of a tool call relative to its project folder, or null when it is outside. */
export function relPath(projectId: string, file: string): string | null {
  const root = useStore.getState().projects.find((p) => p.id === projectId)?.path
  if (!root) return null
  const base = root.endsWith('/') ? root : `${root}/`
  if (file.startsWith(base)) return file.slice(base.length)
  // macOS gives a temp folder as /private/var or /var: both name the same folder.
  const alt = base.startsWith('/private/') ? base.slice('/private'.length) : `/private${base}`
  if (file.startsWith(alt)) return file.slice(alt.length)
  return file.startsWith('/') ? null : file
}

/** Open a file of a tool call in the Files panel, at its line. */
export function openInFiles(projectId: string, file: string, line?: number | null): void {
  const rel = relPath(projectId, file)
  if (rel === null) return
  useStore.getState().set('pendingFile', line ? { path: rel, line } : { path: rel })
}

/** Show the change of a file in the Changes tab. */
export function openInChanges(projectId: string, file: string): void {
  const rel = relPath(projectId, file)
  if (rel === null) return
  session(projectId).listed = 'changes'
  void look(session(projectId), rel)
  reveal(projectId, 'changes')
}

/** F162: show the Try it steps of a slice beside the Browser panel. */
export function tryWork(projectId: string, id: string): void {
  useChats.setState((s) => ({ trying: { ...s.trying, [projectId]: id } }))
  reveal(projectId, 'browser', 'You clicked Try it, so the stage shows the app and the steps.')
}

/** Close the Try it steps of a project. */
export function stopTrying(projectId: string): void {
  useChats.setState((s) => {
    const trying = { ...s.trying }
    delete trying[projectId]
    return { trying }
  })
}

/** Show a tab of the Terminal panel. */
export function showTerminal(projectId: string, tab: TermTab): void {
  useChats.setState((s) => ({ termTab: { ...s.termTab, [projectId]: tab } }))
  reveal(projectId, 'terminal')
}

/** Show the terminal of a project in the chat part, on the pane that asks: the given one, else the
 *  first one that waits. */
export async function openPane(projectId: string, paneId?: string): Promise<void> {
  const pane = paneId ?? useStore.getState().states[projectId]?.panes.find((p) => p.state === 'blocked')?.id
  if (pane) await window.harness.herdr.focus(pane)
  const s = useChats.getState()
  s.setParts(foldPart({ ...s.parts, chatTab: 'terminal' }, 'chat', false))
  useChats.setState((x) => ({ termTab: { ...x.termTab, [projectId]: 'project' }, focus: 'terminal' }))
}

/** The chats of one project, in the order of the rail. */
export function chatsOf(views: Record<string, ChatView>, projectId: string): ChatView[] {
  return Object.values(views).filter((v) => v.projectId === projectId)
}

/** The chat that shows in a project: the last one the user opened, else the newest. */
export function shownChat(views: Record<string, ChatView>, current: Record<string, string>, projectId: string): ChatView | null {
  const own = chatsOf(views, projectId)
  return own.find((v) => v.key === current[projectId]) ?? own[own.length - 1] ?? null
}

/** The key of the layout that shows in a project: its shown chat, else the project. */
export function shownKey(s: Pick<ChatState, 'views' | 'current'>, projectId: string): string {
  // F175: with T3 Code in the chat column, each T3 Code thread has its own stage, for this run
  // of the app.
  const t3 = useT3.getState().snap
  if (t3Active(useChats.getState().chatView, t3)) return `t3:${shownThread(t3, projectId)?.id ?? projectId}`
  const own = Object.values(s.views).filter((v) => v.projectId === projectId)
  return (own.find((v) => v.key === s.current[projectId]) ?? own[own.length - 1])?.key ?? projectId
}

export function layoutOf(s: Pick<ChatState, 'layouts'>, key: string): Layout {
  return s.layouts[key] ?? defaultLayout()
}

/** Show the chat part on its chat tab. */
export function showChat(): void {
  const s = useChats.getState()
  s.setParts(foldPart({ ...s.parts, chatTab: 'chat' }, 'chat', false))
  useChats.setState({ focus: 'chat' })
}

/** Show a panel of a project in the stage of its shown chat, and put the focus on it. A folded
 *  part opens for it. The Terminal shows where the user has it: in the chat part or under the
 *  stage. With `why`, a line on the stage says why it moved, and Back (Esc) shows the tool
 *  before. The chip of a tool goes once the tool shows. */
export function reveal(projectId: string, id: PanelId, why?: string): void {
  if (id === 'chat') return showChat()
  const s = useChats.getState()
  const key = shownKey(s, projectId)
  const now = layoutOf(s, key)
  if (id === 'terminal' && s.parts.chatTab === 'terminal') s.setParts(foldPart(s.parts, 'chat', false))
  else {
    s.setParts(foldPart(s.parts, 'stage', false))
    s.setLayout(key, id === 'terminal' ? setTerminal(now, true) : showTool(now, id, why))
  }
  if (id === 'changes') s.clearHint(key, 'files')
  if (id === 'terminal') s.clearHint(key, 'run')
  useChats.setState({ focus: id })
}

const STATUS: Record<ChatView['status'], string> = {
  idle: 'Not started',
  starting: 'Starting',
  ready: 'Ready',
  working: 'Working',
  failed: 'Stopped',
}

/** The state of a chat in words. A saved chat from before a restart starts again with the
 *  next message. */
export function statusText(view: ChatView): string {
  if (view.ask && !useChats.getState().answered[view.ask.id]) return 'Waiting on you'
  if (view.status === 'idle' && view.items.length) return 'Continues when you send'
  return STATUS[view.status]
}

/** Open a chat, in its own project. */
export function openChat(projectId: string, key: string): void {
  showChat()
  if (key.startsWith('t3:')) return openThread(projectId, key.slice(3))
  useChats.getState().select(projectId, key)
  if (projectId !== useStore.getState().openId) void useStore.getState().open(projectId)
}

/** Open what a notification names: the chat that asks, the page of a plan or of the questions, or the
 *  terminal of an agent. */
export function openTarget(target: WaitTarget): void {
  const store = useStore.getState()
  if (!store.projects.some((p) => p.id === target.projectId) && target.projectId !== CAPTAIN) return
  store.set('palette', false)
  if (target.kind === 'chat' && target.chat) return openChat(target.projectId, target.chat)
  void openHere(target)
}

async function openHere({ projectId: id, kind }: WaitTarget): Promise<void> {
  const store = useStore.getState()
  if (id !== store.openId) await store.open(id)
  if (kind === 'plan') return openPlan(id)
  if (kind === 'question') return openQuestionPage(id)
  await openPane(id)
}

/** The page of the plan that waits, else the page of all questions. */
export async function openPlan(projectId: string): Promise<void> {
  const url = useStore.getState().states[projectId]?.review?.url
  return url ? openPage(projectId, url) : openQuestionPage(projectId)
}

/** Show a page in the Browser of a project, or in the default browser when the user chose that
 *  in the settings. `place` is a choice for this one page. */
export async function openPage(projectId: string, url: string, ...place: [PagePlace?]): Promise<void> {
  const r = await window.harness.browser.open(url, projectId, ...place)
  if (!r.ok) return useStore.getState().warn(r.error)
  if (!r.data) return useStore.getState().say('Opened in your default browser')
  reveal(projectId, 'browser')
}

/** The user sent the question page. The answers are in the slices. With T3 Code as the chat, one
 *  agent starts with all of them. */
export async function questionsSent(sent: SentQuestions): Promise<void> {
  const store = useStore.getState()
  const name = store.projects.find((p) => p.id === sent.projectId)?.name ?? 'the project'
  void store.refresh(sent.projectId)
  const message = sentMessage(sent)
  if (!message) {
    if (sent.later.length) store.say(`The questions of ${name} are in Work, under Later. Answer them there when you want.`)
    return
  }
  const n = sent.answered.length
  const saved = sent.decision === 'approved' ? 'Approved.' : n ? `${n} ${n === 1 ? 'answer' : 'answers'} saved.` : 'Your comments arrived.'
  if (!t3Active(useChats.getState().chatView, useT3.getState().snap)) return store.say(`${saved} The next agent in ${name} continues with them.`)
  const told = await window.harness.t3.tell(sent.projectId, message)
  if (told.ok) store.say(`${saved} An agent continues in ${name}.`, { label: 'Open the chat', run: () => openChat(sent.projectId, `t3:${told.data}`) })
  else store.warn(`${saved} But no agent started: ${told.error}`)
}

/** A message for the chat that is open in the project, as if the user typed it there. Gives the reason when
 *  no chat took it. */
export async function askOpenChat(projectId: string, text: string): Promise<string | null> {
  const snap = useT3.getState().snap
  if (t3Active(useChats.getState().chatView, snap)) {
    const open = shownThread(snap, projectId)?.id
    // A project that opened a moment ago makes its first chat now: take that one, not a second one.
    const first = open ? null : await window.harness.t3.ensure(projectId)
    if (first && !first.ok) return first.error
    const told = await window.harness.t3.tell(projectId, text, open ?? first?.data)
    if (!told.ok) return told.error
    if (told.data !== open) openThread(projectId, told.data)
  } else {
    const shown = (): ChatView | null => shownChat(useChats.getState().views, useChats.getState().current, projectId)
    if (!shown()) await useChats.getState().create(projectId)
    const view = shown()
    if (!view) return useChats.getState().errors[projectId] ?? 'No chat started.'
    if (busy(view)) return 'The chat works on another message. Send this when it is done.'
    const sent = await chatRequest(() => window.harness.chat.send(view.key, text))
    if (!sent.ok) return sent.error
    useChats.getState().apply(sent.data)
  }
  const { parts } = useChats.getState()
  if (isFolded(parts, 'chat') || parts.chatTab !== 'chat') useStore.getState().say('The chat has your message.', { label: 'Show the chat', run: showChat })
  return null
}

/** One question alone is not worth a stop: an agent makes a plan of it, with every decision that it needs. */
export async function askForPlan(projectId: string): Promise<boolean> {
  const store = useStore.getState()
  const name = store.projects.find((p) => p.id === projectId)?.name ?? 'the project'
  const told = await window.harness.t3.tell(projectId, planMessage())
  if (told.ok) store.say(`An agent makes the plan of ${name}. It shows here when it is ready.`, { label: 'Open the chat', run: () => openChat(projectId, `t3:${told.data}`) })
  else store.warn(`No agent started: ${told.error}`)
  return told.ok
}

/** The project and the tab that the user looks at. */
function place(): string {
  const s = useChats.getState()
  const id = useStore.getState().openId ?? ''
  return `${id} ${layoutOf(s, shownKey(s, id)).tab}`
}

/** The question page of a project, in Interrogator. When it cannot open, the app asks one question at a
 *  time in its own view. The page needs a moment: a user who went on to other work stays there. */
export async function openQuestionPage(projectId: string): Promise<void> {
  const store = useStore.getState()
  // The page runs on this computer, so a phone answers one question at a time.
  if (window.harness.platform === 'web') return store.set('asking', { projectId })
  store.say('Opening the question page in Interrogator...')
  const from = place()
  const live = await window.harness.interrogator.questions(projectId)
  if (!live.ok) {
    store.say('Interrogator did not start, so you can answer here, one question at a time.')
    return store.set('asking', { projectId })
  }
  // The user can have half an answer on the page: a reload would lose it.
  const now = await window.harness.preview.current(projectId)
  const show = (): unknown => (now.ok && now.data.startsWith(live.data.url) ? reveal(projectId, 'browser') : openPage(projectId, live.data.url))
  if (place() !== from) return store.say('The question page is ready.', { label: 'Open it', run: () => void show() })
  await show()
}
