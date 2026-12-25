// The agent chats of the new workspace, and the Claude link over the Agent Client Protocol (ACP).
//
// The chats live here in the main process, keyed by project and chat: the page only shows them,
// so a project switch on the screen never stops a session. Each chat has one agent. While it
// runs, the chat holds one link to it (chat-link.ts): Claude through ACP (this file), Codex
// through the Codex app server (codex.ts). The chat owns the lines, the cards, the saves and
// the notifications, so the page shows one chat model for both agents.
//
// Each Claude chat runs its own copy of the official Claude ACP adapter
// (@agentclientprotocol/claude-agent-acp) over stdin and stdout, with one ACP session in it.
// The adapter runs Claude Code through the Claude Agent SDK, so it uses the Claude login of
// this machine.
//
// The client says it can show forms. Then the adapter turns Claude's question tool into an
// `elicitation/create` request with Claude's own choices and an "Other" box, and gives the
// answer back to the tool in the same session.
//
// The client also says that it shows command output (`_meta.terminal_output_delta`, the
// terminal extension of the adapter). Then each command of Claude sends its output while it
// runs, and the chat shows it live (shared/chat.ts). Claude Code runs the command itself: the
// client offers no ACP `terminal/*` methods. Each tool call shows its input, its result and
// the diff of each file it changes. A permission request shows as a card with the agent's own
// options. Stop sends `session/cancel`: the turn ends, a card that waits closes as cancelled,
// and the next message continues the same session.
//
// Each chat is saved in the user data folder (core/chat-disk.ts): its agent, its lines, its
// draft and its session id. After a restart the first message starts the agent again and
// continues the same session (`session/resume` for Claude, `thread/resume` for Codex). When the
// agent cannot continue it, the chat says so and starts a new conversation under the old lines.
import { spawn, type ChildProcess } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { Readable, Writable } from 'node:stream'
import { PROTOCOL_VERSION, client as acpClient, methods, ndJsonStream } from '@agentclientprotocol/sdk/unstable'
import * as registry from './registry.js'
import * as disk from './chat-disk.js'
import { host } from './host.js'
import { codexLink } from './codex.js'
import { START_TIMEOUT, STOPPED, lastError, sentence, type Link, type LinkHost, type TurnEnd } from './chat-link.js'
import { layoutFrom, type Layout } from '../shared/layout.js'
import {
  agentName,
  applyUpdate,
  cardFromElicitation,
  chatKey,
  permissionCard,
  replySummary,
  responseFromReply,
  stopTools,
  type AgentKind,
  type ChatAsk,
  type ChatView,
  type QuestionReply,
} from '../shared/chat.js'

type Connection = ReturnType<ReturnType<typeof acpClient>['connect']>

interface Open {
  ask: ChatAsk
  resolve: (reply: unknown) => void
}

interface Live {
  view: ChatView
  agent: AgentKind
  cwd: string
  createdAt: number
  draft: string
  /** The saved session of a chat from before a restart. The next start continues it. */
  resumeId: string | null
  /** The panels of the chat, or null for the default layout. */
  layout: Layout | null
  /** The link to the agent while it runs. */
  link: Link | null
  sessionId: string | null
  starting: Promise<boolean> | null
  /** The questions and permissions that wait on the user, oldest first. The card shows the
   *  first one. */
  open: Open[]
  /** The user pressed Stop in this turn. */
  cancelled: boolean
}

const chats = new Map<string, Live>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
/** The chat that shows when a project opens, by project id. */
const current = new Map<string, string>()
/** The project folders whose chats have changes that are not on disk yet, by project id. */
const dirty = new Map<string, string>()
let saveTimer: ReturnType<typeof setTimeout> | null = null
let restored: Promise<void> | null = null
/** The app quits: what is on disk now stays. */
let quitting = false
/** The chat that the page shows now, as the page reports it. Null when no chat shows. */
let viewingChat: string | null = null
let seq = 0

