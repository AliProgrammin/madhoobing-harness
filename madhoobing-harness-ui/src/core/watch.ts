// Watching .factory.
//
// The CLI and the agent both write .factory while the app is open. Watching it is how the
// board stays true without the user reaching for refresh.
import path from 'node:path'
import fs, { promises as fsp } from 'node:fs'
import net from 'node:net'
import chokidar, { type FSWatcher } from 'chokidar'
import { host } from './host.js'
import { limitSeen } from './backup.js'
import { answeredSeen } from './wake.js'

const watchers = new Map<string, FSWatcher>()
const archiveClosers = new Map<string, Array<() => void>>()
const timers = new Map<string, NodeJS.Timeout>()
const archiveTicketDirs = new Set(['done', 'cancelled'])

export function watch(id: string, root: string): void {
  if (watchers.has(id)) return
  // The handoff file is how an agent shows the user a page: it writes the url, and a
  // viewer that happens to be watching opens it. With no viewer the file is just a file,
  // which is why the harness can ship this and still work alone.
  const handoff = path.join(root, '.factory', 'state', 'browser.url')
  // Polling is required in the desktop runtime. Watch its board inputs and the exact
  // handoff path, including when that file does not exist yet. Artifact, scratch and
  // archived ticket trees can be large, so done/ and cancelled/ are excluded from
  // per-file polling and tracked by their directory mtime instead.
  const factory = path.join(root, '.factory')
  const inputs = new Set(['tickets', 'milestones', 'plans', 'memory.md', 'verify.md', 'credentials.md', 'changes.json', 'changes.md', 'config', 'progress.md', 'version', 'cli.mjs', 'state'])
  const w = chokidar.watch(factory, {
    ignoreInitial: true,
    depth: 4,
    ignored: (file) => {
      const relative = path.relative(factory, file)
      if (!relative || relative.startsWith('..')) return false
      const [first, second] = relative.split(path.sep)
      if (!inputs.has(first)) return true
      if (first === 'tickets' && !!second && archiveTicketDirs.has(second)) return true
      return first === 'state' && !!second && !['browser.url', 'limited', 'review.json', 'ready.json', 'answered.json'].includes(second) && !second.startsWith('questions')
    },
    usePolling: true,
    interval: 500,
    binaryInterval: 1000,
  })
  // A session at its usage limit: put a backup agent on the work it freed.
  const limited = path.join(factory, 'state', 'limited')
  // The user sent a page: tell the agent that waits at its prompt.
  const answered = path.join(factory, 'state', 'answered.json')
  const onFile = (p: string): void => {
    if (path.dirname(path.resolve(p)) === limited) limitSeen(id, root, p)
    else if (path.resolve(p) === answered) void answeredSeen(id, root, p)
    else void takeHandoff(p, handoff, id)
  }
  w.on('add', onFile)
  w.on('change', onFile)
  const ping = (): void => {
    clearTimeout(timers.get(id))
    // A ticket move touches several paths at once; one event per burst is enough.
    timers.set(id, setTimeout(() => { timers.delete(id); host().send('project:changed', id) }, 120))
  }
  // Watch the done/ and cancelled/ directory inodes alone (one stat per dir) so
  // hundreds of finished tickets are never polled individually, while adding or
  // removing a file there still refreshes the board.
  const closers = [...archiveTicketDirs].map((name) => {
    const dir = path.join(factory, 'tickets', name)
    const onDir = (curr: fs.Stats, prev: fs.Stats): void => {
      if (curr.mtimeMs !== prev.mtimeMs || curr.size !== prev.size) ping()
    }
    fs.watchFile(dir, { persistent: false, interval: 1000 }, onDir)
    return () => fs.unwatchFile(dir, onDir)
  })
  archiveClosers.set(id, closers)
  // A handoff opens the browser; it does not change the board. A plan review that opens or
  // ends does, and so does a feature that becomes ready to try, and each state file of the
  // questions (the count and the ready state of the question page): each is a chip on the
  // card of the project.
  const rows = ['review.json', 'ready.json'].map((f) => path.resolve(factory, 'state', f))
  const stateDir = path.resolve(factory, 'state')
  w.on('all', (_event, changed) => {
    const full = path.resolve(String(changed))
    const inState = path.dirname(full) === stateDir
    if (String(changed).includes(`${path.sep}state${path.sep}`) && !(inState && (rows.includes(full) || path.basename(full).startsWith('questions')))) return
    ping()
  })
  watchers.set(id, w)
}

/** Read a url an agent left for us, act on it, and clear it so the same url can be handed
 *  over again later. */
async function takeHandoff(changed: string, handoff: string, projectId: string): Promise<void> {
  if (path.resolve(changed) !== path.resolve(handoff)) return
  let url = ''
  try {
    url = (await fsp.readFile(handoff, 'utf8')).trim()
    await fsp.rm(handoff, { force: true })
  } catch {
    return
  }
  if (!/^https?:\/\/|^file:\/\//.test(url)) return
  await listening(url)
  const outside = !(await host().openUrl(url, projectId))
  host().send('project:openUrl', { projectId, url, outside })
}

/** A tool can hand over its address a moment before its server listens: the plan-review
 *  skill writes the url, then starts Plannotator. A page loaded then shows an error. So a url
 *  on this machine waits, up to 10 seconds, until its port takes a connection. */
async function listening(url: string): Promise<void> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return
  }
  if (!/^https?:$/.test(u.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return
  const port = Number(u.port) || (u.protocol === 'https:' ? 443 : 80)
  const host = u.hostname.replace(/^\[|\]$/g, '')
  for (let i = 0; i < 40; i++) {
    const up = await new Promise<boolean>((resolve) => {
      const s = net.connect({ host, port })
      s.once('connect', () => { s.destroy(); resolve(true) })
      s.once('error', () => resolve(false))
    })
    if (up) return
    await new Promise((r) => setTimeout(r, 250))
  }
}

export function unwatch(id: string): void {
  clearTimeout(timers.get(id))
  timers.delete(id)
  const closers = archiveClosers.get(id)
  if (closers) {
    for (const stop of closers) stop()
    archiveClosers.delete(id)
  }
  const w = watchers.get(id)
  if (!w) return
  void w.close()
  watchers.delete(id)
}

export function unwatchAll(): void {
  for (const id of [...watchers.keys()]) unwatch(id)
}
