// The .factory adapter.
//
// One invariant, and everything here follows from it: THE APP NEVER WRITES .factory.
// Reads parse the tree on disk; every mutation shells the project's own ./factory CLI
// and reports whatever it says. When the CLI refuses a move, the refusal is the answer -
// the UI reverts and shows it rather than deciding it knew better.
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import matter from 'gray-matter'
import type { Behind, Board, ChangeEntry, ChangeStatus, Evidence, Handy, HandyNote, LaterItem, Milestone, Parked, PlanComment, PlanDecision, PlanDetail, PlanReview, PlanReviewAnswer, PlanSubmitPayload, PlanSubmitResult, PlanSummary, ProjectState, QuestionPlan, Questions, ReadyFeature, ShortTicket, Stalled, Status, Ticket, UpdateReport, Waiting, Where } from '../shared/types.js'
import { STATUSES } from '../shared/types.js'
import { answeredQuestions } from '../shared/plan.js'
import { host } from './host.js'
import { realInside } from './files.js'

const run = promisify(execFile)

export const FACTORY_DIR = '.factory'

/** A directory is a project when it has the ticket tree. That is the harness's own
 *  marker - there is no manifest to go stale. */
export function isProject(dir: string): boolean {
  return existsSync(path.join(dir, FACTORY_DIR, 'tickets', 'todo'))
}

function cliPath(dir: string): string {
  return path.join(dir, FACTORY_DIR, 'cli.mjs')
}

/** Run the project's own CLI. Returns parsed JSON on success; throws with the CLI's
 *  own message on refusal, because that message was written for a person to read. */
export async function factory(dir: string, args: string[]): Promise<any> {
  const cli = cliPath(dir)
  if (!existsSync(cli)) throw new Error(`No factory CLI in ${dir}. Run factory init there first.`)
  try {
    const { stdout } = await run(host().node, [cli, ...args, '--json'], {
      cwd: dir,
      env: host().nodeEnv,
      timeout: 15_000,
      maxBuffer: 4 * 1024 * 1024,
    })
    return JSON.parse(stdout)
  } catch (err: any) {
    // The CLI puts its refusal on stdout as JSON even when it exits non-zero.
    if (err?.stdout) {
      try {
        const parsed = JSON.parse(err.stdout)
        throw new Error(parsed?.error?.message || parsed?.error?.code || 'The factory CLI refused.')
      } catch (inner: any) {
        if (inner?.message) throw inner
      }
    }
    throw new Error(err?.stderr?.trim() || err?.message || 'The factory CLI failed.')
  }
}

async function readDirSafe(dir: string): Promise<string[]> {
  try {
    return (await fs.readdir(dir)).filter((f) => f.endsWith('.md'))
  } catch {
    return []
  }
}

function firstHeadingOrName(raw: string, file: string): string {
  const line = raw.split('\n').find((l) => l.startsWith('# '))
  if (line) return line.slice(2).trim()
  return file.replace(/^[A-Z]\d+-/, '').replace(/\.md$/, '').replace(/-/g, ' ')
}

