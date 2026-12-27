// F175: T3 Code (MIT, github.com/pingdotgg/t3code) is the chat of the new workspace. Harness
// installs a pinned build, runs one T3 Code server with its own state, and reads its threads
// and its waits over the server's WebSocket. This file is the pure part: the pin, the setting,
// the Midnight theme, and the mapping from the few T3 Code messages that Harness reads.
//
// The T3 Code wire API is not a public stable API: its schemas are in a private package
// (`@t3tools/contracts`). The shapes below are copied from v0.1.16 by hand. A version change
// must pass test/t3-contract.test.ts against the new binary first.
import type { Said } from './captain.js'

/** The pinned T3 Code version. It moves only forward: the T3 Code database migrates one way. */
export const T3_VERSION = '0.1.16'

/** The release archive of each platform that Harness installs, with its size and SHA-256 from
 *  the SHA256SUMS of the GitHub release. T3 Code has no Intel Mac build. */
export const T3_ARCHIVES: Record<string, { file: string; size: number; sha256: string }> = {
  'darwin-arm64': {
    file: `t3-${T3_VERSION}-darwin-arm64.tar.gz`,
    size: 176_197_461,
    sha256: 'a9cb55a39c98e7d135e966edccc222a08c7ddba23c950e6730a3e045efd714b1',
  },
}

export const T3_RELEASE_URL = `https://github.com/pingdotgg/t3code/releases/download/v${T3_VERSION}`

/** The WebSocket protocol that the pinned server speaks (`ORCHESTRATION_PROTOCOL_VERSION`). */
export const T3_PROTOCOL = 2

/** The scopes of the token of Harness: read and run the threads. F169: `filesystem:read` lets
 *  Harness add a folder to a project (`projects.mutate` with `trackFolders`). The token stays
 *  in the main process. */
export const T3_SCOPES = ['orchestration:read', 'orchestration:operate', 'filesystem:read']

/** The `--scope` flags of `t3 auth session issue` for the token of Harness. */
export const scopeFlags = (): string[] => T3_SCOPES.flatMap((s) => ['--scope', s])

/** The setting "Chat": T3 Code, or our own chat (the Harness chat). */
export type ChatSetting = 't3' | 'harness'

export const CHAT_LABEL: Record<ChatSetting, string> = { t3: 'T3 Code', harness: 'Harness chat' }

/** The label over the T3 Code chat. T3 Code is a trademark of T3 Tools Inc.: Harness shows no
 *  T3 logo and calls no feature of its own "T3". */
export const T3_NOTE = 'T3 Code - third-party chat, not affiliated'

/** A saved setting, checked. Null when the user never chose. */
export function chatFrom(raw: unknown): ChatSetting | null {
  return raw === 't3' || raw === 'harness' ? raw : null
}

/** -1, 0 or 1, for two versions as `1.2.3` (a pre-release part counts as lower). */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string): [number[], string] => {
    const [main, pre = ''] = v.trim().replace(/^v/, '').split('-', 2)
    return [main.split('.').map((n) => Number.parseInt(n, 10) || 0), pre]
  }
  const [x, xp] = parts(a)
  const [y, yp] = parts(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d > 0 ? 1 : -1
  }
  if (xp === yp) return 0
  if (!xp) return 1
  if (!yp) return -1
  return xp > yp ? 1 : -1
}

/** Why a binary cannot run against a state folder that a version `last` used, or null. */
export function versionRefusal(binary: string, last: string | null): string | null {
  if (!last || compareVersions(binary, last) >= 0) return null
  return `The T3 Code data of Harness was used by version ${last}, which is newer than ${binary}. T3 Code cannot go back to an older version. Update Harness.`
}

/** The state of the T3 Code install and server, as the page shows it. */
export type T3State = 'unsupported' | 'off' | 'installing' | 'starting' | 'ready' | 'failed'

export interface T3Status {
  state: T3State
  version: string
  /** The download, while it runs. */
  progress: { received: number; total: number } | null
  /** Why it failed, or why it is not available, in words a person reads. */
  message: string | null
  /** The setting when the user never chose: T3 Code where it can run, else the Harness chat. */
  defaultChat: ChatSetting
  /** The address of the server, while it runs. */
  origin: string | null
  environmentId: string | null
}

