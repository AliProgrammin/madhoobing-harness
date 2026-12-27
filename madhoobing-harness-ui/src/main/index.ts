// Main process: the window, the IPC surface, and the embedded browser. Everything that
// does not need Electron lives in ../core and is told about this host once.
import { app, BrowserWindow, Menu, Notification, WebContentsView, clipboard, dialog, ipcMain, net, protocol, session, shell, nativeTheme } from 'electron'
import type { WebContents } from 'electron'
import { contextMenu, type MenuContext } from '../core/menu'
import { appendFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setHost } from '../core/host.js'
import { forget, handlers, type Handler } from '../core/handlers.js'
import { busyNow, deletePlan, deleteProject } from '../core/delete.js'
import { leanRemove, leanRemovePlan } from '../core/lean-remove.js'
import * as registry from '../core/registry.js'
import * as files from '../core/files.js'
import * as terminal from '../core/terminal.js'
import { unwatchAll } from '../core/watch.js'
import * as notify from '../core/notify.js'
import type { Project, WaitNote, WaitTarget } from '../shared/types.js'
import { stepZoom, toWindowRect, wheelStep, withFrameZoom, zoomKey, type ZoomMove } from '../shared/zoom.js'
import { INTERROGATOR_COOKIES } from '../shared/interrogator.js'
import * as interrogator from '../core/interrogator.js'
import * as chats from '../core/acp.js'
import * as chatTerminal from '../core/chat-terminal.js'
import * as t3 from '../core/t3.js'
import { CAPTAIN } from '../shared/captain.js'
import { T3_PAGE_CSS, WORKING, type PagePlace } from '../shared/t3.js'
import { MAX_PREVIEW_VIEWS, PreviewManager, failScript, failText, parseShowArgs } from '../shared/preview.js'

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

// `harness-file://<project id>/<path in the project>`: what a frame in the renderer loads,
// so a pdf or an html page shows inside the app. The renderer's CSP lets a frame load this
// scheme and nothing else. Registered before ready, as Chromium requires.
protocol.registerSchemesAsPrivileged([
  { scheme: 'harness-file', privileges: { standard: true, secure: true, stream: true } },
])

/** The copy of the harness that the app puts in a project. */
const harness = app.isPackaged ? path.join(process.resourcesPath, 'lean') : path.join(dir, '../../resources/lean')

/** The built copy of the Office editor, when this app has one (scripts/office.mjs). */
const office = process.env.HARNESS_OFFICE ?? (app.isPackaged ? path.join(process.resourcesPath, 'office') : path.join(dir, '../../resources/office'))

let win: BrowserWindow | null = null

/** Anything the main process pushes has to survive the window being gone: watchers, the
 *  preview and the terminal all keep running for a moment after a close. */
function toRenderer(channel: string, payload?: unknown): void {
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
  win.webContents.send(channel, payload)
}
const previews = new PreviewManager<WebContentsView>(MAX_PREVIEW_VIEWS)
/** The view currently attached to `win.contentView`. Hidden projects' views stay alive in
 *  `previews` while detached so switching projects preserves live pages without reloading. */
