// The chat of the new workspace: what a Claude session shows the page, and the mapping
// between the Agent Client Protocol (ACP) and the question card. Pure, so both sides of the
// mapping have tests against a recorded turn.
//
// The Claude ACP adapter turns Claude's AskUserQuestion tool into an `elicitation/create`
// form request: a single-select question is a string with `oneOf` (const = option label,
// description = option text), a multi-select question is an array whose `items` have
// `anyOf`, and each question `question_<n>` has a free-text companion `question_<n>_custom`
// (the "Other" box). The adapter reads the answer back from the same keys.
//
// A tool call (`tool_call`, then `tool_call_update`) becomes one tool line: its title, its
// input, what it shows, the diff of each file it changes, and the output of a command. The
// client says that it shows command output (`_meta.terminal_output_delta`). Then the adapter
// sends the output of a command while it runs, as `_meta.terminal_output_delta` (more text)
// and `_meta.terminal_output` (all the text), and its end as `_meta.terminal_exit`.

/** One change of a file in a tool call: the old text (null for a new file) and the new text
 *  of one part of the file. `line` is the first line of the part in the new file, when the
 *  adapter knows it. */
export interface ToolDiff {
  path: string
  oldText: string | null
  newText: string
  line: number | null
}

export interface ToolItem {
  kind: 'tool'
  id: string
  title: string
  status: string
  /** The kind of tool, as ACP names it: read, edit, execute, search, fetch, other. */
  tool?: string
  /** The name of the tool, such as Bash or Edit. */
  name?: string
  /** The input of the tool, as text. */
  input?: string
  /** The command of a command tool. */
  command?: string
  /** What the tool shows: its result text. */
  output?: string
  diffs?: ToolDiff[]
  /** The output of a command, as it streams, and its exit code when it ended. */
  term?: { text: string; exit: number | null; ended: boolean }
}

/** One line of the chat. */
export type ChatItem =
  | { kind: 'user'; text: string }
  | { kind: 'agent'; id: string; text: string }
  | ToolItem
  | { kind: 'answer'; text: string }
  | { kind: 'notice'; text: string }

export interface CardOption {
  value: string
  label: string
  description: string
}

export interface CardQuestion {
  /** The form field that carries the pick. */
  key: string
  header: string
  /** The question text. Empty when the card message is the question. */
  text: string
  multi: boolean
  /** Empty for a question that takes free text only. */
  options: CardOption[]
  /** The form field of the "Other" box, or null when the form has none. */
  otherKey: string | null
  /** The answer is a secret: the box hides what the user types, and the chat does not show it. */
  secret?: boolean
}

export interface QuestionCard {
  message: string
  questions: CardQuestion[]
  /** False when the form holds a field the card cannot show. Then only Skip is offered. */
  supported: boolean
}

export interface PermissionCard {
  title: string
  options: { id: string; name: string; kind: string }[]
  /** The tool call that waits for the answer: its input, its command or its diff. */
  tool?: ToolItem
}

export type ChatAsk =
  | { id: string; kind: 'question'; card: QuestionCard }
  | { id: string; kind: 'permission'; card: PermissionCard }

export type ChatStatus = 'idle' | 'starting' | 'ready' | 'working' | 'failed'

/** The agent of a chat. Claude runs through ACP (core/acp.ts), Codex through its app server
 *  (core/codex.ts). */
export type AgentKind = 'claude' | 'codex'

/** A chat as the page sees it. The main process owns the session; this is its picture. */
export interface ChatView {
  key: string
  projectId: string
  chatId: string
  /** The agent of the chat. A chat from before Codex chats has none: it is a Claude chat. */
  agent?: AgentKind
  title: string
  /** The folder that the chat works in. */
  cwd: string
  status: ChatStatus
  /** Why the chat cannot run, in words a person reads. Set with status 'failed'. */
  error: string | null
  items: ChatItem[]
  /** The question or the permission that waits on the user, or null. */
  ask: ChatAsk | null
}

/** What the user chose on a question card: the picks and the Other text, by field. */
export interface QuestionReply {
  picks: Record<string, string[]>
  other: Record<string, string>
}

export type ElicitationResponse =
  | { action: 'accept'; content: Record<string, string | string[]> }
  | { action: 'decline' }
  | { action: 'cancel' }

export function chatKey(projectId: string, chatId: string): string {
  return `${projectId}:${chatId}`
}

/** The name of the agent of a chat, as the screen shows it. */
export function agentName(view: Pick<ChatView, 'agent'>): string {
  return view.agent === 'codex' ? 'Codex' : 'Claude'
}