/** A question or a permission request that a T3 Code thread waits on. */
export interface T3Wait {
  threadId: string
  requestId: string
  kind: 'permission' | 'question'
  /** One line: the file, the command, or the question. */
  head: string
  /** The choices that Needs you can send as they are. Empty when only the thread can answer. */
  choices: { id: string; label: string }[]
  /** The choices of the first question, to show when they cannot go from Needs you (more than one question). */
  shown: string[]
}

/** A T3 Code thread, as the rail and Needs you show it. */
export interface T3Thread {
  id: string
  /** The Harness project of the thread, or null for a thread of another folder. */
  projectId: string | null
  title: string
  /** idle, or the run state of T3 Code: queued, running, waiting, completed, failed... */
  status: string
  /** The agent of the thread, as "Claude" or "Codex". */
  agent: string
  /** The last message or answer. A rename does not count. */
  updatedAt: string
  wait: T3Wait | null
  /** The captain sent the work of this thread. */
  captain?: true
  /** For such a thread: the last words of its agent, and the time of its last step. */
  said?: Said
  stepAt?: string
  /** What still runs there after the turn of its agent. */
  left?: string | null
}

/** A thread that the user archived. */
export type T3Archived = Pick<T3Thread, 'id' | 'title' | 'agent' | 'updatedAt'>

/** What the main process pushes on each change. */
export interface T3Snapshot {
  status: T3Status
  threads: T3Thread[]
  /** The thread that shows in each project, by Harness project id. */
  current: Record<string, string>
  /** F168: the agents of New chat, and which of them can start now. */
  agents: T3Agent[]
  /** F169: the folders that the user added to the chats of each project, by Harness project id. */
  folders: Record<string, T3Folder[]>
  /** The folder of the captain, once it is there. */
  captain: string | null
}

/** F169: a folder that the user added to the chats of a project. The agent of each T3 Code
 *  thread of the project can read and change it, with the access of the thread. */
export interface T3Folder {
  /** The Harness project id when the folder is a Harness project, else `folder-<hash>`. The
   *  Files and Diff panels open the folder by this id. */
  id: string
  name: string
  /** The real path. */
  path: string
  /** True when the folder is a Harness project. */
  project: boolean
}

/** The agent of a thread, by the provider instance of T3 Code. F168: T3 Code 0.1.16 calls its
 *  Cursor provider (id `cursor`, the Cursor SDK) "Grok Build"; Harness calls it Cursor. */
export function agentOf(instanceId: unknown): string {
  const id = typeof instanceId === 'string' ? instanceId : ''
  if (/^claude/i.test(id)) return 'Claude'
  if (/^codex/i.test(id)) return 'Codex'
  if (/^opencode/i.test(id)) return 'OpenCode'
  if (/^cursor/i.test(id)) return 'Cursor'
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : 'The agent'
}

/* ── the agents of New chat (F168) ─────────────────────────────────────── */

/** The agents that a new thread can run on, in the order of the choice. T3 Code 0.1.16 runs
 *  OpenCode (its own server, with permission requests) and Cursor (the Cursor SDK) itself. */
export const CHAT_AGENTS = ['claudeAgent', 'codex', 'opencode', 'cursor'] as const

/** An agent of New chat, from the provider list of T3 Code. */
export interface T3Agent {
  /** The provider instance of T3 Code. */
  id: string
  label: string
  /** True when a thread can start on it now: on, installed, and signed in. */
  ready: boolean
  /** Why it cannot start, in the words of T3 Code. */
  note: string | null
}

/** The agents of New chat, from `server.getConfig().providers`. */
export function agentsFrom(providers: unknown): T3Agent[] {
  const list: any[] = Array.isArray(providers) ? providers : []
  return CHAT_AGENTS.flatMap((id): T3Agent[] => {
    const p = list.find((x) => x?.instanceId === id)
    if (!p) return []
    const message = typeof p.message === 'string' && p.message ? p.message : null
    const ready = p.enabled === true && p.installed === true && p.status === 'ready' && p.auth?.status !== 'unauthenticated'
    let note: string | null = null
    if (!ready) note = p.auth?.status === 'unauthenticated' ? `Not signed in. ${message ?? ''}`.trim() : (message ?? `${agentOf(id)} cannot start now.`)
    return [{ id, label: agentOf(id), ready, note }]
  })
}

/** The model of a new thread on an agent: the model of the newest thread of that agent, else the
 *  default model of the agent in T3 Code, else (OpenCode) the last model that OpenCode used,
 *  else its first model. Null when T3 Code lists no model for it. */
