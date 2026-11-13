// The Browser tab is a native view laid over a slot in the renderer. Two zooms meet here:
// the app's own (Cmd + on the app), which changes what one CSS pixel is in the window, and
// the page's own (the toolbar, Cmd + on the page, Cmd + wheel, a pinch). This drives the
// real app and checks both, with pictures of the window as a person sees it: the renderer
// with the page view drawn on top where it really sits.
//
//   node scripts/browser-zoom-check.mjs           the checks
//   node scripts/browser-zoom-check.mjs --before  only the picture at app zoom 110%
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const SHOTS = path.join(ROOT, '.factory', 'artifacts')
const BEFORE = process.argv.includes('--before')
await fs.mkdir(SHOTS, { recursive: true })

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

// Two pages with a colored edge, so a view that does not fill its slot shows as a white band.
const pageHtml = (name) => `<!doctype html><html><head><title>${name}</title><style>
  html,body{margin:0;height:100%}
  body{box-sizing:border-box;border:6px solid #d33;background:#e8f0ff;font:16px system-ui;padding:20px}
</style></head><body><h1 id="name">${name}</h1><p>The red edge is the page edge.</p>
<script>console.log('loaded ${name}')</script></body></html>`
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' })
  res.end(pageHtml(req.url === '/b' ? 'Page B' : 'Page A'))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const PORT = server.address().port

const fx = await makeFixture(ROOT)
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'bz-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(fx.dir).digest('hex').slice(0, 10),
  name: fx.name, path: fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
let closed = false
const shutdown = async () => {
  if (closed) return
  closed = true
  await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
  try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
  server.close()
  // The app names the fixture's herdr session `h-<name>-<hash>`; stop that one by its name.
  const sessions = path.join(os.homedir(), '.config/herdr/sessions')
  for (const s of (await fs.readdir(sessions).catch(() => [])).filter((s) => s.startsWith(`h-${fx.name}-`))) {
    try { execFileSync('herdr', ['--session', s, 'server', 'stop'], { stdio: 'ignore' }) } catch {}
    await fs.rm(path.join(sessions, s), { recursive: true, force: true })
  }
  await removeFixture(fx).catch(() => {})
  await fs.rm(ud, { recursive: true, force: true }).catch(() => {})
}
process.on('unhandledRejection', async (e) => { console.error(e); await shutdown(); process.exit(1) })

const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(800)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.pj')
await page.click('.tab:has-text("Browser")')
await page.waitForTimeout(800)
await page.fill('.br-bar .url input', `http://127.0.0.1:${PORT}/`)
await page.press('.br-bar .url input', 'Enter')

const view = () => app.evaluate(({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows()[0]
  const v = w.contentView.children[0]
  return v ? { ...v.getBounds(), url: v.webContents.getURL(), zoom: v.webContents.getZoomFactor() } : null
})
for (let i = 0; i < 50 && !(await view())?.url.startsWith('http'); i++) await page.waitForTimeout(100)
await page.waitForTimeout(500)

/** Where the slot is in window pixels, measured apart from the code under test: the window's
 *  content width over the renderer's CSS width is what one CSS pixel is in the window. */
const expected = async () => {
  const css = await page.evaluate(() => {
    const r = document.querySelector('.br-view').getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height, inner: window.innerWidth }
  })
  const content = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize()[0])
  const k = content / css.inner
  return { x: css.x * k, y: css.y * k, width: css.width * k, height: css.height * k, k }
}
const fits = async () => {
  const [v, e] = [await view(), await expected()]
  const d = Math.max(Math.abs(v.x - e.x), Math.abs(v.y - e.y), Math.abs(v.x + v.width - (e.x + e.width)), Math.abs(v.y + v.height - (e.y + e.height)))
  return { ok: d <= 1, d, v, e }
}
const setAppZoom = (f) => app.evaluate(({ BrowserWindow }, f) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(f), f)
const appZoom = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())

