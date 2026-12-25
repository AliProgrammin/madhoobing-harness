import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { writers } from './agents.js'
import type { Writer, ChangedFile, EditorChanges, Hunk, LineBlame, RecentCommit, SeenFile, Unpushed } from '../shared/git.js'
import { realInside } from './files.js'
import { gitLines, joinLines } from '../shared/lines.js'

const exec = promisify(execFile)
const limit = 256 * 1024
async function git(root: string, args: string[], extra: NodeJS.ProcessEnv = {}, bounded = false) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key]
  if (bounded) {
    return new Promise<string>((resolve, reject) => {
      const child = spawn('git', ['--no-optional-locks', '--literal-pathspecs', '-c', 'color.ui=false', ...args], {
        cwd: root, env: { ...env, GIT_TERMINAL_PROMPT: '0', ...extra }, stdio: ['ignore', 'pipe', 'pipe'],
      })
      let output = Buffer.alloc(0), errors = '', timedOut = false
      const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL') }, 120_000)
      child.stdout.on('data', (chunk: Buffer) => {
        if (output.length <= limit) output = Buffer.concat([output, chunk.subarray(0, limit + 1 - output.length)])
      })
      child.stderr.on('data', (chunk) => { if (errors.length < 8192) errors += chunk.toString().slice(0, 8192 - errors.length) })
      child.on('error', (error) => { clearTimeout(timer); reject(error) })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve(output.toString('utf8'))
        else reject(new Error(timedOut ? 'Git diff timed out.' : errors.trim() || 'Git diff failed.'))
      })
    })
  }
  try {
    const { stdout } = await exec('git', ['--no-optional-locks', '--literal-pathspecs', '-c', 'color.ui=false', ...args], {
      cwd: root, env: { ...env, GIT_TERMINAL_PROMPT: '0', ...extra }, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 120_000,
    })
    return stdout
  } catch (error: any) {
    throw new Error(String(error.stderr || error.message).trim())
  }
}
class NotRepositoryError extends Error {}
async function repository(dir: string) {
  try { return (await git(dir, ['rev-parse', '--show-toplevel'])).replace(/\n$/, '') }
  catch (error) {
    if (error instanceof Error && (error.message.includes('not a git repository') || error.message.includes('must be run in a work tree'))) throw new NotRepositoryError('This project is not in a Git repository.')
    throw error
  }
}
async function head(root: string) {
  return (await git(root, ['rev-parse', '--verify', 'HEAD']).catch(() => '')).trim() || null
}
async function indexPath(root: string) {
  return path.resolve(root, (await git(root, ['rev-parse', '--git-path', 'index'])).replace(/\n$/, ''))
}
interface Row { path: string; index: string; worktree: string; conflict: boolean }
function parseChanges(raw: string): Row[] {
  const fields = raw.split('\0')
  const changes: Row[] = []
  for (let i = 0; i < fields.length; i++) {
    const row = fields[i]
    if (!row) continue
    const index = row[0], worktree = row[1]
    const change: Row = { path: row.slice(3), index, worktree, conflict: ['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'].includes(row.slice(0, 2)) }
    changes.push(change)
  }
  return changes
}
function validate(rel: unknown): asserts rel is string {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || path.isAbsolute(rel) || rel.split('/').some((part) => !part || part === '..' || part === '.' || part.toLowerCase() === '.git')) throw new Error('Invalid repository path.')
}
/** F169: the credentials file of a harness project, in any folder of the repository. Harness
 *  never commits it: it holds the user's secrets. */