export function newThreadModel(
  agentId: string,
  providers: unknown,
  threads: Iterable<ShellThread>,
  recent: string | null,
): { instanceId: string; model: string } | null {
  const own = [...threads].filter((t) => t.modelSelection?.instanceId === agentId && t.modelSelection.model)
  const newest = own.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  if (newest?.modelSelection) return { instanceId: agentId, model: newest.modelSelection.model }
  const p = (Array.isArray(providers) ? providers : []).find((x: any) => x?.instanceId === agentId) as any
  const models: any[] = Array.isArray(p?.models) ? p.models.filter((m: any) => typeof m?.slug === 'string') : []
  const pick = models.find((m) => m.isDefault) ?? (recent ? models.find((m) => m.slug === recent) : undefined) ?? models[0]
  return pick ? { instanceId: agentId, model: pick.slug } : null
}

/** The last model of OpenCode, from its state file `opencode/model.json` (`recent`), as T3 Code
 *  names it: `<provider>/<model>`. Harness only reads the file. */
export function openCodeRecent(raw: unknown): string | null {
  const first = (raw as any)?.recent?.[0]
  return typeof first?.providerID === 'string' && typeof first?.modelID === 'string' ? `${first.providerID}/${first.modelID}` : null
}

/* ── the shell stream (orchestration.subscribeShell) ───────────────────── */

/** The fields of a T3 Code project that Harness reads. */
export interface ShellProject {
  id: string
  title: string
  workspaceRoot: string
  /** F169: the folders outside the project folder that its threads also work in. T3 Code adds
   *  the repositories that it finds inside the project folder too (`discovered`). */
  trackedFolders?: { path: string; name: string; discovered?: boolean }[]
}

/** The fields of a T3 Code thread row that Harness reads. */
export interface ShellThread {
  id: string
  projectId: string
  title: string
  status: string
  providerInstanceId?: string
  modelSelection?: { instanceId: string; model: string; options?: unknown }
  pendingRuntimeRequest: { id: string; kind: string; blocking?: boolean } | null
  /** What the agent does without a question. */
  runtimeMode?: string
  updatedAt: string
  archivedAt?: string | null
  deletedAt?: string | null
  /** Each provider that ran in the thread. */
  providerInstanceHistory?: string[]
  latestUserMessageAt?: string | null
  /** The last message that the user wrote. A message of another agent does not count. */
  latestUserAuthoredMessageAt?: string | null
  latestRunId?: string | null
  latestRunCompletedAt?: string | null
  /** The run that works now. */
  activeRunId?: string | null
  /** Somebody pressed Stop in the last run. */
  latestRunStopRequested?: boolean
  /** What still runs after the last run: a command, a helper agent, or a pull request that T3 Code watches. */
  pendingBackgroundTasks?: { taskId?: string; kind?: string; command?: string; description?: string }[]
  /** A title that T3 Code makes now, and the result of the last one. */
  titleRegeneration?: unknown
  lastTitleRegeneration?: { status: string } | null
}

export interface Shell {
  projects: Map<string, ShellProject>
  threads: Map<string, ShellThread>
}

export const emptyShell = (): Shell => ({ projects: new Map(), threads: new Map() })

const live = (t: ShellThread): boolean => !t.archivedAt && !t.deletedAt

/** Apply one item of the shell stream: a snapshot, then updates, patches and removals. Archived
 *  threads leave the list. An item that Harness does not know changes nothing. */
export function applyShell(shell: Shell, item: any): Shell {
  if (!item || typeof item !== 'object') return shell
  switch (item.kind) {
    case 'snapshot': {
      // A snapshot with `resolvedRepositoryIdentityRoots` only adds the git identity of the
      // projects. It can be older than the updates before it, so it replaces nothing: its
      // projects merge in, as the T3 Code client does (mergeShellSnapshotProjects).
      if (item.resolvedRepositoryIdentityRoots !== undefined) {
        const projects = new Map(shell.projects)
        for (const p of item.snapshot?.projects ?? []) if (p?.id && !p.archivedAt) projects.set(p.id, { ...projects.get(p.id), ...p })
        return { ...shell, projects }
      }
      const next = emptyShell()
      for (const p of item.snapshot?.projects ?? []) if (!p.archivedAt) next.projects.set(p.id, p)
      for (const t of item.snapshot?.threads ?? []) if (live(t)) next.threads.set(t.id, t)
      return next
    }
    case 'project.updated': {
      const projects = new Map(shell.projects)
      if (item.project?.archivedAt) projects.delete(item.project.id)
      else if (item.project?.id) projects.set(item.project.id, item.project)
      return { ...shell, projects }
    }
    case 'project.removed': {
      const projects = new Map(shell.projects)
      projects.delete(item.projectId)
      return { ...shell, projects }
    }
    case 'thread.updated': {
      const threads = new Map(shell.threads)
      if (item.location === 'archive' || !live(item.thread)) threads.delete(item.thread?.id)
      else threads.set(item.thread.id, item.thread)
      return { ...shell, threads }
    }
    case 'thread.patched': {
      const was = shell.threads.get(item.threadId)
      if (!was || item.location === 'archive') return shell
      const threads = new Map(shell.threads)
      const now = { ...was, ...item.patch }
      if (live(now)) threads.set(item.threadId, now)
      else threads.delete(item.threadId)
      return { ...shell, threads }
    }
    case 'thread.removed': {
      const threads = new Map(shell.threads)
      threads.delete(item.threadId)
      return { ...shell, threads }
    }
    default:
      return shell
  }
}

