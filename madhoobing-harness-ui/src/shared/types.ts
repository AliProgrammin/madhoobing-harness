// The shapes both processes agree on. The renderer never touches disk; the main
// process never renders. Everything crossing the bridge is one of these.
import type { SliceAsk, TerminalAsk } from './ask.js'
import type { WorkItem } from './work.js'

/** Why the editor could not write a file it may not write: the one save error a person can
 *  fix in place, with "Make writable and save". */
export const READ_ONLY = 'The file is read-only on disk (permission denied).'

/** herdr's own vocabulary for what a pane is doing. `unknown` is what a pane
 *  reports before any agent has claimed it. */
export type AgentState = 'idle' | 'working' | 'blocked' | 'done' | 'unknown'

export interface Pane {
  id: string
  title: string
  state: AgentState
  agent: string | null
  message: string | null
  /** The question on the screen of a pane that waits. Absent when the screen has none that the
   *  app can read. */
  ask?: TerminalAsk
}

export interface Project {
  id: string
  name: string
  path: string
  addedAt: number
}

/** One line of what a person needs to run this project and to sign in. */
export interface HandyNote {
  label: string
  body: string
  url: string | null
  /** From the user's own logins, which Git ignores and which never leave this machine. */
  local: boolean
  /** A heading in the file: a title over the lines under it, never a value. */
  heading: boolean
}

/** The Commands of README.md and the logins, read together. */
export interface Handy {
  notes: HandyNote[]
  /** The file with the logins is on disk, also when it has nothing to show. */
  hasCredentials: boolean
}

/** What a delete of a project takes, before the user says yes. */
export interface DeletePlan {
  path: string
  /** Why the app does not delete it now, or null. */
  blocked: string | null
  /** What only this folder holds. Empty when all of it is online too. */
  facts: string[]
}

/** What "Remove the harness" takes from a project, and what stays. The harness goes to the Trash. */
export interface UninstallPlan {
  remove: string[]
  keep: string[]
  /** Why the app does not remove it now. */
  blocked?: string | null
}

/** What the installer does in a folder. */
export interface InstallPlan {
  mode: 'new' | 'add' | 'update' | 'move'
  /** The open work of the first harness that becomes slices. */
  slices: string[]
  skills: string[]
}

export interface ProjectState {
  id: string
  /** The project keeps its files in the folder of the first harness. It shows no work until it moves. */
  old: boolean
  /** Every slice of the project. */
  work: WorkItem[]
  questions: Questions
  /** A review page that is open now and waits for the user. */
  review: PlanReview | null
  handy: Handy
  panes: Pane[]
  agent: AgentState
  error: string | null
}

/** The open questions of all slices of a project. */
export interface Questions {
  asks: SliceAsk[]
  /** The agents have no more work without an answer, since this ISO time. Null while they have work. */
  readyAt: string | null
}

export interface PlanReview {
  url: string
  title: string
  /** When the review opened, as an ISO time. */
  startedAt?: string
}

/** What a click on a notification opens. */
export interface WaitTarget {
  id: string
  projectId: string
  /** An agent that waits in a terminal, a question page, a plan review, an agent that finished, or a
   *  question of an agent in a chat. */
  kind: 'blocked' | 'question' | 'plan' | 'finished' | 'chat'
  /** The key of the chat. */
  chat?: string
}

/** One notification of the operating system: the project with what it needs, and the question. */
export interface WaitNote extends WaitTarget {
  project: string
  /** The name of the chat that asks. */
  work?: string
  question: string
}

export interface FileNode {
  name: string
  path: string
  dir: boolean
  children?: FileNode[]
}

/** What the viewer of a file must be able to show. */
export type FileKind = 'design' | 'image' | 'video' | 'other'

/** A Word or Excel file after the main process converted it: what the page draws. */
export type OfficeDoc =
  | { kind: 'docx'; html: string }
  | { kind: 'xlsx'; sheets: { name: string; rows: string[][] }[] }

/** One problem a check command printed: a file, a line and a message. `line` and `col` are
 *  1-based; `col` is 1 when the tool names no column. */
export interface Problem {
  path: string
  line: number
  col: number
  sev: 'err' | 'warn'
  message: string
  /** The rule or error code the tool named (`TS2339`, `no-unused-vars`, `F841`), or ''. */
  code: string
  /** The command that printed it. */
  command: string
}

/** One command of a check run and what it printed. `exitCode` is null while it runs, and
 *  for a command that was stopped or timed out. */
export interface CheckStep {
  label: string
  command: string
  exitCode: number | null
  output: string
  ms: number
}

/** The last run of the project's checks: each command, its output and exit code, and the
 *  problems read from the output. */
export interface CheckRun {
  projectId: string
  status: 'running' | 'passed' | 'failed' | 'stopped' | 'timeout'
  startedAt: string
  steps: CheckStep[]
  problems: Problem[]
}