/** The window as a person sees it: the renderer, and the page view drawn on top at its bounds. */
const picture = async (name) => {
  const parts = await app.evaluate(async ({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    const v = w.contentView.children[0]
    const base = await w.webContents.capturePage()
    const b = v.getBounds()
    const top = b.width && b.height ? await v.webContents.capturePage() : null
    return { base: base.toDataURL(), top: top?.toDataURL() ?? null, b, content: w.getContentSize() }
  })
  const png = await page.evaluate(async ({ base, top, b, content }) => {
    const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src })
    const bi = await load(base)
    const c = document.createElement('canvas')
    c.width = bi.width; c.height = bi.height
    const g = c.getContext('2d')
    g.drawImage(bi, 0, 0)
    if (top) {
      const s = bi.width / content[0]
      g.drawImage(await load(top), b.x * s, b.y * s, b.width * s, b.height * s)
    }
    return c.toDataURL('image/png').split(',')[1]
  }, parts)
  await fs.writeFile(path.join(SHOTS, `${name}.png`), Buffer.from(png, 'base64'))
}

if (BEFORE) {
  await setAppZoom(1.1)
  await page.waitForTimeout(800)
  const f = await fits()
  await picture('B051-before')
  console.log(`app zoom 110%: view ${JSON.stringify(f.v)}, slot in window pixels ${JSON.stringify(f.e)}, off by ${f.d.toFixed(1)} px`)
  console.log(`view covers ${(100 * f.v.width / f.e.width).toFixed(1)}% of the slot width, ${(100 * f.v.height / f.e.height).toFixed(1)}% of its height`)
  await shutdown()
  process.exit(0)
}

/* ── B051: the view fills its panel at every app zoom ─────────────────── */
for (const z of [0.8, 1, 1.1, 1.25]) {
  await setAppZoom(z)
  // "At once": the view must follow within half a second of the zoom change.
  let f
  const t0 = Date.now()
  do { f = await fits() } while (!f.ok && Date.now() - t0 < 500)
  const pct = Math.round(z * 100)
  check(`at app zoom ${pct}% the view follows the change at once and fills its panel`, f.ok, `off by ${f.d.toFixed(2)} px after ${Date.now() - t0} ms`)
  await page.waitForTimeout(300)
  await picture(`B051-after-${pct}`)
}

// Still at 125%: the console and the notes panel above change the slot, and the view follows.
await page.click('.br-console button:has-text("Hide")')
await page.waitForTimeout(400)
check('hiding the console keeps the view fitted at 125%', (await fits()).ok, `off by ${(await fits()).d.toFixed(2)} px`)
await picture('B051-after-125-console-hidden')
await page.click('.dock-foot button:has-text("Show console")')
await page.waitForTimeout(400)
check('showing the console keeps the view fitted at 125%', (await fits()).ok, `off by ${(await fits()).d.toFixed(2)} px`)
await page.click('[title="What you need to try this project"]')
await page.waitForTimeout(400)
check('opening the notes bar above keeps the view fitted at 125%', (await fits()).ok, `off by ${(await fits()).d.toFixed(2)} px`)
await page.click('[title="What you need to try this project"]')
await page.waitForTimeout(400)
check('closing it keeps the view fitted at 125%', (await fits()).ok, `off by ${(await fits()).d.toFixed(2)} px`)
await setAppZoom(1)
await page.waitForTimeout(400)

/* ── F051: the page's own zoom ────────────────────────────────────────── */
const pct = () => page.locator('.br-zoom-pct').innerText()
const waitZoom = async (f) => {
  for (let i = 0; i < 30; i++) {
    const v = await view()
    if (Math.abs(v.zoom - f) < 0.001 && (await pct()) === `${Math.round(f * 100)}%`) return true
    await page.waitForTimeout(50)
  }
  return false
}
check('the toolbar shows zoom out, the percent and zoom in', (await page.locator('.br-bar [title="Zoom out"]').count()) === 1 && (await page.locator('.br-bar [title="Zoom in"]').count()) === 1 && (await pct()) === '100%', await pct())

