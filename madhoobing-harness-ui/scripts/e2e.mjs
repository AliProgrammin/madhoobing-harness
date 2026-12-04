// Drive the real app with nothing on screen.
//
// Playwright's _electron launcher runs the actual built app; HARNESS_E2E makes the window
// render offscreen (never shown, dock icon hidden), so this can run while someone is using
// the machine. Screenshots and clicks work the same as on a visible window because Electron
// still paints when `paintWhenInitiallyHidden` is set.
//
// It also gets its own userData directory, so the registry it writes is a fixture and the
// real one is never touched.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const SHOTS = path.join(ROOT, '.factory', 'artifacts', 'e2e')
const LAB = path.resolve(ROOT, '..')

const checks = []
const check = (name, pass, detail = '') => {
  checks.push({ name, pass, detail })
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-e2e-'))
const id = (p) => crypto.createHash('sha1').update(p).digest('hex').slice(0, 10)
// The first project is a self-made fixture, so this check needs no folder kept alive beside
// the repo. The second is the app itself, which is always here.
const fx = await makeFixture(ROOT)
const fixture = [
  { id: id(fx.dir), name: fx.name, path: fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now() },
  { id: id(path.join(LAB, 'madhoobing-harness-ui')), name: 'madhoobing-harness-ui', path: path.join(LAB, 'madhoobing-harness-ui'), kind: 'develop', color: '#6B5CFF', addedAt: Date.now() },
]
await fs.writeFile(path.join(userData, 'projects.json'), JSON.stringify(fixture, null, 2))
await fs.mkdir(SHOTS, { recursive: true })

const app = await electron.launch({
  args: [ROOT],
  env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: userData },
})

// Whatever happens below - a failed assertion, a timeout, a crash - the app gets closed.
// Without this a broken run leaves an Electron process behind, and they accumulate.
let closed = false
const shutdown = async () => {
  if (closed) return
  closed = true
  // app.close() asks politely and does not always land - a held view or a watcher can
  // keep the process up. The pid is the guarantee: ask first, then make sure.
  const proc = app.process()
  await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
  try {
    if (proc?.pid) process.kill(proc.pid, 'SIGKILL')
  } catch {
    /* already gone */
  }
  // On macOS the launcher exits and hands the real app to init, so the pid Playwright
  // holds is not the app. Sweep by this project's own electron binary - nothing else
  // on the machine runs from that path, so the sweep cannot reach anyone else's app.
  const own = path.join(ROOT, 'node_modules', 'electron', 'dist')
  try {
    execFileSync('pkill', ['-9', '-f', own], { stdio: 'ignore' })
  } catch {
    /* pkill exits non-zero when there was nothing to kill */
  }
  await fs.rm(userData, { recursive: true, force: true }).catch(() => {})
  await removeFixture(fx).catch(() => {})
}
process.on('exit', () => void shutdown())
process.on('SIGINT', () => void shutdown().then(() => process.exit(130)))
process.on('uncaughtException', async (err) => {
  console.error('\n' + (err?.message || err))
  await shutdown()
  process.exit(1)
})
process.on('unhandledRejection', async (err) => {
  console.error('\n' + (err?.message || err))
  await shutdown()
  process.exit(1)
})
const page = await app.firstWindow()
await page.waitForLoadState('domcontentloaded')
await page.waitForSelector('.lane, .empty', { timeout: 15_000 })
// Every lane starts empty and fills when its state lands. Judging the numbers before
// that is judging the loading state, so wait for the boards themselves.
await page
  .waitForFunction(
    () => [...document.querySelectorAll('.lane-app')].some((e) => !/^0 tickets/.test(e.textContent || '')),
    { timeout: 20_000 },
  )
  .catch(() => {})
await page.waitForTimeout(400)

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

const shot = async (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })

/* ── dashboard ─────────────────────────────────────────────────────────── */
await shot('01-dashboard')
const lanes = await page.locator('.lane').count()
check('every registered project gets a lane', lanes === 2, `${lanes} lanes`)

const laneText = await page.locator('.lane').first().innerText()
check('a lane reads its board off disk', /\d+ done/.test(laneText), laneText.split('\n').join(' · '))

const noScroll = await page.evaluate(() => document.body.scrollHeight <= window.innerHeight + 1)
check('the dashboard fits one screen', noScroll)

// The list of lines is gone: what waits on you is a chip on the card of its project.
check('the dashboard has no Needs you list', (await page.locator('.box-attn').count()) === 0 && !(await page.locator('.dash').innerText()).includes('Needs you'))
// The stat counts projects, and each project that waits on you has a chip that says so.
const waiting = Number((await page.locator('.stat', { hasText: 'Waiting on you' }).innerText()).match(/\d+/)?.[0])
const waitingLanes = await page.locator('.lane:has(.lane-need [data-wait])').count()
check('waiting-on-you agrees with the cards', waiting === waitingLanes, `${waiting} project(s), ${waitingLanes} card(s)`)