/** The adapter's own entry. `HARNESS_ACP_ENTRY` replaces it for the check of the fallback. */
export function adapterEntry(): string {
  if (process.env.HARNESS_ACP_ENTRY) return process.env.HARNESS_ACP_ENTRY
  const require = createRequire(import.meta.url)
  return path.join(path.dirname(require.resolve('@agentclientprotocol/claude-agent-acp/package.json')), 'dist', 'index.js')
}

/** The keys of a Claude Code session that started this app. A chat is its own session, so
 *  they stay out. The login and the provider settings stay in. */
const KEEP = new Set(['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_EXECUTABLE', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY'])

export function adapterEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined) continue
    if (k === 'CLAUDECODE' || k === 'CLAUDE_PID' || (k.startsWith('CLAUDE_CODE_') && !KEEP.has(k))) continue
    env[k] = v
  }
  return { ...env, HARNESS_UI: '1' }
}

/** Push the picture of a chat to the page. Streamed text comes in many small parts, so
 *  the pushes of one chat are joined. A card that closes goes to the page `now`. */
function emit(live: Live, now = false): void {
  live.view = { ...live.view, ask: live.open[0]?.ask ?? null }
  persist(live)
  const key = live.view.key
  if (now) {
    clearTimeout(timers.get(key))
    timers.delete(key)
    host().send('chat:changed', live.view)
    return
  }
  if (timers.has(key)) return
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key)
      host().send('chat:changed', live.view)
    }, 40),
  )
}

/* ── saved chats ─────────────────────────────────────────────────────── */

/** Mark the project of a chat for a save. The saves of half a second are joined, because
 *  streamed text changes a chat many times a second. */
function persist(live: Live): void {
  if (quitting) return
  dirty.set(live.view.projectId, live.cwd)
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    flush()
  }, 500)
}

function savedOf(projectId: string, projectPath: string): disk.SavedProject {
  const own = [...chats.values()].filter((l) => l.view.projectId === projectId)
  return {
    version: 1,
    path: projectPath,
    current: chats.get(current.get(projectId) ?? '')?.view.chatId ?? null,
    chats: own.map((l) => ({
      chatId: l.view.chatId,
      agent: l.agent,
      title: l.view.title,
      sessionId: l.sessionId ?? l.resumeId,
      items: l.view.items,
      draft: l.draft,
      createdAt: l.createdAt,
      layout: l.layout,
    })),
  }
}

/** Write each project that changed. The app calls it at quit too. */
export function flush(): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  for (const [projectId, projectPath] of [...dirty]) {
    dirty.delete(projectId)
    try {
      disk.writeNow(savedOf(projectId, projectPath))
    } catch {
      /* a full disk must not stop the chat; the next change tries again */
    }
  }
}

/** Read the saved chats of every project once, before the first call that needs them. */
function restore(): Promise<void> {
  restored ??= (async () => {
    for (const p of await registry.list()) {
      const saved = await disk.read(p.path)
      for (const c of saved.chats) {
        const key = chatKey(p.id, c.chatId)
        if (chats.has(key)) continue
        const view: ChatView = { key, projectId: p.id, chatId: c.chatId, agent: c.agent, title: c.title, cwd: p.path, status: 'idle', error: null, items: c.items, ask: null }
        chats.set(key, fresh(view, p.path, { createdAt: c.createdAt, draft: c.draft, resumeId: c.sessionId, layout: c.layout }))
      }
      if (saved.current && !current.has(p.id)) current.set(p.id, chatKey(p.id, saved.current))
    }
  })().catch(() => undefined)
  return restored
}

function fresh(view: ChatView, cwd: string, saved: { createdAt: number; draft: string; resumeId: string | null; layout: Layout | null }): Live {
  return { view, agent: view.agent ?? 'claude', cwd, ...saved, link: null, sessionId: null, starting: null, open: [], cancelled: false }
}

function change(live: Live, patch: Partial<ChatView>): void {
  live.view = { ...live.view, ...patch }
  emit(live)
}

function say(live: Live, text: string): void {
  change(live, { items: [...live.view.items, { kind: 'notice', text }] })
}

function get(key: string): Live {
  const live = chats.get(key)
  if (!live) throw new Error('That chat is not open.')
  return live
}