let attachedView: WebContentsView | null = null
/** Where the Browser panel last put the view. A view made later starts there. */
let previewBounds = { x: 0, y: 0, width: 0, height: 0 }
/** True while the Artifacts view shows an artifact that it zooms itself. */
let artifactKeys = false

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
    backgroundColor: '#111317',
    icon: path.join(dir, '../../resources/icon.png'),
    // webviewTag: the chat column shows T3 Code in a <webview> (F175). will-attach-webview below
    // lets only the pages of the T3 Code server of the app load there, with our own preload.
    webPreferences: { preload: path.join(dir, '../preload/index.cjs'), sandbox: false, webviewTag: true },
  })
  win.webContents.on('will-attach-webview', (event, prefs, params) => {
    prefs.preload = path.join(dir, '../preload/t3-guest.cjs')
    prefs.nodeIntegration = false
    prefs.contextIsolation = true
    prefs.sandbox = true
    if (!t3.allowed(params.src) || params.partition !== T3_PARTITION) event.preventDefault()
  })

  win.on('ready-to-show', () => {
    if (!E2E) win?.show()
  })
  // A url clicked anywhere in this window belongs in the app's own browser. Letting it
  // navigate the window would replace the app; handing it to the OS opens a different
  // browser and asks that alarming "this link could be dangerous" question first.
  win.webContents.setWindowOpenHandler(({ url }) => {
    void openUrl(url, viewingProject ?? undefined)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://') && url.includes('/renderer/')) return
    event.preventDefault()
    void openUrl(url, viewingProject ?? undefined)
  })

  // While the Artifacts view shows an artifact it zooms, Cmd +, Cmd - and Cmd 0 (Ctrl
  // elsewhere) zoom that artifact. Stopping the key here keeps it from the app menu, so the
  // app keeps its zoom; this also catches a key in a framed page, which has its own origin.
  win.webContents.on('before-input-event', (event, input) => {
    if (!artifactKeys || input.type !== 'keyDown' || input.alt) return
    if (!(process.platform === 'darwin' ? input.meta : input.control)) return
    const move = zoomKey(input.key)
    if (!move) return
    event.preventDefault()
    toRenderer('artifact:zoom', move)
  })
  // A reload starts the page with no Artifacts view, so the keys go back to the app.
  win.webContents.on('did-start-navigation', (e) => {
    if (e.isMainFrame && !e.isSameDocument) artifactKeys = false
  })

  // The viewer's text is selectable, so it gets the same right-click menu as any page:
  // Copy and Select All, plus Paste and Cut inside a field.
  attachContextMenu(win.webContents, {})

  win.on('closed', () => {
    // On macOS the app stays alive after its window closes. Dispose live views while keeping
    // remembered URLs so a fresh window later reloads each project cleanly (B077).
    for (const [id, view] of previews.allViews()) {
      previews.deleteView(id)
      if (isAlive(view)) {
        const current = view.webContents.getURL()
        if (current && current !== 'about:blank') previews.setUrl(id, current)
        view.webContents.close()
      }
    }
    attachedView = null
    win = null
    viewingProject = null
  })

  if (DEV) void win.loadURL(process.env.ELECTRON_RENDERER_URL!)
  else void win.loadFile(path.join(dir, '../renderer/index.html'))
}

/* ── notifications ─────────────────────────────────────────────────────────
   One notification for each new wait on the user. core/notify.ts decides which; this shows
   it, and a click opens the app on the view that asked. No dock badge. */
/** The project that the page shows now, as the page reports it. Null on the dashboard. */
let viewingProject: string | null = null
/** A click that came with no window: the new window asks for it when its page is up. */
let pendingWait: WaitTarget | null = null
/** Electron drops the click of a notification that nothing holds. Keep the newest ones. */
const shownNotes: Notification[] = []

function showNote(note: WaitNote): void {
  if (!Notification.isSupported()) return
  // macOS has a line for each of the 3 parts. Elsewhere the chat and the question share the body.
  const own = process.platform === 'darwin'
  const n = new Notification({
    title: note.project,
    ...(own && note.work ? { subtitle: note.work } : {}),
    body: own || !note.work ? note.question : `${note.work}\n${note.question}`,
    silent: false,
  })
  n.on('click', () => openWait(targetOf(note)))
  shownNotes.push(n)
  if (shownNotes.length > 50) shownNotes.shift()
  n.show()
}

/** What a click on a notification opens: the view that asked, or the chat that asks. */
function targetOf(note: WaitNote): WaitTarget {
  return { id: note.id, projectId: note.projectId, kind: note.kind, ...(note.chat ? { chat: note.chat } : {}) }
}

/** A test run shows no notification on the screen of the person at the machine. With
 *  HARNESS_NOTIFY_LOG it writes each one to that file, one JSON line each, so a check can
 *  read what a person would get. */
function logNote(note: WaitNote): void {
  try {
    appendFileSync(process.env.HARNESS_NOTIFY_LOG!, JSON.stringify(note) + '\n')
  } catch {
    /* a check that cannot log sees no notification */
  }
}

