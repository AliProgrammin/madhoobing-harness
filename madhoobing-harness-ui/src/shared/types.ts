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

/** One line of what a person needs to open this project and use it: the recipe and the
 *  feature map of verify.md, or the "Try it yourself" section of memory.md in a project from
 *  before harness version 45. Never a credential value - those files hold names and urls,
 *  and the values live in credentials.md, which is the user's own file. */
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
  /** The committed file the notes come from: verify.md, or memory.md for a project that
   *  still has only its "Try it yourself" section. The panel names it and edits it. */
  source: '.factory/verify.md' | '.factory/memory.md'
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
  /** A plan review that is open now and waits for the user. */
  review?: PlanReview | null
  /** Features that became ready to try, newest first. Only dated entries. */
  ready?: ReadyFeature[]
  /** What `factory status` lists as waiting on the user: ticket waits and recorded questions. */
  waiting?: Waiting[]
  /** The question page of the project, as `factory status` reports it. Null for a CLI from
   *  before the question page: its `waiting` entries then count as old questions. */
  questions?: Questions | null
  /** The tickets and questions that the user parked with "Not yet", as `factory status` lists them. */
  parked?: Parked[]
  /** The review-gates skill is installed. Only then a ticket in review waits on the user. */
  gates?: boolean
  /** Plain-English behavior changes read from `.factory/changes.json`, newest first. */
  changes?: ChangeEntry[]
  /** The 3 first lines of `factory status`: finished or not, where to open it, what is left.
   *  Null for a CLI from before them. */
  where?: Where | null
  /** The Later list of `factory status`: work that is not for now, and parked work. */
  later?: LaterItem[]
  /** Sessions that stopped by an error with a ticket in progress. */
  stalled?: Stalled[]
  /** The user sent a page, and the app did not tell the agent: it could not know that the
   *  session waits at its prompt. Null when nothing waits for a click. */
  answered?: AnsweredWait | null
}

/** `where` of `factory status --json`. */
export interface Where {
  finished: boolean
  goal: string
  linesWork: number | null
  linesTotal: number | null
  open: { env: string; url: string }[]
  left: string
  /** The logins that `access check` last marked expired. */
  expired: string[]
}

/** One entry of `later` in `factory status --json`. */
export interface LaterItem {
  item: string
  title: string
  why: string
  since: string
  kind: 'later' | 'parked'
  question: string | null
  blocker: string | null
}

/** One entry of `stalled` in `factory status --json`. */
export interface Stalled {
  session: string
  host: string
  /** The last sign of life, as an ISO time. */
  since: string
  minutes: number
  tickets: string[]
}

/** What the app keeps of `.factory/state/answered.json` while it waits for a click. */
export interface AnsweredWait {
  at: string
  kind: 'plan' | 'questions'
  title: string
}

/** One proof file of a ticket, as `show --short --json` returns it. `path` is relative to the
 *  project root. */
export interface ProofFile {
  path: string
  kind: 'image' | 'video' | 'other'
  exists: boolean
  shows: string
}

/** `factory show <id> --short --json`. */
export interface ShortTicket {
  id: string
  title: string
  status: string
  forWhom: string
  howToTry: string
  doneWhen: { text: string; checked: boolean }[]
  proof: { want: 'screenshot' | 'video' | ''; files: ProofFile[] }
  waitingOn: string
  parked: string
}

export type ChangeStatus = 'live' | 'built' | 'blocked'

/** One entry of `.factory/changes.json`: a user-visible behavior change recorded by an agent. */
export interface ChangeEntry {
  id: string
  title: string
  behavior: string
  where: string
  status: ChangeStatus
  date: string
  reported: boolean
  session?: string
}

/** One entry of `waiting` in `factory status --json`. `item` is a ticket id or a question
 *  id such as Q2. `on` is the question, often with " - default: <what the agent does>". */
export interface Waiting {
  item: string
  on: string
  tried?: string
  /** When the wait started, as an ISO time: the `at` of a recorded question, or the last
   *  write of the ticket file for a ticket wait. Absent when the data has no time. */
  since?: string
}