type Json = Record<string, unknown>
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function optionsOf(schema: Json | null): CardOption[] | null {
  if (!schema) return null
  const titled = schema.oneOf ?? schema.anyOf
  if (Array.isArray(titled))
    return titled
      .map(obj)
      .filter((o): o is Json => !!o && typeof o.const === 'string')
      .map((o) => ({ value: o.const as string, label: str(o.title) || (o.const as string), description: str(o.description) }))
  if (Array.isArray(schema.enum))
    return schema.enum.filter((v): v is string => typeof v === 'string').map((v) => ({ value: v, label: v, description: '' }))
  return null
}

/** The question card for an `elicitation/create` request. */
export function cardFromElicitation(params: unknown): QuestionCard {
  const p = obj(params) ?? {}
  const message = str(p.message)
  const props = obj(obj(p.requestedSchema)?.properties) ?? {}
  if (p.mode !== 'form') return { message, questions: [], supported: false }
  const keys = Object.keys(props)
  const companion = (key: string): boolean => key.endsWith('_custom') && keys.includes(key.slice(0, -'_custom'.length))
  const questions: CardQuestion[] = []
  let supported = true
  for (const key of keys) {
    if (companion(key)) continue
    const field = obj(props[key])
    const otherKey = keys.includes(`${key}_custom`) ? `${key}_custom` : null
    const base = { key, header: str(field?.title), text: str(field?.description), otherKey }
    if (field?.type === 'string') {
      const options = optionsOf(field)
      // A plain text field is its own "Other" box.
      questions.push({ ...base, multi: false, options: options ?? [], otherKey: options ? otherKey : key })
    } else if (field?.type === 'array') {
      const options = optionsOf(obj(field.items))
      if (!options) supported = false
      else questions.push({ ...base, multi: true, options })
    } else supported = false
  }
  return { message, questions, supported }
}

/** The answer the adapter reads, for a card reply. Null is Skip: the adapter tells Claude
 *  that the user skipped the question. Only the card's own options pass. */
export function responseFromReply(card: QuestionCard, reply: QuestionReply | null): ElicitationResponse {
  if (!reply || !card.supported) return { action: 'decline' }
  const content: Record<string, string | string[]> = {}
  for (const q of card.questions) {
    const allowed = new Set(q.options.map((o) => o.value))
    const picks = (reply.picks[q.key] ?? []).filter((v) => allowed.has(v))
    if (q.multi) {
      if (picks.length) content[q.key] = picks
    } else if (picks.length) content[q.key] = picks[0]
    const other = (q.otherKey ? reply.other[q.otherKey] ?? '' : '').trim()
    if (q.otherKey && other) content[q.otherKey] = other
  }
  return { action: 'accept', content }
}

/** The answer in words, for the chat line under the card. */
export function replySummary(card: QuestionCard, reply: QuestionReply | null): string {
  if (!reply) return 'Skipped'
  const parts = card.questions.map((q) => {
    const labels = (reply.picks[q.key] ?? []).map((v) => q.options.find((o) => o.value === v)?.label ?? v)
    const other = (q.otherKey ? reply.other[q.otherKey] ?? '' : '').trim()
    return [labels.join(', '), q.secret && other ? '(secret, not shown)' : other].filter(Boolean).join(' - ')
  })
  return parts.filter(Boolean).join('; ') || 'Skipped'
}

/** The card for a `session/request_permission` request: the agent's own options, and the
 *  tool call that waits, with its command, its input or its diff. */
export function permissionCard(params: unknown): PermissionCard {
  const p = obj(params) ?? {}
  const call = obj(p.toolCall)
  const options = (Array.isArray(p.options) ? p.options : [])
    .map(obj)
    .filter((o): o is Json => !!o && typeof o.optionId === 'string')
    .map((o) => ({ id: o.optionId as string, name: str(o.name) || (o.optionId as string), kind: str(o.kind) }))
  const card: PermissionCard = { title: str(call?.title) || 'Claude asks for permission', options }
  const tool = call && str(call.toolCallId) ? applyUpdate([], { ...call, sessionUpdate: 'tool_call' })[0] : undefined
  if (tool?.kind === 'tool') card.tool = tool
  return card
}

/* ── tool lines ──────────────────────────────────────────────────────── */

/** A long input, output or diff keeps this many characters, so a chat stays small on disk. */
export const MAX_INPUT = 4000
export const MAX_OUTPUT = 12_000
export const MAX_DIFF = 40_000
const FINAL = new Set(['completed', 'failed', 'stopped', 'refused'])