/** Bring the app to the front, on the project and the view that asked. */
function openWait(target: WaitTarget): void {
  if (!win || win.isDestroyed()) {
    pendingWait = target
    createWindow()
    return
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  app.focus({ steal: true })
  toRenderer('notify:open', target)
}

/** A chat of this project works now, or waits for an answer. */
const chatWorks = async (id: string): Promise<boolean> =>
  t3.snapshot().threads.some((t) => t.projectId === id && WORKING.includes(t.status))
  || (await chats.list()).some((c) => c.projectId === id && (c.status === 'working' || !!c.ask))

/** Right-click on a web contents opens the menu core/menu.ts decides. Electron only knows
 *  roles and clicks, so each entry is turned into one of those here. */
function attachContextMenu(wc: WebContents, ctx: MenuContext): void {
  wc.on('context-menu', (_e, params) => {
    const entries = contextMenu(params, ctx).map((entry) =>
      'type' in entry
        ? { type: 'separator' as const }
        : 'role' in entry
          ? { label: entry.label, role: entry.role, enabled: entry.enabled, accelerator: entry.accelerator }
          : { label: entry.label, enabled: entry.enabled, click: entry.click },
    )
    // A test shows no menu: it would open on the screen of the user and block the end of the app.
    if (win && !E2E) Menu.buildFromTemplate(entries).popup({ window: win })
  })
}

/* ── the embedded browser ──────────────────────────────────────────────────
   One real Chromium view per project on its own partition, laid over the renderer
   at the rect the Browser panel reports. Up to MAX_PREVIEW_VIEWS live views stay
   alive across project switches (LRU eviction of hidden views preserves URLs). */
/** The page's own zoom, apart from the app's. Chromium keeps a zoom per site, so the view is
 *  set to this again on each navigation: the level stays as the user moves between sites. */
let previewZoom = 1
/** How far a pinch or a slow wheel has gone toward the next step, and when it last moved. */
let wheelPending = 0
let wheelAt = 0

function isAlive(view: WebContentsView): boolean {
  const page = view.webContents as WebContents | undefined
  return !!page && !page.isDestroyed()
}

function detachView(view: WebContentsView): void {
  if (win && !win.isDestroyed() && win.contentView.children.includes(view)) {
    win.contentView.removeChildView(view)
  }
  if (attachedView === view) attachedView = null
}

function attachView(view: WebContentsView, bounds: { x: number; y: number; width: number; height: number }): void {
  if (!win || win.isDestroyed()) return
  if (attachedView && attachedView !== view) detachView(attachedView)
  for (const child of [...win.contentView.children]) {
    if (child !== view) win.contentView.removeChildView(child)
  }
  if (!win.contentView.children.includes(view)) win.contentView.addChildView(view)
  attachedView = view
  view.setBounds(bounds)
}

function disposeView(id: string, view: WebContentsView): void {
  if (isAlive(view)) {
    const current = view.webContents.getURL()
    if (current && current !== 'about:blank') previews.setUrl(id, current)
  }
  detachView(view)
  if (isAlive(view)) view.webContents.close()
}

function zoomPreview(move: ZoomMove, projectId?: string): number {
  previewZoom = stepZoom(previewZoom, move)
  const target = previews.getView(projectId) ?? attachedView
  if (target && isAlive(target)) target.webContents.setZoomFactor(previewZoom)
  toRenderer('preview:zoom', previewZoom)
  return previewZoom
}

function ensurePreview(projectId?: string, opts?: { attach?: boolean }): WebContentsView {
  // On macOS the app lives on after its window closes, and a new window opens later.
  // A page can also close itself (`window.close()`), as a plan page does after the answer.
  // Electron then destroys the page of the view, and `webContents` of the view is undefined:
  // that view is dead and stays in the window as a white box (B078).
  const id = previews.resolve(projectId)
  const shouldAttach = opts?.attach ?? id === previews.active
  const old = previews.getView(id)
  if (old) {
    if (isAlive(old)) {
      previews.touch(id)
      if (shouldAttach) attachView(old, previewBounds)
      return old
    }
    previews.deleteView(id)
    detachView(old)
  }
  const view = new WebContentsView({
    webPreferences: {
      partition: 'persist:harness-preview',
      sandbox: true,
      devTools: true,
      // Cmd or Ctrl with the wheel reaches the page as wheel events. This stops them there
      // and hands them to the zoom below; the page itself never sees this script.
      preload: path.join(dir, '../preload/preview.cjs'),
    },
  })
  const evicted = previews.setView(id, view)
  for (const item of evicted) disposeView(item.id, item.view)
  // The page closed itself: take the dead view out at once and say so. The next load makes
  // a new view.
  view.webContents.once('destroyed', () => {
    if (previews.getView(id) !== view) return
    previews.deleteView(id)
    detachView(view)
    previews.setClosed(id)
    toRenderer('preview:closed', { projectId: id })
  })
  // A pinch magnifies the spot under the fingers. Electron turns that off unless asked.
  void view.webContents.setVisualZoomLevelLimits(1, 5)
  // The answer to Interrogator's "Choose how plans look" is here before the first page loads.
  const year = Date.now() / 1000 + 365 * 24 * 3600
  for (const host of ['localhost', '127.0.0.1'])
    for (const [name, value] of INTERROGATOR_COOKIES)
      void view.webContents.session.cookies.set({ url: `http://${host}`, name, value, path: '/', sameSite: 'lax', expirationDate: year })
  view.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    // Chromium's levels are 0 verbose, 1 info, 2 warning, 3 error. Getting this order
    // wrong labels every error as info, which is worse than showing nothing.
    const LEVELS = ['log', 'info', 'warn', 'error']
    // Electron warns the embedding app about the preview's own CSP. That is about this
    // container, not about the page being reviewed, so it stays out of the user's console.
    if (/^(%c)?Electron Security Warning/.test(message)) return
    const count = previews.pushLog(id, {
      level: LEVELS[level] ?? 'log',
      text: message,
      source: sourceId?.split('/').pop() || '',
      line,
    })
    toRenderer('preview:console', { projectId: id, count })
  })
  // about:blank is what a fresh view reports before its real load lands. Reporting it
  // would overwrite the address bar with the wrong answer a moment before the right one.
  view.webContents.on('did-navigate', (_e, url) => {
    if (!url || url === 'about:blank') return
    previews.setUrl(id, url)
    toRenderer('preview:url', { projectId: id, url })
    view.webContents.setZoomFactor(previewZoom)
  })
  // Cmd +, Cmd - and Cmd 0 (Ctrl elsewhere) zoom the page while it has focus. Stopping the key
  // here also keeps it from the app menu, so the app keeps its zoom; with the app focused the
  // menu's own zoom applies as before.
  view.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.alt) return
    if (!(process.platform === 'darwin' ? input.meta : input.control)) return
    const move = zoomKey(input.key)
    if (!move) return
    event.preventDefault()
    zoomPreview(move, id)
  })
  // A page that does not load, or a page process that dies, leaves a blank view. The page then says
  // in plain words what to do, and the console of the panel keeps the reason. A dead page process
  // gets one reload.
  const said = (text: string): void => {
    const count = previews.pushLog(id, { level: 'error', text, source: '', line: 0 })
    toRenderer('preview:console', { projectId: id, count })
  }
  let failed: { url: string; script: string } | null = null
  view.webContents.on('did-fail-load', (_e, code, description, url, isMainFrame) => {
    // -3 is a load that a newer navigation replaced.
    if (!isMainFrame || code === -3) return
    said(`The page did not load: ${description} (${code}) ${url}`)
    failed = { url, script: failScript(failText(code, url)) }
    previews.setUrl(id, url)
    toRenderer('preview:url', { projectId: id, url })
  })
  view.webContents.on('dom-ready', () => {
    const now = failed
    failed = null
    if (now && view.webContents.getURL() === now.url) void view.webContents.executeJavaScript(now.script).catch(() => undefined)
  })
  let revived = 0
  view.webContents.on('render-process-gone', (_e, details) => {
    said(`The page process stopped: ${details.reason}`)
    const remembered = previews.getUrl(id)
    if (Date.now() - revived > 10_000 && remembered) {
      revived = Date.now()
      void view.webContents.loadURL(remembered)
    }
  })
  view.setBackgroundColor('#ffffff')
  // The browser tab's menu: history and reload first, then the edit items, and the two link
  // items on a link. Cmd+C and friends already reach this view through the Edit menu.
  const wc = view.webContents
  attachContextMenu(wc, {
    get canGoBack() {
      return wc.navigationHistory.canGoBack()
    },
    get canGoForward() {
      return wc.navigationHistory.canGoForward()
    },
    onBack: () => wc.navigationHistory.goBack(),
    onForward: () => wc.navigationHistory.goForward(),
    onReload: () => wc.reload(),
    onCopyLink: (url) => clipboard.writeText(url),
    onOpenLink: (url) => openInPreview(url, id),
  })
  if (shouldAttach) attachView(view, previewBounds)
  return view
}