export async function readTickets(dir: string): Promise<Ticket[]> {
  const out: Ticket[] = []
  for (const status of STATUSES) {
    const folder = path.join(dir, FACTORY_DIR, 'tickets', status)
    for (const file of await readDirSafe(folder)) {
      const full = path.join(folder, file)
      let raw = ''
      try {
        raw = await fs.readFile(full, 'utf8')
        const { data, content } = matter(raw)
        const blocked = data['blocked-by']
        out.push({
          id: String(data.id ?? file.split('-')[0]),
          title: String(data.title ?? firstHeadingOrName(content, file)),
          status: status as Status,
          milestone: data.milestone ? String(data.milestone) : null,
          blockedBy: Array.isArray(blocked) ? blocked.map(String) : blocked ? [String(blocked)] : [],
          path: full,
          body: content.trim(),
          // `factory session limited` writes the Hand-off section and empties the session;
          // the next session to take the ticket fills the session again.
          limited: (status === 'in-progress' || status === 'in-review') && !data.session && /^## Hand-off[ \t]*$/m.test(content),
        })
      } catch {
        // A ticket we cannot parse is still a ticket. Show it rather than hide it.
        out.push({
          id: file.split('-')[0],
          // The header can hold a line that is not strict YAML, for example a second colon.
          title: /^title:[ \t]*(.+)$/m.exec(raw)?.[1].trim() || firstHeadingOrName('', file),
          status: status as Status,
          milestone: null,
          blockedBy: [],
          path: full,
          body: '',
        })
      }
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

async function readMilestones(dir: string): Promise<Milestone[]> {
  const folder = path.join(dir, FACTORY_DIR, 'milestones')
  const out: Milestone[] = []
  for (const file of await readDirSafe(folder)) {
    const full = path.join(folder, file)
    try {
      const { data, content } = matter(await fs.readFile(full, 'utf8'))
      out.push({
        id: String(data.id ?? (/^M\d+(?:-|\.)/.test(file) ? file.split(/[.-]/)[0] : file.replace(/\.md$/, ''))),
        title: String(data.title ?? firstHeadingOrName(content, file)),
        path: full,
        body: content.trim(),
      })
    } catch {
      /* skip */
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

export function boardOf(tickets: Ticket[]): Board {
  return {
    todo: tickets.filter((t) => t.status === 'todo').length,
    prog: tickets.filter((t) => t.status === 'in-progress').length,
    review: tickets.filter((t) => t.status === 'in-review').length,
    done: tickets.filter((t) => t.status === 'done').length,
  }
}

export async function readProject(id: string, dir: string): Promise<ProjectState> {
  const base: ProjectState = {
    id,
    board: { todo: 0, prog: 0, review: 0, done: 0 },
    tickets: [],
    milestones: [],
    next: null,
    panes: [],
    agent: 'unknown',
    handy: { notes: [], source: '.factory/verify.md', hasCredentials: false },
    error: null,
  }
  if (!isProject(dir)) return { ...base, error: 'This folder has no .factory/tickets tree.' }

  const [tickets, milestones, handy, review, ready, { waiting, questions, parked, where, later, stalled }, changes] = await Promise.all([
    readTickets(dir),
    readMilestones(dir),
    readHandy(dir),
    readReview(dir),
    readReady(dir),
    readStatus(dir),
    readChanges(dir),
  ])
  // The CLI makes the same test: the review gates are on when their skill is installed.
  const gates = existsSync(path.join(dir, '.claude', 'skills', 'review-gates'))
  let next = null
  try {
    // --peek looks without touching: a plain `next` deletes the pause file, and a dashboard
    // refresh must never cancel the user's stop. A vendored CLI from before the flag refuses
    // it, so fall back to plain `next` there - degraded, healed by `factory update`.
    try {
      next = await factory(dir, ['next', '--peek'])
    } catch (err: any) {
      if (!/peek|bad-flag|unknown flag/i.test(err?.message || '')) throw err
      next = await factory(dir, ['next'])
    }
  } catch (err: any) {
    return { ...base, tickets, milestones, handy, review, ready, waiting, questions, parked, where, later, stalled, changes, gates, board: boardOf(tickets), error: err.message }
  }
  return { ...base, tickets, milestones, handy, review, ready, waiting, questions, parked, where, later, stalled, changes, gates, board: boardOf(tickets), next }
}

interface StatusRead {
  waiting: Waiting[]
  questions: Questions | null
  parked: Parked[]
  where: Where | null
  later: LaterItem[]
  stalled: Stalled[]
}

/** What waits on the user, in the harness's own words: ticket waits, recorded questions, and
 *  the question page. A CLI from before `waiting` existed, or one that fails, waits on
 *  nothing. A CLI from before the question page has no `questions`: null. A CLI from before
 *  `where`, `later` and `stalled` has none of them: null and empty lists. */
async function readStatus(dir: string): Promise<StatusRead> {
  try {
    const status = await factory(dir, ['status'])
    const questions = questionsFrom(status?.questions)
    const parked = parkedFrom(status?.parked)
    const extra = { where: whereFrom(status?.where), later: laterFrom(status?.later), stalled: stalledFrom(status?.stalled) }
    if (!Array.isArray(status?.waiting)) return { waiting: [], questions, parked, ...extra }
    const asked = await questionTimes(dir)
    const waiting = await Promise.all(status.waiting.map(async (w: any) => {
      const item = String(w.item)
      const since = asked.get(item) ?? (await ticketWriteTime(dir, item))
      return { item, on: String(w.on), ...(w.tried ? { tried: String(w.tried) } : {}), ...(since ? { since } : {}) }
    }))
    return { waiting, questions, parked, ...extra }
  } catch {
    return { waiting: [], questions: null, parked: [], where: null, later: [], stalled: [] }
  }
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null)

/** The `where` of `factory status --json`, checked field by field. Not an object: null. An
 *  `open` entry counts only with an http or https url, because a click opens it. */
export function whereFrom(raw: unknown): Where | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const w = raw as Record<string, unknown>
  const open = (Array.isArray(w.open) ? w.open : []).flatMap((o: any) => {
    try {
      const u = new URL(text(o?.url))
      return u.protocol === 'http:' || u.protocol === 'https:' ? [{ env: text(o?.env), url: u.href }] : []
    } catch {
      return []
    }
  })
  return {
    finished: w.finished === true,
    goal: text(w.goal),
    linesWork: count(w.linesWork),
    linesTotal: count(w.linesTotal),
    open,
    left: text(w.left),
    expired: Array.isArray(w.expired) ? w.expired.map(text).filter(Boolean) : [],
  }
}

/** The `later` of `factory status --json`. An entry with no item, or with a kind that is not
 *  `later` or `parked`, is left out. */
export function laterFrom(raw: unknown): LaterItem[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((l: any) => {
    const item = text(l?.item)
    if (!item || (l.kind !== 'later' && l.kind !== 'parked')) return []
    return [{ item, title: text(l.title) || item, why: text(l.why), since: text(l.since), kind: l.kind, question: text(l.question) || null, blocker: text(l.blocker) || null }]
  })
}

/** The `stalled` of `factory status --json`. An entry needs a session. */
export function stalledFrom(raw: unknown): Stalled[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((s: any) => {
    const session = text(s?.session)
    if (!session) return []
    const since = text(s.since)
    const minutes = count(s.minutes) ?? (Number.isFinite(Date.parse(since)) ? Math.floor((Date.now() - Date.parse(since)) / 60_000) : 0)
    return [{ session, host: text(s.host), since, minutes, tickets: Array.isArray(s.tickets) ? s.tickets.map(text).filter(Boolean) : [] }]
  })
}

/** `factory show <id> --short --json`, checked field by field. A CLI from before the short
 *  form refuses the command or the flag: null, and the app reads the ticket file itself. */
export async function ticketShort(dir: string, id: string): Promise<ShortTicket | null> {
  let raw: any
  try {
    raw = await factory(dir, ['show', id, '--short'])
  } catch (err: any) {
    if (/no command|no-such-command|unknown flag|bad-flag/i.test(err?.message || '')) return null
    throw err
  }
  return shortFrom(raw)
}

export function shortFrom(raw: any): ShortTicket | null {
  if (!raw || typeof raw !== 'object' || !text(raw.id)) return null
  const want = raw.proof?.want === 'screenshot' || raw.proof?.want === 'video' ? raw.proof.want : ''
  const files = (Array.isArray(raw.proof?.files) ? raw.proof.files : []).flatMap((f: any) => {
    const p = text(f?.path)
    if (!p) return []
    return [{ path: p, kind: f.kind === 'image' || f.kind === 'video' ? f.kind : 'other', exists: f.exists !== false, shows: text(f.shows) }]
  })
  return {
    id: text(raw.id),
    title: text(raw.title),
    status: text(raw.status),
    forWhom: text(raw.forWhom),
    howToTry: text(raw.howToTry),
    doneWhen: (Array.isArray(raw.doneWhen) ? raw.doneWhen : []).flatMap((d: any) =>
      text(d?.text) ? [{ text: text(d.text), checked: d.checked === true }] : []),
    proof: { want, files },
    waitingOn: text(raw.waitingOn),
    parked: text(raw.parked),
  }
}

/** Ask for a proof of one ticket: `ticket proof <id> screenshot|video|none`. */
export async function ticketProof(dir: string, id: string, want: string): Promise<unknown> {
  if (!['screenshot', 'video', 'none'].includes(want)) throw new Error(`"${want}" is not a kind of proof.`)
  return factory(dir, ['ticket', 'proof', id, want])
}

/** Take a ticket out of the Later list: `ticket now <id>`. */
export async function ticketNow(dir: string, id: string): Promise<unknown> {
  return factory(dir, ['ticket', 'now', id])
}

/** The `questions` of `factory status --json`, checked field by field. Anything that is not
 *  an object is a CLI from before the question page: null. A CLI from before the plan was on
 *  the question page has no `plan` field: it stays absent. */
export function questionsFrom(raw: unknown): Questions | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const q = raw as Record<string, unknown>
  const open = Number(q.open)
  return {
    open: Number.isFinite(open) && open > 0 ? Math.floor(open) : 0,
    page: typeof q.page === 'string' && q.page.trim() ? q.page.trim() : null,
    ready: q.ready === true,
    readyAt: typeof q.readyAt === 'string' && q.readyAt ? q.readyAt : null,
    topics: Array.isArray(q.topics) ? q.topics.filter((t): t is string => typeof t === 'string' && !!t.trim()) : [],
    ...('plan' in q ? { plan: planFrom(q.plan) } : {}),
  }
}

function planFrom(raw: unknown): QuestionPlan | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const p = raw as Record<string, unknown>
  if (typeof p.file !== 'string' || !p.file.trim()) return null
  const n = Number(p.questions)
  return {
    title: typeof p.title === 'string' && p.title.trim() ? p.title.trim() : p.file.trim(),
    file: p.file.trim(),
    questions: Number.isFinite(n) && n > 0 ? Math.floor(n) : 0,
  }
}

/** The `parked` of `factory status --json`. A CLI from before parking has none: an empty list. */
export function parkedFrom(raw: unknown): Parked[] {
  if (!Array.isArray(raw)) return []
  const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
  return raw.flatMap((p: any) => {
    const item = text(p?.item)
    if (!item) return []
    return [{ item, title: text(p.title) ?? item, since: text(p.since) ?? '', question: text(p.question), blocker: text(p.blocker) }]
  })
}

/** Open a parked ticket or question again with the CLI of the project: `ticket unpark <id>`, or
 *  `ask --unpark <n>` for a question with no ticket (`Q3`). */
export async function unpark(dir: string, item: string): Promise<unknown> {
  const id = String(item ?? '').trim()
  const q = /^Q(\d+)$/i.exec(id)
  if (q) return factory(dir, ['ask', '--unpark', q[1]])
  if (!/^[A-Za-z]+\d+$/.test(id)) throw new Error(`"${id}" is not a ticket or a question.`)
  return factory(dir, ['ticket', 'unpark', id])
}

/** The question page, when `factory questions` names no page. */
const QUESTION_PAGE = `${FACTORY_DIR}/plans/questions.md`

/** Write the question page fresh: `factory questions`. Returns the page path, relative to
 *  the project. */
export async function writeQuestions(dir: string): Promise<string> {
  const out = await factory(dir, ['questions'])
  return typeof out?.page === 'string' && out.page.trim() ? out.page.trim() : QUESTION_PAGE
}

/** Send the answers of a plan from the Review tab. When the plan is the question page that
 *  `factory status` names, the CLI then applies the answers to their tickets with
 *  `factory questions --apply <review file>`. The answers stay saved when the CLI refuses:
 *  `applyError` then says why. */
export async function sendPlanReview(dir: string, relPath: string, payload: PlanSubmitPayload): Promise<PlanSubmitResult> {
  const answer = await submitPlanReview(dir, relPath, payload)
  const page = questionsFrom((await factory(dir, ['status']).catch(() => null))?.questions)?.page
  if (!page || !(await samePlan(dir, page, answer.plan))) return answer
  const { reviewRel } = await resolvePlanPath(dir, answer.plan)
  try {
    await factory(dir, ['questions', '--apply', reviewRel])
    return { ...answer, applied: true }
  } catch (err: any) {
    return { ...answer, applied: false, applyError: err?.message || 'The factory CLI failed.' }
  }
}

/** Two plan paths name the same file in `.factory/plans/`. */
async function samePlan(dir: string, a: string, b: string): Promise<boolean> {
  try {
    return (await resolvePlanPath(dir, a)).full === (await resolvePlanPath(dir, b)).full
  } catch {
    return false
  }
}

/** When each question was recorded: the `at` of `.factory/state/questions.json`, by
 *  question id (Q3). */
async function questionTimes(dir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  try {
    const data = JSON.parse(await fs.readFile(path.join(dir, FACTORY_DIR, 'state', 'questions.json'), 'utf8'))
    for (const q of Array.isArray(data?.questions) ? data.questions : [])
      if (typeof q?.at === 'string' && Number.isFinite(Date.parse(q.at))) out.set(`Q${q.n}`, q.at)
  } catch {
    /* no questions file */
  }
  return out
}

/** The CLI records no time for a ticket wait. `ticket wait` writes the ticket file, so the
 *  last write of that file is the best start time that the data has. A later write to the
 *  same ticket makes the wait look younger, never older. */
async function ticketWriteTime(dir: string, id: string): Promise<string | undefined> {
  for (const status of STATUSES) {
    const folder = path.join(dir, FACTORY_DIR, 'tickets', status)
    const file = (await readDirSafe(folder)).find((f) => f === `${id}.md` || f.startsWith(`${id}-`))
    if (!file) continue
    try {
      return (await fs.stat(path.join(folder, file))).mtime.toISOString()
    } catch {
      return undefined
    }
  }
  return undefined
}

/** Convert a file path to a project-relative POSIX path when it resolves inside `.factory/plans/`. */
async function planRelFromAbs(dir: string, candidate: unknown): Promise<string | null> {
  if (typeof candidate !== 'string' || !candidate.trim()) return null
  try {
    const plansDir = await fs.realpath(path.join(dir, FACTORY_DIR, 'plans'))
    const rawTarget = path.isAbsolute(candidate) ? candidate : path.resolve(dir, candidate)
    let resolved: string
    try {
      resolved = await fs.realpath(rawTarget)
    } catch {
      const parent = await fs.realpath(path.dirname(rawTarget))
      resolved = path.join(parent, path.basename(rawTarget))
    }
    const rel = path.relative(plansDir, resolved)
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null
    return `${FACTORY_DIR}/plans/${rel.split(path.sep).join('/')}`
  } catch {
    return null
  }
}

/** The plan review that waits for the user. The plan-review skill writes
 *  `.factory/state/review.json` while the review is open and deletes it at the end. A
 *  process that died leaves the file behind, so the file counts only while its pid lives.
 *  The url opens in the app, so it must be a page on this machine. */
export async function readReview(dir: string): Promise<PlanReview | null> {
  try {
    const data = JSON.parse(await fs.readFile(path.join(dir, FACTORY_DIR, 'state', 'review.json'), 'utf8'))
    if (!Number.isInteger(data?.pid) || data.pid <= 0 || !alive(data.pid)) return null
    const firstPage = Array.isArray(data.pages) ? data.pages[0] : undefined
    const planRel = await planRelFromAbs(dir, firstPage)
    const reviewFileRel = await planRelFromAbs(dir, data.reviewFile)
    const rawUrl = typeof data.url === 'string' ? data.url.trim() : ''
    let href = ''
    if (rawUrl) {
      const url = new URL(rawUrl)
      if (url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)) return null
      href = url.href
    } else if (!planRel && !reviewFileRel) {
      return null
    }
    const inferredPlan = planRel ?? (reviewFileRel?.endsWith('.review.json') ? `${reviewFileRel.slice(0, -'.review.json'.length)}.md` : undefined)
    return {
      url: href,
      title: String(data.title || 'Plan'),
      ...(inferredPlan ? { plan: inferredPlan } : {}),
      ...(reviewFileRel ? { reviewFile: reviewFileRel } : {}),
      ...(typeof data.startedAt === 'string' && Number.isFinite(Date.parse(data.startedAt)) ? { startedAt: data.startedAt } : {}),
    }
  } catch {
    return null
  }
}

const PLANS_DIR_REL = `${FACTORY_DIR}/plans`

/** Resolve a plan path strictly inside `<dir>/.factory/plans/`, rejecting traversal and symlinks outside it. */
async function resolvePlanPath(dir: string, relPath: string): Promise<{
  plansDir: string
  full: string
  relPath: string
  name: string
  reviewFull: string
  reviewRel: string
}> {
  if (typeof relPath !== 'string' || !relPath.trim() || relPath.includes('\0')) {
    throw new Error('Plan path must be a non-empty markdown file inside .factory/plans/.')
  }
  const norm = relPath.trim().replace(/\\/g, '/').replace(/^\.\//, '')
  if (path.isAbsolute(norm) || norm.startsWith('/')) {
    throw new Error('Plan path must stay inside .factory/plans/.')
  }
  let sub = ''
  if (norm.startsWith(`${PLANS_DIR_REL}/`)) {
    sub = norm.slice(PLANS_DIR_REL.length + 1)
  } else if (!norm.includes('/')) {
    sub = norm
  } else {
    throw new Error('Plan path must stay inside .factory/plans/.')
  }
  const segments = sub.split('/')
  if (!sub || segments.some((s) => !s || s === '.' || s === '..')) {
    throw new Error('Plan path must stay inside .factory/plans/.')
  }
  if (!sub.toLowerCase().endsWith('.md')) {
    throw new Error('Plan path must point to a .md file inside .factory/plans/.')
  }
  const plansDir = await realInside(dir, PLANS_DIR_REL)
  const full = await realInside(plansDir, sub)
  const name = sub.slice(0, -3)
  const reviewSub = `${name}.review.json`
  const reviewFull = await realInside(plansDir, reviewSub)
  return {
    plansDir,
    full,
    relPath: `${PLANS_DIR_REL}/${sub}`,
    name,
    reviewFull,
    reviewRel: `${PLANS_DIR_REL}/${reviewSub}`,
  }
}

function planTitleOf(raw: string, file: string): string {
  try {
    const { data, content } = matter(raw)
    if (typeof data.title === 'string' && data.title.trim()) return data.title.trim()
    return firstHeadingOrName(content, file)
  } catch {
    return firstHeadingOrName(raw, file)
  }
}

async function readPlanReviewFile(reviewFull: string): Promise<PlanReviewAnswer | null> {
  try {
    const parsed = JSON.parse(await fs.readFile(reviewFull, 'utf8'))
    if (!parsed || typeof parsed !== 'object') return null
    if (parsed.decision !== 'approved' && parsed.decision !== 'annotated') return null
    const choices: Record<string, string> = {}
    if (parsed.choices && typeof parsed.choices === 'object' && !Array.isArray(parsed.choices)) {
      for (const [k, v] of Object.entries(parsed.choices)) {
        if (typeof v === 'string') choices[k] = v
      }
    }
    const comments: PlanComment[] = Array.isArray(parsed.comments)
      ? parsed.comments
          .filter((c: any) => c && typeof c === 'object' && typeof c.text === 'string')
          .map((c: any) => ({
            section: typeof c.section === 'string' ? c.section : 'General',
            ...(typeof c.quote === 'string' && c.quote ? { quote: c.quote } : {}),
            text: c.text,
          }))
      : []
    return {
      version: 1,
      plan: typeof parsed.plan === 'string' ? parsed.plan : '',
      title: typeof parsed.title === 'string' ? parsed.title : '',
      decision: parsed.decision as PlanDecision,
      choices,
      comments,
      feedback: typeof parsed.feedback === 'string' ? parsed.feedback : '',
      at: typeof parsed.at === 'string' ? parsed.at : '',
    }
  } catch {
    return null
  }
}

/** List all markdown plans in `.factory/plans/*.md`, newest first, with waiting and decision state. */
export async function listPlans(dir: string): Promise<PlanSummary[]> {
  let plansDir: string
  try {
    plansDir = await realInside(dir, PLANS_DIR_REL)
  } catch {
    return []
  }
  let entries: string[]
  try {
    entries = (await fs.readdir(plansDir)).filter((f) => f.toLowerCase().endsWith('.md'))
  } catch {
    return []
  }
  const activeReview = await readReview(dir)
  const out: PlanSummary[] = []
  await Promise.all(
    entries.map(async (file) => {
      try {
        const full = await realInside(plansDir, file)
        const st = await fs.stat(full)
        if (!st.isFile()) return
        const name = file.slice(0, -3)
        const relPath = `${PLANS_DIR_REL}/${file}`
        const reviewRel = `${PLANS_DIR_REL}/${name}.review.json`
        const reviewFull = path.join(plansDir, `${name}.review.json`)
        const [raw, review] = await Promise.all([
          fs.readFile(full, 'utf8'),
          readPlanReviewFile(reviewFull),
        ])
        out.push({
          name,
          path: full,
          relPath,
          title: planTitleOf(raw, file),
          mtime: st.mtimeMs,
          waiting: activeReview?.plan === relPath,
          decision: review?.decision ?? null,
          answered: answeredQuestions(review?.feedback),
          reviewFile: reviewRel,
        })
      } catch {
        /* skip unreadable or escaping symlink */
      }
    }),
  )
  return out.sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name))
}

/** Read one plan markdown file and its sibling `.review.json` safely from `.factory/plans/`. */
export async function readPlan(dir: string, relPath: string): Promise<PlanDetail> {
  const resolved = await resolvePlanPath(dir, relPath)
  const st = await fs.stat(resolved.full).catch(() => null)
  if (!st || !st.isFile()) throw new Error('That plan does not exist.')
  const [content, review, activeReview] = await Promise.all([
    fs.readFile(resolved.full, 'utf8'),
    readPlanReviewFile(resolved.reviewFull),
    readReview(dir),
  ])
  const assetsBaseUrl = `${pathToFileURL(path.dirname(resolved.full)).href.replace(/\/+$/, '')}/`
  return {
    relPath: resolved.relPath,
    title: planTitleOf(content, path.basename(resolved.full)),
    content,
    review,
    assetsBaseUrl,
    waiting: activeReview?.plan === resolved.relPath,
  }
}

/** Write `.factory/plans/<name>.review.json` atomically so a waiting `./factory review` wakes immediately. */
export async function submitPlanReview(
  dir: string,
  relPath: string,
  payload: PlanSubmitPayload,
): Promise<PlanReviewAnswer> {
  if (!payload || typeof payload !== 'object') throw new Error('Review payload is required.')
  if (payload.decision !== 'approved' && payload.decision !== 'annotated') {
    throw new Error('Decision must be "approved" or "annotated".')
  }
  const resolved = await resolvePlanPath(dir, relPath)
  const st = await fs.stat(resolved.full).catch(() => null)
  if (!st || !st.isFile()) throw new Error('That plan does not exist.')

  const raw = await fs.readFile(resolved.full, 'utf8')
  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title.trim()
    : planTitleOf(raw, path.basename(resolved.full))

  const choices: Record<string, string> = {}
  if (payload.choices && typeof payload.choices === 'object' && !Array.isArray(payload.choices)) {
    for (const [k, v] of Object.entries(payload.choices)) {
      if (typeof v === 'string' && v.trim()) choices[k] = v.trim()
    }
  }
  const comments: PlanComment[] = Array.isArray(payload.comments)
    ? payload.comments
        .filter((c) => c && typeof c === 'object' && typeof c.text === 'string' && c.text.trim().length > 0)
        .map((c) => ({
          section: typeof c.section === 'string' && c.section.trim() ? c.section.trim() : 'General',
          ...(typeof c.quote === 'string' && c.quote.trim() ? { quote: c.quote.trim() } : {}),
          text: c.text.trim(),
        }))
    : []
  const feedback = typeof payload.feedback === 'string' ? payload.feedback : ''

  const answer: PlanReviewAnswer = {
    version: 1,
    plan: resolved.relPath,
    title,
    decision: payload.decision,
    choices,
    comments,
    feedback,
    at: new Date().toISOString(),
  }

  const tmp = path.join(path.dirname(resolved.reviewFull), `.${path.basename(resolved.reviewFull)}.${process.pid}.${Date.now()}.tmp`)
  await fs.writeFile(tmp, `${JSON.stringify(answer, null, 2)}\n`, 'utf8')
  await fs.rename(tmp, resolved.reviewFull)
  return answer
}

/** The features that became ready to try, newest first. The CLI writes
 *  `.factory/state/ready.json`. An entry with no date is old news and shows nothing. A url
 *  opens in the app, so only http and https count. */
export async function readReady(dir: string): Promise<ReadyFeature[]> {
  try {
    const data = JSON.parse(await fs.readFile(path.join(dir, FACTORY_DIR, 'state', 'ready.json'), 'utf8'))
    if (!Array.isArray(data)) return []
    const out: ReadyFeature[] = []
    for (const e of data) {
      if (!e?.feature || typeof e.at !== 'string' || Number.isNaN(Date.parse(e.at))) continue
      let url: string | null = null
      try {
        const u = new URL(String(e.url))
        if (u.protocol === 'http:' || u.protocol === 'https:') url = u.href
      } catch {}
      out.push({ feature: String(e.feature), getTo: String(e.getTo ?? ''), url, at: e.at })
    }
    return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  } catch {
    return []
  }
}

const CHANGE_STATUSES = new Set<ChangeStatus>(['live', 'built', 'blocked'])

/** Plain-English behavior changes recorded in `.factory/changes.json`, newest first.
 *  Returns an empty list when the file is absent, unreadable, or malformed. */
export async function readChanges(dir: string): Promise<ChangeEntry[]> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(dir, FACTORY_DIR, 'changes.json'), 'utf8'))
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.entries) ? raw.entries : null
    if (!list) return []
    const indexed: { entry: ChangeEntry; index: number; ts: number }[] = []
    list.forEach((item: any, index: number) => {
      if (!item || typeof item !== 'object') return
      const id = typeof item.id === 'string' ? item.id.trim() : ''
      const title = typeof item.title === 'string' ? item.title.trim() : ''
      const behavior = typeof item.behavior === 'string' ? item.behavior.trim() : ''
      if (!id || (!title && !behavior)) return
      const status: ChangeStatus = CHANGE_STATUSES.has(item.status) ? item.status : 'built'
      const date = typeof item.date === 'string' ? item.date.trim() : ''
      const ts = date ? Date.parse(date) : Number.NaN
      const entry: ChangeEntry = {
        id,
        title: title || behavior,
        behavior,
        where: typeof item.where === 'string' ? item.where.trim() : '',
        status,
        date,
        reported: Boolean(item.reported),
        ...(typeof item.session === 'string' && item.session.trim() ? { session: item.session.trim() } : {}),
      }
      indexed.push({ entry, index, ts })
    })
    indexed.sort((a, b) => {
      const aValid = !Number.isNaN(a.ts)
      const bValid = !Number.isNaN(b.ts)
      if (aValid && bValid && b.ts !== a.ts) return b.ts - a.ts
      if (aValid !== bValid) return aValid ? -1 : 1
      return b.index - a.index
    })
    return indexed.map((i) => i.entry)
  } catch {
    return []
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (err: any) {
    // EPERM: the process lives, but another user owns it.
    return err?.code === 'EPERM'
  }
}