/** The `questions` of `factory status --json`: the open questions that truly need the user,
 *  on one page of the project. */
export interface Questions {
  open: number
  /** The plan file of the question page, relative to the project. */
  page: string | null
  /** The agent has no more work that it can do with no answer. */
  ready: boolean
  readyAt: string | null
  /** One plain line for each open question. */
  topics: string[]
  /** The plan that waits for review and shows first on the question page. Null when no plan
   *  waits. Absent for a CLI from before the plan was on the question page. */
  plan?: QuestionPlan | null
}

/** A plan on the question page: its title, its file and the count of its question blocks. */
export interface QuestionPlan {
  title: string
  file: string
  questions: number
}

/** One entry of `parked` in `factory status --json`: a ticket or a question (`Q3`) that the
 *  user answered with "Not yet". */
export interface Parked {
  item: string
  title: string
  /** When it was parked, as an ISO time. */
  since: string
  question: string | null
  blocker: string | null
}

/** One dated entry of `.factory/state/ready.json`. */
export interface ReadyFeature {
  feature: string
  getTo: string
  /** An http or https page, or null. */
  url: string | null
  at: string
}

/** What `.factory/state/review.json` says, once its process is alive and its url is local. */
export interface PlanReview {
  url: string
  title: string
  /** Relative path to the plan inside `.factory/plans/`, when known. */
  plan?: string
  /** Relative path to the `.review.json` answer file inside `.factory/plans/`, when known. */
  reviewFile?: string
  /** When the review opened, as an ISO time. */
  startedAt?: string
}

export type PlanDecision = 'approved' | 'annotated'

export interface PlanComment {
  section: string
  quote?: string
  text: string
}

export interface PlanReviewAnswer {
  version: 1
  plan: string
  title: string
  decision: PlanDecision
  choices: Record<string, string>
  comments: PlanComment[]
  feedback: string
  at: string
}

export interface PlanSummary {
  name: string
  path: string
  relPath: string
  title: string
  mtime: number
  waiting: boolean
  decision: PlanDecision | null
  /** The answers of a question round, null when the stored review is not one. */
  answered: { answered: number; total: number } | null
  reviewFile: string
}

export interface PlanDetail {
  relPath: string
  title: string
  content: string
  review: PlanReviewAnswer | null
  assetsBaseUrl: string
  waiting: boolean
}

/** What a send from the Review tab returns. `applyError` is set when the answers of the
 *  question page are saved, but `factory questions --apply` refused them. */
export interface PlanSubmitResult extends PlanReviewAnswer {
  applied?: boolean
  applyError?: string
}

export interface PlanSubmitPayload {
  title?: string
  decision: PlanDecision
  choices: Record<string, string>
  comments: PlanComment[]
  feedback: string
}

/** 'ready' is news, not a blocker: it does not count as waiting on you. */
export type AttentionKind = 'blocked' | 'review' | 'question' | 'plan' | 'ready'

export interface Attention {
  id: string
  projectId: string
  kind: AttentionKind
  title: string
  meta: string
  ticket: string | null
  /** The page to open, for a plan review or a ready feature. */
  url?: string
  /** Relative path to the plan inside `.factory/plans/`, for a native plan review. */
  plan?: string
  /** The key the Seen button stores, for a ready feature. */
  seenKey?: string
  /** What the agent does without an answer, for a question. */
  default?: string
  /** When the wait started, as an ISO time. Absent when the data has no time. */
  since?: string
  /** The number of open questions, for the one question row of a project. */
  count?: number
  /** The questions come from a CLI from before the question page. */
  old?: boolean
  /** The agent has no more work that it can do with no answer. */
  ready?: boolean
}

/** What a click on a notification opens: one row of the attention list, or an agent that
 *  finished. */
export interface WaitTarget {
  id: string
  projectId: string
  kind: AttentionKind | 'finished' | 'stalled'
  /** Relative path to the plan, for a plan review. */
  plan?: string
}

/** One notification of the operating system, in 3 parts: the project, the work, and the
 *  question. */
export interface WaitNote extends WaitTarget {
  project: string
  work: string
  question: string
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