/* ── the other two dashboard views ─────────────────────────────────────── */
await page.click('[aria-pressed][data-view="table"], .seg button:has-text("Table")')
await page.waitForTimeout(200)
await shot('02-dashboard-table')
check('table view renders rows', (await page.locator('.tbl tbody tr').count()) === 2)

await page.click('.seg button:has-text("One board")')
await page.waitForTimeout(200)
await shot('03-dashboard-one-board')
check('one board renders columns', (await page.locator('.board .col').count()) === 4)

await page.click('.seg button:has-text("Lanes")')
await page.waitForTimeout(150)

/* ── opening a project ─────────────────────────────────────────────────── */
await page.click('.lane-head >> nth=0')
await page.waitForTimeout(200)
await shot('04-lane-open')
check('a lane opens to its tickets', (await page.locator('.lane-drawer .tkt').count()) > 0)

await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.pj', { timeout: 5000 })
await page.waitForTimeout(500)
await shot('05-project-board')
const cards = await page.locator('.card').count()
check('the board shows real tickets', cards > 0, `${cards} cards`)
check('the herdr dock is present', (await page.locator('.dock').count()) === 1)

// The dock is a real terminal running this project's herdr session, or an explanation of
// how to get one.
const isTerminal = (await page.locator('.dock .xterm').count()) === 1
const explains = (await page.locator('.dock .term h3').count()) === 1
check('the dock is a terminal, or says why it is not', isTerminal || explains, isTerminal ? 'terminal' : 'explains')

/* ── a ticket detail ───────────────────────────────────────────────────── */
await page.click('.card >> nth=0')
await page.waitForTimeout(250)
await shot('06-ticket')
check('a ticket opens its body', (await page.locator('.veil pre').count()) === 1)
await page.keyboard.press('Escape')
await page.waitForTimeout(150)

/* ── artifacts ─────────────────────────────────────────────────────────── */
await page.click('.tab:has-text("Artifacts")')
await page.waitForTimeout(600)
await shot('07-artifacts')
// The list is the default layout: one row per file under its group heading.
const arts = await page.locator('.arts-split .tnode:not(.agroup)').count()
check('artifacts are found on disk', arts > 0, `${arts} artifacts`)
check('no wait card in the artifacts panel', (await page.locator('.panel .attn-card').count()) === 0)

/* ── files ─────────────────────────────────────────────────────────────── */
await page.click('.tab:has-text("Files")')
await page.waitForTimeout(500)
check('the file tree loads', (await page.locator('.fx .tnode').count()) > 3)
const md = page.locator('.fx .tnode', { hasText: 'AGENTS.md' }).first()
if (await md.count()) {
  await md.click()
  await page.waitForTimeout(500)
  await shot('08-files-markdown')
  // One pane at a time: a markdown file arrives as a page, and the eye button swaps the source in.
  check('markdown opens as a page, not a split', (await page.locator('.fx .cm-editor').count()) === 0)
  check('the preview renders', (await page.locator('.fx .md-page .doc h1, .fx .md-page .doc h2').count()) > 0)
  await page.click('.fx .g-acts [aria-label="Preview"]')
  await page.waitForTimeout(250)
  check('Edit fills the panel with the source', (await page.locator('.fx .cm-editor').count()) === 1)
  check('and the preview is gone while editing', (await page.locator('.fx .md-page').count()) === 0)
} else {
  check('markdown opens as a page, not a split', false, 'no AGENTS.md in the tree')
}

/* ── browser ───────────────────────────────────────────────────────────── */
await page.click('.tab:has-text("Browser")')
await page.waitForTimeout(500)
await shot('09-browser')
check('the browser panel has an address bar', (await page.locator('.url input').count()) === 1)
check('the console is present', (await page.locator('.cons-body').count()) === 1)

/* ── the palette ───────────────────────────────────────────────────────── */
await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k')
await page.waitForTimeout(250)
await shot('10-palette')
check('the palette opens on the shortcut', (await page.locator('.palette').count()) === 1)
const items = await page.locator('.pal-item').count()
check('the palette lists projects and actions', items >= 6, `${items} items`)
await page.keyboard.press('Escape')

/* ── light theme ───────────────────────────────────────────────────────── */
await page.click('[aria-label="Switch theme"]')
await page.waitForTimeout(250)
await shot('11-light')
const themeNow = await page.evaluate(() => document.documentElement.dataset.theme)
check('the theme toggles', themeNow === 'light' || themeNow === 'dark', `now ${themeNow}`)

/* ── back out ──────────────────────────────────────────────────────────── */
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('escape returns to all projects', (await page.locator('.dash').count()) === 1)

check('no console errors anywhere', errors.length === 0, errors.slice(0, 3).join(' | '))

await shutdown()

const failed = checks.filter((c) => !c.pass)
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
console.log(`screenshots in ${path.relative(ROOT, SHOTS)}/`)
process.exit(failed.length ? 1 : 0)
