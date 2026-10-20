// Watching .factory.
//
// The CLI and the agent both write .factory while the app is open. Watching it is how the
// board stays true without the user reaching for refresh.
import path from 'node:path'
import { promises as fsp } from 'node:fs'
import chokidar, { type FSWatcher } from 'chokidar'
import { host } from './host.js'
import { limitSeen } from './backup.js'

const watchers = new Map<string, FSWatcher>()
const timers = new Map<string, NodeJS.Timeout>()

export function watch(id: string, root: string): void {
  if (watchers.has(id)) return
  // The handoff file is how an agent shows the user a page: it writes the url, and a
  // viewer that happens to be watching opens it. With no viewer the file is just a file,
  // which is why the harness can ship this and still work alone.
  const handoff = path.join(root, '.factory', 'state', 'browser.url')
  // Polling is required in the desktop runtime. Watch its board inputs and the exact
  // handoff path, including when that file does not exist yet. Artifact and scratch
  // trees can be large and are not inputs to the board.
  const factory = path.join(root, '.factory')
  const inputs = new Set(['tickets', 'milestones', 'memory.md', 'credentials.md', 'config', 'progress.md', 'version', 'cli.mjs', 'state'])
  const w = chokidar.watch(factory, {
    ignoreInitial: true,
    depth: 4,
    ignored: (file) => {
      const relative = path.relative(factory, file)
      if (!relative || relative.startsWith('..')) return false
      const [first, second] = relative.split(path.sep)
      return !inputs.has(first) || (first === 'state' && !!second && second !== 'browser.url' && second !== 'limited')
    },
    usePolling: true,
    interval: 500,
    binaryInterval: 1000,
  })
  // A session at its usage limit: put a backup agent on the work it freed.
  const limited = path.join(factory, 'state', 'limited')
  const onFile = (p: string): void => {
    if (path.dirname(path.resolve(p)) === limited) limitSeen(id, root, p)
    else void takeHandoff(p, handoff, id)
  }
  w.on('add', onFile)
  w.on('change', onFile)
  const ping = (): void => {
    clearTimeout(timers.get(id))
    // A ticket move touches several paths at once; one event per burst is enough.
    timers.set(id, setTimeout(() => { timers.delete(id); host().send('project:changed', id) }, 120))
  }
  // A handoff opens the browser; it does not change the board.
  w.on('all', (_event, changed) => {
    if (String(changed).includes(`${path.sep}state${path.sep}`)) return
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
  host().send('project:openUrl', { projectId, url })
  host().openUrl(url)
}

export function unwatch(id: string): void {
  clearTimeout(timers.get(id))
  timers.delete(id)
  const w = watchers.get(id)
  if (!w) return
  void w.close()
  watchers.delete(id)
}

export function unwatchAll(): void {
  for (const id of [...watchers.keys()]) unwatch(id)
}