/** Show a card and wait for the user. A request that the agent withdraws closes its card. */
function waitOnUser(live: Live, ask: ChatAsk, signal?: AbortSignal): Promise<unknown> {
  return new Promise((resolve) => {
    const entry: Open = { ask, resolve }
    const close = (reply: unknown): void => {
      live.open = live.open.filter((o) => o !== entry)
      emit(live, true)
      resolve(reply)
    }
    entry.resolve = close
    signal?.addEventListener(
      'abort',
      () => {
        if (!live.open.includes(entry)) return
        live.view = { ...live.view, items: [...live.view.items, { kind: 'notice', text: `${agentName(live.view)} withdrew the question.` }] }
        close(null)
      },
      { once: true },
    )
    live.open.push(entry)
    emit(live)
    void notifyAsk(live, ask)
  })
}

/** One notification for a new question or permission request of a chat that is not on the
 *  screen. A click on it opens that chat (main/index.ts, `notify:open`). The chat is on the
 *  screen when the page shows it and the window is in front. */
async function notifyAsk(live: Live, ask: ChatAsk): Promise<void> {
  const h = host()
  if (!h.notify) return
  if (viewingChat === live.view.key && h.viewing?.() != null) return
  const name = (await registry.get(live.view.projectId).catch(() => undefined))?.name ?? 'A project'
  if (!live.open.some((o) => o.ask.id === ask.id)) return
  const agent = agentName(live.view)
  const question = ask.kind === 'question'
    ? ask.card.message || ask.card.questions[0]?.text || `${agent} asks a question.`
    : ask.card.title
  try {
    h.notify({
      id: `${live.view.key}:${ask.id}`,
      projectId: live.view.projectId,
      kind: 'chat',
      chat: live.view.key,
      project: `${name}: ${ask.kind === 'question' ? `${agent} asks` : `${agent} asks for permission`}`,
      work: live.view.title,
      question: question.replace(/\s+/g, ' ').trim().slice(0, 200),
    })
  } catch {
    /* a notification that the system refuses must not stop the chat */
  }
}

/** Stop the agent of a chat and say why. The chat stays, with the reason. */
function fail(live: Live, reason: string): void {
  // The link stops first, so a card that closes now sends nothing to the agent.
  const link = live.link
  live.link = null
  link?.stop()
  for (const o of [...live.open]) o.resolve(null)
  live.open = []
  // The next start continues the same conversation.
  live.resumeId = live.sessionId ?? live.resumeId
  live.sessionId = null
  live.starting = null
  change(live, { status: 'failed', error: reason, items: stopTools(live.view.items) })
}

/** The link of a chat to its agent, with what the chat gives it. */
function makeLink(live: Live): Link {
  let link: Link | null = null
  const h: LinkHost = {
    cwd: live.cwd,
    items: () => live.view.items,
    setItems: (items) => {
      if (items !== live.view.items) change(live, { items })
    },
    say: (text) => say(live, text),
    ask: (ask, signal) => waitOnUser(live, { ...ask, id: `a${++seq}` }, signal),
    answered: (text) => change(live, { items: [...live.view.items, { kind: 'answer', text }] }),
    continueWith: (text) => {
      if (live.link !== link || live.view.status !== 'ready') return false
      change(live, { status: 'working', error: null })
      void turn(live, text)
      return true
    },
    died: (reason) => {
      if (live.link === link) fail(live, reason)
    },
  }
  link = live.agent === 'codex' ? codexLink(h) : claudeLink(h)
  return link
}

async function start(live: Live): Promise<boolean> {
  change(live, { status: 'starting', error: null })
  const link = makeLink(live)
  live.link = link
  try {
    live.sessionId = await link.start(live.resumeId)
    live.resumeId = null
    change(live, { status: 'ready', error: null })
    return true
  } catch (err: any) {
    if (live.link === link && live.view.status !== 'failed') fail(live, err?.message ?? String(err))
    return false
  }
}

async function ready(live: Live): Promise<boolean> {
  if (live.link && live.sessionId) return true
  if (!live.starting) live.starting = start(live).finally(() => (live.starting = null))
  return live.starting
}