const head = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}\n[${text.length - max} more characters]` : text)
const tail = (text: string, max: number): string => (text.length > max ? text.slice(text.length - max) : text)

/** True while a tool line has not ended. */
export function toolRunning(item: ToolItem): boolean {
  return !FINAL.has(item.status)
}

/** The input of a tool as text. A diff shows the text of an edit, so the input leaves it out. */
function inputText(raw: unknown, diffs: boolean): string | undefined {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw === 'string') return raw ? head(raw, MAX_INPUT) : undefined
  const o = obj(raw)
  if (!o) return head(JSON.stringify(raw), MAX_INPUT)
  const keep = Object.fromEntries(Object.entries(o).filter(([k]) => !(diffs && ['old_string', 'new_string', 'content', 'file_text', 'file_content'].includes(k))))
  if (!Object.keys(keep).length) return undefined
  return head(JSON.stringify(keep, null, 2), MAX_INPUT)
}

/** A text the adapter puts in a code fence, with no fence. */
function unfence(text: string): string {
  const m = /^(`{3,})[^\n]*\n([\s\S]*?)\n?\1\s*$/.exec(text)
  return m ? m[2] : text
}

/** The text of the `content` blocks of a tool call, and its diffs. */
function contentOf(content: unknown[], locations: unknown): { text: string | null; diffs: ToolDiff[] | null; terminal: boolean } {
  const texts: string[] = []
  const diffs: ToolDiff[] = []
  let terminal = false
  const places = (Array.isArray(locations) ? locations : []).map(obj)
  for (const raw of content) {
    const c = obj(raw)
    if (!c) continue
    if (c.type === 'content') {
      const inner = obj(c.content)
      if (inner?.type === 'text' && typeof inner.text === 'string') texts.push(unfence(inner.text))
    } else if (c.type === 'diff' && typeof c.path === 'string') {
      const at = places[diffs.length]
      const line = at && at.path === c.path && typeof at.line === 'number' ? at.line : null
      diffs.push({ path: c.path, oldText: typeof c.oldText === 'string' ? head(c.oldText, MAX_DIFF) : null, newText: head(str(c.newText), MAX_DIFF), line })
    } else if (c.type === 'terminal') terminal = true
  }
  return { text: texts.length ? texts.join('\n') : null, diffs: diffs.length ? diffs : null, terminal }
}

/** A tool line after one `tool_call` or `tool_call_update`. Only the fields in the update
 *  change. */
function toolNext(old: ToolItem, u: Json): ToolItem {
  const next: ToolItem = { ...old }
  if (str(u.title)) next.title = str(u.title)
  if (str(u.kind)) next.tool = str(u.kind)
  if (str(u.name)) next.name = str(u.name)
  const meta = obj(u._meta)
  const cc = obj(meta?.claudeCode)
  if (!next.name && str(cc?.toolName)) next.name = str(cc?.toolName)
  if (Array.isArray(u.content)) {
    const c = contentOf(u.content, u.locations)
    if (c.text !== null) next.output = head(c.text, MAX_OUTPUT)
    if (c.diffs) next.diffs = c.diffs
    if (c.terminal) {
      next.tool ??= 'execute'
      next.term ??= { text: '', exit: null, ended: false }
    }
  }
  if ('rawInput' in u) {
    const raw = obj(u.rawInput)
    const input = inputText(u.rawInput, !!next.diffs)
    if (input) next.input = input
    if (typeof raw?.command === 'string' && raw.command) next.command = head(raw.command, MAX_INPUT)
  }
  if (typeof u.rawOutput === 'string' && u.rawOutput && next.output === undefined && !next.term) next.output = head(unfence(u.rawOutput), MAX_OUTPUT)
  const whole = obj(meta?.terminal_output)
  const more = obj(meta?.terminal_output_delta)
  const exit = obj(meta?.terminal_exit)
  if (whole || more || exit) {
    const t = next.term ?? { text: '', exit: null, ended: false }
    let text = t.text
    if (whole) text = str(whole.data)
    if (more) text += str(more.data)
    next.term = { text: tail(text, MAX_OUTPUT), exit: exit ? (typeof exit.exit_code === 'number' ? exit.exit_code : null) : t.exit, ended: t.ended || !!exit }
    next.tool ??= 'execute'
  }
  const status = str(u.status)
  if (status) {
    // A tool that the user stopped, or that a permission answer or rule refused, ends as
    // failed in ACP. The line says which.
    const why = str(cc?.nonExecutionKind)
    next.status = status === 'failed' && why === 'user-rejected' ? 'stopped' : status === 'failed' && why === 'permission-rule' ? 'refused' : status
    // Claude Code adds its note to the model to the output of a command that did not finish.
    // The note is for Claude, not for the user.
    const note = next.term?.text.indexOf(REJECTED) ?? -1
    if (next.term && note >= 0 && (next.status === 'stopped' || next.status === 'refused'))
      next.term = { ...next.term, text: next.term.text.slice(0, note).replace(/\n$/, '') }
  }
  return next
}

/** The start of the note that Claude Code gives the model for a tool that the user stopped or
 *  refused (REJECT_MESSAGE in Claude Code). */
