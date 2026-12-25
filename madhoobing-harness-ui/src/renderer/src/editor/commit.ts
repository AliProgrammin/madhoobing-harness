// The commit box of the Changes tab. A check mark puts a file in the commit. Agents commit their
// own work; this box is for a person who changed something.
import { emit, look, nameOf, refreshChanges, save, say, warn, type Session } from './model'

export const files = (n: number): string => `${n} ${n === 1 ? 'file' : 'files'}`

/** The changed files with a check mark. */
export const picked = (s: Session): string[] => (s.changes?.files ?? []).map((f) => f.path).filter((p) => !s.skip.has(p))

export function pick(s: Session, paths: string[], on: boolean): void {
  for (const p of paths) {
    if (on) s.skip.delete(p)
    else s.skip.add(p)
  }
  emit(s)
}

async function during<T>(s: Session, busy: NonNullable<Session['busy']>, run: () => Promise<T>): Promise<T> {
  s.busy = busy
  emit(s)
  try {
    return await run()
  } finally {
    s.busy = null
    emit(s)
  }
}

/** The agent reads the checked changes and writes the line. A line that the user typed meanwhile stays.
 *  Null when there is no line. */
export async function writeLine(s: Session): Promise<string | null> {
  const paths = picked(s)
  if (!paths.length || s.busy) return null
  const before = s.message
  const r = await during(s, 'write', () => window.harness.git.writeLine(s.id, paths))
  if (s.message !== before && s.message.trim()) return s.message.trim()
  if (!r.ok) {
    warn(`${r.error} Write one line yourself.`)
    return null
  }
  s.message = r.data.line
  emit(s)
  say(`${r.data.by} wrote the line`)
  return r.data.line
}

/** Save the checked files as one commit. With no line in the box, the agent writes it first. */
export async function commit(s: Session, thenPush = false): Promise<void> {
  const paths = picked(s)
  if (!paths.length || s.busy) return
  const open = paths.filter((p) => s.docs.get(p)?.dirty)
  if (open.length)
    return warn(open.length === 1 ? `${nameOf(open[0])} has text that is not saved yet.` : `${files(open.length)} have text that is not saved yet.`, {
      label: 'Save and commit',
      run: () => void Promise.all(open.map((p) => save(s, p))).then(() => (open.some((p) => s.docs.get(p)?.dirty) ? undefined : refreshChanges(s, true).then(() => commit(s, thenPush)))),
    })
  const message = s.message.trim() || (await writeLine(s))
  if (!message) return
  const seen = paths.map((path) => ({ path, stamp: s.stamps[path] ?? null }))
  const r = await during(s, 'commit', () => window.harness.git.commit(s.id, message, seen))
  await refreshChanges(s, true)
  if (!r.ok) {
    // A file that changed meanwhile shows first: the user sees the new text before the next press.
    const moved = seen.find((f) => (s.stamps[f.path] ?? null) !== f.stamp)
    if (moved && s.changes?.files.some((f) => f.path === moved.path)) await look(s, moved.path)
    return warn(r.error)
  }
  s.message = ''
  emit(s)
  say(`${files(paths.length)} committed: ${message.split('\n')[0]}`)
  if (thenPush) await push(s)
}

export async function push(s: Session): Promise<void> {
  if (s.busy) return
  const r = await during(s, 'push', () => window.harness.git.push(s.id))
  if (!r.ok) return warn(r.error)
  say(`Your commits are on ${r.data.remote}, in ${r.data.branch}`)
}