async function turn(live: Live, text: string): Promise<void> {
  if (!(await ready(live))) return
  const name = agentName(live.view)
  live.cancelled = false
  change(live, { status: 'working' })
  try {
    const end: TurnEnd = await live.link!.prompt(text)
    // A tool line that never got its end stopped with the turn.
    live.view = { ...live.view, items: stopTools(live.view.items) }
    if (end === 'cancelled' || live.cancelled) say(live, `You stopped ${name}. Send a message to continue.`)
    else if (end !== 'end_turn') say(live, `${name} stopped: ${end.replace(/_/g, ' ')}.`)
    if (live.view.status === 'working') change(live, { status: 'ready' })
  } catch (err: any) {
    if (live.view.status === 'failed') return
    live.view = { ...live.view, items: stopTools(live.view.items) }
    say(live, `The message did not complete. ${err?.message ?? err}`)
    change(live, { status: 'ready' })
  } finally {
    live.cancelled = false
  }
}

/* ── the Claude link ─────────────────────────────────────────────────── */

/** Continue a saved session in a new adapter. The answer is null when the session runs again,
 *  else the reason in words. The adapter keeps the conversation of Claude Code on disk;
 *  `session/resume` opens it with no replay, because the chat keeps its own lines. */
async function resume(conn: Connection, init: { agentCapabilities?: { sessionCapabilities?: { resume?: unknown } | null } | null }, sessionId: string, cwd: string): Promise<string | null> {
  if (!init.agentCapabilities?.sessionCapabilities?.resume) return 'this Claude adapter cannot resume a conversation.'
  try {
    await conn.agent.request(methods.agent.session.resume, { sessionId, cwd, mcpServers: [] })
    return null
  } catch (err) {
    return sentence(err)
  }
}

