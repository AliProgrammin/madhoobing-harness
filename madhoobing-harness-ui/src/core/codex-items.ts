// The mapping between the Codex app server protocol (codex-protocol/, pinned to one Codex
// version) and the chat of the new workspace (shared/chat.ts). Pure, so the tests replay a
// recorded real turn through it.
//
// Items: an agent message is a line of text; a command, a file change and a tool call are tool
// lines with their command, their output, their diffs and how they ended. Server requests: a
// command or file change approval is a permission card with the decisions of Codex; a
// `request_user_input` question is a question card with its options and an "Other" box.
//
// Codex asks questions in two ways. A model of multi-agent version 1 calls `request_user_input`,
// and the app server sends `item/tool/requestUserInput`: the turn waits for the answer. A model
// of version 2 calls `request_user_input_async`: an agent message with `delivery: "async"` and
// its questions. Its tool returns at once, and the answer comes as a message of the user: into
// the same turn (`turn/steer`) while it runs, else as a new turn.
import type { AsyncUserInputQuestion } from './codex-protocol/v2/AsyncUserInputQuestion'
import type { CommandExecutionApprovalDecision } from './codex-protocol/v2/CommandExecutionApprovalDecision'
import type { CommandExecutionRequestApprovalParams } from './codex-protocol/v2/CommandExecutionRequestApprovalParams'
import type { FileChangeRequestApprovalParams } from './codex-protocol/v2/FileChangeRequestApprovalParams'
import type { FileUpdateChange } from './codex-protocol/v2/FileUpdateChange'
import type { ThreadItem } from './codex-protocol/v2/ThreadItem'
import type { ToolRequestUserInputParams } from './codex-protocol/v2/ToolRequestUserInputParams'
import type { ToolRequestUserInputResponse } from './codex-protocol/v2/ToolRequestUserInputResponse'
import { MAX_DIFF, MAX_INPUT, MAX_OUTPUT, type ChatItem, type PermissionCard, type QuestionCard, type QuestionReply, type ToolDiff, type ToolItem } from '../shared/chat.js'

const head = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}\n[${text.length - max} more characters]` : text)
const tail = (text: string, max: number): string => (text.length > max ? text.slice(text.length - max) : text)

/* ── commands ────────────────────────────────────────────────────────── */

/** The command that the user wrote, from the shell call that Codex runs:
 *  `/bin/zsh -lc 'wc -c color.txt'` is `wc -c color.txt`. */
export function commandText(raw: string): string {
  const m = /^\S*\/(?:ba|z)?sh\s+-l?c\s+([\s\S]+)$/.exec(raw.trim())
  if (!m) return raw
  const arg = m[1].trim()
  if (arg.startsWith("'") && arg.endsWith("'") && arg.length > 1) return arg.slice(1, -1).replace(/'\\''/g, "'")
  if (arg.startsWith('"') && arg.endsWith('"') && arg.length > 1) return arg.slice(1, -1).replace(/\\(["\\$`])/g, '$1')
  return arg
}

type Item = ThreadItem & Record<string, unknown>

/** The kind of a command, as the chat counts it: read, search or execute. */
function commandKind(actions: unknown): string {
  const list = Array.isArray(actions) ? (actions as { type?: string }[]) : []
  if (list.length && list.every((a) => a.type === 'read')) return 'read'
  if (list.length && list.every((a) => a.type === 'search' || a.type === 'listFiles')) return 'search'
  return 'execute'
}

const STATUS: Record<string, string> = { inProgress: 'in_progress', completed: 'completed', failed: 'failed', declined: 'refused' }

function firstLine(text: string, max = 100): string {
  const line = text.split('\n')[0]
  return line.length > max || text.includes('\n') ? `${line.slice(0, max).trimEnd()}…` : line
}

/* ── file changes ────────────────────────────────────────────────────── */

/** The parts of one file change, as whole lines: each line ends with its line break, as in the
 *  file. Codex gives a new file and a deleted file as their text, and a changed file as the
 *  hunks of a unified diff: each hunk is one part, at its first line. A line that is the end of
 *  a file with no last line break ("\ No newline at end of file") has no break. */