/** Show a url in the app's browser panel for `projectId` (or the active project). */
function openInPreview(url: string, projectId?: string): void {
  const id = previews.resolve(projectId)
  previews.clearLogs(id)
  previews.setUrl(id, url)
  const attach = id === previews.active || !attachedView
  const view = ensurePreview(id, { attach })
  void view.webContents.loadURL(url)
  toRenderer('preview:open', { projectId: id, url })
  toRenderer('preview:url', { projectId: id, url })
}

/** Open a url where the user chose, or at `place` for this one time. A web page or a local file can
 *  go to the default browser of the machine; every other address stays in the app. Home and the captain
 *  have no Browser tab, so a web page goes outside there too: in the panel nobody would see it. True:
 *  the page went to the panel. */
async function openUrl(url: string, projectId?: string, place?: PagePlace): Promise<boolean> {
  const web = /^https?:\/\//i.test(url)
  const tab = !!projectId && projectId !== CAPTAIN
  const outside = place ? place === 'outside' : await registry.browserOutside()
  if (/^mailto:/i.test(url) || (web && !tab) || (outside && (web || /^file:\/\//i.test(url)))) {
    await shell.openExternal(url)
    return false
  }
  openInPreview(url, projectId)
  return true
}

function hidePreview(projectId?: string): void {
  if (projectId && projectId !== previews.active) return
  previewBounds = { x: 0, y: 0, width: 0, height: 0 }
  if (attachedView && isAlive(attachedView)) attachedView.setBounds(previewBounds)
}

function handle(channel: string, fn: Handler): void {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...args) }
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) }
    }
  })
}