const REJECTED = "The user doesn't want to proceed with this tool use."

const same = (a: ToolItem, b: ToolItem): boolean => JSON.stringify(a) === JSON.stringify(b)

/** The chat after one `session/update`: text, and tool lines with their input, result, diffs
 *  and command output. Other updates change nothing. */
export function applyUpdate(items: ChatItem[], update: unknown): ChatItem[] {
  const u = obj(update)
  if (!u) return items
  switch (u.sessionUpdate) {
    case 'agent_message_chunk': {
      const content = obj(u.content)
      if (content?.type !== 'text' || typeof content.text !== 'string') return items
      const id = str(u.messageId)
      const last = items[items.length - 1]
      if (last?.kind === 'agent' && (!id || last.id === id)) return [...items.slice(0, -1), { ...last, text: last.text + content.text }]
      return [...items, { kind: 'agent', id: id || `m${items.length}`, text: content.text }]
    }
    case 'tool_call': {
      const id = str(u.toolCallId)
      if (!id) return items
      const at = items.findIndex((i) => i.kind === 'tool' && i.id === id)
      if (at >= 0) return replace(items, at, toolNext(items[at] as ToolItem, u))
      return [...items, toolNext({ kind: 'tool', id, title: 'Tool', status: 'pending' }, u)]
    }
    case 'tool_call_update': {
      const id = str(u.toolCallId)
      const at = items.findIndex((i) => i.kind === 'tool' && i.id === id)
      if (at < 0) return items
      return replace(items, at, toolNext(items[at] as ToolItem, u))
    }
    default:
      return items
  }
}

function replace(items: ChatItem[], at: number, next: ToolItem): ChatItem[] {
  if (same(items[at] as ToolItem, next)) return items
  return [...items.slice(0, at), next, ...items.slice(at + 1)]
}

/** The chat with each tool line that has not ended marked as stopped: the turn ended, the
 *  user stopped Claude, or the app closed while it ran. */
export function stopTools(items: ChatItem[]): ChatItem[] {
  if (!items.some((i) => i.kind === 'tool' && toolRunning(i))) return items
  return items.map((i) => (i.kind === 'tool' && toolRunning(i) ? { ...i, status: 'stopped', ...(i.term ? { term: { ...i.term, ended: true } } : {}) } : i))
}

/* ── the work block ──────────────────────────────────────────────────── */

/** The files that a tool line changes. */
export function toolFiles(item: ToolItem): string[] {
  return [...new Set((item.diffs ?? []).map((d) => d.path))]
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** One line for a run of tool lines, as in the mock: "Edited 2 files · Ran 1 command". */
export function workSummary(tools: ToolItem[]): string {
  const edited = new Set<string>()
  let edits = 0
  let commands = 0
  let reads = 0
  let searches = 0
  let fetches = 0
  let other = 0
  for (const t of tools) {
    const files = toolFiles(t)
    if (t.tool === 'edit' || t.tool === 'delete' || t.tool === 'move') {
      if (files.length) files.forEach((f) => edited.add(f))
      else edits++
    } else if (t.tool === 'execute') commands++
    else if (t.tool === 'read') reads++
    else if (t.tool === 'search') searches++
    else if (t.tool === 'fetch') fetches++
    else other++
  }
  const changed = edited.size + edits
  const parts = [
    changed && `Edited ${plural(changed, 'file', 'files')}`,
    commands && `Ran ${plural(commands, 'command', 'commands')}`,
    reads && `Read ${plural(reads, 'file', 'files')}`,
    searches && `Searched ${plural(searches, 'time', 'times')}`,
    fetches && `Fetched ${plural(fetches, 'page', 'pages')}`,
    other && `Used ${plural(other, 'tool', 'tools')}`,
  ].filter(Boolean) as string[]
  const failed = tools.filter((t) => t.status === 'failed').length
  const refused = tools.filter((t) => t.status === 'refused').length
  if (failed) parts.push(`${failed} failed`)
  if (refused) parts.push(`${refused} not allowed`)
  if (tools.some((t) => t.status === 'stopped')) parts.push('Stopped')
  return parts.join(' · ')
}

/** The lines of a chat as the screen shows them: each run of tool lines is one work block. */
export type ChatEntry = { kind: 'item'; item: ChatItem; at: number } | { kind: 'work'; tools: ToolItem[]; at: number }

export function chatEntries(items: ChatItem[]): ChatEntry[] {
  const out: ChatEntry[] = []
  items.forEach((item, at) => {
    const last = out[out.length - 1]
    if (item.kind !== 'tool') out.push({ kind: 'item', item, at })
    else if (last?.kind === 'work') last.tools.push(item)
    else out.push({ kind: 'work', tools: [item], at })
  })
  return out
}
