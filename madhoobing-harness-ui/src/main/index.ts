// Main process: the window, the IPC surface, the embedded browser, and the watcher that
// keeps the UI honest about what is on disk.
import { app, BrowserWindow, WebContentsView, dialog, ipcMain, shell, nativeTheme } from 'electron'
import path from 'node:path'
import { promises as fsp } from 'node:fs'
import { fileURLToPath } from 'node:url'
import chokidar, { type FSWatcher } from 'chokidar'
import * as registry from './registry.js'
import * as factoryApi from './factory.js'
import * as herdr from './herdr.js'
import * as files from './files.js'
import * as terminal from './terminal.js'
import * as lavish from './lavish.js'
import type { Attention, Behind, Status } from '../shared/types.js'

const dir = path.dirname(fileURLToPath(import.meta.url))
const DEV = !!process.env.ELECTRON_RENDERER_URL

// Under test the app renders offscreen: no window on anyone's screen, no dock icon, no
// focus stolen from whoever is using the machine. Electron still paints, so Playwright
// screenshots and clicks work exactly as they would on a visible window.
const E2E = !!process.env.HARNESS_E2E
if (process.env.HARNESS_USER_DATA) app.setPath('userData', process.env.HARNESS_USER_DATA)
// app.dock only exists once Electron is up, so hiding it happens at ready as well.
function hideFromDock(): void {
  if (E2E && process.platform === 'darwin') app.dock?.hide()
}
hideFromDock()

// A test run must never outlive its window. macOS keeps an app alive with no windows,
// which is right for a real session and wrong here: a crashed run would leave the
// process behind, and enough of those pile up as dock icons.
if (E2E) {
  const bail = (): void => app.quit()
  process.on('SIGTERM', bail)
  process.on('SIGINT', bail)
  process.on('disconnect', bail)
}

/** The embedded harness: alongside the app in development, in the resources folder once
 *  packaged. */
function harnessCli(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'harness', 'bin', 'factory.mjs')
    : path.join(dir, '../../resources/harness/bin/factory.mjs')
}

let win: BrowserWindow | null = null

/** Anything the main process pushes has to survive the window being gone: watchers, the
 *  preview and the terminal all keep running for a moment after a close. */
function toRenderer(channel: string, payload?: unknown): void {
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
  win.webContents.send(channel, payload)
}
let preview: WebContentsView | null = null
const watchers = new Map<string, FSWatcher>()

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    paintWhenInitiallyHidden: true,
    title: 'Harness',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0E1013' : '#F6F7F9',
    icon: path.join(dir, '../../resources/icon.png'),
    webPreferences: { preload: path.join(dir, '../preload/index.mjs'), sandbox: false },
  })

  win.on('ready-to-show', () => {
    if (!E2E) win?.show()
  })
  // A url clicked anywhere in this window belongs in the app's own browser. Letting it
  // navigate the window would replace the app; handing it to the OS opens a different
  // browser and asks that alarming "this link could be dangerous" question first.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openInPreview(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://') && url.includes('/renderer/')) return
    event.preventDefault()
    openInPreview(url)
  })

  if (DEV) void win.loadURL(process.env.ELECTRON_RENDERER_URL!)
  else void win.loadFile(path.join(dir, '../renderer/index.html'))
}

/* ── the embedded browser ──────────────────────────────────────────────────
   A real Chromium view on its own partition, laid over the renderer at the rect
   the Browser panel reports. Its console is readable, which is the point: the
   agent gets told what actually broke instead of being asked to guess. */
const consoleLog: { level: string; text: string; source: string; line: number }[] = []
/** Where the browser is meant to be. A load takes a moment, so asking the view what it is
 *  showing right after a navigation still answers about:blank - and the panel that just
 *  mounted would believe it. */
let previewUrl = ''