await page.click('.br-bar [title="Zoom in"]')
check('zoom in takes the page to 110%', await waitZoom(1.1), `${(await view()).zoom} ${await pct()}`)
await page.click('.br-bar [title="Zoom in"]')
check('and again to 125%', await waitZoom(1.25), await pct())
await page.waitForTimeout(300)
await picture('F051-buttons-125')
await page.click('.br-zoom-pct')
check('clicking the percent resets to 100%', await waitZoom(1), await pct())
await page.click('.br-bar [title="Zoom out"]')
check('zoom out takes the page to 90%', await waitZoom(0.9), await pct())
await page.click('.br-zoom-pct')
await waitZoom(1)
check('the app zoom did not move with the page', Math.abs((await appZoom()) - 1) < 0.001)

// Keys reach a view the way the OS hands them over: through the view's own input. The
// menu's shortcuts sit behind that, so a key the view does not stop reaches the app menu.
const MOD = process.platform === 'darwin' ? 'meta' : 'control'
const key = (target, keyCode) => app.evaluate(({ BrowserWindow }, { target, keyCode, MOD }) => {
  const w = BrowserWindow.getAllWindows()[0]
  const wc = target === 'page' ? w.contentView.children[0].webContents : w.webContents
  wc.focus()
  wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers: [MOD] })
  wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers: [MOD] })
}, { target, keyCode, MOD })

await key('page', '=')
check('Cmd + with the page focused zooms the page', await waitZoom(1.1), await pct())
check('and leaves the app at 100%', Math.abs((await appZoom()) - 1) < 0.001, String(await appZoom()))
await key('page', '-')
await key('page', '-')
check('Cmd - with the page focused zooms the page out', await waitZoom(0.9), await pct())
await key('page', '0')
check('Cmd 0 with the page focused resets the page', await waitZoom(1), await pct())

// With the app focused the key goes past the view to the app menu. A synthetic key cannot
// reach a macOS menu shortcut (the OS matches those before any view), so this runs the menu
// item the shortcut runs: View > Zoom In and Actual Size, with the app window focused.
const menu = (role) => app.evaluate(({ BrowserWindow, Menu }, role) => {
  const w = BrowserWindow.getAllWindows()[0]
  w.webContents.focus()
  const find = (items) => {
    for (const i of items) {
      if (i.role?.toLowerCase() === role) return i
      const sub = i.submenu && find(i.submenu.items)
      if (sub) return sub
    }
  }
  const item = find(Menu.getApplicationMenu().items)
  item.click(undefined, w, w.webContents)
  return item.accelerator ?? ''
}, role)
await key('app', '=')
await page.waitForTimeout(200)
check('Cmd + with the app focused does not reach the page', Math.abs((await view()).zoom - 1) < 0.001 && (await pct()) === '100%', `page ${(await view()).zoom}`)
await menu('zoomin')
await page.waitForTimeout(400)
const az = await appZoom()
check('the app menu Zoom In zooms the app, not the page', az > 1.05 && Math.abs((await view()).zoom - 1) < 0.001 && (await pct()) === '100%', `app ${az.toFixed(3)}, page ${(await view()).zoom}`)
check('and the view stays fitted to its panel', (await fits()).ok, `off by ${(await fits()).d.toFixed(2)} px`)
await picture('F051-app-zoomed-by-menu')
await menu('resetzoom')
await page.waitForTimeout(400)
check('the app menu Actual Size resets the app', Math.abs((await appZoom()) - 1) < 0.001, String(await appZoom()))

// The wheel and the pinch, delivered to the page as the OS delivers them. A positive
// deltaY here is a wheel turned up, which the page reads as deltaY < 0: zoom in.
const wheel = (deltaY, modifiers) => app.evaluate(({ BrowserWindow }, { deltaY, modifiers }) => {
  const v = BrowserWindow.getAllWindows()[0].contentView.children[0]
  const b = v.getBounds()
  v.webContents.sendInputEvent({ type: 'mouseWheel', x: Math.round(b.width / 2), y: Math.round(b.height / 2), deltaX: 0, deltaY, modifiers })
}, { deltaY, modifiers })
await wheel(120, [MOD])
check('Cmd + wheel up over the page zooms it in one step', await waitZoom(1.1), await pct())
await page.waitForTimeout(350)
await wheel(-120, [MOD])
check('Cmd + wheel down zooms it back out one step', await waitZoom(1), await pct())
await page.waitForTimeout(350)
// A Ctrl wheel is a wheel with the Control key down. A wheel with ctrlKey and no key is a pinch.
const control = (type) => app.evaluate(({ BrowserWindow }, type) => {
  BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.sendInputEvent({ type, keyCode: 'Control' })
}, type)
await control('keyDown')
await wheel(120, ['control'])
check('Ctrl + wheel over the page zooms it too', await waitZoom(1.1), await pct())
await page.waitForTimeout(350)
await wheel(-120, ['control'])
await waitZoom(1)
await control('keyUp')
await page.waitForTimeout(350)
await wheel(120, [])
await page.waitForTimeout(300)
check('a plain wheel does not zoom', Math.abs((await view()).zoom - 1) < 0.001, await pct())

