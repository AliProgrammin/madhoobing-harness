// Watching the .harness folder of each project, so that the screens show what the agents write
// without a reload. The system tells about each change, so an idle project costs nothing.
import fs, { promises as fsp, type FSWatcher } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { host } from './host.js'
import { LEAN_DIR } from './lean.js'

const watchers = new Map<string, FSWatcher>()
const timers = new Map<string, NodeJS.Timeout>()

/** An agent shows the user a page: it writes the address in this file, and the app opens it. */
const HANDOFF = path.join('state', 'browser.url')

/** A change that a screen shows: the slices, the check command, the user's logins, an open review. */
const shows = (rel: string): boolean => /^(slices|local|config\.json|setup\.mjs|state[/\\]reviews)([/\\]|$)/.test(rel)

export function watch(id: string, root: string): void {
  if (watchers.has(id)) return
  const own = path.join(root, LEAN_DIR)
  let w: FSWatcher
  try {
    w = fs.watch(own, { recursive: true, persistent: false })
  } catch {
    return // no .harness folder yet
  }
  w.on('change', (_event, name) => {
    const rel = String(name ?? '')
    if (rel === HANDOFF) void takeHandoff(path.join(own, HANDOFF), id)
    // With no name the system does not say which file changed.
    else if (!rel || shows(rel)) ping(id)
  })
  // The folder went away: the next read of the project starts a new watch.
  w.on('error', () => unwatch(id))
  watchers.set(id, w)
}

/** One write can touch more than one path. One event for each burst is enough. */
function ping(id: string): void {
  clearTimeout(timers.get(id))
  timers.set(id, setTimeout(() => {
    timers.delete(id)
    host().send('project:changed', id)
  }, 120))
}

/** Read the address that an agent left, open it, and clear it, so that the agent can hand over the
 *  same address again. */
async function takeHandoff(file: string, projectId: string): Promise<void> {
  let url = ''
  try {
    url = (await fsp.readFile(file, 'utf8')).trim()
    if (url) await fsp.rm(file)
  } catch {
    return
  }
  if (!/^https?:\/\/|^file:\/\//.test(url)) return
  await listening(url)
  const outside = !(await host().openUrl(url, projectId))
  host().send('project:openUrl', { projectId, url, outside })
}

/** A tool can hand over its address a moment before its server listens, and a page loaded then
 *  shows an error. So an address on this machine waits, up to 10 seconds, until its port answers. */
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
  watchers.get(id)?.close()
  watchers.delete(id)
}

export function unwatchAll(): void {
  for (const id of [...watchers.keys()]) unwatch(id)
}
