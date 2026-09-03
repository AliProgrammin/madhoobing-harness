// The ticket modal shows the evidence that proves the ticket. A ticket with a screenshot, a
// recording and a report attached by the CLI lists the three, marks the one git ignores
// "(local only)", and opens each one over the ticket: the image, the video, the rendered
// report. Escape closes the proof first and the ticket second.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd()
const CLI = path.join(ROOT, 'resources/harness/bin/factory.mjs')
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'ev-'))
const home = await fs.mkdtemp(path.join(os.tmpdir(), 'eh-'))
const id = (p) => crypto.createHash('sha1').update(p).digest('hex').slice(0, 10)

// One project, one ticket, three kinds of proof attached the way an agent attaches them.
// The template ignores .factory/**/*.png, so the screenshot is the local-only one.
const dir = path.join(home, 'evidence-probe')
execFileSync('node', [CLI, 'create', dir], { stdio: 'ignore' })
execFileSync('git', ['init', '-q'], { cwd: dir })
const factory = (...args) => execFileSync('node', ['.factory/cli.mjs', ...args], { cwd: dir, stdio: 'ignore' })
factory('ticket', 'new', 'Evidence probe')
const arts = path.join(dir, '.factory/artifacts')
await fs.mkdir(arts, { recursive: true })
await fs.writeFile(path.join(arts, 'F001-form.png'), Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'))
await fs.writeFile(path.join(arts, 'F001-walk.webm'), Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
await fs.writeFile(path.join(arts, 'verify-F001.md'), '# Verify F001\n\nAll green. Nothing parked.\n')
factory('ticket', 'evidence', 'F001', '.factory/artifacts/F001-form.png', 'the form after submit')
factory('ticket', 'evidence', 'F001', '.factory/artifacts/F001-walk.webm', 'the walkthrough')
factory('ticket', 'evidence', 'F001', '.factory/artifacts/verify-F001.md', 'blind verification')

await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: id(dir), name: path.basename(dir), path: dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }
const SHEET = '.sheet-modal'
const PROOF = '.veil .palette'

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
page.on('pageerror', (e) => console.log('RENDERER ERROR:', e.message))
app.process().stderr?.on('data', (d) => process.stdout.write('MAIN-ERR: ' + d))
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(800)
const lane = page.locator('.lane:has-text("evidence-probe")')
if (!(await lane.locator('.drawer-actions').count())) await lane.locator('.lane-head').click()
await lane.locator('.drawer-actions .btn:has-text("Open project")').click()
await page.waitForSelector('.pj', { timeout: 5000 })

/* ── the ticket lists its evidence ────────────────────────────────────── */
await page.locator('.card:has-text("Evidence probe")').click()
await page.waitForSelector(`${SHEET} .evidence-row`, { timeout: 8000 })
const rows = page.locator(`${SHEET} .evidence-row`)
check('the ticket lists its three files', (await rows.count()) === 3)
const listed = await page.locator(`${SHEET} .evidence`).innerText()
for (const file of ['F001-form.png', 'F001-walk.webm', 'verify-F001.md'])
  check(`it names ${file}`, listed.includes(`.factory/artifacts/${file}`))
check('each row carries its date', (await rows.locator('.mono.dim3').allInnerTexts()).every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t)))
check('and what the file shows', /the form after submit/.test(listed) && /the walkthrough/.test(listed) && /blind verification/.test(listed))
check('only the ignored file is marked (local only)',
  (await rows.filter({ hasText: '(local only)' }).count()) === 1 &&
  /F001-form\.png/.test(await rows.filter({ hasText: '(local only)' }).innerText()))
check('the raw section is not printed a second time', !/## Evidence/.test(await page.locator(`${SHEET} pre`).innerText()))
await page.screenshot({ path: '.factory/artifacts/e2e/34-ticket-evidence.png' })

/* ── the screenshot opens as an image ─────────────────────────────────── */
await rows.nth(0).locator('.evidence-path').click()
await page.waitForSelector(`${PROOF} img`, { timeout: 5000 })
check('the png opens as an image', /F001-form\.png$/.test(await page.locator(`${PROOF} img`).getAttribute('src')))
check('the viewer names the file and its local-only mark', /F001-form\.png/.test(await page.locator(`${PROOF} .pal-input`).innerText()) && /\(local only\)/.test(await page.locator(`${PROOF} .pal-input`).innerText()))
await page.keyboard.press('Escape')
await page.waitForSelector(`${PROOF}`, { state: 'detached', timeout: 3000 })
check('Escape closes the proof and keeps the ticket open', (await page.locator(SHEET).count()) === 1)

/* ── the recording opens as a video ───────────────────────────────────── */
await rows.nth(1).locator('.evidence-path').click()
await page.waitForSelector(`${PROOF} video`, { timeout: 5000 })
check('the webm opens as a video', /F001-walk\.webm$/.test(await page.locator(`${PROOF} video`).getAttribute('src')))
check('a tracked file carries no mark', !/\(local only\)/.test(await page.locator(`${PROOF} .pal-input`).innerText()))
await page.keyboard.press('Escape')
await page.waitForSelector(`${PROOF}`, { state: 'detached', timeout: 3000 })

/* ── the report opens rendered ────────────────────────────────────────── */
await rows.nth(2).locator('.evidence-path').click()
await page.waitForSelector(`${PROOF} .doc`, { timeout: 5000 })
check('the md opens rendered', (await page.locator(`${PROOF} .doc h1`).innerText()) === 'Verify F001' && /All green/.test(await page.locator(`${PROOF} .doc`).innerText()))
await page.screenshot({ path: '.factory/artifacts/e2e/35-ticket-evidence-report.png' })
await page.keyboard.press('Escape')
await page.waitForSelector(`${PROOF}`, { state: 'detached', timeout: 3000 })
await page.keyboard.press('Escape')
await page.waitForSelector(SHEET, { state: 'detached', timeout: 3000 })
check('a second Escape closes the ticket', (await page.locator('.veil').count()) === 0)

/* ── a ticket with no evidence shows no section ───────────────────────── */
factory('ticket', 'new', 'Bare ticket')
await page.waitForTimeout(1200)
await page.locator('.card:has-text("Bare ticket")').click()
await page.waitForSelector(SHEET, { timeout: 5000 })
await page.waitForTimeout(600)
check('a ticket without evidence shows no section', (await page.locator(`${SHEET} .evidence`).count()) === 0)
await page.keyboard.press('Escape')

await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
try { execFileSync('herdr', ['--session', path.basename(dir), 'server', 'stop'], { stdio: 'ignore' }) } catch {}
await fs.rm(path.join(os.homedir(), '.config/herdr/sessions', path.basename(dir)), { recursive: true, force: true })
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(home, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} evidence checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