function ensurePreview(): WebContentsView {
  if (preview) return preview
  preview = new WebContentsView({
    webPreferences: { partition: 'persist:harness-preview', sandbox: true, devTools: true },
  })
  preview.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    // Chromium's levels are 0 verbose, 1 info, 2 warning, 3 error. Getting this order
    // wrong labels every error as info, which is worse than showing nothing.
    const LEVELS = ['log', 'info', 'warn', 'error']
    // Electron warns the embedding app about the preview's own CSP. That is about this
    // container, not about the page being reviewed, so it stays out of the user's console.
    if (message.startsWith('%cElectron Security Warning')) return
    consoleLog.push({
      level: LEVELS[level] ?? 'log',
      text: message,
      source: sourceId?.split('/').pop() || '',
      line,
    })
    if (consoleLog.length > 400) consoleLog.shift()
    toRenderer('preview:console', consoleLog.length)
  })
  // about:blank is what a fresh view reports before its real load lands. Reporting it
  // would overwrite the address bar with the wrong answer a moment before the right one.
  preview.webContents.on('did-navigate', (_e, url) => {
    if (!url || url === 'about:blank') return
    previewUrl = url
    toRenderer('preview:url', url)
  })
  preview.setBackgroundColor('#ffffff')
  win?.contentView.addChildView(preview)
  return preview
}

/** Show a url in the app's browser panel and put the panel in front of it. */
function openInPreview(url: string): void {
  consoleLog.length = 0
  previewUrl = url
  void ensurePreview().webContents.loadURL(url)
  toRenderer('preview:open', url)
  toRenderer('preview:url', url)
}

function hidePreview(): void {
  if (preview) preview.setBounds({ x: 0, y: 0, width: 0, height: 0 })
}

/* ── watching ──────────────────────────────────────────────────────────────
   The CLI and the agent both write .factory while the app is open. Watching it is
   how the board stays true without the user reaching for refresh. */
function watch(id: string, root: string): void {
  if (watchers.has(id)) return
  // The handoff file is how an agent shows the user a page: it writes the url, and a
  // viewer that happens to be watching opens it. With no viewer the file is just a file,
  // which is why the harness can ship this and still work alone.
  const handoff = path.join(root, '.factory', 'state', 'browser.url')
  // Watch all of it and decide per event. Excluding state/ through chokidar's `ignored`
  // meant every file in that directory was skipped at scan time, so the directory was
  // never watched and a handoff written into it later arrived as nothing at all.
  // Polling rather than native events: fsevents delivers nothing from inside Electron's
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
    timer = setTimeout(() => toRenderer('project:changed', id), 120)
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
  toRenderer('project:openUrl', { projectId, url })
  openInPreview(url)
}

/* ── what needs you ────────────────────────────────────────────────────────
   Three sources, all real: herdr says a pane is blocked, a ticket sits in review
   waiting on a look, or the board is empty and wants a decision. */
async function attention(): Promise<Attention[]> {
  const out: Attention[] = []
  for (const p of await registry.list()) {
    const state = await projectState(p.id).catch(() => null)
    if (!state) continue
    if (state.agent === 'blocked') {
      const pane = state.panes.find((x) => x.state === 'blocked')
      out.push({
        id: `${p.id}:blocked`,
        projectId: p.id,
        kind: 'blocked',
        title: pane?.message || 'An agent is waiting on an answer',
        meta: `${p.name} · ${pane?.title ?? 'pane'} blocked`,
        ticket: state.next?.item ?? null,
      })
    }
    for (const t of state.tickets.filter((t) => t.status === 'in-review')) {
      out.push({
        id: `${p.id}:${t.id}`,
        projectId: p.id,
        kind: 'review',
        title: t.title,
        meta: `${p.name} · ${t.id} in review`,
        ticket: t.id,
      })
    }
  }
  return out
}

async function projectState(id: string) {
  const p = await registry.get(id)
  if (!p) throw new Error('Unknown project')
  watch(p.id, p.path)
  const state = await factoryApi.readProject(p.id, p.path)
  try {
    const panes = await herdr.panesFor(p.path, p.name)
    return { ...state, panes, agent: herdr.rollup(panes) }
  } catch {
    return state
  }
}

function handle(channel: string, fn: (...args: any[]) => any): void {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...args) }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })
}

