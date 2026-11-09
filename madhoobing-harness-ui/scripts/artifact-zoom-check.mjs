// The Artifacts view zooms its artifact: the bar, the keys, a Cmd or Ctrl wheel and a pinch.
// A page in the view runs in a sandboxed frame on its own origin, so its gestures reach the app
// only through the script the harness-file protocol puts into it. This drives the real app, as
// the OS hands over keys, wheels and pinches, and checks that the artifact zooms and the app
// does not.
//
//   node scripts/artifact-zoom-check.mjs [app]     app: the folder or main file to launch
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const APP = path.resolve(process.argv[2] ?? ROOT)
const SHOTS = path.join(ROOT, '.factory', 'artifacts')
await fs.mkdir(SHOTS, { recursive: true })

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

// A tall page of cards, a long code file and a pdf next to the fixture's own artifacts.
const fx = await makeFixture(ROOT)
const art = path.join(fx.dir, '.factory', 'artifacts')
const cards = Array.from({ length: 60 }, (_, i) => `<div class="card"><h2>Card ${i + 1}</h2><p>Text in card ${i + 1}.</p></div>`).join('')
await fs.writeFile(path.join(art, 'design.html'), `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;font:15px system-ui;background:#f4f1ea} header{background:#2b4c7e;color:#fff;padding:24px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;padding:16px}
  .card{background:#fff;border:2px solid #2b4c7e;border-radius:8px;padding:10px} h2{margin:0 0 4px;font-size:16px}
</style></head><body><header><h1>Design sample</h1></header><div class="grid">${cards}</div></body></html>`)
await fs.writeFile(path.join(art, 'sample.ts'), Array.from({ length: 300 }, (_, i) => `export const line${i + 1} = ${i + 1} // line ${i + 1} of the sample`).join('\n'))
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'az-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(fx.dir).digest('hex').slice(0, 10),
  name: fx.name, path: fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const app = await electron.launch({ args: [APP], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
let closed = false
const shutdown = async () => {
  if (closed) return
  closed = true
  await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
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
await page.click('.tab:has-text("Artifacts")')
const rows = '.arts-split .tnode:not(.agroup)'
await page.waitForSelector(rows)

const MOD = process.platform === 'darwin' ? 'meta' : 'control'
const pct = () => page.locator('.ed-head .br-zoom-pct').innerText()
const appZoom = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
const open = async (file, ready) => {
  await page.locator(rows, { hasText: file }).first().click()
  await page.waitForSelector(ready, { timeout: 8000 })
  await page.waitForTimeout(500)
}
/** A key the way the OS hands it to the window: through its input, before the page and the menu. */
const key = (keyCode) => app.evaluate(({ BrowserWindow }, { keyCode, MOD }) => {
  const wc = BrowserWindow.getAllWindows()[0].webContents
  wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers: [MOD] })
  wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers: [MOD] })
}, { keyCode, MOD })
const wheel = (p, deltaY, modifiers) => app.evaluate(({ BrowserWindow }, { p, deltaY, modifiers }) => {
  BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({ type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY, modifiers })
}, { p, deltaY, modifiers })
/** A real trackpad pinch through Chromium's own gesture path. */
const pinch = (p, scaleFactor) => app.evaluate(async ({ BrowserWindow }, { p, scaleFactor }) => {
  const d = BrowserWindow.getAllWindows()[0].webContents.debugger
  if (!d.isAttached()) d.attach('1.3')
  await d.sendCommand('Input.synthesizePinchGesture', { x: p.x, y: p.y, scaleFactor, relativeSpeed: 400, gestureSourceType: 'mouse' })
  d.detach()
}, { p, scaleFactor })
const picture = async (name) => {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'))
  await fs.writeFile(path.join(SHOTS, `${name}.png`), Buffer.from(png, 'base64'))
}
const waitPct = async (want) => {
  for (let i = 0; i < 30 && (await pct()) !== want; i++) await page.waitForTimeout(50)
  return (await pct()) === want
}

