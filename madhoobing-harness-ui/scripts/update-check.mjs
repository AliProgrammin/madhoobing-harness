// The harness update, in front of the user. A project that is behind asks once when it is
// opened, names what arrives, can show the plan without writing, remembers "not now" for
// that version, and shows the CLI's whole report when it updates - the warning about a
// board the project's own ignore rule buries included. A current project asks nothing, and
// an update that fails says so and leaves the project working.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd()
const CLI = path.join(ROOT, 'resources/harness/bin/factory.mjs')
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'up-'))
const home = await fs.mkdtemp(path.join(os.tmpdir(), 'uh-'))
const id = (p) => crypto.createHash('sha1').update(p).digest('hex').slice(0, 10)
const version = (dir) => fs.readFile(path.join(dir, '.factory/version'), 'utf8')

const make = async (name) => {
  const dir = path.join(home, name)
  execFileSync('node', [CLI, 'create', dir], { stdio: 'ignore' })
  return dir
}
// Behind from version 1, one hook gone, the board buried by the project's own rule, and
// one file in flight - every case the dialog has to speak to, in one project.
const stale = await make('stale-probe')
await fs.writeFile(path.join(stale, '.factory/version'), '1\n')
await fs.rm(path.join(stale, '.factory/hooks/board-commit.mjs'))
await fs.writeFile(path.join(stale, '.gitignore'), 'node_modules/\n.factory/\n')
execFileSync('git', ['init', '-q'], { cwd: stale })
await fs.writeFile(path.join(stale, 'notes.txt'), 'in flight\n')
const fresh = await make('fresh-probe')
// Behind, and unable to take the update: the vendored CLI cannot be overwritten.
const broken = await make('broken-probe')
await fs.writeFile(path.join(broken, '.factory/version'), '1\n')
await fs.chmod(path.join(broken, '.factory/cli.mjs'), 0o444)

await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([stale, fresh, broken].map((p) => ({
  id: id(p), name: path.basename(p), path: p, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}))))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }
const MODAL = '.palette[aria-label="Update harness"]'

let app, page
const apps = []
const launch = async () => {
  app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
  apps.push(app)
  page = await app.firstWindow()
  page.on('pageerror', (e) => console.log('RENDERER ERROR:', e.message))
  app.process().stderr?.on('data', (d) => process.stdout.write('MAIN-ERR: ' + d))
  await page.waitForSelector('.lane', { timeout: 15000 })
  // The behind answer arrives after the lanes do.
  await page.waitForTimeout(1500)
}
const openProject = async (name) => {
  const lane = page.locator(`.lane:has-text("${name}")`)
  if (!(await lane.locator('.drawer-actions').count())) await lane.locator('.lane-head').click()
  await lane.locator('.drawer-actions .btn:has-text("Open project")').click()
  await page.waitForSelector('.pj', { timeout: 5000 })
}
const modalText = () => page.locator(MODAL).innerText()
const visibleActions = async (phase) => {
  const layout = await page.locator(MODAL).evaluate((el) => {
    const inside = (r) => r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
    return {
      dialog: inside(el.getBoundingClientRect()),
      buttons: [...el.querySelectorAll('button')].every((b) => inside(b.getBoundingClientRect())),
    }
  })
  check(`${phase}: the dialog and all actions fit the viewport`, layout.dialog && layout.buttons, JSON.stringify(layout))
}

// Back to the dashboard by the topbar mark: an Escape can land in the terminal, which
// keeps it, and then the check waits on a dashboard that never comes.
const goHome = async () => {
  await page.locator('.topbar .mark').click()
  await page.waitForSelector('.lane', { timeout: 5000 })
}

