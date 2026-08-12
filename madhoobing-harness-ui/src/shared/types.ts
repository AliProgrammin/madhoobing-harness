// The shapes both processes agree on. The renderer never touches disk; the main
// process never renders. Everything crossing the bridge is one of these.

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
}

export interface Milestone {
  id: string
  title: string
  path: string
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
 *  this project and use it. `vault` is the name of an Automic Vault entry, never a value -
 *  the app can offer to use it without ever holding it. */
export interface HandyNote {
  label: string
  body: string
  url: string | null
  vault: string | null
  /** From credentials.md, which is gitignored and never leaves this machine. */
  local: boolean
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
  handy: HandyNote[]
  error: string | null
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

export const KIND_COLORS: Record<string, string> = {
  develop: '#6B5CFF',
  market: '#FFB020',
  finance: '#17C4A0',
  people: '#FF5C5C',
  default: '#8A93A3',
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