export function changeDiffs(change: FileUpdateChange): ToolDiff[] {
  const kind = change.kind.type
  if (kind === 'add') return [{ path: change.path, oldText: null, newText: head(change.diff, MAX_DIFF), line: 1 }]
  if (kind === 'delete') return [{ path: change.path, oldText: head(change.diff, MAX_DIFF), newText: '', line: 1 }]
  const target = change.kind.type === 'update' && change.kind.move_path ? change.kind.move_path : change.path
  const parts: ToolDiff[] = []
  type Part = { old: string[]; next: string[]; line: number; oldOpen: boolean; nextOpen: boolean }
  let part: Part | null = null
  const text = (lines: string[], open: boolean): string => (lines.length ? lines.join('\n') + (open ? '' : '\n') : '')
  const close = (): void => {
    if (part) parts.push({ path: target, oldText: head(text(part.old, part.oldOpen), MAX_DIFF), newText: head(text(part.next, part.nextOpen), MAX_DIFF), line: part.line })
    part = null
  }
  const rows = change.diff.split('\n')
  // A diff that ends with a line break leaves one empty row after its last line.
  if (rows[rows.length - 1] === '') rows.pop()
  let last = ''
  for (const row of rows) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(row)
    if (hunk) {
      close()
      part = { old: [], next: [], line: Math.max(1, Number(hunk[1])), oldOpen: false, nextOpen: false }
      continue
    }
    if (!part) continue
    if (row.startsWith('\\')) {
      // The line before has no line break: on its side, or on both for a context line.
      if (last !== '+') part.oldOpen = true
      if (last !== '-') part.nextOpen = true
      continue
    }
    last = row[0] ?? ' '
    const line = row.slice(1)
    if (last === '-') part.old.push(line)
    else if (last === '+') part.next.push(line)
    else {
      part.old.push(line)
      part.next.push(line)
    }
  }
  close()
  return parts
}

function fileTitle(changes: FileUpdateChange[]): string {
  if (!changes.length) return 'Edit files'
  const name = (p: string): string => p.slice(p.lastIndexOf('/') + 1)
  const verb = changes.every((c) => c.kind.type === 'add') ? 'Add' : changes.every((c) => c.kind.type === 'delete') ? 'Delete' : 'Edit'
  return changes.length === 1 ? `${verb} ${name(changes[0].path)}` : `${verb} ${changes.length} files`
}

/* ── items ───────────────────────────────────────────────────────────── */

/** True for the agent message that carries an async question of Codex. The question shows as
 *  a card, not as text. */
export function asyncQuestions(item: ThreadItem): AsyncUserInputQuestion[] | null {
  if (item.type !== 'agentMessage' || item.delivery !== 'async' || !item.questions?.length) return null
  return item.questions
}

/** The tool line of a Codex item, from the line it had before. Null for an item that is not a
 *  tool. */
function toolOf(item: Item, old: ToolItem | undefined): ToolItem | null {
  const base: ToolItem = old ?? { kind: 'tool', id: item.id, title: 'Tool', status: 'pending' }
  const status = STATUS[String(item.status)] ?? base.status
  switch (item.type) {
    case 'commandExecution': {
      const command = commandText(String(item.command ?? ''))
      const output = typeof item.aggregatedOutput === 'string' ? item.aggregatedOutput : null
      const done = status !== 'in_progress' && status !== 'pending'
      const exit = typeof item.exitCode === 'number' ? item.exitCode : null
      const term = base.term ?? { text: '', exit: null, ended: false }
      const next: ToolItem = {
        ...base,
        title: firstLine(command),
        tool: commandKind(item.commandActions),
        name: 'Shell',
        command: head(command, MAX_INPUT),
        status,
        term: { text: tail(output ?? term.text, MAX_OUTPUT), exit: exit ?? term.exit, ended: term.ended || done },
      }
      // A command that Codex never ran (declined) has no output.
      if (status === 'refused' && !next.term?.text) delete next.term
      return next
    }
    case 'fileChange': {
      const changes = (item.changes ?? []) as FileUpdateChange[]
      return {
        ...base,
        title: fileTitle(changes),
        tool: changes.length && changes.every((c) => c.kind.type === 'delete') ? 'delete' : 'edit',
        name: 'apply_patch',
        status,
        diffs: changes.flatMap(changeDiffs),
      }
    }
    case 'mcpToolCall': {
      const result = item.result as { content?: { type?: string; text?: string }[] } | null
      const text = (result?.content ?? []).filter((c) => c?.type === 'text' && typeof c.text === 'string').map((c) => c.text).join('\n')
      const error = (item.error as { message?: string } | null)?.message
      return {
        ...base,
        title: `${String(item.server)}: ${String(item.tool)}`,
        tool: 'other',
        name: String(item.tool),
        status,
        input: head(JSON.stringify(item.arguments ?? {}, null, 2), MAX_INPUT),
        ...(error || text ? { output: head(error ?? text, MAX_OUTPUT) } : {}),
      }
    }
    case 'dynamicToolCall': {
      const parts = (item.contentItems as { type?: string; text?: string }[] | null) ?? []
      const text = parts.filter((c) => c.type === 'inputText' && typeof c.text === 'string').map((c) => c.text).join('\n')
      return { ...base, title: String(item.tool), tool: 'other', name: String(item.tool), status, input: head(JSON.stringify(item.arguments ?? {}, null, 2), MAX_INPUT), ...(text ? { output: head(text, MAX_OUTPUT) } : {}) }
    }
    case 'webSearch': {
      const query = typeof item.query === 'string' ? item.query : ''
      return { ...base, title: query ? `Search the web: ${firstLine(query)}` : 'Search the web', tool: 'fetch', name: 'web_search', status: old?.status === 'pending' || !old ? 'in_progress' : base.status }
    }
    case 'imageView':
      return { ...base, title: `View ${String(item.path).slice(String(item.path).lastIndexOf('/') + 1)}`, tool: 'read', name: 'view_image', status: 'completed' }
    default:
      return null
  }
}