function claudeLink(h: LinkHost): Link {
  let child: ChildProcess | null = null
  let conn: Connection | null = null
  let sessionId: string | null = null
  let stopping = false
  let stderr = ''

  const stop = (): void => {
    const c = child
    child = null
    conn = null
    if (!c || c.exitCode !== null) return
    stopping = true
    c.stdin?.end()
    c.kill('SIGTERM')
  }

  return {
    async start(resumeId) {
      let proc: ChildProcess
      try {
        proc = spawn(host().node, [adapterEntry()], { cwd: h.cwd, env: adapterEnv(host().nodeEnv), stdio: ['pipe', 'pipe', 'pipe'] })
      } catch (err: any) {
        throw new Error(`The Claude adapter did not start: ${err?.message ?? err}`)
      }
      child = proc
      proc.stderr?.setEncoding('utf8')
      proc.stderr?.on('data', (d: string) => {
        stderr = (stderr + d).slice(-4000)
      })
      proc.stdin?.on('error', () => undefined)
      const ended = new Promise<never>((_, reject) => {
        proc.once('error', (err) => reject(new Error(`The Claude adapter did not start: ${err.message}`)))
        proc.once('exit', (code, signal) => {
          const why = `The Claude adapter stopped (${code !== null ? `exit code ${code}` : signal}).`
          const tail = lastError(stderr)
          reject(new Error(tail ? `${why} ${tail}` : why))
        })
      })
      ended.catch((err: Error) => {
        if (child === proc && !stopping) h.died(err.message)
      })

      const c = acpClient({ name: 'harness' })
        .onNotification(methods.client.session.update, (ctx) => {
          if (ctx.params.sessionId !== sessionId) return
          h.setItems(applyUpdate(h.items(), ctx.params.update))
        })
        .onRequest(methods.client.session.requestPermission, async (ctx) => {
          const card = permissionCard(ctx.params)
          const reply = await h.ask({ kind: 'permission', card }, ctx.signal)
          const chosen = card.options.find((o) => o.id === reply)
          if (!ctx.signal.aborted && reply !== STOPPED) h.answered(chosen ? chosen.name : 'Cancelled')
          return chosen ? { outcome: { outcome: 'selected' as const, optionId: chosen.id } } : { outcome: { outcome: 'cancelled' as const } }
        })
        .onRequest(methods.client.elicitation.create, async (ctx) => {
          const card = cardFromElicitation(ctx.params)
          const reply = await h.ask({ kind: 'question', card }, ctx.signal)
          if (reply === STOPPED) return { action: 'cancel' as const }
          if (!ctx.signal.aborted) h.answered(replySummary(card, reply as QuestionReply | null))
          return responseFromReply(card, reply as QuestionReply | null)
        })
        .connect(ndJsonStream(Writable.toWeb(proc.stdin!) as WritableStream<Uint8Array>, Readable.toWeb(proc.stdout!) as unknown as ReadableStream<Uint8Array>))
      conn = c

      let timer: ReturnType<typeof setTimeout> | undefined
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Claude did not answer in 90 seconds.')), START_TIMEOUT)
      })
      try {
        const opened = (async () => {
          const init = await c.agent.request(methods.agent.initialize, {
            protocolVersion: PROTOCOL_VERSION,
            clientCapabilities: {
              fs: { readTextFile: false, writeTextFile: false },
              terminal: false,
              elicitation: { form: {} },
              // The terminal extension of the Claude adapter: the output of each command comes
              // while it runs, as more text for its tool line.
              _meta: { terminal_output_delta: true },
            },
            clientInfo: { name: 'harness', version: '1' },
          })
          if (resumeId) {
            const why = await resume(c, init, resumeId, h.cwd)
            if (!why) {
              h.say('Claude continues the earlier conversation.')
              return resumeId
            }
            h.say(`Claude could not continue the earlier conversation: ${why} This chat starts a new conversation. The messages above stay, but Claude does not know them.`)
          }
          const session = await c.agent.request(methods.agent.session.new, { cwd: h.cwd, mcpServers: [] })
          return session.sessionId
        })()
        sessionId = await Promise.race([opened, ended, late])
        return sessionId
      } catch (err: any) {
        // A closed pipe comes before the exit of the process, and the exit says more. Wait a
        // moment for it.
        const exit = await Promise.race([ended.catch((e: Error) => e.message), new Promise<null>((r) => setTimeout(() => r(null), 2000))])
        throw new Error(`Claude could not start in this chat. ${exit ?? err?.message ?? err}`)
      } finally {
        clearTimeout(timer)
      }
    },

    async prompt(text) {
      if (!conn || !sessionId) throw new Error('Claude does not run in this chat.')
      const result = await conn.agent.request(methods.agent.session.prompt, { sessionId, prompt: [{ type: 'text', text }] })
      return result.stopReason
    },

    async cancel() {
      if (conn && sessionId) await conn.agent.notify(methods.agent.session.cancel, { sessionId })
    },

    stop,
  }
}

/* ── what the page calls ─────────────────────────────────────────────── */

/** Every chat of every project, the saved ones too. */
export async function list(): Promise<ChatView[]> {
  await restore()
  return [...chats.values()].map((l) => ({ ...l.view, ask: l.open[0]?.ask ?? null }))
}

/** What the page keeps around the chats: the draft and the panel layout of each chat, and the
 *  chat that shows in each project, as saved. */
export async function memory(): Promise<{ drafts: Record<string, string>; current: Record<string, string>; layouts: Record<string, Layout> }> {
  await restore()
  const drafts: Record<string, string> = {}
  const layouts: Record<string, Layout> = {}
  for (const l of chats.values()) {
    if (l.draft) drafts[l.view.key] = l.draft
    if (l.layout) layouts[l.view.key] = l.layout
  }
  return { drafts, current: Object.fromEntries(current), layouts }
}

/** A new chat with an agent, Claude when none is given. It starts with the given panel layout
 *  (the one on the screen), else the default. */
