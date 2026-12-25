/** A file that the page showed, with the time of its last write. Null when it is deleted. */
export interface SeenFile { path: string; stamp: number | null }
/** The commits that are on no server yet. `remote` is false for a project that has no server. */
export interface Unpushed { remote: boolean; count: number; commits: LineBlame[] }

/** One file that differs from HEAD in the working tree, with git's own line counts. */
export interface ChangedFile {
  path: string
  status: 'M' | 'A' | 'D'
  plus: number
  minus: number
  binary: boolean
  /** The agent session whose write is on disk now, from its transcript, and its task. */
  by?: Writer
}
/** An agent that wrote a file: see src/core/agents.ts. */
export interface Writer {
  /** The program: Claude, Codex or OpenCode. */
  tool: string
  /** The name of its session. */
  agent: string
  session: string
  /** The slice that the session worked on. */
  task: string | null
  at: string
  live: boolean
}
/** A recent commit. `task` is the slice name, or the id of the first harness, at the start of its subject. */
export interface RecentCommit {
  hash: string
  subject: string
  author: string
  date: string
  task: string | null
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
export interface LineBlame { hash: string; author: string; date: string; subject: string; task: string | null }
/** One hunk to revert: lines [a0,a1) of HEAD replace lines [b0,b1) of the file on disk. The
 *  lines are what the page saw, so the host can refuse when the file changed since. */
export interface Hunk { a0: number; a1: number; b0: number; b1: number; old: string[]; now: string[] }
