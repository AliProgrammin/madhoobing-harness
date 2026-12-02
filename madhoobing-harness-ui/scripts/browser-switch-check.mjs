// The switch in the top bar says where a page opens: in the app's browser, or in the default
// browser of the machine. This drives the real app and checks both sides. The default browser
// is replaced by a recorder, so no tab opens on the machine that runs the check.
//
//   node scripts/browser-switch-check.mjs
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import http from 'node:http'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'
import { openProject } from './_open.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' - ' + d : ''}`) }

let hits = 0
const server = http.createServer((_q, res) => { hits++; res.end('<title>page</title>page') })
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const URL_ = `http://127.0.0.1:${server.address().port}/`

const fx = await makeFixture(ROOT)
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'bs-'))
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
  await removeFixture(fx).catch(() => {})
  await fs.rm(ud, { recursive: true, force: true }).catch(() => {})
}
process.on('unhandledRejection', async (e) => { console.error(e); await shutdown(); process.exit(1) })

await app.evaluate(({ shell }) => {
  globalThis.__outside = []
  shell.openExternal = async (url) => { globalThis.__outside.push(url) }
})
const outside = () => app.evaluate(() => globalThis.__outside.slice())
const panel = () => app.evaluate(({ BrowserWindow }) => {
  const v = BrowserWindow.getAllWindows()[0].contentView.children[0]
  return v ? v.webContents.getURL() : ''
})
const pref = async () => JSON.parse(await fs.readFile(path.join(ud, 'preferences.json'), 'utf8').catch(() => '{}')).browserOutside
const open = (url) => page.evaluate((u) => window.harness.browser.open(u), url)
const until = async (fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return true; await page.waitForTimeout(100) } return false }

const page = await app.firstWindow()
await openProject(page)
// The app always shows a project now. Its page view is in the window only while the Browser
// tab shows, so show that tab: the panel is then where a page from the app lands.
await page.click('.tab:has-text("Browser")')
await page.waitForTimeout(800)
// The top bar has more than one switch since F116 (notifications): take this one by its name.
const sw = page.locator('header.topbar [role="switch"][aria-label="Open pages in the default browser"]')

check('the top bar has the switch, and it starts on the Harness browser',
  (await sw.count()) === 1 && (await sw.getAttribute('aria-checked')) === 'false' && /Harness browser\. Click/.test(await sw.getAttribute('title')))

// The app's browser first: the page loads in the panel and nothing leaves the app.
let r = await open(URL_)
check('with the switch off, a page goes to the panel of the app',
  r.ok && r.data === true && (await until(async () => (await panel()) === URL_)) && (await outside()).length === 0, await panel())

await sw.click()
check('a click turns the switch on, and the tooltip says so',
  (await until(async () => (await sw.getAttribute('aria-checked')) === 'true')) && /default browser\. Click/.test(await sw.getAttribute('title')))
check('the choice is in preferences.json', (await pref()) === true)

const before = hits
r = await open(URL_ + 'two')
check('with the switch on, an open from the app goes to the default browser',
  r.ok && r.data === false && (await outside()).join() === URL_ + 'two', (await outside()).join())
check('and the panel of the app does not load it', (await panel()) === URL_ && hits === before)

// A page an agent hands over, as `open <url>` in a Harness terminal does.
await fs.mkdir(path.join(fx.dir, '.factory/state'), { recursive: true })
await fs.writeFile(path.join(fx.dir, '.factory/state/browser.url'), URL_ + 'three\n')
check('a page an agent hands over goes to the default browser',
  await until(async () => (await outside()).includes(URL_ + 'three')), (await outside()).join())
check('and the app says so', await until(async () => /default browser/.test((await page.locator('.toast').first().textContent().catch(() => '')) ?? '')))

// A link in the app window.
await page.evaluate((u) => { window.open(u) }, URL_ + 'four')
check('a link in the app window goes to the default browser', await until(async () => (await outside()).includes(URL_ + 'four')))

// The address bar of the Browser tab always loads in the app.
r = await page.evaluate((u) => window.harness.preview.navigate(u), URL_ + 'bar')
check('the address bar still loads in the app', (await until(async () => (await panel()) === URL_ + 'bar')) && !(await outside()).includes(URL_ + 'bar'))

await sw.click()
await until(async () => (await sw.getAttribute('aria-checked')) === 'false')
const count = (await outside()).length
r = await open(URL_ + 'five')
check('the switch off again sends a page to the panel',
  r.ok && r.data === true && (await until(async () => (await panel()) === URL_ + 'five')) && (await outside()).length === count && (await pref()) === false)

await shutdown()
const failed = checks.filter((c) => !c).length
console.log(`\n${checks.length - failed} of ${checks.length} passed`)
process.exit(failed ? 1 : 0)