/** The last message or answer of a thread. A thread with none has the time of its last change. */
export const activeAt = (t: ShellThread): string => [t.latestUserMessageAt, t.latestRunCompletedAt].filter((x): x is string => !!x).sort().at(-1) ?? t.updatedAt

/** The states of a thread whose agent works. */
export const WORKING = ['queued', 'starting', 'running', 'waiting', 'preparing']

/** The command of an agent that still runs after its turn, or null. T3 Code also lists a pull request that it
 *  watches there, and that is no work. */
export function leftRunning(t: ShellThread): string | null {
  const task = t.pendingBackgroundTasks?.find((b) => !b.taskId?.startsWith('pull-request-watch:'))
  return task ? line(task.command || task.description || 'a command', 80) : null
}

/** The archived threads of one project, from `orchestration.getArchivedShellSnapshot`: the last
 *  archived one first. A thread that never had a message does not show. */
export function archivedFrom(raw: unknown, t3ProjectId: string): T3Archived[] {
  const threads = (raw as { threads?: ShellThread[] } | null)?.threads
  return (Array.isArray(threads) ? threads : [])
    .filter((t) => t?.projectId === t3ProjectId && t.archivedAt && !t.deletedAt && t.latestUserMessageAt)
    .sort((a, b) => String(b.archivedAt).localeCompare(String(a.archivedAt)))
    .map((t) => ({ id: t.id, title: t.title, agent: agentOf(t.modelSelection?.instanceId ?? t.providerInstanceId), updatedAt: activeAt(t) }))
}

/** F177: the thread that a project opens with, when it has one: the thread that shows in the
 *  project, else a thread with no message yet, else the newest. Null when the project has no
 *  thread: then Harness makes one. So Harness never makes a second empty thread. */
export function existingThread(threads: Iterable<ShellThread>, t3ProjectId: string, currentId: string | undefined): string | null {
  const own = [...threads].filter((t) => t.projectId === t3ProjectId && live(t))
  if (!own.length) return null
  const shown = own.find((t) => t.id === currentId)
  if (shown) return shown.id
  const empty = own.find((t) => !t.latestUserMessageAt)
  if (empty) return empty.id
  return own.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a)).id
}

/* ── the waits (orchestration.getThreadProjection) ─────────────────────── */

const DEFAULT_DECISIONS = [
  { id: 'accept', label: 'Allow' },
  { id: 'acceptForSession', label: 'Allow for this chat' },
  { id: 'decline', label: 'Decline' },
]