/** The chat after `item/started` or `item/completed` of one Codex item. */
export function applyItem(items: ChatItem[], item: ThreadItem, completed: boolean): ChatItem[] {
  if (item.type === 'agentMessage') {
    if (asyncQuestions(item)) return items
    const at = items.findIndex((i) => i.kind === 'agent' && i.id === item.id)
    // A message starts empty; its text comes with the deltas and with its end.
    if (at < 0) return item.text ? [...items, { kind: 'agent', id: item.id, text: item.text }] : items
    if (!completed || (items[at] as { text: string }).text === item.text) return items
    return replace(items, at, { kind: 'agent', id: item.id, text: item.text })
  }
  const at = items.findIndex((i) => i.kind === 'tool' && i.id === item.id)
  const next = toolOf(item as Item, at >= 0 ? (items[at] as ToolItem) : undefined)
  if (!next) return items
  // A web search has no status: it ends with its item.
  if (item.type === 'webSearch' && completed) next.status = 'completed'
  if (at < 0) return [...items, next]
  return JSON.stringify(items[at]) === JSON.stringify(next) ? items : replace(items, at, next)
}

/** The chat after `item/agentMessage/delta`: more text of a message. */
export function applyAgentDelta(items: ChatItem[], itemId: string, delta: string): ChatItem[] {
  if (!delta) return items
  const at = items.findIndex((i) => i.kind === 'agent' && i.id === itemId)
  if (at < 0) return [...items, { kind: 'agent', id: itemId, text: delta }]
  const old = items[at] as { kind: 'agent'; id: string; text: string }
  return replace(items, at, { ...old, text: old.text + delta })
}

/** The chat after `item/commandExecution/outputDelta`: more output of a command while it runs. */
export function applyOutputDelta(items: ChatItem[], itemId: string, delta: string): ChatItem[] {
  const at = items.findIndex((i) => i.kind === 'tool' && i.id === itemId)
  if (at < 0 || !delta) return items
  const old = items[at] as ToolItem
  const term = old.term ?? { text: '', exit: null, ended: false }
  return replace(items, at, { ...old, term: { ...term, text: tail(term.text + delta, MAX_OUTPUT) } })
}

function replace(items: ChatItem[], at: number, next: ChatItem): ChatItem[] {
  return [...items.slice(0, at), next, ...items.slice(at + 1)]
}

/* ── approvals ───────────────────────────────────────────────────────── */

/** The decisions that a card offers, in this order. A decision that writes a lasting rule into
 *  the Codex settings (an exec policy or network rule) is left out: the chat changes no
 *  settings of Codex. */
const DECISIONS: { id: 'accept' | 'acceptForSession' | 'decline' | 'cancel'; name: string; kind: string }[] = [
  { id: 'accept', name: 'Allow', kind: 'allow_once' },
  { id: 'acceptForSession', name: 'Allow for this chat', kind: 'allow_always' },
  { id: 'decline', name: 'Decline', kind: 'reject_once' },
  { id: 'cancel', name: 'Decline and stop', kind: 'reject_always' },
]

/** The permission card for a command approval. Codex lists the decisions it takes; Decline is
 *  always one, because the protocol always takes it. */