// A real trackpad pinch, through Chromium's own gesture path: it reaches the page as small
// wheel events with ctrlKey set, the same as on a MacBook.
const pinch = (scaleFactor) => app.evaluate(async ({ BrowserWindow }, scaleFactor) => {
  const v = BrowserWindow.getAllWindows()[0].contentView.children[0]
  const b = v.getBounds()
  const d = v.webContents.debugger
  if (!d.isAttached()) d.attach('1.3')
  await d.sendCommand('Input.synthesizePinchGesture', { x: b.width / 2, y: b.height / 2, scaleFactor, relativeSpeed: 400, gestureSourceType: 'mouse' })
  d.detach()
}, scaleFactor)
/** How far the page is magnified: the scale of its visual viewport. */
const magnified = () => app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.executeJavaScript('visualViewport.scale'))
await page.waitForTimeout(350)
await pinch(1.6)
await page.waitForTimeout(400)
const pinched = await magnified()
check('a pinch out over the page magnifies it', pinched > 1.2, `${pinched}`)
check('and the zoom level stays', Math.abs((await view()).zoom - 1) < 0.001 && (await pct()) === '100%', `${(await view()).zoom} ${await pct()}`)
check('the app did not zoom with the pinch', Math.abs((await appZoom()) - 1) < 0.001)
await picture('F051-pinched')
await page.waitForTimeout(350)
await pinch(0.5)
await page.waitForTimeout(400)
check('a pinch in brings it back', (await magnified()) < pinched, `${await magnified()}`)
await page.click('.br-zoom-pct')
await waitZoom(1)

// The level holds while the user moves around: another page, another origin, a reload.
await page.click('.br-bar [title="Zoom in"]')
await page.click('.br-bar [title="Zoom in"]')
await waitZoom(1.25)
await page.fill('.br-bar .url input', `http://127.0.0.1:${PORT}/b`)
await page.press('.br-bar .url input', 'Enter')
for (let i = 0; i < 30 && !(await view()).url.endsWith('/b'); i++) await page.waitForTimeout(100)
await page.waitForTimeout(400)
check('the zoom stays on another page', await waitZoom(1.25), `${(await view()).zoom} ${await pct()}`)
check('the address bar follows the page', (await page.locator('.br-bar .url input').inputValue()) === `http://127.0.0.1:${PORT}/b`)
await page.fill('.br-bar .url input', `localhost:${PORT}/`)
await page.press('.br-bar .url input', 'Enter')
for (let i = 0; i < 30 && !(await view()).url.includes('localhost'); i++) await page.waitForTimeout(100)
await page.waitForTimeout(400)
check('the zoom stays on another site', await waitZoom(1.25), `${(await view()).zoom} ${await pct()}`)
await page.click('.br-bar [title="Reload"]')
await page.waitForTimeout(1000)
check('the zoom stays after a reload', await waitZoom(1.25), `${(await view()).zoom} ${await pct()}`)
const cons = await page.locator('.cons-body').innerText()
check('the console still reads the page', cons.includes('loaded Page A'), cons.split('\n')[0])
check('the view still fills its panel', (await fits()).ok)
await picture('F051-kept-after-reload')

await shutdown()
console.log(`\n${checks.filter(Boolean).length}/${checks.length} browser zoom checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