function register(): void {
  handle('projects:list', () => registry.list())
  handle('projects:add', async () => {
    const res = await dialog.showOpenDialog(win!, {
      properties: ['openDirectory'],
      title: 'Add a harness project',
    })
    if (res.canceled || !res.filePaths[0]) return null
    return registry.add(res.filePaths[0])
  })
  handle('projects:scan', async () => {
    const res = await dialog.showOpenDialog(win!, {
      properties: ['openDirectory'],
      title: 'Add every harness project in a folder',
    })
    if (res.canceled || !res.filePaths[0]) return []
    return registry.scan(res.filePaths[0])
  })
  handle('projects:remove', (id: string) => registry.remove(id))
  handle('projects:uninstallPlan', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.uninstallPlan(harnessCli(), p.path)
  })
  handle('projects:uninstall', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    // The CLI does the deleting, as it does every other write to .factory.
    const removed = await factoryApi.uninstall(harnessCli(), p.path)
    await registry.remove(id)
    const watcher = watchers.get(id)
    if (watcher) {
      void watcher.close()
      watchers.delete(id)
    }
    terminal.detach(id)
    return removed
  })
  // Which projects are on an older harness than the app's, and what each one lacks.
  // Answered for the whole list at once, because the dashboard asks about every lane at
  // the same moment. Carries whether the user already said "not now" to this version.
  handle('projects:behind', async () => {
    const cli = harnessCli()
    const [projects, notNow] = await Promise.all([registry.list(), registry.notNow()])
    const stale = await Promise.all(projects.map((p) => factoryApi.behind(cli, p.path)))
    const out: Record<string, Behind> = {}
    projects.forEach((p, i) => {
      const b = stale[i]
      if (b) out[p.id] = { ...b, notNow: notNow[p.id] === b.latest }
    })
    return out
  })
  handle('projects:update', async (id: string, dryRun = false) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.update(harnessCli(), p.path, dryRun)
  })
  handle('projects:dirty', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.dirtyFiles(p.path)
  })
  handle('projects:notNow', (id: string, version: number) => registry.setNotNow(id, version))
  handle('projects:pickFolder', async (title: string) => {
    const res = await dialog.showOpenDialog(win!, {
      properties: ['openDirectory', 'createDirectory'],
      title: title || 'Choose a folder',
    })
    return res.canceled ? null : res.filePaths[0]
  })
  handle('projects:skills', () => factoryApi.harnessSkills(harnessCli()))
  // Which optional skills a NEW project starts with is this app's preference, not the
  // harness's - the harness has no idea this window exists, and must not grow a global
  // config to serve it. Per project, the CLI stays the only writer.
  handle('skills:defaults', () => registry.skillDefaults())
  handle('skills:setDefaults', (names: string[]) => registry.setSkillDefaults(names))
  handle('skills:of', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.projectSkills(harnessCli(), p.path)
  })
  handle('skills:drift', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.skillDrift(harnessCli(), p.path)
  })
  handle('skills:set', async (id: string, name: string, on: boolean) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.setSkill(harnessCli(), p.path, name, on)
  })
  handle('projects:init', async (dir: string, kind: string, withSkills: string[] = []) => {
    const skipped = await factoryApi.initProject(harnessCli(), dir, kind, withSkills)
    const project = await registry.add(dir)
    let workspace = ''
    try {
      workspace = await herdr.ensureWorkspace(dir, project.name)
    } catch {
      /* herdr may be off; the project is still adopted */
    }
    return { project, skipped, workspace }
  })
  handle('projects:create', async (parent: string, name: string, kind: string, withSkills: string[] = []) => {
    const made = await factoryApi.createProject(harnessCli(), parent, name, kind, withSkills)
    const project = await registry.add(made)
    // Ready to work in, not merely created: a repository, and its checks runnable.
    const steps = await factoryApi.prepareProject(made)
    let workspace = ''
    try {
      workspace = await herdr.ensureWorkspace(made, project.name)
    } catch {
      /* herdr may be off; the project is still ready */
    }
    return { project, steps, workspace }
  })
  handle('project:state', (id: string) => projectState(id))
  handle('project:attention', () => attention())
  handle('project:reveal', async (id: string) => {
    const p = await registry.get(id)
    if (p) shell.openPath(p.path)
  })

  handle('ticket:move', async (id: string, ticket: string, to: Status) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.moveTicket(p.path, ticket, to)
  })
  handle('ticket:new', async (id: string, title: string, type: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.newTicket(p.path, title, type)
  })
  handle('ticket:evidence', async (id: string, ticket: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return factoryApi.ticketEvidence(p.path, ticket)
  })

  handle('files:tree', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return files.tree(p.path)
  })
  handle('files:read', async (id: string, rel: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return files.read(p.path, rel)
  })
  handle('files:write', async (id: string, rel: string, text: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return files.write(p.path, rel, text)
  })
  handle('files:artifacts', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return files.artifacts(p.path)
  })
  handle('files:open', async (id: string, rel: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return shell.openPath(files.inside(p.path, rel))
  })

  handle('lavish:sessions', async () => {
    const projects = await registry.list()
    return lavish.sessions(projects.map((p) => ({ id: p.id, path: p.path })))
  })
  handle('lavish:end', (file: string) => lavish.end(file))

  handle('herdr:status', () => ({
    running: terminal.installed(),
    installed: terminal.installed(),
    socket: herdr.socketPath(),
  }))
  handle('terminal:open', async (id: string, cols: number, rows: number) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return terminal.open(win, p.id, p.path, p.name, cols, rows)
  })
  handle('terminal:write', (id: string, data: string) => {
    terminal.write(id, data)
    return true
  })
  handle('terminal:resize', (id: string, cols: number, rows: number) => {
    terminal.resize(id, cols, rows)
    return true
  })
  handle('terminal:scrollSettings', () => terminal.scrollSettings())
  handle('terminal:configureScrolling', () => terminal.configureScrolling())
  handle('herdr:pane', (paneId: string) => herdr.readPane(paneId))
  handle('herdr:panes', async () => {
    const projects = await registry.list()
    return herdr.panesByProject(projects.map((p) => ({ id: p.id, path: p.path, name: p.name })))
  })
  handle('herdr:send', (paneId: string, text: string) => herdr.sendKeys(paneId, text))
  handle('herdr:workspace', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return herdr.ensureWorkspace(p.path, p.name)
  })
  handle('herdr:newPane', async (id: string) => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return herdr.newPane(p.path, p.name)
  })
  handle('herdr:startAgent', (paneId: string, kind: string) => herdr.startAgent(paneId, kind))

  handle('preview:show', (bounds: { x: number; y: number; width: number; height: number }, url: string) => {
    const view = ensurePreview()
    view.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    })
    if (url && view.webContents.getURL() !== url) void view.webContents.loadURL(url)
    return true
  })
  handle('preview:hide', () => {
    hidePreview()
    return true
  })
  handle('preview:navigate', (url: string) => {
    openInPreview(url)
    return true
  })
  handle('preview:reload', () => {
    consoleLog.length = 0
    ensurePreview().webContents.reload()
    return true
  })
  handle('preview:back', () => {
    const wc = ensurePreview().webContents
    if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    return true
  })
  handle('preview:console', () => consoleLog.slice(-200))
  handle('preview:current', () => previewUrl)
  handle('preview:clear', () => {
    consoleLog.length = 0
    return true
  })
  handle('preview:devtools', () => {
    ensurePreview().webContents.openDevTools({ mode: 'detach' })
    return true
  })
  handle('theme:set', (mode: 'light' | 'dark' | 'system') => {
    nativeTheme.themeSource = mode
    return nativeTheme.shouldUseDarkColors
  })
}

app.whenReady().then(() => {
  hideFromDock()
  register()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  for (const w of watchers.values()) void w.close()
  watchers.clear()
  // Detaching leaves every herdr session running, which is the point of herdr owning them.
  terminal.detachAll()
  if (E2E || process.platform !== 'darwin') app.quit()
})