/** One line, cut at `max` characters. */
function line(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

/** The head of a permission request, by its kind. */
function permissionHead(kind: string, prompt: string): string {
  const what = prompt || 'something'
  switch (kind) {
    case 'file-change':
      return `Edit ${what}`
    case 'file-read':
      return `Read ${what}`
    case 'command':
      return `Run ${what}`
    default:
      return prompt || 'A permission request'
  }
}

/** The wait of a thread, from the turn item of its pending request in the thread projection.
 *  Null when the item is not there yet. */
export function waitFrom(threadId: string, requestId: string, turnItems: unknown): T3Wait | null {
  const items = Array.isArray(turnItems) ? turnItems : []
  const item = items.find((i: any) => i && i.requestId === requestId && (i.type === 'approval_request' || i.type === 'user_input_request')) as any
  if (!item) return null
  if (item.type === 'approval_request') {
    const options: { id: string; label: string }[] = Array.isArray(item.options) && item.options.length
      ? item.options.filter((o: any) => typeof o?.decision === 'string' && typeof o?.label === 'string').map((o: any) => ({ id: o.decision, label: o.label }))
      : DEFAULT_DECISIONS
    const prompt = typeof item.prompt === 'string' ? item.prompt : ''
    return { threadId, requestId, kind: 'permission', head: line(permissionHead(String(item.requestKind ?? ''), prompt)), choices: options, shown: [] }
  }
  const questions: any[] = Array.isArray(item.questions) ? item.questions : []
  const first = questions[0]
  const ask = String(first?.question || first?.header || 'The agent asks a question.')
  const head = line(questions.length > 1 ? `${questions.length} questions. The first: ${ask}` : ask)
  const labels = (q: any): string[] => (Array.isArray(q?.options) ? q.options.map((o: any) => String(o?.label ?? '')).filter(Boolean) : [])
  // One question with one pick goes from Needs you as it is. Else the thread answers it.
  const simple = questions.length === 1 && !first?.multiSelect && labels(first).length > 0
  return {
    threadId,
    requestId,
    kind: 'question',
    head,
    choices: simple ? labels(first).map((l) => ({ id: l, label: l })) : [],
    shown: simple ? [] : labels(first),
  }
}

/** The command that answers a wait with one of its choices. Null for a choice it does not have. */
export function answerCommand(wait: T3Wait, choiceId: string, commandId: string, questionId?: string): Record<string, unknown> | null {
  if (!wait.choices.some((c) => c.id === choiceId)) return null
  const base = { type: 'runtime-request.respond', commandId, threadId: wait.threadId, requestId: wait.requestId }
  if (wait.kind === 'permission') return { ...base, decision: choiceId }
  if (!questionId) return null
  return { ...base, answers: { [questionId]: choiceId } }
}

/** The id of the first question of a user input request, for its answer. */
export function questionIdOf(requestId: string, turnItems: unknown): string | null {
  const items = Array.isArray(turnItems) ? turnItems : []
  const item = items.find((i: any) => i?.type === 'user_input_request' && i.requestId === requestId) as any
  const id = item?.questions?.[0]?.id
  return typeof id === 'string' ? id : null
}

/* ── the Midnight look, written before the first start ────────────────── */

/** The colors of styles.css, as T3 Code theme roles. */
const MW = {
  bg: '#111317', rail: '#15171b', surface: '#1a1d22', head: '#181b20', raised: '#262a31',
  line: '#31353d', line2: '#434952', fg: '#f0f2f5', secondary: '#c7ccd5', muted: '#9ca5b3',
  accent: '#86b4ff', onAccent: '#0c1b30', tint: '#253855', hover: '#292e36',
  green: '#60dcad', red: '#ff9096', amber: '#ffbf71', term: '#121417', code: '#17191f', title: '#17191e',
}

export const T3_THEME_ID = 'harness-midnight'

/** The theme file `themes/harness-midnight.json` of the T3 Code state folder. */
export function midnightTheme(): Record<string, unknown> {
  return {
    name: 'Harness Midnight',
    appearance: 'dark',
    canvas: MW.bg,
    accent: MW.accent,
    colors: {
      chrome: MW.title,
      toolbar: MW.head,
      toolbarForeground: MW.fg,
      toolbarBorder: MW.line,
      toolbarControl: MW.raised,
      toolbarControlForeground: MW.secondary,
      toolbarControlHover: MW.hover,
      surface: MW.surface,
      surfaceRaised: MW.raised,
      surfaceOverlay: MW.raised,
      text: MW.fg,
      textMuted: MW.muted,
      border: MW.line,
      input: MW.surface,
      focus: MW.accent,
      accentForeground: MW.onAccent,
      secondary: MW.raised,
      secondaryForeground: MW.secondary,
      muted: MW.hover,
      mutedForeground: MW.muted,
      placeholder: MW.muted,
      secondaryLabel: MW.secondary,
      iconMuted: MW.muted,
      error: MW.red,
      warning: MW.amber,
      accentSurface: MW.tint,
      accentSurfaceForeground: MW.fg,
      messageSurface: MW.raised,
      messageForeground: MW.fg,
      codeBackground: MW.code,
      codeForeground: MW.secondary,
      sidebar: MW.rail,
      sidebarForeground: MW.secondary,
      sidebarMutedForeground: MW.muted,
      sidebarBorder: MW.line,
      terminalBackground: MW.term,
      terminalForeground: MW.secondary,
      terminalCursor: MW.accent,
      terminalSelection: MW.tint,
    },
  }
}

/* ── the text that T3 Code makes (B089) ───────────────────────────────── */
//
// T3 Code sends text to a model to make thread titles, commit messages, pull request text, branch
// names and voice clean-up. By default that model is Codex, also in a Claude thread: the message
// of the user then goes to OpenAI. Harness points this text at the default agent of the chat
// (Claude when the user picked none), on each start. T3 Code has one such model for all threads,
// so Harness names a thread itself when another agent worked in it (see titleAction).

/** The text model of T3 Code 0.1.16 for each agent: its own small default. */
const TEXT_MODELS: Record<string, string> = { claudeAgent: 'claude-haiku-5-5', codex: 'gpt-6-luna' }

/** The settings that pick a model for text. Without one, T3 Code uses textGenerationModelSelection. */
const TEXT_KEYS = ['sourceControlWriterModelSelection', 'reviewGuideModelSelection', 'speechPostProcessingModelSelection']

const instanceOf = (selection: unknown): string | null =>
  selection && typeof selection === 'object' && typeof (selection as any).instanceId === 'string' ? (selection as any).instanceId : null

/** The agent that makes the text, from the settings that the server uses (`server.getSettings`). */
export const textAgentOf = (settings: unknown): string | null => instanceOf((settings as any)?.textGenerationModelSelection)

/** The model selection of the text: the default agent of the chat, with its small model. */
function textSelection(settings: Record<string, unknown>): { instanceId: string; model: string } {
  const chat = settings.defaultModelSelection as { instanceId?: unknown; model?: unknown } | undefined
  const agent = instanceOf(chat)
  // F168: only an agent that can make text and is on. T3 Code moves the text of an agent that is
  // off to another agent that is on, which can be one that the user did not pick.
  const off = (agent && (settings.providerInstances as any)?.[agent]?.enabled === false) || !TEXT_AGENTS.has(agent ?? '')
  if (agent && !off && TEXT_MODELS[agent]) return { instanceId: agent, model: TEXT_MODELS[agent] }
  if (agent && !off && typeof chat?.model === 'string') return { instanceId: agent, model: chat.model }
  return { instanceId: 'claudeAgent', model: TEXT_MODELS.claudeAgent }
}

/** F168: the agents that can make the text of T3 Code 0.1.16. OpenCode and Cursor have no small
 *  default model: they make it with the model of the chat. */
const TEXT_AGENTS = new Set<string>(CHAT_AGENTS)

/** F168: OpenCode and Cursor are on in T3 Code, once. A choice of the user stays. */
function withAgents(settings: Record<string, unknown>): Record<string, unknown> {
  const now = settings.providerInstances
  const instances = now && typeof now === 'object' && !Array.isArray(now) ? { ...(now as Record<string, unknown>) } : {}
  for (const id of ['opencode', 'cursor']) if (instances[id] === undefined) instances[id] = { driver: id, enabled: true }
  return { ...settings, providerInstances: instances }
}

/** Remove each text setting that names another agent: then it follows the text model. */
function withoutOtherAgents(settings: Record<string, unknown>, agent: string, keys: string[]): Record<string, unknown> {
  const out = { ...settings }
  for (const key of keys) if (key in out && out[key] !== null && instanceOf(out[key]) !== agent) delete out[key]
  return out
}

/** The settings of a new T3 Code state folder: full access, the Midnight theme once, text
 *  with Claude, and OpenCode and Cursor on (F168). */
export function firstSettings(now: Date): Record<string, unknown> {
  return {
    defaultRuntimeMode: FULL_ACCESS,
    defaultTheme: T3_THEME_ID,
    defaultThemeSetAt: now.toISOString(),
    textGenerationModelSelection: { instanceId: 'claudeAgent', model: TEXT_MODELS.claudeAgent },
    providerInstances: withAgents({}).providerInstances,
  }
}

/** The access of each thread: the agent edits files and runs commands without a question. The
 *  user chose this on 2026-12-22. */
export const FULL_ACCESS = 'full-access'

/** The settings of an earlier version, which asked before each action: full access, once. A
 *  later choice of the user in T3 Code stays. */
export function withFullAccess(settings: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...settings, defaultRuntimeMode: FULL_ACCESS }
  const overrides = settings.projectSettingsOverrides
  if (overrides && typeof overrides === 'object' && !Array.isArray(overrides))
    out.projectSettingsOverrides = Object.fromEntries(
      Object.entries(overrides as Record<string, unknown>).map(([id, o]) => {
        if (!o || typeof o !== 'object') return [id, o]
        const { defaultRuntimeMode: _, ...rest } = o as Record<string, unknown>
        return [id, rest]
      }),
    )
  return out
}

