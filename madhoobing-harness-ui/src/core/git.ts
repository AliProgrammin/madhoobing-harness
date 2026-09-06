import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { promises as fs, constants } from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import type { GitChange, GitDiff, GitStatus } from '../shared/git.js'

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