/** The channels only Electron can answer: the OS folder dialog, the Finder, the browser
 *  view. Everything else is in the core table. */
function electronHandlers(): Record<string, Handler> {
  const known = async (id: string): Promise<Project> => {
    const p = await registry.get(id)
    if (!p) throw new Error('Unknown project')
    return p
  }
  return {
    'projects:uninstallPlan': async (id: string) => {
      const p = await known(id)
      return { ...(await leanRemovePlan(p.path)), blocked: await busyNow(p, await chatWorks(id)) }
    },
    // The harness goes to the Trash, and the project leaves the list.
    'projects:uninstall': async (id: string) => {
      const p = await known(id)
      const blocked = await busyNow(p, await chatWorks(id))
      if (blocked) throw new Error(blocked)
      const removed = await leanRemove(p.path, p.name, (dir) => shell.trashItem(dir))
      await forget(id)
      return removed
    },
    'projects:add': async () => {
      const res = await dialog.showOpenDialog(win!, {
        properties: ['openDirectory'],
        title: 'Add a harness project',
      })
      if (res.canceled || !res.filePaths[0]) return null
      return registry.add(res.filePaths[0])
    },
    'projects:scan': async () => {
      const res = await dialog.showOpenDialog(win!, {
        properties: ['openDirectory'],
        title: 'Add every harness project in a folder',
      })
      if (res.canceled || !res.filePaths[0]) return []
      return registry.scan(res.filePaths[0])
    },
    'projects:pickFolder': async (title: string) => {
      const res = await dialog.showOpenDialog(win!, {
        properties: ['openDirectory', 'createDirectory'],
        title: title || 'Choose a folder',
      })
      return res.canceled ? null : res.filePaths[0]
    },
    'projects:deletePlan': async (id: string) => {
      const all = await registry.list()
      const p = all.find((x) => x.id === id)
      if (!p) throw new Error('Unknown project')
      return deletePlan(p, all, await chatWorks(id))
    },
    // The folder goes to the Trash, never away: the user can put it back.
    'projects:delete': async (id: string) => {
      const all = await registry.list()
      const p = all.find((x) => x.id === id)
      if (!p) throw new Error('Unknown project')
      await deleteProject(p, all, await chatWorks(id), (dir) => shell.trashItem(dir))
      await forget(id)
    },
    'project:reveal': async (id: string) => {
      const p = await registry.get(id)
      if (p) shell.openPath(p.path)
    },
    'files:open': async (id: string, rel: string) => {
      const p = await registry.get(id)
      if (!p) throw new Error('Unknown project')
      return shell.openPath(files.inside(p.path, rel))
    },
    // Finder opens the folder of the file with the file selected.
    'files:reveal': async (id: string, rel: string) => {
      const p = await registry.get(id)
      if (!p) throw new Error('Unknown project')
      shell.showItemInFolder(await files.realInside(p.path, rel))
      return true
    },
    'files:trash': async (id: string, rel: string) => {
      const p = await registry.get(id)
      if (!p) throw new Error('Unknown project')
      await shell.trashItem(await files.entry(p.path, String(rel)))
    },
    'files:frame': async (id: string, rel: string) => {
      const p = await registry.get(id)
      if (!p) throw new Error('Unknown project')
      await files.realInside(p.path, rel)
      return `harness-file://${id}/${rel.split(path.sep).map(encodeURIComponent).join('/')}`
    },
    'files:zoomKeys': (on: boolean) => {
      artifactKeys = on === true
      return artifactKeys
    },
    'preview:show': (bounds: { x: number; y: number; width: number; height: number }, urlOrProjectId = '', projectId?: string) => {
      const parsed = parseShowArgs(urlOrProjectId, projectId)
      const id = previews.setActive(parsed.projectId)
      // The renderer measures in CSS pixels; with the app zoomed, one of those is more or less
      // than one window pixel.
      previewBounds = toWindowRect(bounds, win?.webContents.getZoomFactor() ?? 1)
      if (previews.isClosed(id) && !parsed.url) return true
      const view = ensurePreview(id, { attach: true })
      const targetUrl = parsed.url || previews.getUrl(id)
      const loaded = view.webContents.getURL()
      if (targetUrl && (!loaded || loaded === 'about:blank' || (parsed.url && loaded !== parsed.url))) {
        previews.setUrl(id, targetUrl)
        void view.webContents.loadURL(targetUrl)
      }
      return true
    },
    'preview:hide': (projectId?: string) => {
      hidePreview(projectId)
      return true
    },
    'browser:open': (url: string, projectId?: string, place?: PagePlace) => openUrl(url, projectId, place),
    'preview:navigate': (url: string, projectId?: string) => {
      openInPreview(url, projectId)
      return true
    },
    'preview:reload': (projectId?: string) => {
      const id = previews.resolve(projectId)
      previews.clearLogs(id)
      const wc = ensurePreview(id, { attach: id === previews.active }).webContents
      // A new view, made after the page closed itself or after eviction, has no page yet.
      const remembered = previews.getUrl(id)
      if ((!wc.getURL() || wc.getURL() === 'about:blank') && remembered) {
        previews.setUrl(id, remembered)
        void wc.loadURL(remembered)
      } else wc.reload()
      return true
    },
    'preview:back': (projectId?: string) => {
      const id = previews.resolve(projectId)
      const wc = ensurePreview(id, { attach: id === previews.active }).webContents
      if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
      return true
    },
    'preview:console': (projectId?: string) => previews.getLogs(projectId).slice(-200),
    'preview:current': (projectId?: string) => (previews.isClosed(projectId) ? '' : previews.getUrl(projectId)),
    'preview:clear': (projectId?: string) => {
      previews.clearLogs(projectId)
      return true
    },
    'preview:zoom': (move?: ZoomMove, projectId?: string) => (move ? zoomPreview(move, projectId) : previewZoom),
    'preview:devtools': (projectId?: string) => {
      const id = previews.resolve(projectId)
      ensurePreview(id, { attach: id === previews.active }).webContents.openDevTools({ mode: 'detach' })
      return true
    },
    'notify:viewing': (projectId: string | null) => {
      viewingProject = typeof projectId === 'string' ? projectId : null
      return true
    },
    'notify:pending': () => {
      const target = pendingWait
      pendingWait = null
      return target
    },
    'notify:finished': () => registry.notifyFinished(),
    'notify:setFinished': (on: boolean) => registry.setNotifyFinished(on),
    // The agent chats of the new workspace (Claude and Codex). Each session lives here, not in
    // the page.
    'chat:list': () => chats.list(),
    'chat:memory': () => chats.memory(),
    'chat:create': (projectId: string, layout?: unknown, agent?: unknown) => chats.create(projectId, layout, agent),
    'chat:setDraft': (key: string, text: string) => chats.setDraft(key, text),
    'chat:setLayout': (key: string, layout: unknown) => chats.setLayout(key, layout),
    'chat:setCurrent': (projectId: string, key: string) => chats.setCurrent(projectId, key),
    'chat:viewing': (key: string | null) => chats.setViewing(key),
    'chat:send': (key: string, text: string) => chats.send(key, text),
    'chat:answer': (key: string, askId: string, reply: unknown) => chats.answer(key, askId, reply),
    'chat:cancel': (key: string) => chats.cancel(key),
    // The terminal of each chat: a shell in the folder of the chat.
    'chatterm:open': (key: string, cols: number, rows: number) => chatTerminal.open(key, chats.cwdOf(key), cols, rows),
    'chatterm:write': (key: string, data: string) => chatTerminal.write(key, data),
    'chatterm:resize': (key: string, cols: number, rows: number) => chatTerminal.resize(key, cols, rows),
    // F175: T3 Code, the chat of the new workspace. One server for the app.
    't3:start': () => t3.start(),
    't3:snapshot': () => t3.snapshot(),
    't3:create': (projectId: string, agent?: string) => t3.createThread(projectId, agent),
    't3:ensure': (projectId: string) => t3.ensureThread(projectId),
    't3:setCurrent': (projectId: string, threadId: string) => t3.setCurrent(projectId, threadId),
    't3:viewing': (threadId: string | null) => t3.setViewing(threadId),
    't3:answer': (threadId: string, requestId: string, choiceId: string) => t3.answer(threadId, requestId, choiceId),
    't3:tell': (projectId: string, text: string, threadId?: string) => t3.tell(projectId, String(text), threadId),
    't3:page': (threadId: string) => t3Page(threadId),
    't3:said': (threadId: string) => t3.said(threadId),
    't3:stop': (threadId: string) => t3.stopRun(threadId),
    't3:rename': (threadId: string, title: string) => t3.rename(threadId, title),
    't3:archive': (threadId: string, on: boolean) => t3.archive(threadId, on === true),
    't3:archived': (projectId: string) => t3.archived(projectId),
    // F169: add a folder to the chats of a project: another Harness project, by its id, or a
    // folder that the user picks in the folder dialog. The page never names a path itself.
    't3:addFolder': async (projectId: string, from: unknown) => {
      let dir: string | null = null
      if (from === 'pick') {
        const res = await dialog.showOpenDialog(win!, { properties: ['openDirectory'], title: 'Add a folder to the chats of this project', buttonLabel: 'Add folder' })
        if (res.canceled || !res.filePaths[0]) return t3.snapshot()
        dir = res.filePaths[0]
      } else {
        const other = typeof (from as { project?: unknown })?.project === 'string' ? await registry.get((from as { project: string }).project) : undefined
        if (!other) throw new Error('That project is not in Harness.')
        dir = other.path
      }
      return t3.addFolder(projectId, dir)
    },
    't3:removeFolder': (projectId: string, folderId: string) => t3.removeFolder(projectId, folderId),
  }
}