/** The settings file that Harness writes before each start: the first settings for a new state
 *  folder; else the settings of the user, with each text model on the default agent of the chat,
 *  and OpenCode and Cursor on when the user never chose (F168). A model of that agent that the
 *  user picked stays. */
export function t3Settings(current: Record<string, unknown> | null, now: Date): Record<string, unknown> {
  if (!current) return firstSettings(now)
  const text = textSelection(current)
  const out = withoutOtherAgents(withAgents(current), text.instanceId, TEXT_KEYS)
  if (instanceOf(out.textGenerationModelSelection) !== text.instanceId) out.textGenerationModelSelection = text
  const overrides = out.projectSettingsOverrides
  if (overrides && typeof overrides === 'object' && !Array.isArray(overrides)) {
    out.projectSettingsOverrides = Object.fromEntries(
      Object.entries(overrides as Record<string, unknown>).map(([id, o]) => [
        id,
        o && typeof o === 'object' ? withoutOtherAgents(o as Record<string, unknown>, text.instanceId, ['textGenerationModelSelection', ...TEXT_KEYS]) : o,
      ]),
    )
  }
  return out
}

/** What Harness does for the title of a thread that it made (`titleRenamed`, so T3 Code makes no
 *  title by itself): nothing yet; `generate` - T3 Code makes it with the text agent, which is the
 *  only agent that worked in the thread; `plain` - Harness writes the first words of the first
 *  message, so no other agent reads the thread. */
