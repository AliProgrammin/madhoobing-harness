// Main process: the window, the IPC surface, and the embedded browser. Everything that
// does not need Electron lives in ../core and is told about this host once.
import { app, BrowserWindow, Menu, Notification, WebContentsView, clipboard, dialog, ipcMain, nativeImage, net, protocol, shell, nativeTheme } from 'electron'
import type { WebContents } from 'electron'
import { contextMenu, type MenuContext } from '../core/menu'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setHost } from '../core/host.js'
import { handlers, type Handler } from '../core/handlers.js'
import * as registry from '../core/registry.js'
import * as files from '../core/files.js'
import * as terminal from '../core/terminal.js'
import { unwatchAll } from '../core/watch.js'
import * as notify from '../core/notify.js'
import type { WaitNote, WaitTarget } from '../shared/types.js'
import { stepZoom, toWindowRect, wheelStep, withFrameZoom, zoomKey, type ZoomMove } from '../shared/zoom.js'
import { PLANNOTATOR_COOKIES } from '../shared/plannotator.js'
import * as plannotator from '../core/plannotator.js'
import { MAX_PREVIEW_VIEWS, PreviewManager, parseShowArgs } from '../shared/preview.js'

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
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0E1013' : '#F6F7F9',
    icon: path.join(dir, '../../resources/icon.png'),
    webPreferences: { preload: path.join(dir, '../preload/index.cjs'), sandbox: false },
  })

  win.on('ready-to-show', () => {
    if (!E2E) win?.show()
  })
  // A url clicked anywhere in this window belongs in the app's own browser. Letting it
  // navigate the window would replace the app; handing it to the OS opens a different
  // browser and asks that alarming "this link could be dangerous" question first.
  win.webContents.setWindowOpenHandler(({ url }) => {
    void openUrl(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://') && url.includes('/renderer/')) return
    event.preventDefault()
    void openUrl(url)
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
  // macOS has a line for each of the 3 parts. Elsewhere the work and the question share the body.
  const mac = process.platform === 'darwin'
  const n = new Notification({
    title: note.project,
    ...(mac ? { ...(note.work ? { subtitle: note.work } : {}), body: note.question } : { body: note.work ? `${note.work}\n${note.question}` : note.question }),
    silent: false,
  })
  n.on('click', () => openWait({ id: note.id, projectId: note.projectId, kind: note.kind, ...(note.plan ? { plan: note.plan } : {}) }))
  shownNotes.push(n)
  if (shownNotes.length > 50) shownNotes.shift()
  n.show()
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
    if (win) Menu.buildFromTemplate(entries).popup({ window: win })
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
    const count = previews.pushLog(id, {
      level: 'info',
      text: 'The page closed itself. Reload, or load an address, to open a page again.',
      source: '',
      line: 0,
    })
    toRenderer('preview:console', { projectId: id, count })
  })
  // A pinch magnifies the spot under the fingers. Electron turns that off unless asked.
  void view.webContents.setVisualZoomLevelLimits(1, 5)
  // The answer to Plannotator's "Choose how plans look" is here before the first page loads.
  const year = Date.now() / 1000 + 365 * 24 * 3600
  for (const host of ['localhost', '127.0.0.1'])
    for (const [name, value] of PLANNOTATOR_COOKIES)
      void view.webContents.session.cookies.set({ url: `http://${host}`, name, value, path: '/', sameSite: 'lax', expirationDate: year })
  view.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    // Chromium's levels are 0 verbose, 1 info, 2 warning, 3 error. Getting this order
    // wrong labels every error as info, which is worse than showing nothing.
    const LEVELS = ['log', 'info', 'warn', 'error']
    // Electron warns the embedding app about the preview's own CSP. That is about this
    // container, not about the page being reviewed, so it stays out of the user's console.
    if (message.startsWith('%cElectron Security Warning')) return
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
  // A page that does not load, or a page process that dies, leaves a blank view. Say why in
  // the console of the panel. A dead page process gets one reload.
  const said = (text: string): void => {
    const count = previews.pushLog(id, { level: 'error', text, source: '', line: 0 })
    toRenderer('preview:console', { projectId: id, count })
  }
  view.webContents.on('did-fail-load', (_e, code, description, url, isMainFrame) => {
    // -3 is a load that a newer navigation replaced.
    if (isMainFrame && code !== -3) said(`The page did not load: ${description} (${code}) ${url}`)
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

/** Open a url where the user chose. A web page or a local file can go to the default browser
 *  of the machine; every other address stays in the app. True: the page went to the panel. */
async function openUrl(url: string, projectId?: string): Promise<boolean> {
  if (/^(https?|file):\/\//i.test(url) && (await registry.browserOutside())) {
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

/** Thumbnails by real path, each with the mtime it was made from. A tile that scrolls back
 *  into view costs one stat. Bounded, because a project can hold thousands. */
const THUMBS = new Map<string, { mtime: number; url: string }>()
const THUMB_PX = 320

/** A small picture of a file for a tile: the OS's own thumbnail where it makes one, else the
 *  image itself scaled down here. The page never decodes a full-size file for a tile. A
 *  format neither can read, an svg say, is handed over as its url. */
async function thumbnail(full: string): Promise<string> {
  const st = await fs.stat(full)
  const hit = THUMBS.get(full)
  if (hit && hit.mtime === st.mtimeMs) return hit.url
  let img = await nativeImage.createThumbnailFromPath(full, { width: THUMB_PX, height: THUMB_PX }).catch(() => nativeImage.createEmpty())
  if (img.isEmpty()) img = nativeImage.createFromPath(full)
  if (!img.isEmpty() && img.getSize().width > THUMB_PX) img = img.resize({ width: THUMB_PX })
  const url = img.isEmpty() ? pathToFileURL(full).href : img.toDataURL()
  if (THUMBS.size >= 400) THUMBS.delete(THUMBS.keys().next().value!)
  THUMBS.set(full, { mtime: st.mtimeMs, url })
  return url
}

/** The channels only Electron can answer: the OS folder dialog, the Finder, the browser
 *  view and the OS theme. Everything else is in the core table. */
function electronHandlers(): Record<string, Handler> {
  return {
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
    'files:thumb': async (id: string, rel: string) => {
      const p = await registry.get(id)
      if (!p) throw new Error('Unknown project')
      return thumbnail(await files.realInside(p.path, rel))
    },
    'preview:show': (bounds: { x: number; y: number; width: number; height: number }, urlOrProjectId = '', projectId?: string) => {
      const parsed = parseShowArgs(urlOrProjectId, projectId)
      const id = previews.setActive(parsed.projectId)
      // The renderer measures in CSS pixels; with the app zoomed, one of those is more or less
      // than one window pixel.
      previewBounds = toWindowRect(bounds, win?.webContents.getZoomFactor() ?? 1)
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
    'browser:open': (url: string, projectId?: string) => openUrl(url, projectId),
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
      if ((!wc.getURL() || wc.getURL() === 'about:blank') && remembered) void wc.loadURL(remembered)
      else wc.reload()
      return true
    },
    'preview:back': (projectId?: string) => {
      const id = previews.resolve(projectId)
      const wc = ensurePreview(id, { attach: id === previews.active }).webContents
      if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
      return true
    },
    'preview:console': (projectId?: string) => previews.getLogs(projectId).slice(-200),
    'preview:current': (projectId?: string) => previews.getUrl(projectId),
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
    'theme:set': (mode: 'light' | 'dark' | 'system') => {
      nativeTheme.themeSource = mode
      return nativeTheme.shouldUseDarkColors
    },
  }
}

function register(): void {
  setHost({
    userData: app.getPath('userData'),
    harnessCli: harnessCli(),
    // process.execPath is Electron, not node. Without this every CLI call boots a whole
    // Electron runtime - slow, and the extra processes hang around. ELECTRON_RUN_AS_NODE
    // makes the same binary behave as plain node, which is all the CLI needs.
    node: process.execPath,
    nodeEnv: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    send: toRenderer,
    openUrl,
    // A test run shows no notification on the screen of the person at the machine.
    ...(E2E ? {} : { notify: showNote }),
    viewing: () => (win && !win.isDestroyed() && win.isFocused() ? viewingProject : null),
  })
  // An agent that starts to wait in its terminal writes nothing to disk, and a hidden page
  // does not ask. So the panes are asked here too, while a window exists.
  setInterval(() => {
    if (win && !win.isDestroyed()) void notify.pollPanes().catch(() => undefined)
  }, 5000).unref()
  const table = { ...handlers(), ...electronHandlers() }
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
  hideFromDock()
  register()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  plannotator.stopAll()
})

app.on('window-all-closed', () => {
  unwatchAll()
  plannotator.stopAll()
  // Detaching leaves every herdr session running, which is the point of herdr owning them.
  terminal.detachAll()
  if (E2E || process.platform !== 'darwin') app.quit()
})
