// The saved chats of each project. Chats are personal state, not project files: they live in
// the app's user data folder, one file for each project folder, and never in the repository.
// The app reads them at start, so the chat list, the messages, the drafts and the last chat of
// each project come back after a restart. The session id of the agent is kept too (the ACP
// session of Claude, the thread of Codex), so a chat can continue the same conversation.
import { chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { host } from './host.js'
import { MAX_DIFF, MAX_OUTPUT, stopTools, type AgentKind, type ChatItem, type ToolDiff, type ToolItem } from '../shared/chat.js'
import { layoutFrom, type Layout } from '../shared/layout.js'

export interface SavedChat {
  chatId: string
  /** The agent of the chat. A file from before Codex chats has none: Claude. */
  agent: AgentKind
  title: string
  /** The ACP session or the Codex thread of the chat, or null when it never started one. */
  sessionId: string | null
  items: ChatItem[]
  draft: string
  createdAt: number
  /** The panels of the chat as the user left them, or null for the default layout. */
  layout: Layout | null
}

export interface SavedProject {
  version: 1
  /** The project folder. The file name comes from it. */
  path: string
  /** The chat that shows when the project opens, or null. */
  current: string | null
  chats: SavedChat[]
}

/** A chat keeps its newest lines only, so a long chat does not make the file large. */
export const MAX_ITEMS = 400

const KINDS = new Set(['user', 'agent', 'tool', 'answer', 'notice'])

function dir(): string {
  return path.join(host().userData, 'chats')
}

export function fileFor(projectPath: string): string {
  return path.join(dir(), `${crypto.createHash('sha1').update(path.resolve(projectPath)).digest('hex').slice(0, 16)}.json`)
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** A saved tool line, field by field. A line that had not ended when the app quit says that
 *  it stopped: no adapter runs it after a restart. */
function toolFrom(raw: any): ToolItem {
  const item: ToolItem = { kind: 'tool', id: str(raw.id), title: str(raw.title), status: str(raw.status) }
  for (const k of ['tool', 'name', 'input', 'command', 'output'] as const) if (str(raw[k])) item[k] = str(raw[k]).slice(0, MAX_DIFF)
  if (Array.isArray(raw.diffs))
    item.diffs = raw.diffs
      .filter((d: any) => d && typeof d === 'object' && str(d.path))
      .map((d: any): ToolDiff => ({ path: d.path, oldText: typeof d.oldText === 'string' ? d.oldText.slice(0, MAX_DIFF) : null, newText: str(d.newText).slice(0, MAX_DIFF), line: Number.isInteger(d.line) ? d.line : null }))
  if (raw.term && typeof raw.term === 'object')
    item.term = { text: str(raw.term.text).slice(-MAX_OUTPUT), exit: Number.isInteger(raw.term.exit) ? raw.term.exit : null, ended: raw.term.ended === true }
  return stopTools([item])[0] as ToolItem
}

function itemFrom(raw: any): ChatItem | null {
  if (!raw || typeof raw !== 'object' || !KINDS.has(raw.kind)) return null
  switch (raw.kind) {
    case 'agent':
      return { kind: 'agent', id: str(raw.id), text: str(raw.text) }
    case 'tool':
      return toolFrom(raw)
    default:
      return { kind: raw.kind, text: str(raw.text) }
  }
}

/** The saved file of one project, checked field by field. A file that is not there, or that
 *  is not a saved project of this folder, gives an empty project. */
export function savedFrom(raw: unknown, projectPath: string): SavedProject {
  const empty: SavedProject = { version: 1, path: projectPath, current: null, chats: [] }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty
  const r = raw as Record<string, unknown>
  if (r.path !== projectPath || !Array.isArray(r.chats)) return empty
  const chats = r.chats.flatMap((c: any): SavedChat[] => {
    if (!c || typeof c !== 'object' || !str(c.chatId)) return []
    const agent: AgentKind = c.agent === 'codex' ? 'codex' : 'claude'
    return [{
      chatId: c.chatId,
      agent,
      title: str(c.title) || (agent === 'codex' ? 'Codex chat' : 'Claude chat'),
      sessionId: str(c.sessionId) || null,
      items: (Array.isArray(c.items) ? c.items : []).map(itemFrom).filter((i: ChatItem | null): i is ChatItem => !!i).slice(-MAX_ITEMS),
      draft: str(c.draft),
      createdAt: Number.isFinite(c.createdAt) ? c.createdAt : 0,
      layout: c.layout ? layoutFrom(c.layout) : null,
    }]
  })
  const current = str(r.current)
  return { version: 1, path: projectPath, current: chats.some((c) => c.chatId === current) ? current : null, chats }
}

export async function read(projectPath: string): Promise<SavedProject> {
  try {
    return savedFrom(JSON.parse(await fs.readFile(fileFor(projectPath), 'utf8')), projectPath)
  } catch {
    return savedFrom(null, projectPath)
  }
}

/** Write the file of one project at once. A write goes to a new file first, so a crash in the
 *  write leaves the last good file. The chats are personal: only the user can read the folder
 *  (700) and the files (600). */
export function writeNow(saved: SavedProject): void {
  const file = fileFor(saved.path)
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  chmodSync(path.dirname(file), 0o700)
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify({ ...saved, chats: saved.chats.map((c) => ({ ...c, items: c.items.slice(-MAX_ITEMS) })) }), { mode: 0o600 })
  chmodSync(tmp, 0o600)
  renameSync(tmp, file)
}