export function titleAction(t: ShellThread, textAgent: string | null): 'generate' | 'plain' | null {
  if (t.title !== 'New thread' || !t.latestUserMessageAt || t.titleRegeneration) return null
  const agents = t.providerInstanceHistory?.length ? t.providerInstanceHistory : [t.modelSelection?.instanceId ?? t.providerInstanceId]
  const own = !!textAgent && agents.every((a) => a === textAgent)
  // A thread that is still "New thread" after a try of the agent (failed, or unchanged) gets a
  // plain title.
  return own && !t.lastTitleRegeneration ? 'generate' : 'plain'
}

/** A title from the first words of a message: its first line, at most 60 characters. */
export function plainTitle(text: string): string {
  const first = text.split('\n').find((l) => l.trim()) ?? ''
  return line(first, 60)
}

/** The bearer sessions of earlier starts (`t3 auth session list --json`): Harness revokes them
 *  before it issues the token of this start. */
export function oldTokens(sessions: unknown): string[] {
  if (!Array.isArray(sessions)) return []
  return sessions
    .filter((s: any) => s?.method === 'bearer-access-token' && s?.client?.label === 'Harness' && typeof s.sessionId === 'string')
    .map((s: any) => s.sessionId as string)
}

/** The id of a message that the app writes to the captain starts with this. */
export const NOTE_ID = 'harness-note-'

/** CSS that Harness puts into the T3 Code page: the rail of Harness lists the threads, so the
 *  T3 Code sidebar hides, with its button. Brittle: it names the `data-slot` attributes of T3 Code 0.1.16, which
 *  are not a public API. When they change, the sidebar shows again and nothing else breaks. A note of the app
 *  to the captain hides too: T3 Code shows it as a message of the user. */
export const T3_PAGE_CSS = `
[data-slot="sidebar"],[data-slot="sidebar-gap"],[data-slot="sidebar-container"],[data-slot="sidebar-rail"],[data-slot="sidebar-trigger"]{display:none !important}
[data-message-id^="${NOTE_ID}"]{display:none !important}
`

/* ── web links in a reply ──────────────────────────────────────────────── */

/** Where a web page opens: in the Browser tab of the project, or in the default browser of the machine. */
export type PagePlace = 'app' | 'outside'

/** The place that an item of the right-click menu of T3 Code names, or null for each other item. */
export const placeOfItem = (label: string): PagePlace | null =>
  /^open in integrated browser$/i.test(label.trim()) ? 'app' : /^open in system browser$/i.test(label.trim()) ? 'outside' : null

/* ── file links in a reply ─────────────────────────────────────────────── */