try {
await launch()

/* ── a behind project asks at the door ────────────────────────────────── */
await openProject('stale-probe')
await page.waitForSelector(MODAL, { timeout: 8000 })
// The buttons that write wait for git's answer about the tree, so the warning is on
// screen before a click can land.
await page.waitForSelector(`${MODAL} button:has-text("Update now"):not([disabled])`, { timeout: 8000 })
const ask = await modalText()
check('opening a behind project shows the dialog unasked', /older harness/.test(ask), ask.slice(0, 80))
check('it says which versions', /version 1\. The app carries version \d+/.test(ask))
check('it names what arrives: the hooks', /hooks/i.test(ask))
check('the agreement', /agreement/i.test(ask))
check('the ignore rules', /ignore rules/i.test(ask))
check('and the CLI', /cli\.mjs/.test(ask))
check('it lists what is not on disk here', /board-commit\.mjs/.test(ask))
check('it says the tree is dirty', /uncommitted changes/.test(ask))
check('the session waits for the answer', (await page.locator('.dock').count()) === 0)
for (const label of ['Update now', 'See what changes first', 'Not now'])
  check(`it offers "${label}"`, (await page.locator(`${MODAL} button:has-text("${label}")`).count()) === 1)
await page.screenshot({ path: '.factory/artifacts/e2e/30-update-ask.png' })
const fullViewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
for (const viewport of [{ width: 360, height: 640 }, { width: 480, height: 420 }]) {
  await page.setViewportSize(viewport)
  await visibleActions(`ask at ${viewport.width}x${viewport.height}`)
  const body = page.locator(`${MODAL} .update-body`)
  const actionsBefore = await page.locator(`${MODAL} .update-actions`).boundingBox()
  const scroll = await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight
    return { top: el.scrollTop, overflow: el.scrollHeight > el.clientHeight }
  })
  check('long release notes scroll without moving the actions',
    scroll.overflow && scroll.top > 0 && JSON.stringify(actionsBefore) === JSON.stringify(await page.locator(`${MODAL} .update-actions`).boundingBox()))
  await body.evaluate((el) => { el.scrollTop = 0 })
}
await page.screenshot({ path: '.factory/artifacts/e2e/30-update-small.png' })

/* ── see what changes first: the plan, nothing written ────────────────── */
await page.locator(`${MODAL} button:has-text("See what changes first")`).click()
await page.waitForSelector(`${MODAL}:has-text("Update would write")`, { timeout: 15000 })
const plan = await modalText()
await visibleActions('plan at 480x420')
check('the plan names the files update would write', /\.factory\/version/.test(plan) && /board-commit\.mjs/.test(plan))
check('and carries the buried-board warning', /NOT durable/.test(plan))
check('nothing was written', (await version(stale)) === '1\n')
check('the dirty warning is still there', /uncommitted changes/.test(plan))
await page.screenshot({ path: '.factory/artifacts/e2e/31-update-plan.png' })

/* ── not now, remembered for this version ─────────────────────────────── */
await page.locator(`${MODAL} button:has-text("Not now")`).click()
await page.setViewportSize(fullViewport)
await page.waitForSelector('.dock', { timeout: 5000 })
check('not now closes the dialog and opens the session', (await page.locator(MODAL).count()) === 0)
await page.waitForTimeout(400)
const prefs = JSON.parse(await fs.readFile(path.join(ud, 'preferences.json'), 'utf8'))
check('and is remembered for this project and version', prefs.notNow?.[id(stale)] >= 2, JSON.stringify(prefs))

/* ── a current project asks nothing ───────────────────────────────────── */
await goHome()
await openProject('fresh-probe')
await page.waitForTimeout(1500)
check('a current project shows nothing', (await page.locator(MODAL).count()) === 0)
check('and its session opens at once', (await page.locator('.dock').count()) === 1)
await goHome()
check('the dashboard pill marks only the behind projects',
  (await page.locator('.lane:has-text("fresh-probe") .need-pill:has-text("harness behind")').count()) === 0 &&
  (await page.locator('.lane:has-text("stale-probe") .need-pill:has-text("harness behind")').count()) === 1)

