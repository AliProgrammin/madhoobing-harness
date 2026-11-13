// The shapes both processes agree on. The renderer never touches disk; the main
// process never renders. Everything crossing the bridge is one of these.

/** Why the editor could not write a file it may not write: the one save error a person can
 *  fix in place, with "Make writable and save". */
export const READ_ONLY = 'The file is read-only on disk (permission denied).'

export type Status = 'todo' | 'in-progress' | 'in-review' | 'done'
export const STATUSES: Status[] = ['todo', 'in-progress', 'in-review', 'done']

/** herdr's own vocabulary for what a pane is doing. `unknown` is what a pane
 *  reports before any agent has claimed it. */
export type AgentState = 'idle' | 'working' | 'blocked' | 'done' | 'unknown'

export interface Ticket {
  id: string
  title: string
  status: Status
  milestone: string | null
  blockedBy: string[]
  path: string
  body: string
  /** A usage limit freed it (a `## Hand-off` section and no session), and no other session
   *  took it yet. */
  limited?: boolean
}

/** One entry of a project's ordered backup list: an agent and the account folder it runs
 *  on. An empty account is the agent's default folder. */
export const BACKUP_AGENTS = ['claude', 'codex', 'opencode'] as const
export interface BackupAgent {
  agent: (typeof BACKUP_AGENTS)[number]
  account: string
}

/** One line of a ticket's `## Evidence` section, as `ticket show --json` returns it: a file
 *  that proves the ticket. `local` is the CLI's own mark for a path git ignores, so the file
 *  lives on this machine alone. */
export interface Evidence {
  date: string
  path: string
  note: string
  local: boolean
}

export interface Milestone {
  id: string
  title: string
  path: string
  body?: string
}

export interface Board {
  todo: number
  prog: number
  review: number
  done: number
}

export interface Pane {
  id: string
  title: string
  state: AgentState
  agent: string | null
  message: string | null
}

export interface Project {
  id: string
  name: string
  path: string
  /** Declared by the project, so a marketing or finance harness renames its own
   *  vocabulary without the app growing a branch per kind. */
  kind: string
  color: string
  addedAt: number
}

/** One line of the memory file's "Try it yourself" section: what a person needs to open
 *  this project and use it. Never a credential value - memory.md holds names and urls, and
 *  the values live in credentials.md, which is the user's own file. */
export interface HandyNote {
  label: string
  body: string
  url: string | null
  /** From credentials.md, which is gitignored and never leaves this machine. */
  local: boolean
  /** A heading in the file: a title over the lines under it, never a value. */
  heading: boolean
}

/** Both files behind the strip, read together. */
export interface Handy {
  notes: HandyNote[]
  /** credentials.md is on disk, even when it has nothing to show. Without it the strip
   *  offers to create it. */
  hasCredentials: boolean
}

export interface ProjectState {
  id: string
  board: Board
  tickets: Ticket[]
  milestones: Milestone[]
  /** What ./factory next says: the harness's own answer, never our guess. */
  next: { action: string; item: string | null; title?: string; reason?: string; hint?: string } | null
  panes: Pane[]
  agent: AgentState
  handy: Handy
  error: string | null
  /** Every agent that could take the freed work is at its limit: the app waits for the
   *  earliest reset, null when no reset time is known. */
  limitWait?: { until: string | null } | null
}

export type AttentionKind = 'blocked' | 'review' | 'question'

export interface Attention {
  id: string
  projectId: string
  kind: AttentionKind
  title: string
  meta: string
  ticket: string | null
}

export interface FileNode {
  name: string
  path: string
  dir: boolean
  children?: FileNode[]
}

export interface Artifact {
  name: string
  path: string
  ext: string
  size: number
  mtime: number
  kind: 'design' | 'image' | 'video' | 'other'
}

/** A Word or Excel file after the main process converted it: what the page draws. */
export type OfficeDoc =
  | { kind: 'docx'; html: string }
  | { kind: 'xlsx'; sheets: { name: string; rows: string[][] }[] }

export const KIND_COLORS: Record<string, string> = {
  develop: '#6B5CFF',
  market: '#FFB020',
  finance: '#17C4A0',
  people: '#FF5C5C',
  default: '#8A93A3',
}

/** What the harness says when a project's copy is older than the app's: the CLI's own
 *  `behind` envelope, plus whether the user already said "not now" to this version. */
export interface Behind {
  have: number | null
  latest: number
  /** What each version since `have` brought, in the harness's own words. */
  since: string[]
  /** Shipped files not on disk in this project. */
  missing: string[]
  message: string
  notNow: boolean
}

/** What `factory update` reports, dry run or real. Only the fields the window shows. */
export interface UpdateReport {
  updated: boolean
  dryRun?: boolean
  version: string
  files?: string[]
  kept?: string[]
  divergence?: string
  /** The board is still buried by the project's own ignore rule. Must reach the user. */
  warning?: string
  missing?: string[]
  note?: string
}

/** A Lavish review session: an artifact being served for the user to annotate. */
export interface LavishSession {
  id: string
  url: string
  file: string
  title: string
  status: string
  pending: number
  projectId: string | null
}
