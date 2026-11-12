export interface GitChange {
  path: string
  originalPath?: string
  index: string
  worktree: string
  conflict: boolean
}
export interface GitCommit { hash: string; subject: string; author: string; date: string }
export interface GitStatus {
  repository: boolean
  root: string
  branch: string
  head: string | null
  upstream: string | null
  ahead: number
  behind: number
  changes: GitChange[]
  outgoing: GitCommit[]
  indexToken: string
}
export interface GitDiff { text: string; binary: boolean; truncated: boolean }

/** One file that differs from HEAD in the working tree, with git's own line counts. */
export interface ChangedFile {
  path: string
  status: 'M' | 'A' | 'D'
  plus: number
  minus: number
  binary: boolean
  /** The agent session whose write is on disk now, from its transcript, and its ticket. */
  by?: Writer
}
/** An agent that wrote a file: see src/core/agents.ts. */
export interface Writer { agent: string; session: string; ticket: string | null; at: string; live: boolean }
/** A recent commit. `ticket` is the ticket id at the start of its subject, if any. */
export interface RecentCommit {
  hash: string
  subject: string
  author: string
  date: string
  ticket: string | null
  files: { path: string; plus: number; minus: number; binary: boolean }[]
}
/** What the Files editor shows as changed. Paths are relative to the project folder. */
export interface EditorChanges {
  repository: boolean
  branch: string
  head: string | null
  files: ChangedFile[]
  /** Null when HEAD is the `knownHead` the page sent: its commits did not change. */
  commits: RecentCommit[] | null
}
/** Who last changed one line, by `git blame` on HEAD. */
export interface LineBlame { hash: string; author: string; date: string; subject: string; ticket: string | null }
/** One hunk to revert: lines [a0,a1) of HEAD replace lines [b0,b1) of the file on disk. The
 *  lines are what the page saw, so the host can refuse when the file changed since. */
export interface Hunk { a0: number; a1: number; b0: number; b1: number; old: string[]; now: string[] }
