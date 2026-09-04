// Watching .factory.
//
// The CLI and the agent both write .factory while the app is open. Watching it is how the
// board stays true without the user reaching for refresh.
import path from 'node:path'
import { promises as fsp } from 'node:fs'
import chokidar, { type FSWatcher } from 'chokidar'
import { host } from './host.js'

const watchers = new Map<string, FSWatcher>()

export function watch(id: string, root: string): void {
  if (watchers.has(id)) return
  // The handoff file is how an agent shows the user a page: it writes the url, and a
  // viewer that happens to be watching opens it. With no viewer the file is just a file,
  // which is why the harness can ship this and still work alone.
  const handoff = path.join(root, '.factory', 'state', 'browser.url')
  // Watch all of it and decide per event. Excluding state/ through chokidar's `ignored`
  // meant every file in that directory was skipped at scan time, so the directory was
  // never watched and a handoff written into it later arrived as nothing at all.
  // Polling rather than native events: fsevents delivers nothing from inside the desktop app's
  // main process here, so the board silently stopped updating. A .factory tree is a few
  // dozen small files, and half a second of staleness costs nothing next to being wrong.
  const w = chokidar.watch(path.join(root, '.factory'), {
    ignoreInitial: true,
    depth: 4,
    usePolling: true,
    interval: 500,
    binaryInterval: 1000,
  })
  w.on('add', (p) => void takeHandoff(p, handoff, id))
  w.on('change', (p) => void takeHandoff(p, handoff, id))
  let timer: NodeJS.Timeout | null = null
  const ping = (): void => {
    if (timer) clearTimeout(timer)
    // A ticket move touches several paths at once; one event per burst is enough.
    timer = setTimeout(() => host().send('project:changed', id), 120)
  }
  // Runtime scratch changes constantly and means nothing to the board, so it never
  // triggers a reload - but it is still watched, which is how the handoff arrives.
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
  const w = watchers.get(id)
  if (!w) return
  void w.close()
  watchers.delete(id)
}

export function unwatchAll(): void {
  for (const id of [...watchers.keys()]) unwatch(id)
}