export function commandCard(params: CommandExecutionRequestApprovalParams & { availableDecisions?: CommandExecutionApprovalDecision[] | null }, tool?: ToolItem): PermissionCard {
  const offered = params.availableDecisions?.filter((d): d is string & CommandExecutionApprovalDecision => typeof d === 'string')
  const options = DECISIONS.filter((d) => !offered || d.id === 'decline' || offered.includes(d.id)).map((d) => ({ ...d }))
  const command = commandText(params.command ?? tool?.command ?? '')
  const what = params.kind && params.kind !== 'command' ? `Allow ${String(params.kind)}?` : `Run ${firstLine(command, 80) || 'a command'}?`
  const card: PermissionCard = { title: params.reason ? `${what} ${params.reason}` : what, options }
  const shown = tool ?? (command ? { kind: 'tool' as const, id: params.itemId, title: firstLine(command), status: 'pending', tool: 'execute', name: 'Shell', command } : undefined)
  if (shown) card.tool = shown
  return card
}

/** The permission card for a file change approval, with the diff of the change. */
export function fileCard(params: FileChangeRequestApprovalParams, tool?: ToolItem): PermissionCard {
  const what = tool ? `${tool.title}?` : 'Change files?'
  const reason = params.reason ? ` ${params.reason}` : params.grantRoot ? ` Codex asks to write in ${params.grantRoot}.` : ''
  const card: PermissionCard = { title: `${what}${reason}`, options: DECISIONS.map((d) => ({ ...d })) }
  if (tool) card.tool = tool
  return card
}

/** The decision for the answer of a card: the id of an option, else cancel. */
export function decisionOf(card: PermissionCard, reply: unknown): 'accept' | 'acceptForSession' | 'decline' | 'cancel' {
  const chosen = card.options.find((o) => o.id === reply)
  return (chosen?.id as 'accept' | 'acceptForSession' | 'decline' | 'cancel' | undefined) ?? 'cancel'
}

/* ── questions ───────────────────────────────────────────────────────── */

/** The question card for `item/tool/requestUserInput`. Each question has its options, and an
 *  Other box when Codex allows one or when it has no options. */
export function userInputCard(params: ToolRequestUserInputParams): QuestionCard {
  return {
    message: '',
    supported: true,
    questions: params.questions.map((q) => {
      const options = (q.options ?? []).map((o) => ({ value: o.label, label: o.label, description: o.description }))
      return {
        key: q.id,
        header: q.header,
        text: q.question,
        multi: false,
        options,
        otherKey: q.isOther || !options.length ? `${q.id}:other` : null,
        ...(q.isSecret ? { secret: true } : {}),
      }
    }),
  }
}

/** The answer of `item/tool/requestUserInput`. Skip (null) gives no answers: Codex then goes
 *  on with its best judgment. The text of the Other box is a note of the user, as the Codex
 *  terminal sends it; for a question with no options it is the answer itself. */
export function userInputResponse(card: QuestionCard, reply: QuestionReply | null): ToolRequestUserInputResponse {
  const answers: ToolRequestUserInputResponse['answers'] = {}
  if (!reply) return { answers }
  for (const q of card.questions) {
    const allowed = new Set(q.options.map((o) => o.value))
    const picks = (reply.picks[q.key] ?? []).filter((v) => allowed.has(v)).slice(0, 1)
    const other = (q.otherKey ? reply.other[q.otherKey] ?? '' : '').trim()
    const list = q.options.length ? [...picks, ...(other ? [`user_note: ${other}`] : [])] : other ? [other] : []
    if (list.length) answers[q.key] = { answers: list }
  }
  return { answers }
}

/** The question card for an async question of Codex. The screen of Codex always allows an
 *  answer in words, so each question has an Other box. */
export function asyncCard(questions: AsyncUserInputQuestion[]): QuestionCard {
  return {
    message: '',
    supported: true,
    questions: questions.map((q, n) => {
      const options = (q.options ?? []).map((o) => ({ value: o, label: o, description: '' }))
      return { key: `q${n}`, header: '', text: q.title, multi: false, options, otherKey: `q${n}:other` }
    }),
  }
}

/** The message that answers an async question, as the user would write it. Null when the user
 *  gave no answer (Skip). */
export function asyncAnswer(card: QuestionCard, reply: QuestionReply | null): string | null {
  if (!reply) return null
  const lines = card.questions.flatMap((q) => {
    const picks = (reply.picks[q.key] ?? []).map((v) => q.options.find((o) => o.value === v)?.label ?? v)
    const other = (q.otherKey ? reply.other[q.otherKey] ?? '' : '').trim()
    const said = [picks.join(', '), other].filter(Boolean).join(' - ')
    return said ? [`${q.text}\n${said}`] : []
  })
  if (!lines.length) return null
  return `My answer to your question:\n\n${lines.join('\n\n')}`
}

/** The message that tells Codex that the user skipped its async question. */
export const ASYNC_SKIPPED = 'I skip your question. Go on with your best judgment.'
