// Which agent session last wrote a file, and for which ticket. The data is the agents' own
// transcripts: Claude Code writes one JSONL file per session (and one per subagent) with each
// Edit, Write, MultiEdit and NotebookEdit call and its result; Codex writes one per session
// with each apply_patch call. The board says which session holds which ticket.
//
// Only what is needed leaves this file: a project path, an agent name, a session id, a ticket
// id and a time. Transcripts are read as a stream, only for the open project, only the last
// seven days, and only the bytes added since the last read.
import { execFile } from 'node:child_process'
import { createReadStream, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import matter from 'gray-matter'

const execFileAsync = promisify(execFile)

import type { Writer } from '../shared/git.js'
// Writer.agent is a Claude session's name, a subagent's type and id, or "codex" and an id;
// `at` is when the write came back as done; `live` says it is under a minute old.

interface Write { rel: string; at: number; agent: string; session: string }
interface Move { ticket: string; at: number; session: string }
interface Seen {
  offset: number
  mtime: number
  /** A line that the last read cut in two. */
  rest: string
  writes: Write[]
  moves: Move[]
  pending: Map<string, Write>
  codexCwd?: string | null
  codexSession?: string
}

const WEEK = 7 * 24 * 3600 * 1000
/** The most bytes one call reads across all transcripts; the rest waits for the next call. */
const BUDGET = 96 * 1024 * 1024
const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const MOVE = /\bticket move ([FBC]\d{3}) in-progress\b/

const seen = new Map<string, Seen>()

const claudeRoots = (): string[] =>
  (process.env.HARNESS_CLAUDE_PROJECTS?.split(path.delimiter) ?? [
    path.join(os.homedir(), '.claude', 'projects'),
    path.join(os.homedir(), '.claude-work', 'projects'),
  ]).filter(Boolean)
const codexRoot = (): string => process.env.HARNESS_CODEX_SESSIONS ?? path.join(os.homedir(), '.codex', 'sessions')
const opencodeDb = (): string => process.env.HARNESS_OPENCODE_DB ?? path.join(os.homedir(), '.local', 'share', 'opencode', 'opencode.db')

/** Claude Code names a project folder by its working directory, each other character a dash. */
const encode = (dir: string): string => dir.replace(/[^a-zA-Z0-9]/g, '-')

async function list(dir: string): Promise<import('node:fs').Dirent[]> {
  return fs.readdir(dir, { withFileTypes: true }).catch(() => [])
}

/** The transcript files of the project: its own folders, and those of folders below it. */
async function claudeFiles(dirs: string[]): Promise<string[]> {
  const names = dirs.map(encode)
  const out: string[] = []
  for (const root of claudeRoots())
    for (const e of await list(root)) {
      if (!e.isDirectory() || !names.some((n) => e.name === n || e.name.startsWith(n + '-'))) continue
      const folder = path.join(root, e.name)
      for (const f of await list(folder)) {
        if (f.isFile() && f.name.endsWith('.jsonl')) out.push(path.join(folder, f.name))
        else if (f.isDirectory())
          for (const s of await list(path.join(folder, f.name, 'subagents')))
            if (s.isFile() && s.name.endsWith('.jsonl')) out.push(path.join(folder, f.name, 'subagents', s.name))
      }
    }
  return out
}

/** Codex keeps sessions by day: the files of the last seven days. */
async function codexFiles(): Promise<string[]> {
  const out: string[] = []
  for (let d = 0; d < 8; d++) {
    const day = new Date(Date.now() - d * 86400000)
    const folder = path.join(codexRoot(), String(day.getFullYear()), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0'))
    for (const f of await list(folder)) if (f.isFile() && f.name.endsWith('.jsonl')) out.push(path.join(folder, f.name))
  }
  return out
}

/** A path from a transcript as a path of the project, or null when it is outside. */
function relOf(dirs: string[], file: string, cwd?: string): string | null {
  const full = path.resolve(cwd ?? '/', file)
  for (const dir of dirs) {
    const rel = path.relative(dir, full)
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel.split(path.sep).join('/')
  }
  return null
}

function claudeLine(line: string, s: Seen, dirs: string[]): void {
  if (line.includes('"tool_use"') && (line.includes('"name":"Bash"') || /"name":"(Edit|Write|MultiEdit|NotebookEdit)"/.test(line))) {
    const d = JSON.parse(line)
    if (d.type !== 'assistant' || !Array.isArray(d.message?.content)) return
    const at = Date.parse(d.timestamp)
    const agent = d.agentId ? `${d.attributionAgent || 'subagent'} ${String(d.agentId).slice(0, 6)}` : d.slug || `claude ${String(d.sessionId).slice(0, 8)}`
    for (const c of d.message.content) {
      if (c?.type !== 'tool_use') continue
      if (c.name === 'Bash') {
        const m = MOVE.exec(String(c.input?.command ?? ''))
        if (m) s.moves.push({ ticket: m[1], at, session: d.sessionId })
      } else if (WRITE_TOOLS.has(c.name)) {
        const rel = relOf(dirs, String(c.input?.file_path ?? c.input?.notebook_path ?? ''))
        if (rel) s.pending.set(c.id, { rel, at, agent, session: d.sessionId })
      }
    }
  } else if (s.pending.size && line.includes('"tool_result"')) {
    const d = JSON.parse(line)
    if (!Array.isArray(d.message?.content)) return
    for (const c of d.message.content) {
      const w = c?.type === 'tool_result' ? s.pending.get(c.tool_use_id) : undefined
      if (!w) continue
      s.pending.delete(c.tool_use_id)
      if (!c.is_error) s.writes.push({ ...w, at: Date.parse(d.timestamp) || w.at })
    }
  }
}

function codexLine(line: string, s: Seen, dirs: string[]): void {
  if (line.includes('"session_meta"')) {
    const d = JSON.parse(line)
    if (d.type !== 'session_meta') return
    const cwd = String(d.payload?.cwd ?? '')
    s.codexCwd = relOf(dirs, '.', cwd) !== null || dirs.includes(path.resolve(cwd)) ? cwd : null
    s.codexSession = String(d.payload?.id ?? '')
    return
  }
  if (!s.codexCwd) return
  if (line.includes('"apply_patch"') || line.includes('ticket move')) {
    const d = JSON.parse(line)
    const p = d.payload ?? {}
    const at = Date.parse(d.timestamp)
    const call = String(p.input ?? p.arguments ?? '')
    const m = MOVE.exec(call)
    if (m && (p.type === 'function_call' || p.type === 'custom_tool_call')) s.moves.push({ ticket: m[1], at, session: s.codexSession! })
    if (p.name === 'apply_patch' && p.type === 'custom_tool_call')
      for (const l of call.split('\n')) {
        const f = /^\*\*\* (?:Update|Add|Delete) File: (.+)$|^\*\*\* Move to: (.+)$/.exec(l)
        const rel = f && relOf(dirs, (f[1] ?? f[2]).trim(), s.codexCwd)
        if (rel) s.pending.set(`${p.call_id}:${rel}`, { rel, at, agent: `codex ${s.codexSession!.slice(0, 8)}`, session: s.codexSession! })
      }
  } else if (s.pending.size && line.includes('"custom_tool_call_output"')) {
    const d = JSON.parse(line)
    const p = d.payload ?? {}
    const ok = /^Exit code: 0\b/.test(String(p.output ?? ''))
    for (const [k, w] of [...s.pending]) {
      if (!k.startsWith(`${p.call_id}:`)) continue
      s.pending.delete(k)
      if (ok) s.writes.push({ ...w, at: Date.parse(d.timestamp) || w.at })
    }
  }
}

/** Read what a transcript gained since the last call, line by line. */
async function follow(file: string, dirs: string[], budget: { left: number }, codex: boolean): Promise<Seen | null> {
  const st = await fs.stat(file).catch(() => null)
  if (!st || Date.now() - st.mtimeMs > WEEK) return null
  // Kept by project and file: the same transcript can name files of two nested projects.
  const key = `${dirs[0]}\0${file}`
  let s = seen.get(key)
  if (!s || st.size < s.offset) {
    s = { offset: 0, mtime: 0, rest: '', writes: [], moves: [], pending: new Map() }
    seen.set(key, s)
  }
  if (codex && s.codexCwd === null) return s
  if (st.size === s.offset || budget.left <= 0) return s
  const end = Math.min(st.size, s.offset + budget.left)
  budget.left -= end - s.offset
  const state = s
  await new Promise<void>((resolve) => {
    const stream = createReadStream(file, { start: state.offset, end: end - 1, encoding: 'utf8' })
    stream.on('data', (chunk) => {
      const parts = (state.rest + chunk).split('\n')
      state.rest = parts.pop() ?? ''
      for (const line of parts) {
        try {
          if (codex) codexLine(line, state, dirs)
          else claudeLine(line, state, dirs)
        } catch {
          /* a line that is not JSON: skip it */
        }
        if (codex && state.codexCwd === null) {
          stream.destroy()
          break
        }
      }
    })
    stream.on('close', resolve)
    stream.on('error', () => resolve())
  })
  s.offset = end
  s.mtime = st.mtimeMs
  // A cut line stays in `rest`; keep only the writes and moves, which are small.
  if (s.writes.length > 5000) s.writes = s.writes.slice(-5000)
  return s
}

/** Read completed write/edit and ticket-move tool calls from OpenCode's SQLite store. */
async function opencodeFollow(dirs: string[]): Promise<Seen | null> {
  const db = opencodeDb()
  const st = await fs.stat(db).catch(() => null)
  if (!st) return null
  const walSt = await fs.stat(`${db}-wal`).catch(() => null)
  const mtime = Math.max(st.mtimeMs, walSt?.mtimeMs ?? 0)
  if (Date.now() - mtime > WEEK) return null
  const key = `${dirs[0]}\0${db}`
  let s = seen.get(key)
  if (!s) {
    s = { offset: Date.now() - WEEK, mtime: 0, rest: '', writes: [], moves: [], pending: new Map() }
    seen.set(key, s)
  }
  if (s.mtime === mtime) return s
  const since = Math.floor(s.offset)
  const sql = `
    SELECT p.session_id AS session, s.slug AS slug, s.directory AS cwd, p.time_updated AS at,
           json_extract(p.data, '$.tool') AS tool,
           COALESCE(json_extract(p.data, '$.state.input.filePath'), json_extract(p.data, '$.state.input.path')) AS file,
           json_extract(p.data, '$.state.input.command') AS command
    FROM part p
    JOIN session s ON s.id = p.session_id
    WHERE p.time_updated > ${since}
      AND json_extract(p.data, '$.type') = 'tool'
      AND json_extract(p.data, '$.state.status') = 'completed'
      AND json_extract(p.data, '$.tool') IN ('edit', 'write', 'bash', 'shell')
    ORDER BY p.time_updated ASC;
  `
  try {
    const { stdout } = await execFileAsync('sqlite3', ['-readonly', '-json', db, sql], { maxBuffer: 16 * 1024 * 1024 })
    const rows: Array<{ session: string; slug?: string; cwd?: string; at: number; tool: string; file?: string; command?: string }> =
      stdout.trim() ? JSON.parse(stdout) : []
    for (const r of rows) {
      const at = Number(r.at) || Date.now()
      if (at > s.offset) s.offset = at
      const cwd = String(r.cwd ?? '')
      const inProj = cwd && (relOf(dirs, '.', cwd) !== null || dirs.includes(path.resolve(cwd)))
      if (r.tool === 'bash' || r.tool === 'shell') {
        if (!inProj) continue
        const m = MOVE.exec(String(r.command ?? ''))
        if (m) s.moves.push({ ticket: m[1], at, session: r.session })
      } else if (r.tool === 'edit' || r.tool === 'write') {
        const rel = relOf(dirs, String(r.file ?? ''), cwd || '/')
        if (rel) {
          const agent = r.slug ? `opencode ${r.slug}` : `opencode ${String(r.session).slice(0, 8)}`
          s.writes.push({ rel, at, agent, session: r.session })
        }
      }
    }
    s.mtime = mtime
    if (s.writes.length > 5000) s.writes = s.writes.slice(-5000)
  } catch {
    /* sqlite3 unavailable or locked: skip */
  }
  return s
}

const fronts = new Map<string, { mtime: number; data: { id?: string; session?: string } }>()

/** The ticket ids each session holds on the board, from `session:` in each ticket. */
async function boardSessions(dir: string): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  const base = path.join(dir, '.factory', 'tickets')
  for (const status of await list(base)) {
    if (!status.isDirectory()) continue
    for (const f of await list(path.join(base, status.name))) {
      if (!f.name.endsWith('.md')) continue
      const file = path.join(base, status.name, f.name)
      const mtime = (await fs.stat(file).catch(() => null))?.mtimeMs ?? 0
      let data = fronts.get(file)?.mtime === mtime ? fronts.get(file)!.data : null
      if (!data) {
        const text = await fs.readFile(file, 'utf8').catch(() => '')
        try {
          data = matter(text).data as { id?: string; session?: string }
        } catch {
          data = {}
        }
        fronts.set(file, { mtime, data })
      }
      if (data.id && data.session) out.set(String(data.session), [...(out.get(String(data.session)) ?? []), String(data.id)])
    }
  }
  return out
}

/**
 * For each changed file, the agent session that wrote it last, when that write is still what
 * is on disk: a file changed after the write (by a person, a script or another tool) has no
 * writer. The ticket is the last one the session moved to in-progress before the write, when
 * the board confirms that session holds it; else the one ticket the board gives the session.
 */
export async function writers(dir: string, rels: string[]): Promise<Record<string, Writer>> {
  if (!rels.length) return {}
  const dirs = [...new Set([path.resolve(dir), await fs.realpath(dir).catch(() => path.resolve(dir))])]
  const budget = { left: BUDGET }
  const all: Seen[] = []
  for (const f of await claudeFiles(dirs)) {
    const s = await follow(f, dirs, budget, false)
    if (s) all.push(s)
  }
  for (const f of await codexFiles()) {
    const s = await follow(f, dirs, budget, true)
    if (s) all.push(s)
  }
  const oc = await opencodeFollow(dirs)
  if (oc) all.push(oc)
  const want = new Set(rels)
  const last = new Map<string, Write>()
  for (const s of all)
    for (const w of s.writes) if (want.has(w.rel) && (last.get(w.rel)?.at ?? 0) < w.at) last.set(w.rel, w)
  if (!last.size) return {}
  const moves = all.flatMap((s) => s.moves)
  const board = await boardSessions(dir)
  const out: Record<string, Writer> = {}
  for (const [rel, w] of last) {
    const st = await fs.stat(path.join(dir, rel)).catch(() => null)
    // The file on disk is newer than the write: someone else changed it since.
    if (st && st.mtimeMs > w.at + 3000) continue
    const held = board.get(w.session) ?? []
    const move = moves.filter((m) => m.session === w.session && m.at <= w.at && held.includes(m.ticket)).sort((a, b) => b.at - a.at)[0]
    out[rel] = {
      agent: w.agent,
      session: w.session,
      ticket: move?.ticket ?? (held.length === 1 ? held[0] : null),
      at: new Date(w.at).toISOString(),
      live: Date.now() - w.at < 60_000,
    }
  }
  return out
}
