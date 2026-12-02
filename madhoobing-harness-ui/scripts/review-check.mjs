// The review queue, on both surfaces. The projects column has to say how many tickets wait
// for a review, and an in-review ticket has to be approvable from inside the project -
// which means the CLI actually moved the file, not that a card disappeared from the UI.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { stopSession } from './_fixture.mjs'
import { closeApp, openProject, projectRow, waitForApp } from './_open.mjs'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd()
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'rv-ud-'))
const project = await fs.mkdtemp(path.join(os.tmpdir(), 'rv-pj-'))
const name = path.basename(project)

// A real harness project, with 8 tickets that wait for a review.
execFileSync('node', [path.join(ROOT, 'resources/harness/bin/factory.mjs'), 'init', project], { stdio: 'ignore' })
// A ticket in review waits on the user only with the review gates on.
await fs.mkdir(path.join(project, '.claude/skills/review-gates'), { recursive: true })
const ids = []
for (let i = 1; i <= 8; i++) {
  const out = execFileSync('./factory', ['ticket', 'new', `Review me ${i}`, '--json'], { cwd: project, encoding: 'utf8' })
  const id = JSON.parse(out).item
  ids.push(id)
  execFileSync('./factory', ['ticket', 'move', id, 'in-review'], { cwd: project, stdio: 'ignore' })
}

await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const results = []
const check = (n, pass, d = '') => { results.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await waitForApp(page)
await page.waitForSelector('.pcol .pi.review', { timeout: 15000 }).catch(() => {})
await page.waitForTimeout(600)

// ── the projects column says that tickets wait for a review ─────────────────
const row = projectRow(page, name)
const why = (await row.locator('.pi-why').innerText().catch(() => '')).trim()
check('the project is in the group of reviews', /\breview\b/.test((await row.getAttribute('class')) ?? ''))
check('its row counts every ticket that waits for a review', why === `${ids.length} tickets wait for your review`, why)
// Nothing in the column may be pushed off the window.
const colBottom = await page.locator('.pcol').evaluate((el) => el.getBoundingClientRect().bottom)
check('the column still fits on screen', colBottom <= (await page.evaluate(() => window.innerHeight)) + 1)
await page.screenshot({ path: '../.factory/artifacts/e2e/26-review-column.png' })

// ── inside the project: the header chip, and Approve on the board ───────────
await openProject(page, name)
await page.waitForTimeout(800)

const chip = page.locator('.tabs .chip-live:has-text("needs you")')
check('the header says how many need you', (await chip.count()) === 1)
check('with the right count', (await chip.innerText()).trim() === `needs you ${ids.length}`, (await chip.innerText()).trim())

// It has to land you where the cards are, so start somewhere else.
await page.click('.tab:has-text("Files")')
await page.waitForTimeout(400)
await chip.click()
await page.waitForTimeout(500)
check('pressing it switches to the board', await page.locator('.tab:has-text("Board")').evaluate((el) => el.getAttribute('aria-selected') === 'true'))

const col = page.locator('.col:has(.col-title:text-is("In review"))')
const approve = col.locator('.card:has-text("Review me 1") .btn:has-text("Approve")')
check('an in-review card carries Approve', (await approve.count()) === 1)
const other = page.locator('.col:has(.col-title:text-is("To do")) .btn:has-text("Approve")')
check('other columns do not', (await other.count()) === 0)
await page.screenshot({ path: '../.factory/artifacts/e2e/27-review-board.png' })

const before = (await fs.readdir(path.join(project, '.factory/tickets/in-review'))).length
await approve.click()
await page.waitForTimeout(2500)
const inReview = await fs.readdir(path.join(project, '.factory/tickets/in-review'))
const done = await fs.readdir(path.join(project, '.factory/tickets/done'))
check('approving moved the ticket on disk', inReview.length === before - 1 && done.some((f) => f.startsWith(ids[0])), `${done.join(',')}`)
check('and the board caught up', (await col.locator('.card').count()) === ids.length - 1)
check('so did the header count', (await page.locator('.tabs .chip-live:has-text("needs you")').innerText()).trim() === `needs you ${ids.length - 1}`)
await page.screenshot({ path: '../.factory/artifacts/e2e/28-review-approved.png' })

await closeApp(app)
await stopSession(project)
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(project, { recursive: true, force: true })
console.log(`\n${results.filter(Boolean).length}/${results.length} review checks passed`)
process.exit(results.every(Boolean) ? 0 : 1)