/** How to try the project, and the whole of credentials.md, as one list where every note
 *  says which file it came from.
 *
 *  From harness version 45 the committed notes are the recipe and the feature map of
 *  verify.md. An older project keeps them in the "Try it yourself" section of memory.md
 *  until an agent moves them, so that section is the fallback. verify.md wins when both
 *  have content; a verify.md that is still the empty template has none. Only that section
 *  of memory.md, because the rest is decisions and reads as prose.
 *
 *  verify.md and memory.md are committed, so they carry names and urls only. credentials.md
 *  is gitignored and holds the values. The app reads it here, in the main process, for the
 *  person at the keyboard; no agent and no harness command reads it. */
export async function readHandy(dir: string): Promise<Handy> {
  const read = async (file: string): Promise<string | null> =>
    fs.readFile(path.join(dir, FACTORY_DIR, file), 'utf8').catch(() => null)
  const [verify, memory, credentials, template] = await Promise.all([
    read('verify.md'),
    read('memory.md'),
    read('credentials.md'),
    fs.readFile(path.join(path.dirname(host().harnessCli), '..', 'templates', 'basic', FACTORY_DIR, 'credentials.md'), 'utf8').catch(() => ''),
  ])
  const section = (memory ?? '').split(/^#+\s*Try it yourself\s*$/im)[1]
  const fromVerify = verifyNotes(verify ?? '')
  const fromMemory = bullets(section ? section.split(/^#\s/m)[0] : '', false)
  // With neither filled in, point at the file a person should write: verify.md where the
  // harness wrote one, memory.md for a project from before version 45.
  const source: Handy['source'] =
    fromVerify.length || (!fromMemory.length && verify !== null) ? '.factory/verify.md' : '.factory/memory.md'
  return {
    notes: [
      ...(source === '.factory/verify.md' ? fromVerify : fromMemory),
      ...lines(credentials ?? '', template),
    ],
    source,
    hasCredentials: credentials !== null,
  }
}

/** The recipe and the feature map of verify.md: every `##` and `###` heading is a title over
 *  the bullets under it. The file's own title and prose are instructions, and so is each
 *  `<placeholder>` of the template. A title with nothing under it is left out, so the empty
 *  template gives no notes at all. */
function verifyNotes(text: string): HandyNote[] {
  const parts = text.split(/^(#{2,3})[ \t]+(.*\S)[ \t]*$/m)
  const notes: HandyNote[] = []
  // A `##` title waits here until a note under it, or under one of its `###`, arrives.
  let pending: HandyNote | null = null
  for (let i = 1; i < parts.length; i += 3) {
    const [level, title, body] = [parts[i].length, parts[i + 1], parts[i + 2]]
    const heading: HandyNote = { label: title, body: '', url: null, local: false, heading: true }
    const under = title.startsWith('<') ? [] : bullets(body, false)
    if (level === 2) pending = heading
    if (!under.length) continue
    if (pending) notes.push(pending)
    if (level === 3) notes.push(heading)
    pending = null
    notes.push(...under)
  }
  return notes
}

function bullets(body: string, local: boolean): HandyNote[] {
  const notes: HandyNote[] = []
  // A bullet that wraps over several lines used to lose every line after the first, so the
  // panel showed a fragment and Copy handed over that same fragment. Join the continuation
  // lines back on before anything is parsed.
  const joined: string[] = []
  for (const line of body.split('\n')) {
    if (/^\s*([-*]|\d+\.)\s+/.test(line) || !line.trim() || !joined.length) joined.push(line)
    else joined[joined.length - 1] += ' ' + line.trim()
  }
  for (const line of joined) {
    const bullet = line.match(/^\s*[-*]\s+(.*\S)\s*$/)
    if (!bullet) continue
    const raw = bullet[1]
    // The templates' own placeholders are instructions, not notes.
    if (/^<label>|^Staging admin: someone@|^Seeded user: demo@|^Staging login: someone@/.test(raw)) continue
    // A `label: <what to write here>` line of verify.md's template.
    if (/^(?:[^:]{1,40}:\s*)?<[^>]*>$/.test(raw)) continue
    notes.push(note(raw, local))
  }
  return notes
}

/** credentials.md line by line: the user writes it by hand, so a plain `label: value` line
 *  counts as much as a bullet. A heading is a title over the lines under it. The first line
 *  is the file's own title when it is a heading, and the template's own prose is
 *  instructions, so neither is a value. */
function lines(body: string, template: string): HandyNote[] {
  const boilerplate = new Set(template.split('\n').map((l) => l.trim()).filter(Boolean))
  const notes: HandyNote[] = []
  body.split('\n').forEach((line, i) => {
    const text = line.trim()
    if (!text || boilerplate.has(text) || /^<!--.*-->$/.test(text)) return
    const heading = text.match(/^#+\s+(.*\S)\s*$/)
    if (heading) {
      if (i > 0) notes.push({ label: heading[1], body: '', url: null, local: true, heading: true })
      return
    }
    notes.push(note(text.replace(/^([-*]|\d+\.)\s+/, ''), true))
  })
  return notes
}

function note(raw: string, local: boolean): HandyNote {
  const split = raw.match(/^([^:]{1,40}):\s*(.+)$/)
  const rest = split ? split[2].trim() : raw
  return {
    label: split ? split[1].trim() : '',
    body: rest,
    url: rest.match(/https?:\/\/[^\s`)]+/)?.[0] ?? null,
    local,
    heading: false,
  }
}

/** credentials.md for a project that has none yet. Written by the app, not the CLI: this is
 *  the user's own file, and the invariant above is about the harness's state. The path is
 *  checked the way every file write is, and an existing file is never replaced. */
export async function createCredentials(dir: string): Promise<void> {
  const full = await realInside(dir, path.join(FACTORY_DIR, 'credentials.md'))
  await fs.writeFile(full, '<!-- Test logins for this project. Local only, never committed. One per line: label: value -->\n', {
    encoding: 'utf8',
    flag: 'wx',
  })
}

/** The project's declared kind, if it says. A harness for marketing or finance can put
 *  `kind: market` in memory.md's frontmatter; everything else is a develop project. */
export async function readKind(dir: string): Promise<string> {
  try {
    const { data } = matter(await fs.readFile(path.join(dir, FACTORY_DIR, 'memory.md'), 'utf8'))
    return typeof data.kind === 'string' ? data.kind : 'develop'
  } catch {
    return 'develop'
  }
}

/** Every skill the harness ships. Read from the harness rather than listed here, so one
 *  added there shows up without the app being changed. */
export async function harnessSkills(
  cli: string,
  template?: string,
): Promise<{ name: string; optional: boolean; summary: string }[]> {
  const { stdout } = await run(host().node, [cli, 'skills', 'list', ...templateArgs(template), '--json'], {
    env: host().nodeEnv,
    timeout: 15_000,
  }).catch(() => ({ stdout: '{}' }))
  try {
    return JSON.parse(stdout)?.skills ?? []
  } catch {
    return []
  }
}

/** Scaffold a new project with the harness the app carries, then declare its kind so a
 *  marketing or finance project renders in its own vocabulary. The CLI does the making;
 *  we only pass it a path and the optional skills it was asked for. */
/** Every harness skill and whether this project has it, straight from the CLI. */
export async function projectSkills(
  cli: string,
  dir: string,
): Promise<{ name: string; optional: boolean; installed: boolean; summary: string }[]> {
  // A failure here used to come back as an empty list, which reads as "this project has no
  // skills" - the one thing it never means.
  try {
    const { stdout } = await run(host().node, [cli, 'skills', 'list', '--project', dir, '--json'], {
      env: host().nodeEnv,
      timeout: 15_000,
    })
    return JSON.parse(stdout)?.skills ?? []
  } catch (err: any) {
    throw new Error(err?.stderr?.trim() || err?.message || 'Could not read this project’s skills.')
  }
}

/** Turning one on or off rewrites the project's agreement, so the CLI does it and the app
 *  reports whatever it says. */
/** Turning a skill off rewrites the agreement, but not what the project wrote for itself.
 *  The CLI reports which of the project's own files still teach the skill's tool, and hands
 *  back a prompt that puts an agent on the job - so both come through to the window. */
export interface SkillChange {
  agreement: string
  lingering?: string[]
  reconcile?: string
}

/** What this project still teaches that no installed skill sanctions - a retired tool most
 *  of the time. Asked for when the skills panel opens, not only when a box is unticked: a
 *  project that drifted before anyone touched a box never gets a toggle to report against. */
export async function skillDrift(cli: string, dir: string): Promise<SkillDrift[]> {
  try {
    const { stdout } = await run(host().node, [cli, 'skills', 'drift', '--project', dir, '--json'], {
      env: host().nodeEnv,
      timeout: 20_000,
    })
    return JSON.parse(stdout)?.drift ?? []
  } catch {
    // An older vendored CLI has no drift command. Nothing to report is the honest answer.
    return []
  }
}

export interface SkillDrift {
  skill: string
  lingering: string[]
  reconcile: string
}

export async function setSkill(cli: string, dir: string, name: string, on: boolean): Promise<SkillChange> {
  try {
    const { stdout } = await run(
      host().node,
      [cli, 'skills', on ? 'enable' : 'disable', name, '--project', dir, '--json'],
      { env: host().nodeEnv, timeout: 20_000 },
    )
    const r = JSON.parse(stdout) || {}
    return { agreement: r.agreement ?? 'AGENTS.md', lingering: r.lingering, reconcile: r.reconcile }
  } catch (err: any) {
    const parsed = (() => {
      try {
        return JSON.parse(err?.stdout || '{}')
      } catch {
        return {}
      }
    })()
    throw new Error(parsed?.error?.message || err?.stderr?.trim() || 'The harness refused that change.')
  }
}

export async function createProject(
  cli: string,
  parent: string,
  name: string,
  kind: string,
  withSkills: string[] = [],
): Promise<string> {
  const dir = path.join(parent, name)
  if (existsSync(dir)) throw new Error(`${name} already exists in that folder.`)
  const { stdout } = await run(host().node, [cli, 'create', dir, ...templateArgs(templateForKind(kind)), ...skillArgs(withSkills), '--json'], {
    cwd: parent,
    env: host().nodeEnv,
    timeout: 30_000,
  }).catch((err: any) => {
    try {
      const parsed = JSON.parse(err?.stdout || '{}')
      throw new Error(parsed?.error?.message || err?.stderr || 'The harness refused to create that project.')
    } catch (inner: any) {
      throw inner instanceof Error ? inner : new Error(String(err))
    }
  })
  void stdout
  if (kind && kind !== 'develop') {
    const memory = path.join(dir, FACTORY_DIR, 'memory.md')
    const body = await fs.readFile(memory, 'utf8').catch(() => '')
    await declareKind(memory, body, kind)
  }
  return dir
}

/** Everything a fresh project needs before anyone works in it: a git repository so the
 *  board's history is recoverable, and its dependencies installed so the checks it ships
 *  with actually run. Each step reports rather than throwing - a project with no git is
 *  still a project, and saying which step failed beats refusing the whole creation. */
export async function prepareProject(dir: string): Promise<{ step: string; ok: boolean; detail: string }[]> {
  const steps: { step: string; ok: boolean; detail: string }[] = []
  const attempt = async (step: string, cmd: string, args: string[]): Promise<void> => {
    try {
      await run(cmd, args, { cwd: dir, env: host().nodeEnv, timeout: 180_000 })
      steps.push({ step, ok: true, detail: '' })
    } catch (err: any) {
      steps.push({ step, ok: false, detail: String(err?.stderr || err?.message || err).split('\n')[0] })
    }
  }

  if (!existsSync(path.join(dir, '.git'))) {
    await attempt('git', 'git', ['init', '-q'])
    await attempt('first commit', 'git', ['add', '-A'])
    await attempt('first commit', 'git', ['commit', '-qm', 'Scaffold from the harness'])
  }
  if (existsSync(path.join(dir, 'package.json'))) {
    await attempt('dependencies', 'npm', ['install', '--no-audit', '--no-fund'])
  }
  return steps
}

/** Take over a repository that already exists. `init` never overwrites a file the project
 *  already has, so this is safe to run on real work: anything present is left alone and
 *  reported as skipped. */
function skillArgs(withSkills: string[]): string[] {
  return withSkills.length ? ['--with', withSkills.join(',')] : []
}

function templateArgs(template?: string): string[] {
  return template ? ['--template', template] : []
}

export async function initProject(
  cli: string,
  dir: string,
  kind: string,
  withSkills: string[] = [],
): Promise<string[]> {
  if (!existsSync(dir)) throw new Error('That folder does not exist.')
  if (isProject(dir)) throw new Error('That project already has a harness.')
  let skipped: string[] = []
  try {
    const { stdout } = await run(host().node, [cli, 'init', dir, ...templateArgs(templateForKind(kind)), ...skillArgs(withSkills), '--json'], {
      cwd: dir,
      env: host().nodeEnv,
      timeout: 30_000,
    })
    skipped = JSON.parse(stdout)?.skipped ?? []
  } catch (err: any) {
    try {
      const parsed = JSON.parse(err?.stdout || '{}')
      throw new Error(parsed?.error?.message || err?.stderr || 'The harness refused to init that folder.')
    } catch (inner: any) {
      throw inner instanceof Error ? inner : new Error(String(err))
    }
  }
  if (kind && kind !== 'develop') {
    const memory = path.join(dir, FACTORY_DIR, 'memory.md')
    const body = await fs.readFile(memory, 'utf8').catch(() => '')
    await declareKind(memory, body, kind)
  }
  return skipped
}

function templateForKind(kind: string): string | undefined {
  return kind === 'market' ? 'marketing' : undefined
}

async function declareKind(memory: string, body: string, kind: string): Promise<void> {
  if (body.trimStart().startsWith('---')) {
    const parsed = matter(body)
    await fs.writeFile(memory, matter.stringify(parsed.content, { ...parsed.data, kind }))
  } else {
    await fs.writeFile(memory, `---\nkind: ${kind}\n---\n\n${body}`)
  }
}

/** Un-adopting runs the embedded harness, not the project's own copy - the mirror of
 *  `init`, and for the same reason. A project vendored its CLI on the day it was adopted,
 *  so an older one has no `uninstall` at all and could never remove itself. */
async function embedded(cli: string, dir: string, args: string[]): Promise<any> {
  try {
    const { stdout } = await run(host().node, [cli, ...args, dir, '--json'], {
      cwd: dir,
      env: host().nodeEnv,
      timeout: 30_000,
      maxBuffer: 4 * 1024 * 1024,
    })
    return JSON.parse(stdout)
  } catch (err: any) {
    // Asking what removal would take is a refusal by design, and a refusal exits non-zero
    // with the answer on stdout. Only a message-carrying error is really an error.
    let parsed: any = null
    try {
      parsed = JSON.parse(err?.stdout || '')
    } catch {
      /* no JSON to read */
    }
    if (parsed && !parsed.error) return parsed
    if (parsed?.error) throw new Error(parsed.error.message || parsed.error.code)
    throw new Error(err?.stderr?.trim() || err?.message || 'The harness could not remove itself.')
  }
}

/** What removing the harness would take, and what it would leave. Asked before anything is
 *  deleted so the user decides against a real list rather than a promise. */
export async function uninstallPlan(cli: string, dir: string): Promise<{ remove: string[]; keep: string[] }> {
  const res = await embedded(cli, dir, ['uninstall'])
  return { remove: res?.wouldRemove ?? [], keep: res?.wouldKeep ?? [] }
}

export async function uninstall(cli: string, dir: string): Promise<string[]> {
  const res = await embedded(cli, dir, ['uninstall', '--force'])
  return res?.removed ?? []
}

/** Whether a project's harness is older than the one the app carries, in the harness's own
 *  words. `help` run inside the project by the embedded CLI compares the project's
 *  `.factory/version` with its own and says what arrived since and what is not on disk.
 *  `help` reads and never writes, so asking is free. The app only reports it: fixing it is
 *  a write to .factory, which only the CLI does. */
export async function behind(cli: string, dir: string): Promise<Omit<Behind, 'notNow'> | null> {
  try {
    const { stdout } = await run(host().node, [cli, 'help', '--json'], {
      cwd: dir,
      env: host().nodeEnv,
      timeout: 15_000,
      maxBuffer: 4 * 1024 * 1024,
    })
    const b = JSON.parse(stdout)?.behind
    if (!b) return null
    return { have: b.have ?? null, latest: b.latest, since: b.since ?? [], missing: b.missing ?? [], message: b.message }
  } catch {
    // A project the CLI cannot answer about is a broken install, not a stale one, and the
    // board's own error already says so.
    return null
  }
}

/** Run the real update, or with `dryRun` the same decisions with nothing written. Either
 *  way the CLI's whole report comes back, warning included: a board the project's own
 *  ignore rule still buries is the one thing that must never be summarised away. */
export async function update(cli: string, dir: string, dryRun = false): Promise<UpdateReport> {
  const res = await embedded(cli, dir, dryRun ? ['update', '--dry-run'] : ['update'])
  return {
    updated: Boolean(res?.updated),
    dryRun: Boolean(res?.dryRun),
    version: String(res?.version ?? ''),
    files: res?.files ?? [],
    kept: res?.kept ?? [],
    divergence: res?.divergence ?? undefined,
    warning: res?.warning ?? undefined,
    missing: res?.missing ?? [],
    note: res?.note ?? undefined,
  }
}

/** Files with uncommitted changes, as `git status --porcelain` lists them. An update on a
 *  dirty tree mixes harness changes into whatever is in flight, so the window says so
 *  before the user chooses. A folder that is not a repository has nothing in flight. */
export async function dirtyFiles(dir: string): Promise<string[]> {
  try {
    const { stdout } = await run('git', ['status', '--porcelain'], { cwd: dir, env: host().nodeEnv, timeout: 15_000 })
    return stdout.split('\n').filter(Boolean).map((l) => l.slice(3))
  } catch {
    return []
  }
}

export async function moveTicket(dir: string, id: string, to: Status): Promise<any> {
  return factory(dir, ['ticket', 'move', id, to])
}

export async function newTicket(dir: string, title: string, type = 'feature'): Promise<any> {
  return factory(dir, ['ticket', 'new', title, '--type', type])
}

/** The files that prove a ticket, as the CLI reads them off its `## Evidence` section. The
 *  CLI parses the line and marks the path git ignores, so the app asks it rather than
 *  parsing the section a second way. A vendored CLI from before the section answers with
 *  no `evidence` field, which is an empty list. */
export async function ticketEvidence(dir: string, id: string): Promise<Evidence[]> {
  const res = await factory(dir, ['ticket', 'show', id])
  return Array.isArray(res?.evidence) ? res.evidence : []
}
