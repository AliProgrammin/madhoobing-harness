// The harness of a project, in .harness: its slices, its questions, its open review, and the
// installer that the app carries.
import { execFile } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { PlanReview, Questions } from '../shared/types.js'
import type { Lane, WorkItem } from '../shared/work.js'
import { answerSlice as answered, askAgain, asksOf, laterQuestion, sliceStatus } from '../../resources/lean/.harness/skills/interrogator/questions.mjs'
import { host } from './host.js'

const run = promisify(execFile)

export { sliceStatus }

export const LEAN_DIR = '.harness'

export function isLean(dir: string): boolean {
  return existsSync(path.join(dir, LEAN_DIR, 'setup.mjs'))
}

/** The user's own logins. `.harness/local/` is private to the checkout, and Git ignores it. */
export const CREDENTIALS = path.join(LEAN_DIR, 'local', 'credentials.md')

const LANE: Record<string, Lane> = { ready: 'todo', working: 'building', 'needs you': 'building', later: 'backlog', done: 'done' }

export async function readSlices(dir: string): Promise<WorkItem[]> {
  const folder = path.join(dir, LEAN_DIR, 'slices')
  const names = (await fs.readdir(folder).catch(() => [])).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()
  const items = await Promise.all(
    names.map(async (file): Promise<WorkItem | null> => {
      const full = path.join(folder, file)
      const body = await fs.readFile(full, 'utf8').catch(() => null)
      if (body === null) return null
      const id = file.slice(0, -3)
      const { word, note } = sliceStatus(body)
      const waits = word === 'needs you'
      return {
        id,
        title: /^#[ \t]+(.+)$/m.exec(body)?.[1].trim() ?? id.replace(/-/g, ' '),
        lane: LANE[word],
        path: full,
        body: body.trim(),
        waitingOn: waits ? note || 'A decision of yours. Open the slice.' : '',
        asksLater: laterQuestion(body) !== null,
        changedAt: (waits && (await fs.stat(full).catch(() => null))?.mtime.toISOString()) || '',
      }
    }),
  )
  return items.filter((i) => i !== null)
}

/** The questions of the slices, in the order of the question page. `ready` says that the agents have no
 *  more work without an answer, and since when. */
export function questionsOfSlices(items: WorkItem[]): Questions {
  const asks = items.flatMap((i) => asksOf(i.id, i.body))
  const waits = items.filter((i) => i.waitingOn)
  const ready = asks.length > 0 && !items.some((i) => i.lane === 'todo' || (i.lane === 'building' && !i.waitingOn))
  return { asks, readyAt: ready ? (waits.map((i) => i.changedAt).sort().at(-1) ?? '') : null }
}

/** Write the answer of the user in the slice. With an answer the slice is ready for an agent; with
 *  none the question waits for later. The question must still be the one that the user saw. */
export async function answerSlice(dir: string, item: string, question: string, answer: string | null): Promise<string> {
  return rewrite(dir, item, (body) => {
    const next = answered(body, [answer === null ? { question, skipped: true } : { question, answer }], new Date().toLocaleDateString('sv'))
    if (next.missed.length) throw new Error('This question changed. Look at it again.')
    return next.body
  })
}

/** A slice whose question the user left for later asks it again. */
export const askSliceAgain = (dir: string, item: string): Promise<string> => rewrite(dir, item, askAgain)

/** Write a slice again, in one step, and give its path in the project. */
async function rewrite(dir: string, item: string, change: (body: string) => string): Promise<string> {
  const page = `${LEAN_DIR}/slices/${path.basename(item)}.md`
  const file = path.join(dir, page)
  const next = change(await fs.readFile(file, 'utf8'))
  const tmp = `${file}.${process.pid}.tmp`
  await fs.writeFile(tmp, next)
  await fs.rename(tmp, file)
  return page
}

/** The newest page that waits for the user. review.mjs writes the address and its process id
 *  when the page is ready, and the result file when the user answered. */
export async function readLeanReview(dir: string): Promise<PlanReview | null> {
  // The page of all questions is no plan: the questions themselves already wait.
  const [r] = (await openPages(dir)).filter((p) => p.kind !== 'questions')
  return r ? { url: r.url, title: String(r.title || r.file), startedAt: r.started } : null
}

/** The records of all pages that are open now, the newest first. */
async function openPages(dir: string): Promise<any[]> {
  const folder = path.join(dir, LEAN_DIR, 'state', 'reviews')
  const open: any[] = []
  for (const name of await fs.readdir(folder).catch(() => [])) {
    if (existsSync(path.join(folder, name, 'result.json'))) continue
    try {
      const r = JSON.parse(await fs.readFile(path.join(folder, name, 'request.json'), 'utf8'))
      if (typeof r.url !== 'string' || !/^http:\/\/127\.0\.0\.1:\d+$/.test(r.url) || !Number.isInteger(r.pid)) continue
      process.kill(r.pid, 0)
      open.push(r)
    } catch {
      /* a broken record, or its process ended */
    }
  }
  return open.sort((a, b) => String(b.started).localeCompare(String(a.started)))
}

/** The title of a page that opened after `since` and waits for the user, a plan or questions. */
export async function openPage(dir: string, since: string): Promise<string | null> {
  const page = (await openPages(dir)).find((r) => String(r.started) >= since)
  return page ? String(page.title || page.file) : null
}

/** A file of the harness that the app carries. */
const carried = (...file: string[]): string => path.join(host().harness, LEAN_DIR, ...file)

export const installer = (): string => carried('install.mjs')

/** The helper that shows all questions of a project on one page and writes the answers in the slices. The
 *  copy of the app also works for a project with an older skill. */
export const reviewTool = (): string => carried('skills', 'interrogator', 'review.mjs')

export interface InstallPlan {
  mode: 'new' | 'add' | 'update' | 'move'
  /** The open work of the first harness that becomes slices. */
  slices: string[]
  skills: string[]
}

export const installPlan = (dir: string): Promise<InstallPlan> => install(dir, ['--dry-run'])

export async function install(dir: string, flags: string[] = []): Promise<InstallPlan> {
  try {
    const { stdout } = await run(host().node, [installer(), dir, ...flags], { env: host().nodeEnv, timeout: 60_000 })
    return JSON.parse(stdout)
  } catch (err: any) {
    let message = ''
    try {
      message = JSON.parse(err?.stdout || '{}')?.error?.message ?? ''
    } catch {
      /* not the installer's own answer */
    }
    throw new Error(message || err?.stderr?.trim() || err?.message || 'The harness could not be installed.')
  }
}