/* ── a page in its sandboxed frame ────────────────────────────────────── */
await open('design.html', '.editor iframe.frame')
const frame = page.frames().find((f) => f.url().startsWith('harness-file://'))
check('the page is in a sandboxed frame on the harness-file origin', !!frame && (await page.getAttribute('.editor iframe', 'sandbox')) === 'allow-scripts', frame?.url() ?? 'no frame')
const fz = () => frame.evaluate(() => document.documentElement.style.zoom || '1')
const fb = await page.locator('.editor iframe').boundingBox()
const fp = { x: Math.round(fb.x + fb.width * 0.6), y: Math.round(fb.y + fb.height * 0.5) }
check('the zoom bar shows 100%', (await pct()) === '100%', await pct())

await page.click('.ed-head [title="Zoom in"]')
check('zoom in zooms the page in its frame', (await waitPct('110%')) && (await fz()) === '1.1', `${await pct()} frame ${await fz()}`)
await page.click('.ed-head .br-zoom-pct')
await waitPct('100%')

await key('=')
check('Cmd + zooms the page, not the app', (await waitPct('110%')) && (await appZoom()) === 1, `${await pct()} app ${await appZoom()}`)
await page.click('.editor iframe')
await key('=')
check('Cmd + with the focus inside the frame zooms the page too', (await waitPct('125%')) && (await fz()) === '1.25' && (await appZoom()) === 1, `${await pct()} frame ${await fz()}`)
await key('-')
check('Cmd - zooms it out', (await waitPct('110%')) && (await fz()) === '1.1', await pct())
await key('0')
check('Cmd 0 resets it', (await waitPct('100%')) && (await fz()) === '1', await pct())

await page.waitForTimeout(350)
await wheel(fp, 120, [MOD])
check('Cmd + wheel up over the frame zooms the page one step', (await waitPct('110%')) && (await fz()) === '1.1', `${await pct()} frame ${await fz()}`)
await page.waitForTimeout(350)
await wheel(fp, -120, ['control'])
check('Ctrl + wheel down zooms it back out', (await waitPct('100%')) && (await fz()) === '1', await pct())
await page.waitForTimeout(350)
await frame.evaluate(() => scrollTo(0, 300))
await pinch(fp, 1.6)
await page.waitForTimeout(400)
const pinched = await pct()
check('a pinch over the frame zooms the page by steps', parseInt(pinched) > 100 && (await fz()) === String(parseInt(pinched) / 100), `${pinched} frame ${await fz()}`)
check('and the app did not zoom', (await appZoom()) === 1, String(await appZoom()))
await picture('F077-electron-design-zoomed')

/* ── code ─────────────────────────────────────────────────────────────── */
await open('sample.ts', '.editor .code')
check('another artifact opens at 100%', (await pct()) === '100%', await pct())
const cb = await page.locator('.editor .code').boundingBox()
await pinch({ x: Math.round(cb.x + cb.width / 2), y: Math.round(cb.y + cb.height / 2) }, 1.6)
await page.waitForTimeout(400)
check('a pinch over the code zooms it', parseInt(await pct()) > 100, await pct())
await key('=')
await page.waitForTimeout(200)
check('Cmd + zooms the code one more step, and not the app', parseInt(await pct()) > parseInt(pinched) - 100 && (await appZoom()) === 1, `${await pct()} app ${await appZoom()}`)
await picture('F077-electron-code-zoomed')

/* ── the keys go back to the app away from an artifact ────────────────── */
// A key the main process takes never reaches the page. Away from the Artifacts view it must.
await page.evaluate(() => {
  window.__keys = 0
  window.addEventListener('keydown', (e) => { if (e.key === '=' && (e.metaKey || e.ctrlKey)) window.__keys++ }, true)
})
await key('=')
await page.waitForTimeout(200)
check('on an artifact the main process takes Cmd + before the page and the menu', (await page.evaluate(() => window.__keys)) === 0)
await page.click('.tab:has-text("Board")')
await page.waitForTimeout(400)
await key('=')
await page.waitForTimeout(200)
check('on the Board, Cmd + goes on to the page and the app menu', (await page.evaluate(() => window.__keys)) === 1)

await shutdown()
console.log(`\n${checks.filter(Boolean).length}/${checks.length} artifact zoom checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