/** The file and the line of a file link in a T3 Code reply (`/abs/file.ts:12`, `file:///...`,
 *  `#L12`), or null for a link that is not a file. */
export function fileLink(href: string): { path: string; line: number | null } | null {
  let raw = (href || '').trim()
  if (!raw || /^(https?|mailto|t3code):/i.test(raw)) return null
  if (/^file:\/\//i.test(raw)) {
    try {
      raw = decodeURIComponent(new URL(raw).pathname) + (new URL(raw).hash || '')
    } catch {
      return null
    }
  }
  let lineNo: number | null = null
  const hash = /#L(\d+)(?:C\d+)?(?:-L?\d+)?$/i.exec(raw)
  if (hash) {
    lineNo = Number(hash[1])
    raw = raw.slice(0, hash.index)
  }
  const colon = /:(\d+)(?::\d+)?$/.exec(raw)
  if (colon) {
    lineNo ??= Number(colon[1])
    raw = raw.slice(0, colon.index)
  }
  if (!raw.startsWith('/')) return null
  return { path: raw, line: lineNo }
}

/* ── the folders of a chat (F169) ──────────────────────────────────────── */
//
// T3 Code 0.1.16 has one way to give a thread more than one folder: the "tracked folders" of its
// project (Settings, Projects, Add folder; `t3 project add --track`). Each thread of the project
// with no worktree gets them at the start of each turn: Claude as `additionalDirectories`
// (`--add-dir`), Codex as writable roots, OpenCode as allowed external folders, Cursor as local
// folders. The access of the thread stays as it is. T3 Code has no folder list per thread,
// so a folder that the user adds goes to all chats of the project.

/** The folders that the user added to a T3 Code project: not the repositories that T3 Code
 *  found inside the project folder by itself. */
export function projectFolders(p: ShellProject | undefined): { path: string; name: string }[] {
  const list: any[] = Array.isArray(p?.trackedFolders) ? p!.trackedFolders! : []
  return list.filter((f) => typeof f?.path === 'string' && typeof f?.name === 'string' && f.discovered !== true).map((f) => ({ path: f.path, name: f.name }))
}

/** The command of `projects.mutate` that adds a folder to a T3 Code project. */
export function trackCommand(projectId: string, commandId: string, folder: { path: string; name: string }): Record<string, unknown> {
  return { type: 'project.update', commandId, projectId, trackFolders: [{ path: folder.path, name: folder.name }] }
}

/** The command of `projects.mutate` that removes a folder from a T3 Code project. */
export function untrackCommand(projectId: string, commandId: string, folderPath: string): Record<string, unknown> {
  return { type: 'project.update', commandId, projectId, untrackFolders: [folderPath] }
}

const noSlash = (p: string): string => (p.length > 1 ? p.replace(/\/+$/, '') : p)
const within = (child: string, parent: string): boolean => child === parent || child.startsWith(parent === '/' ? '/' : `${parent}/`)

/** Why a folder cannot go to the chats of a project, or null. All paths are real paths. A folder
 *  that holds the project or the home folder gives the agent much more than the user picked. */
export function folderRefusal(projectRoot: string, folder: string, home: string): string | null {
  if (!folder.startsWith('/')) return 'Give the full path of the folder.'
  const f = noSlash(folder)
  const root = noSlash(projectRoot)
  const h = noSlash(home)
  if (f === '/') return 'Harness does not add the whole disk to a chat. Pick a project folder.'
  if (f === h) return 'Harness does not add your home folder to a chat. Pick a project folder.'
  if (f === root) return 'That folder is this project. Its chats work in it already.'
  if (within(f, root)) return 'That folder is inside this project. Its chats work in it already.'
  if (within(root, f)) return 'That folder holds this project and much more. Pick a project folder.'
  if (within(h, f)) return 'That folder holds your home folder. Pick a project folder.'
  return null
}

/** The added folder that holds a file, and the path of the file in it. macOS names a temp
 *  folder as /private/var or /var: both are the same folder. */
export function folderOfFile(folders: T3Folder[], file: string): { id: string; rel: string } | null {
  for (const f of folders) {
    const base = `${noSlash(f.path)}/`
    const alt = base.startsWith('/private/') ? base.slice('/private'.length) : `/private${base}`
    for (const b of [base, alt]) if (file.startsWith(b) && file.length > b.length) return { id: f.id, rel: file.slice(b.length) }
  }
  return null
}