const CREDENTIALS = /(^|\/)(\.factory|\.harness\/local)\/credentials\.md$/i
/** A command line has a limit, so a long list of files goes in parts. */
async function each(paths: string[], work: (part: string[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < paths.length; i += 200) await work(paths.slice(i, i + 200))
}
const nameOf = (rel: string): string => rel.split('/').pop() ?? rel
const stampOf = (dir: string, rel: string): Promise<number | null> => fs.stat(path.join(dir, rel)).then((st) => st.mtimeMs, () => null)

/** Commit the files that the user checked, as they are on disk, and nothing else. What an agent
 *  staged stays staged. `seen` holds the time of the last write of each file that the page
 *  showed: a file that changed since stops the commit. */
export async function commit(dir: string, message: string, seen: SeenFile[]): Promise<{ hash: string; files: number }> {
  if (typeof message !== 'string' || !message.trim() || message.includes('\0') || message.length > 10000) throw new Error('Write one line about the change first.')
  if (!Array.isArray(seen) || !seen.length || seen.length > 20000) throw new Error('Check at least one file first.')
  const at = await where(dir)
  if (!at) throw new Error('This project is not in a Git repository.')
  const { root } = at
  const paths = seen.map((f) => {
    validate(f?.path)
    if (f.stamp !== null && typeof f.stamp !== 'number') throw new Error('Refresh the changes before you commit.')
    if (CREDENTIALS.test(`${at.prefix}${f.path}`) && f.stamp !== null) throw new Error('Harness never commits credentials.md of a project: it holds your secrets. Remove its check mark.')
    return f.path
  })
  const rows = parseChanges(await git(dir, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames', '--', '.']))
  if (rows.some((row) => row.conflict)) throw new Error('Two versions of a file are in conflict. Ask an agent to resolve it, then commit.')
  for (const ref of ['MERGE_HEAD', 'CHERRY_PICK_HEAD'])
    if (await git(root, ['rev-parse', '-q', '--verify', ref]).then(() => true, () => false)) throw new Error('Git is in the middle of a merge. Ask an agent to finish it, then commit.')
  const now = new Set(rows.map((row) => row.path))
  const gone = paths.find((rel) => !now.has(`${at.prefix}${rel}`))
  if (gone) throw new Error(`${nameOf(gone)} has no change any more. Look at the list again, then commit.`)

  const file = await indexPath(root)
  let lock
  try { lock = await fs.open(`${file}.lock`, 'wx') } catch { throw new Error('Git is busy with another commit. Wait a moment, then try again.') }
  let ownsLock = true
  const temporary = `${file}.harness-${randomUUID()}`
  const mine = { GIT_INDEX_FILE: temporary }
  try {
    const bytes = await fs.readFile(file).catch((error) => { if (error.code === 'ENOENT') return null; throw error })
    // Git compares the time of its index with the time of each file, to find a file that changed in
    // the same second. A copy with a newer time hides such a change, so the copy keeps the time.
    const time = bytes ? Math.floor((await fs.stat(file)).mtimeMs / 1000) : 0
    const copyIndex = async (): Promise<void> => {
      if (!bytes) return fs.rm(temporary, { force: true })
      await fs.writeFile(temporary, bytes)
      await fs.utimes(temporary, time, time)
    }
    const before = await head(root)
    // The commit starts from the last commit plus the checked files. The copy of the index keeps
    // what Git knows about each file, so it does not read all of them again.
    await copyIndex()
    await git(root, before ? ['read-tree', '--reset', before] : ['read-tree', '--empty'], mine)
    await each(paths, (part) => git(dir, ['add', '-f', '--', ...part], mine))
    // Git has its copy of each file now. A file with the same time before and after is the one
    // that the user saw.
    for (const f of seen) if ((await stampOf(dir, f.path)) !== f.stamp) throw new Error(`${nameOf(f.path)} changed while you pressed Commit. Look at it again, then commit.`)
    if ((await head(root)) !== before) throw new Error('An agent made a commit while you pressed Commit. Look at the list again.')
    // Git keeps its normal identity, signing and hooks. The lock stops another commit until this one ends.
    await git(dir, ['commit', '-m', message.trim()], mine)
    const hash = (await head(root))!
    // The real index takes over the new commit for these files only.
    await copyIndex()
    await each(paths, (part) => git(dir, ['reset', '-q', '--', ...part], mine))
    await lock.writeFile(await fs.readFile(temporary))
    await lock.close()
    lock = undefined
    await fs.rename(`${file}.lock`, file)
    ownsLock = false
    return { hash, files: paths.length }
  } finally {
    if (lock) await lock.close()
    if (ownsLock) await fs.rm(`${file}.lock`, { force: true })
    await fs.rm(temporary, { force: true })
    await fs.rm(`${temporary}.lock`, { force: true })
  }
}

/** The commits that are on no server yet, newest first. */
export async function unpushed(dir: string): Promise<Unpushed> {
  const at = await where(dir)
  if (!at) return { remote: false, count: 0, commits: [] }
  const remote = (await git(at.root, ['remote'])).trim().length > 0
  if (!(await head(at.root))) return { remote, count: 0, commits: [] }
  const count = Number((await git(at.root, ['rev-list', '--count', 'HEAD', '--not', '--remotes'])).trim())
  const commits = commitsOf(await git(at.root, ['log', '-n', '50', LOG_FORMAT, 'HEAD', '--not', '--remotes']))
  return { remote, count, commits }
}

/** Send the commits of this branch to its server. */
export async function push(dir: string): Promise<{ branch: string; remote: string }> {
  const at = await where(dir)
  if (!at) throw new Error('This project is not in a Git repository.')
  const branch = (await git(at.root, ['symbolic-ref', '--short', '-q', 'HEAD']).catch(() => '')).trim()
  if (!branch) throw new Error('No branch is open, so Git cannot send the commit. Ask an agent to open a branch.')
  const remotes = (await git(at.root, ['remote'])).trim().split('\n').filter(Boolean)
  if (!remotes.length) throw new Error('This project has no address on GitHub or another server yet. The commit is saved on this computer.')
  const own = (await git(at.root, ['config', '--get', `branch.${branch}.remote`]).catch(() => '')).trim()
  const remote = own || (remotes.includes('origin') ? 'origin' : remotes[0])
  await git(at.root, own ? ['push'] : ['push', '-u', remote, branch])
  return { branch, remote }
}

/** The changes of some files as text, for the agent that writes the line of a commit. */
export async function changesText(dir: string, paths: string[], max: number): Promise<string> {
  if (!Array.isArray(paths) || !paths.length || paths.length > 20000) throw new Error('Check at least one file first.')
  for (const rel of paths) {
    validate(rel)
    if (CREDENTIALS.test(rel)) throw new Error('Harness never sends credentials.md to an agent.')
  }
  const { files } = await editorChanges(dir)
  const wanted = files.filter((f) => paths.includes(f.path))
  const out = [`Files:\n${wanted.map((f) => `${{ M: 'changed', A: 'new', D: 'deleted' }[f.status]} ${f.path} +${f.plus} -${f.minus}`).join('\n').slice(0, max / 4)}`]
  let left = max - out[0].length
  for (const f of wanted) {
    if (left <= 0) break
    if (f.binary || f.status === 'D') continue
    // Each file gets a fair part, so one long file does not hide the others.
    const part = Math.min(left, Math.max(1500, Math.floor(max / wanted.length)))
    const text = f.status === 'A' ? await fs.readFile(await realInside(dir, f.path), 'utf8').catch(() => '') : await git(dir, ['diff', '--no-ext-diff', '--no-textconv', '-U1', 'HEAD', '--', f.path], {}, true)
    out.push(`\n--- ${f.path}\n${text.slice(0, part)}`)
    left -= Math.min(text.length, part)
  }
  return out.join('\n')
}

/* ── the Files editor: what changed, who changed it, and revert per change ──
   The project folder can sit below the repository root. Each path here is relative to the
   project folder; git runs in that folder, and `--relative` keeps its paths the same. */
/** The commits of the first harness start with an id such as F123. */
const idOf = (subject: string): string | null => /^([FBC]\d{3})\b/.exec(subject)?.[1] ?? null
const MAX_EDITOR_TEXT = 8 * 1024 * 1024

async function where(dir: string): Promise<{ root: string; prefix: string } | null> {
  try {
    const root = await repository(dir)
    return { root, prefix: (await git(dir, ['rev-parse', '--show-prefix'])).replace(/\n$/, '') }
  } catch (error) {
    if (error instanceof NotRepositoryError) return null
    throw error
  }
}

function numstat(raw: string): Map<string, { plus: number; minus: number; binary: boolean }> {
  const out = new Map<string, { plus: number; minus: number; binary: boolean }>()
  for (const field of raw.split('\0')) {
    const row = field.replace(/^\n/, '')
    const tab1 = row.indexOf('\t'), tab2 = row.indexOf('\t', tab1 + 1)
    if (tab1 < 0 || tab2 < 0) continue
    const plus = row.slice(0, tab1), minus = row.slice(tab1 + 1, tab2)
    out.set(row.slice(tab2 + 1), { plus: Number(plus) || 0, minus: Number(minus) || 0, binary: plus === '-' })
  }
  return out
}

/** Lines of a new file, kept by path, mtime and size: the editor asks every few seconds. */
const counted = new Map<string, { key: string; plus: number; binary: boolean }>()
async function countLines(full: string): Promise<{ plus: number; binary: boolean }> {
  const info = await fs.lstat(full).catch(() => null)
  if (!info || !info.isFile() || info.size > MAX_EDITOR_TEXT) return { plus: 0, binary: !!info && info.size > MAX_EDITOR_TEXT }
  const key = `${info.mtimeMs}:${info.size}`
  const hit = counted.get(full)
  if (hit?.key === key) return { plus: hit.plus, binary: hit.binary }
  const data = await fs.readFile(full)
  const text = data.toString('utf8')
  const out = data.includes(0) ? { plus: 0, binary: true } : { plus: text ? text.split('\n').length - (text.endsWith('\n') ? 1 : 0) : 0, binary: false }
  if (counted.size > 5000) counted.clear()
  counted.set(full, { key, ...out })
  return out
}

/** `knownHead` is the HEAD the page has the commits of: when HEAD did not move, the log is
 *  not read again and `commits` is null. */
export async function editorChanges(dir: string, knownHead: string | null = null): Promise<EditorChanges> {
  const at = await where(dir)
  if (!at) return { repository: false, branch: '', head: null, files: [], commits: [] }
  const branch = (await git(dir, ['symbolic-ref', '--short', '-q', 'HEAD']).catch(() => '')).trim() || 'Detached HEAD'
  const current = await head(at.root)
  const rows = parseChanges(await git(dir, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames', '--', '.']))
  const stats = current ? numstat(await git(dir, ['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--relative', '--numstat', '-z', 'HEAD', '--', '.'])) : new Map()
  const files: ChangedFile[] = []
  for (const row of rows) {
    if (!row.path.startsWith(at.prefix) || row.path.endsWith('/')) continue
    const rel = row.path.slice(at.prefix.length)
    const status: ChangedFile['status'] = row.index === 'D' || row.worktree === 'D' ? 'D' : row.index === '?' || row.index === 'A' || !current ? 'A' : 'M'
    const stat = stats.get(rel) ?? (status === 'A' ? { ...(await countLines(path.join(dir, rel))), minus: 0 } : { plus: 0, minus: 0, binary: false })
    if (status === 'M' && !stats.has(rel)) continue // only the index differs from the work tree, not from HEAD
    files.push({ path: rel, status, ...stat })
  }
  // Who wrote each change, from the agents' transcripts. A failure here costs the names only.
  const by = await writers(dir, files.map((f) => f.path)).catch(() => ({} as Record<string, Writer>))
  for (const f of files) if (by[f.path]) f.by = by[f.path]
  const commits: RecentCommit[] | null = current && current === knownHead ? null : []
  // A commit starts with the name of its slice.
  const slices = new Set((await fs.readdir(path.join(dir, '.harness', 'slices')).catch(() => [] as string[])).map((f) => f.replace(/\.md$/, '')))
  const taskOf = (subject: string): string | null => idOf(subject) ?? (slices.has(subject.split(':')[0]) ? subject.split(':')[0] : null)
  if (current && commits) {
    const log = await git(dir, ['log', '-n', '40', '--since=30.days', '--no-renames', '--relative', '--numstat', '-z', '--format=%x1e%H%x1f%s%x1f%an%x1f%aI', '--', '.'])
    for (const record of log.split('\x1e').slice(1)) {
      const end = record.indexOf('\0')
      const [hash, subject, author, date] = (end < 0 ? record : record.slice(0, end)).replace(/\n$/, '').split('\x1f')
      const touched = [...numstat(end < 0 ? '' : record.slice(end + 1))].map(([p, s]) => ({ path: p, ...s }))
      if (touched.length) commits.push({ hash, subject, author, date, task: taskOf(subject), files: touched })
    }
  }
  return { repository: true, branch, head: current, files: files.sort((a, b) => a.path.localeCompare(b.path)), commits }
}

/** The text of a file at a revision: HEAD, a commit, or a commit's parent (`<hash>^`). Null
 *  when the file does not exist there. */
export async function textAt(dir: string, rel: string, rev: string): Promise<{ text: string | null; binary: boolean; ignored?: boolean }> {
  validate(rel)
  if (typeof rev !== 'string' || !/^(HEAD|[0-9a-f]{7,40})\^?$/.test(rev)) throw new Error('Invalid revision.')
  if (!(await where(dir))) return { text: null, binary: false }
  const exists = await git(dir, ['cat-file', '-e', `${rev}:./${rel}`]).then(() => true, () => false)
  // Not in HEAD: a new file, or one git ignores. An ignored file has no change to show.
  if (!exists) return { text: null, binary: false, ignored: rev === 'HEAD' && (await git(dir, ['ls-files', '--others', '--ignored', '--exclude-standard', '--', rel]).then((o) => o.trim().length > 0, () => false)) }
  const size = Number((await git(dir, ['cat-file', '-s', `${rev}:./${rel}`])).trim())
  if (size > MAX_EDITOR_TEXT) return { text: null, binary: true }
  const text = await git(dir, ['cat-file', 'blob', `${rev}:./${rel}`])
  return text.includes('\0') ? { text: null, binary: true } : { text, binary: false }
}

const LOG_FORMAT = '--format=%x1e%H%x1f%s%x1f%an%x1f%aI'
function commitsOf(raw: string): LineBlame[] {
  return raw.split('\x1e').slice(1).map((record) => {
    const [hash, subject, author, date] = record.split('\n')[0].split('\x1f')
    return { hash, subject, author, date, task: idOf(subject) }
  })
}

/** The commits that touched a file, newest first. */
export async function fileHistory(dir: string, rel: string): Promise<LineBlame[]> {
  validate(rel)
  const at = await where(dir)
  if (!at || !(await head(at.root))) return []
  return commitsOf(await git(dir, ['log', '-n', '100', '--follow', LOG_FORMAT, '--', rel]))
}

/** Who last changed line `line` (1-based) of the file at HEAD. */
export async function blameLine(dir: string, rel: string, line: number): Promise<LineBlame | null> {
  validate(rel)
  if (!Number.isInteger(line) || line < 1) throw new Error('Invalid line.')
  const at = await where(dir)
  if (!at || !(await head(at.root))) return null
  const raw = await git(dir, ['blame', '--porcelain', '-L', `${line},${line}`, 'HEAD', '--', rel]).catch(() => '')
  const lines = raw.split('\n')
  const hash = lines[0]?.split(' ')[0]
  if (!hash || !/^[0-9a-f]{40}$/.test(hash)) return null
  const field = (name: string) => lines.find((l) => l.startsWith(name + ' '))?.slice(name.length + 1) ?? ''
  const subject = field('summary')
  return { hash, author: field('author'), date: new Date(Number(field('author-time')) * 1000).toISOString(), subject, task: idOf(subject) }
}

/** The commits that changed lines [start,end] (1-based, as at HEAD), by `git log -L`. */
export async function lineHistory(dir: string, rel: string, start: number, end: number): Promise<LineBlame[]> {
  validate(rel)
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) throw new Error('Invalid line range.')
  const at = await where(dir)
  if (!at || !(await head(at.root))) return []
  // -L names its file from the repository root.
  return commitsOf(await git(at.root, ['log', '-n', '50', '--no-patch', LOG_FORMAT, '-L', `${start},${end}:${at.prefix}${rel}`]))
}

const same = (a: string[], b: unknown) => Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i])

/** Put the HEAD lines of one hunk back in the file on disk. It refuses, and writes nothing,
 *  when HEAD or the file no longer hold the lines the page saw. */
export async function revertHunk(dir: string, rel: string, hunk: Hunk): Promise<void> {
  validate(rel)
  const { a0, a1, b0, b1 } = hunk ?? ({} as Hunk)
  if (![a0, a1, b0, b1].every((n) => Number.isInteger(n) && n >= 0) || a1 < a0 || b1 < b0) throw new Error('Invalid change.')
  const full = await realInside(dir, rel)
  const base = await textAt(dir, rel, 'HEAD')
  const before = gitLines(base.text)
  const disk = (await fs.readFile(full, 'utf8').catch(() => null))
  if (disk === null) throw new Error('The file is not on disk. Use Restore file.')
  const now = gitLines(disk)
  if (!same(before.slice(a0, a1), hunk.old) || !same(now.slice(b0, b1), hunk.now) || b1 > now.length || a1 > before.length)
    throw new Error('The file changed on disk after the diff was read. Nothing was reverted.')
  await fs.writeFile(full, joinLines([...now.slice(0, b0), ...before.slice(a0, a1), ...now.slice(b1)]), 'utf8')
}

/** The whole file back to HEAD: a changed or deleted file is restored, a new file is deleted.
 *  The index is not touched. */
export async function revertFile(dir: string, rel: string): Promise<void> {
  validate(rel)
  const at = await where(dir)
  if (!at) throw new Error('This project is not in a Git repository.')
  const tracked = await git(dir, ['cat-file', '-e', `HEAD:./${rel}`]).then(() => true, () => false)
  if (tracked) await git(dir, ['restore', '--source=HEAD', '--worktree', '--', rel])
  else await fs.rm(await realInside(dir, rel), { force: true })
}
