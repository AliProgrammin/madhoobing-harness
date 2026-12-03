// A page can close itself with `window.close()`. A plan page does this after the answer.
// Electron then destroys the page of the browser view. Before B078 the dead view stayed in
// the window as a white box, and each later load failed with no message until a restart.
// This drives the real app: a page closes itself, then the Browser tab must load again.
//
//   node scripts/browser-close-check.mjs
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import http from 'node:http'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' - ' + d : ''}`) }

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' })
  res.end(`<title>page ${req.url}</title><h1>page ${req.url}</h1>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const URL_ = `http://localhost:${server.address().port}/`

const fx = await makeFixture(ROOT)
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'bc-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(fx.dir).digest('hex').slice(0, 10),
  name: fx.name, path: fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const pid = app.process().pid
let closed = false
const shutdown = async () => {
  if (closed) return
  closed = true
  await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
  try { process.kill(pid, 'SIGKILL') } catch {}
  server.close()
  // The app names the fixture's herdr session `h-<name>-<hash>`; stop that one by its name.
  const { execFileSync } = await import('node:child_process')
  const sessions = path.join(os.homedir(), '.config/herdr/sessions')
  for (const s of (await fs.readdir(sessions).catch(() => [])).filter((s) => s.startsWith(`h-${fx.name}-`))) {
    try { execFileSync('herdr', ['--session', s, 'server', 'stop'], { stdio: 'ignore' }) } catch {}
    await fs.rm(path.join(sessions, s), { recursive: true, force: true })
  }
  await removeFixture(fx).catch(() => {})
  await fs.rm(ud, { recursive: true, force: true }).catch(() => {})
}
process.on('unhandledRejection', async (e) => { console.error(e); await shutdown(); process.exit(1) })
process.on('uncaughtException', async (e) => { console.error(e); await shutdown(); process.exit(1) })

const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(800)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.pj')
await page.click('.tab:has-text("Browser")')
await page.waitForTimeout(800)

/** What the window holds: the views, and the page of the first one. */
const view = () => app.evaluate(async ({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows()[0]
  const v = w.contentView.children[0]
  const wc = v?.webContents
  if (!wc || wc.isDestroyed()) return { views: w.contentView.children.length, alive: false }
  const title = await Promise.race([
    wc.executeJavaScript('document.title').catch(() => ''),
    new Promise((r) => setTimeout(() => r(''), 2000)),
  ])
  // The page can stop between two of these calls.
  try {
    return { views: w.contentView.children.length, alive: true, url: wc.getURL(), title, width: v.getBounds().width, height: v.getBounds().height }
  } catch {
    return { views: w.contentView.children.length, alive: false }
  }
})
const until = async (fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return true; await page.waitForTimeout(100) } return false }
const go = async (url) => {
  await page.fill('.br-bar .url input', url)
  await page.press('.br-bar .url input', 'Enter')
}
const lines = async () => (await page.evaluate(() => window.harness.preview.console())).data.map((l) => l.text)

await go(URL_ + 'one')
check('a page loads in the Browser tab', await until(async () => (await view()).title === 'page /one'), JSON.stringify(await view()))

// The page closes itself, as a plan page does after the answer.
await app.evaluate(({ BrowserWindow }) => {
  BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.executeJavaScript('window.close()', true).catch(() => {})
})
check('the page closes itself, and the dead view leaves the window', await until(async () => (await view()).views === 0), JSON.stringify(await view()))
check('the console of the panel says so', await until(async () => (await lines()).some((t) => t.startsWith('The page closed itself'))))

await page.click('.br-bar button[title*="eload"], .br-bar button[aria-label*="eload"]').catch(() => {})
const reloaded = await until(async () => (await view()).title === 'page /one')
check('Reload opens the same address again', reloaded, JSON.stringify(await view()))

await app.evaluate(({ BrowserWindow }) => {
  BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.executeJavaScript('window.close()', true).catch(() => {})
})
await until(async () => (await view()).views === 0)
await go(URL_ + 'two')
const v = async () => await view()
check('an address in the bar loads after the page closed itself', await until(async () => (await v()).title === 'page /two'), JSON.stringify(await v()))
check('the new view fills the panel', (await v()).width > 300 && (await v()).height > 200, JSON.stringify(await v()))

// A page an agent hands over, after the page closed itself.
await app.evaluate(({ BrowserWindow }) => {
  BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.executeJavaScript('window.close()', true).catch(() => {})
})
await until(async () => (await view()).views === 0)
await fs.mkdir(path.join(fx.dir, '.factory/state'), { recursive: true })
await fs.writeFile(path.join(fx.dir, '.factory/state/browser.url'), URL_ + 'three\n')
check('a page an agent hands over loads after the page closed itself', await until(async () => (await v()).title === 'page /three'), JSON.stringify(await v()))

await shutdown()
const failed = checks.filter((c) => !c).length
console.log(`\n${checks.length - failed} of ${checks.length} passed`)
process.exit(failed ? 1 : 0)