/* ── next launch: not now holds, and the dashboard still offers the update ── */
await app.close().catch(() => {})
await launch()
await openProject('stale-probe')
await page.waitForTimeout(1500)
check('next launch does not ask again for the same version', (await page.locator(MODAL).count()) === 0)
await goHome()
const laneStale = page.locator('.lane:has-text("stale-probe")')
if (!(await laneStale.locator('.drawer-actions').count())) await laneStale.locator('.lane-head').click()
await laneStale.locator('.drawer-actions .btn:has-text("Update harness")').click()
await page.waitForSelector(MODAL, { timeout: 5000 })
check('the drawer button opens the same dialog', /older harness/.test(await modalText()))

/* ── update now: the CLI's report, warning included ───────────────────── */
await page.locator(`${MODAL} button:has-text("Update now"):not([disabled])`).click()
await page.waitForSelector(`${MODAL}:has-text("Updated stale-probe")`, { timeout: 20000 })
const done = await modalText()
await page.setViewportSize({ width: 480, height: 420 })
await visibleActions('done at 480x420')
check('the report lists what was written', /\.factory\/version/.test(done) && /board-commit\.mjs/.test(done))
check('the buried-board warning reaches the user', /NOT durable/.test(done) && (await page.locator(`${MODAL} [role="alert"]`).count()) === 1)
check('the version on disk moved', /^\d+\n$/.test(await version(stale)) && (await version(stale)) !== '1\n')
check('the hook is back', !!(await fs.stat(path.join(stale, '.factory/hooks/board-commit.mjs')).catch(() => null)))
check('the project\'s own ignore rule was left alone', /^\.factory\/$/m.test(await fs.readFile(path.join(stale, '.gitignore'), 'utf8')))
await page.screenshot({ path: '.factory/artifacts/e2e/32-update-done.png' })
await page.locator(`${MODAL} button:has-text("Done")`).click()
await page.setViewportSize(fullViewport)
await page.waitForSelector('.lane:has-text("stale-probe") .need-pill:has-text("harness behind")', { state: 'detached', timeout: 8000 })
check('and the pill is gone', (await page.locator('.lane:has-text("stale-probe") .need-pill:has-text("harness behind")').count()) === 0)

/* ── an update that fails says so and leaves the project working ──────── */
await openProject('broken-probe')
await page.waitForSelector(MODAL, { timeout: 8000 })
await page.locator(`${MODAL} button:has-text("Update now"):not([disabled])`).click()
await page.waitForSelector(`${MODAL}:has-text("Could not update")`, { timeout: 20000 })
const failed = await modalText()
await page.setViewportSize({ width: 480, height: 420 })
await visibleActions('failed at 480x420')
check('a failed update says what failed', /Could not update\./.test(failed) && /EACCES|permission denied/i.test(failed), failed.slice(0, 200))
check('and that the project keeps working', /keeps working/.test(failed))
check('the version on disk did not move', (await version(broken)) === '1\n')
await page.screenshot({ path: '.factory/artifacts/e2e/33-update-failed.png' })
await page.locator(`${MODAL} button:has-text("Close")`).click()
await page.setViewportSize(fullViewport)
await page.waitForSelector('.dock', { timeout: 5000 })
check('closing it opens the session as is', (await page.locator('.tabs').count()) === 1 && (await page.locator(MODAL).count()) === 0)

} finally {
for (const opened of apps) {
  await Promise.race([opened.close().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))])
  try { opened.process().kill('SIGKILL') } catch {}
}
for (const p of [stale, fresh, broken]) {
  try { execFileSync('herdr', ['--session', path.basename(p), 'server', 'stop'], { stdio: 'ignore' }) } catch {}
  await fs.rm(path.join(os.homedir(), '.config/herdr/sessions', path.basename(p)), { recursive: true, force: true })
}
await fs.chmod(path.join(broken, '.factory/cli.mjs'), 0o644)
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(home, { recursive: true, force: true })
}
console.log(`\n${checks.filter(Boolean).length}/${checks.length} update checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
