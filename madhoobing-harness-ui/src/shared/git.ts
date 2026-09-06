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
