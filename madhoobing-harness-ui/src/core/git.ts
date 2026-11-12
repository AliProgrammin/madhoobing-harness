import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { promises as fs, constants } from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { writers } from './agents.js'
import type { Writer, ChangedFile, EditorChanges, GitChange, GitDiff, GitStatus, Hunk, LineBlame, RecentCommit } from '../shared/git.js'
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
async function snapshot(root: string) {
  const file = await indexPath(root)
  const bytes = await fs.readFile(file).catch((error) => { if (error.code === 'ENOENT') return Buffer.alloc(0); throw error })
  const current = await head(root)
  const ref = await git(root, ['symbolic-ref', '-q', 'HEAD']).catch(() => '')
  return { file, bytes, token: createHash('sha256').update(current || '').update('\0').update(ref).update(bytes).digest('hex') }
}
function parseChanges(raw: string): GitChange[] {
  const fields = raw.split('\0')
  const changes: GitChange[] = []
  for (let i = 0; i < fields.length; i++) {
    const row = fields[i]
    if (!row) continue
    const index = row[0], worktree = row[1]
    const change: GitChange = { path: row.slice(3), index, worktree, conflict: ['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'].includes(row.slice(0, 2)) }
    if ('RC'.includes(index) || 'RC'.includes(worktree)) change.originalPath = fields[++i]
    changes.push(change)
  }
  return changes
}
async function changes(root: string) {
  return parseChanges(await git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']))
}
export async function status(dir: string): Promise<GitStatus> {
  let root: string
  try { root = await repository(dir) } catch (error) {
    if (!(error instanceof NotRepositoryError)) throw error
    return { repository: false, root: dir, branch: '', head: null, upstream: null, ahead: 0, behind: 0, changes: [], outgoing: [], indexToken: '' }
  }
  // Retry if another agent changes the index while this view is read.
  for (let attempt = 0; attempt < 3; attempt++) {
    const before = await snapshot(root)
    const current = await head(root)
    const branch = (await git(root, ['symbolic-ref', '--short', '-q', 'HEAD']).catch(() => '')).trim() || 'Detached HEAD'
    const upstream = (await git(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']).catch(() => '')).trim() || null
    const rows = await changes(root)
    let ahead = 0, behind = 0
    let outgoing: GitStatus['outgoing'] = []
    if (current && upstream) {
      const counts = (await git(root, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}'])).trim().split(/\s+/).map(Number)
      ;[ahead, behind] = counts
      const fields = (await git(root, ['log', '-50', '--format=%H%x00%s%x00%an%x00%aI', '-z', '@{upstream}..HEAD'])).split('\0')
      for (let i = 0; i + 3 < fields.length; i += 4) outgoing.push({ hash: fields[i], subject: fields[i + 1], author: fields[i + 2], date: fields[i + 3] })
    }
    if ((await snapshot(root)).token === before.token) return { repository: true, root, branch, head: current, upstream, ahead, behind, changes: rows, outgoing, indexToken: before.token }
  }
  throw new Error('Git changed while loading. Refresh Source Control.')
}
function validate(rel: unknown): asserts rel is string {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || path.isAbsolute(rel) || rel.split('/').some((part) => !part || part === '..' || part === '.' || part.toLowerCase() === '.git')) throw new Error('Invalid repository path.')
}
async function selected(root: string, paths: string[]) {
  if (!Array.isArray(paths) || paths.length === 0 || paths.length > 10000) throw new Error('Select at least one changed file.')
  const rows = await changes(root)
  return paths.map((rel) => {
    validate(rel)
    const row = rows.find((x) => x.path === rel)
    if (!row) throw new Error('The selected file is no longer changed. Refresh Source Control.')
    return row
  })
}
export async function diff(dir: string, rel: string, staged: boolean): Promise<GitDiff> {
  if (typeof staged !== 'boolean') throw new Error('Invalid diff selection.')
  const root = await repository(dir)
  const [row] = await selected(root, [rel])
  if ((staged && [' ', '?'].includes(row.index)) || (!staged && row.worktree === ' ')) throw new Error('This change is no longer available. Refresh Source Control.')
  if (row.index === '?' && !staged) {
    // No symlink component may direct an untracked read outside the repository.
    const parts = rel.split('/')
    for (let i = 1; i <= parts.length; i++) {
      const info = await fs.lstat(path.join(root, ...parts.slice(0, i)))
      if (info.isSymbolicLink()) {
        if (i !== parts.length) throw new Error('Cannot read a file through a symbolic link.')
        return { text: `+${await fs.readlink(path.join(root, rel))}`, binary: false, truncated: false }
      }
    }
    const resolved = await fs.realpath(path.join(root, rel))
    if (!resolved.startsWith(`${await fs.realpath(root)}${path.sep}`)) throw new Error('Cannot read outside the repository.')
    const file = await fs.open(path.join(root, rel), constants.O_RDONLY | constants.O_NOFOLLOW)
    try {
      const buffer = Buffer.alloc(limit + 1)
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)
      const data = buffer.subarray(0, Math.min(bytesRead, limit))
      const binary = data.includes(0)
      const text = binary ? '' : data.toString('utf8').split('\n').map((line) => `+${line}`).join('\n')
      return { text: text.slice(0, limit), binary, truncated: bytesRead > limit || text.length > limit }
    } finally { await file.close() }
  }
  const paths = row.originalPath ? [row.originalPath, rel] : [rel]
  const text = await git(root, ['diff', '--no-ext-diff', '--no-textconv', ...(staged ? ['--cached'] : []), '--', ...paths], {}, true)
  return { text: text.slice(0, limit), binary: text.split('\n').some((line) => line.startsWith('Binary files ') && line.endsWith(' differ')), truncated: text.length > limit }
}
export async function stage(dir: string, paths: string[]) {
  const root = await repository(dir)
  const rows = await selected(root, paths)
  const names = [...new Set(rows.map((row) => row.path))]
  await git(root, ['add', '--', ...names])
}
export async function unstage(dir: string, paths: string[]) {
  const root = await repository(dir)
  const rows = await selected(root, paths)
  if (rows.some((row) => [' ', '?'].includes(row.index))) throw new Error('The selected file is not staged. Refresh Source Control.')
  const names = [...new Set(rows.flatMap((row) => row.originalPath ? [row.originalPath, row.path] : [row.path]))]
  if (await head(root)) await git(root, ['restore', '--staged', '--', ...names])
  else await git(root, ['rm', '--cached', '-f', '--', ...names])
}
export async function commit(dir: string, message: string, indexToken: string) {
  if (typeof message !== 'string' || !message.trim() || message.includes('\0') || message.length > 10000) throw new Error('Enter a commit message (up to 10000 characters).')
  if (typeof indexToken !== 'string' || !/^[a-f0-9]{64}$/.test(indexToken)) throw new Error('Refresh Source Control before committing.')
  const root = await repository(dir)
  const file = await indexPath(root)
  let lock
  try { lock = await fs.open(`${file}.lock`, 'wx') } catch { throw new Error('Git is busy. Wait for the current Git operation, then refresh.') }
  let ownsLock = true
  const temporary = `${file}.harness-${randomUUID()}`
  try {
    const current = await snapshot(root)
    if (current.token !== indexToken) throw new Error('Staged files or HEAD changed. Refresh and review them before committing.')
    if ((await changes(root)).some((row) => row.conflict)) throw new Error('Resolve merge conflicts before committing.')
    if (!current.bytes.length) throw new Error('Stage files before committing.')
    await fs.writeFile(temporary, current.bytes)
    // The real index lock excludes concurrent staging. Git uses the reviewed snapshot
    // and retains its normal identity, signing, hooks, and atomic HEAD update.
    await git(root, ['commit', '-m', message], { GIT_INDEX_FILE: temporary })
    await lock.writeFile(await fs.readFile(temporary))
    await lock.close()
    lock = undefined
    await fs.rename(`${file}.lock`, file)
    ownsLock = false
    return { hash: (await head(root))! }
  } finally {
    if (lock) await lock.close()
    if (ownsLock) await fs.rm(`${file}.lock`, { force: true })
    await fs.rm(temporary, { force: true })
    await fs.rm(`${temporary}.lock`, { force: true })
  }
}

/* ── the Files editor: what changed, who changed it, and revert per change ──
   The project folder can sit below the repository root. Each path here is relative to the
   project folder; git runs in that folder, and `--relative` keeps its paths the same. */
const TICKET = /^([FBC]\d{3})\b/
const ticketOf = (subject: string): string | null => TICKET.exec(subject)?.[1] ?? null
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
  if (current && commits) {
    const log = await git(dir, ['log', '-n', '40', '--since=30.days', '--no-renames', '--relative', '--numstat', '-z', '--format=%x1e%H%x1f%s%x1f%an%x1f%aI', '--', '.'])
    for (const record of log.split('\x1e').slice(1)) {
      const end = record.indexOf('\0')
      const [hash, subject, author, date] = (end < 0 ? record : record.slice(0, end)).replace(/\n$/, '').split('\x1f')
      const touched = [...numstat(end < 0 ? '' : record.slice(end + 1))].map(([p, s]) => ({ path: p, ...s }))
      if (touched.length) commits.push({ hash, subject, author, date, ticket: ticketOf(subject), files: touched })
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
    return { hash, subject, author, date, ticket: ticketOf(subject) }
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
  return { hash, author: field('author'), date: new Date(Number(field('author-time')) * 1000).toISOString(), subject, ticket: ticketOf(subject) }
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