/** The partition of the T3 Code page: its sign-in cookie stays apart from the app browser. */
const T3_PARTITION = 'persist:harness-t3'

/** The address of a thread in the T3 Code page, signed in. The page partition gets its session
 *  cookie from a one-time pairing credential (`/api/auth/browser-session`), the same call that
 *  the pairing page of T3 Code makes. A session that still holds goes on. */
async function t3Page(threadId: string): Promise<string> {
  const url = t3.pageUrl(String(threadId))
  const origin = new URL(url).origin
  const ses = session.fromPartition(T3_PARTITION)
  const signedIn = async (): Promise<boolean> => {
    const r = await ses.fetch(`${origin}/api/auth/session`).catch(() => null)
    return !!r?.ok && ((await r.json().catch(() => null)) as { authenticated?: boolean } | null)?.authenticated === true
  }
  if (await signedIn()) return url
  const credential = await t3.pairingCredential()
  const r = await ses.fetch(`${origin}/api/auth/browser-session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ credential }),
  })
  if (!r.ok || !(await signedIn())) throw new Error(`T3 Code did not sign the chat in (HTTP ${r.status}).`)
  return url
}

// The T3 Code page stays on its own server. A link to a web page or a mail address opens where the
// user chose, for the project on the screen, as a link of the app does. A page that an agent made can
// show in the chat, so no other kind of address goes out. Its sidebar hides: the rail of Harness lists
// the threads.
app.on('web-contents-created', (_e, contents) => {
  if (contents.getType() !== 'webview') return
  const follow = (url: string): void => {
    if (/^(https?|mailto):/i.test(url)) void openUrl(url, viewingProject ?? undefined)
  }
  contents.setWindowOpenHandler(({ url }) => {
    follow(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', (event, url) => {
    if (t3.allowed(url)) return
    event.preventDefault()
    follow(url)
  })
  contents.on('dom-ready', () => void contents.insertCSS(T3_PAGE_CSS).catch(() => undefined))
})

function register(): void {
  setHost({
    userData: app.getPath('userData'),
    harness,
    office,
    // process.execPath is Electron, not node. Without this every CLI call boots a whole
    // Electron runtime - slow, and the extra processes hang around. ELECTRON_RUN_AS_NODE
    // makes the same binary behave as plain node, which is all the CLI needs.
    node: process.execPath,
    nodeEnv: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    send: toRenderer,
    openUrl,
    // A test run shows no notification on the screen of the person at the machine.
    ...(E2E ? (process.env.HARNESS_NOTIFY_LOG ? { notify: logNote } : {}) : { notify: showNote }),
    viewing: () => (win && !win.isDestroyed() && win.isFocused() ? viewingProject : null),
    // F169: the Files and Diff panels open a folder that the user added to the chats of a project.
    folder: (id) => t3.folderProject(id),
  })
  // An agent that starts to wait in its terminal writes nothing to disk, and a hidden page
  // does not ask. So the panes are asked here too, while a window exists.
  setInterval(() => {
    if (win && !win.isDestroyed()) void notify.pollPanes().catch(() => undefined)
  }, 5000).unref()
  const core = handlers()
  const table = { ...core, ...electronHandlers() }
  for (const [channel, fn] of Object.entries(table)) handle(channel, fn)
  // The page's preload reports each Cmd or Ctrl wheel event; a pause starts a new gesture.
  ipcMain.on('preview:wheel', (e, deltaY: number) => {
    const id = previews.findProjectByView((v) => isAlive(v) && v.webContents === e.sender)
    if (!id || !Number.isFinite(deltaY)) return
    const now = Date.now()
    const r = wheelStep(now - wheelAt > 300 ? 0 : wheelPending, deltaY)
    wheelPending = r.pending
    wheelAt = now
    if (r.step) zoomPreview(r.step, id)
  })
  // A path is input, never a permission: the file must sit inside the project the url
  // names, symlinks followed, or the frame gets a refusal.
  protocol.handle('harness-file', async (req) => {
    const url = new URL(req.url)
    const p = await registry.get(url.hostname)
    if (!p) return new Response('Not found', { status: 404 })
    let full: string
    try {
      full = await files.realInside(p.path, decodeURIComponent(url.pathname.slice(1)))
    } catch {
      return new Response('That path is outside the project.', { status: 403 })
    }
    const res = await net.fetch(pathToFileURL(full).href).catch(() => new Response('Not found', { status: 404 }))
    const type = files.MIME[path.extname(full).toLowerCase()]
    // Only the Artifacts view frames this scheme, so each page gets the script that hands
    // its zoom gestures to the viewer.
    if (res.ok && /\.html?$/i.test(full))
      return new Response(withFrameZoom(await res.text()), { headers: { 'Content-Type': type ?? 'text/html' } })
    return type ? new Response(res.body, { status: res.status, headers: { 'Content-Type': type } }) : res
  })
}

app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark'
  hideFromDock()
  register()
  createWindow()
  t3.resume()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  interrogator.stopAll()
  chats.stopAll()
  chatTerminal.stopAll()
  t3.stopAll()
})

app.on('window-all-closed', () => {
  unwatchAll()
  interrogator.stopAll()
  // Detaching leaves every herdr session running, which is the point of herdr owning them.
  terminal.detachAll()
  if (E2E || process.platform !== 'darwin') app.quit()
})