export async function create(projectId: string, layout?: unknown, agent?: unknown): Promise<ChatView> {
  await restore()
  const p = await registry.get(projectId)
  if (!p) throw new Error('Unknown project')
  const kind: AgentKind = agent === 'codex' ? 'codex' : 'claude'
  const count = [...chats.values()].filter((l) => l.view.projectId === p.id).length
  const chatId = `c${Date.now().toString(36)}${++seq}`
  const view: ChatView = {
    key: chatKey(p.id, chatId),
    projectId: p.id,
    chatId,
    agent: kind,
    title: `${agentName({ agent: kind })} chat ${count + 1}`,
    cwd: p.path,
    status: 'idle',
    error: null,
    items: [],
    ask: null,
  }
  const live = fresh(view, p.path, { createdAt: Date.now(), draft: '', resumeId: null, layout: layout ? layoutFrom(layout) : null })
  chats.set(view.key, live)
  current.set(p.id, view.key)
  persist(live)
  return view
}

/** The chat that the page shows now, or null. A question of that chat makes no
 *  notification while the window is in front. */
export function setViewing(key: string | null): boolean {
  viewingChat = typeof key === 'string' && key ? key : null
  return true
}

/** The folder that a chat works in. Its terminal opens there (chat-terminal.ts). */
export function cwdOf(key: string): string {
  return get(key).cwd
}

/** The draft of a chat, as the user types it. */
export function setDraft(key: string, text: string): boolean {
  const live = get(key)
  const draft = String(text ?? '')
  if (live.draft === draft) return true
  live.draft = draft
  persist(live)
  return true
}

/** The panel layout of a chat, as the user changes it. */
export function setLayout(key: string, layout: unknown): boolean {
  const live = get(key)
  const next = layoutFrom(layout)
  if (JSON.stringify(live.layout) === JSON.stringify(next)) return true
  live.layout = next
  persist(live)
  return true
}

/** The chat that shows in its project. */
export function setCurrent(projectId: string, key: string): boolean {
  const live = get(key)
  if (live.view.projectId !== projectId) throw new Error('That chat is not in this project.')
  if (current.get(projectId) === key) return true
  current.set(projectId, key)
  persist(live)
  return true
}

/** Send a message. It returns at once; the turn streams to the page. A Codex question card
 *  that still shows after its turn ended closes: the new message replaces its answer. */
export function send(key: string, text: string): ChatView {
  const live = get(key)
  const message = String(text ?? '').trim()
  if (!message) throw new Error('The message is empty.')
  if (live.view.status === 'working' || live.view.status === 'starting') throw new Error(`${agentName(live.view)} is still working on the last message.`)
  for (const o of [...live.open]) o.resolve(STOPPED)
  live.draft = ''
  change(live, { items: [...live.view.items, { kind: 'user', text: message }], status: live.link ? 'working' : 'starting', error: null })
  void turn(live, message)
  return live.view
}

/** The user's answer to the card that shows. A question takes a reply (null is Skip); a
 *  permission takes the id of an option (null is Cancel). */
export function answer(key: string, askId: string, reply: unknown): boolean {
  const live = get(key)
  const open = live.open.find((o) => o.ask.id === askId)
  if (!open) throw new Error('That question is no longer open.')
  open.resolve(reply ?? null)
  return true
}

/** Stop the running turn. Each card that waits closes as cancelled, and the turn ends as
 *  cancelled. The session stays: the next message continues it. */
export async function cancel(key: string): Promise<boolean> {
  const live = get(key)
  if (!live.link || !live.sessionId || live.view.status !== 'working') return true
  live.cancelled = true
  await live.link.cancel()
  for (const o of [...live.open]) o.resolve(STOPPED)
  return true
}

/** Stop every agent and save each chat. The app calls this when it quits. A card that
 *  waits, and a tool that runs, get a line that says why they went. */
export function stopAll(): void {
  for (const live of chats.values()) {
    const name = agentName(live.view)
    const items = stopTools(live.view.items)
    const why = live.open.length
      ? `The app closed while ${name} waited for your answer.`
      : live.view.status === 'working' || items !== live.view.items
        ? `The app closed while ${name} worked. ${name} stopped.`
        : null
    if (why) {
      live.view = { ...live.view, items: [...items, { kind: 'notice', text: why }] }
      dirty.set(live.view.projectId, live.cwd)
    }
  }
  flush()
  quitting = true
  for (const live of chats.values()) {
    const link = live.link
    live.link = null
    link?.stop()
    for (const o of [...live.open]) o.resolve(null)
  }
}
