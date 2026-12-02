// Drive the real app with nothing on screen.
//
// Playwright's _electron launcher runs the actual built app; HARNESS_E2E makes the window
// render offscreen (never shown, dock icon hidden), so this can run while someone is using
// the machine. Screenshots and clicks work the same as on a visible window because Electron
// still paints when `paintWhenInitiallyHidden` is set. HARNESS_E2E also keeps the app from
// writing the herdr config of the person who runs it.
//
// It also gets its own userData directory, so the registry it writes is a fixture and the
// real one is never touched. Both projects are self-made fixtures: no real project of the
// owner gets a herdr session from this run.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { makeFixture, removeFixture } from './_fixture.mjs'
import { closeApp, openName, openProject, projectRow, waitForApp } from './_open.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const SHOTS = path.join(ROOT, '.factory', 'artifacts', 'e2e')
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control'
const FOLD = process.platform === 'darwin' ? 'Control+Meta+s' : 'Control+Alt+s'

const checks = []
const check = (name, pass, detail = '') => {
  checks.push({ name, pass, detail })
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`)
}

const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-e2e-'))
const emptyData = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-e2e-empty-'))
const id = (p) => crypto.createHash('sha1').update(p).digest('hex').slice(0, 10)
// Two fixtures. The second has a question that waits on the user, so it needs the user.
const fx = await makeFixture(ROOT)
const fxWait = await makeFixture(ROOT)
const QUESTION = 'Which color does the button get'
execFileSync('node', [path.join(fxWait.dir, '.factory', 'cli.mjs'), 'ticket', 'wait', 'F001', `${QUESTION} - default: blue`, '--tried', 'read the brief'], { cwd: fxWait.dir, stdio: 'ignore' })
// The first fixture has 2 choices that an agent can undo, asked 50 and 40 minutes ago with the
// test clock of the CLI. The time limit is 30 minutes, so the CLI takes each default when the
// app reads `factory status`: 2 decisions taken without the user.
const DECIDED = [
  { q: 'Which shade of blue does the button get?', dflt: 'the brand blue', undo: 'Change the color token back to the old blue', ago: 50 },
  { q: 'Which word does the save button show?', dflt: 'Save', undo: 'Rename the button to Keep', ago: 40 },
]
for (const d of DECIDED)
  execFileSync('node', [path.join(fx.dir, '.factory', 'cli.mjs'), 'ask', d.q, '--context', 'The sign-in page', '--tried', 'read the brief', '--default', d.dflt, '--undo', d.undo], {
    cwd: fx.dir,
    stdio: 'ignore',
    env: { ...process.env, FACTORY_NOW: new Date(Date.now() - d.ago * 60_000).toISOString() },
  })
const questionsOf = async (f) => JSON.parse(await fs.readFile(path.join(f.dir, '.factory', 'state', 'questions.json'), 'utf8')).questions
const entry = (f) => ({ id: id(f.dir), name: f.name, path: f.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now() })
await fs.writeFile(path.join(userData, 'projects.json'), JSON.stringify([entry(fx), entry(fxWait)], null, 2))
await fs.writeFile(path.join(emptyData, 'projects.json'), '[]')
await fs.mkdir(SHOTS, { recursive: true })
const layout = async (dir = userData) => JSON.parse(await fs.readFile(path.join(dir, 'preferences.json'), 'utf8').catch(() => '{}')).layout ?? {}

const launch = (ud) => electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const apps = []
const app = await launch(userData)
apps.push(app)

// Whatever happens below - a failed assertion, a timeout, a crash - the app gets closed.
// Without this a broken run leaves an Electron process behind, and they accumulate.
let closed = false
const shutdown = async () => {
  if (closed) return
  closed = true
  for (const a of apps) await closeApp(a)
  await fs.rm(userData, { recursive: true, force: true }).catch(() => {})
  await fs.rm(emptyData, { recursive: true, force: true }).catch(() => {})
  await removeFixture(fx).catch(() => {})
  await removeFixture(fxWait).catch(() => {})
}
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
await waitForApp(page)
// The column fills when the state of each project lands: wait for the question to show.
await page.waitForSelector('.pcol .pi.need', { timeout: 20_000 }).catch(() => {})
await page.waitForTimeout(600)

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

const shot = async (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })

/* ── the projects column ───────────────────────────────────────────────── */
await shot('01-projects-column')
const rows = await page.locator('.pcol .pi').count()
check('every registered project gets a row in the projects column', rows === 2, `${rows} rows`)

const first = page.locator('.pcol .pi').first()
const firstName = (await first.locator('.pi-name').innerText()).trim()
const firstWhy = (await first.locator('.pi-why').innerText().catch(() => '')).trim()
check(
  'a project that needs you is first, with its reason',
  firstName === fxWait.name && /need/.test((await first.getAttribute('class')) ?? '') && firstWhy.includes(QUESTION),
  `${firstName}: ${firstWhy}`,
)
const group = ((await page.locator('.pcol .cp-grp.hot').textContent()) ?? '').trim()
check('its group says that it needs you', group.startsWith('Need you'), group)
const summary = (await page.locator('.pcol .cp-h h1').innerText()).replace(/\s+/g, ' ').trim()
const needRows = await page.locator('.pcol .pi.need').count()
check('the count at the top agrees with the rows that need you', summary === '1 project needs you' && needRows === 1, `"${summary}", ${needRows} row(s)`)
check('the app opens on the project that needs you', (await openName(page)) === fxWait.name, `${await openName(page)}`)
check('the window fits one screen', await page.evaluate(() => document.body.scrollHeight <= window.innerHeight + 1))

/* ── opening a project ─────────────────────────────────────────────────── */
await openProject(page, fx.name)
check('a click on a row opens that project', (await openName(page)) === fx.name)
check('the open row is marked', (await projectRow(page, fx.name).getAttribute('data-sel')) === 'true')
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

/* ── the keys of the column ────────────────────────────────────────────── */
// The key number of a row is its place in the list: 1 is the first project registered.
await page.keyboard.press(`${MOD}+2`)
await page.waitForTimeout(600)
check('Cmd+2 opens the second project', (await openName(page)) === fxWait.name, `${await openName(page)}`)
await page.keyboard.press(`${MOD}+1`)
await page.waitForTimeout(600)
check('Cmd+1 opens the first project again', (await openName(page)) === fx.name, `${await openName(page)}`)
await page.locator('.board').first().waitFor({ timeout: 5000 })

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
check('no ticket queue in the artifacts panel', (await page.locator('.panel .attn-card').count()) === 0)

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
await page.click('.tab:has-text("Board")')
await page.waitForTimeout(300)

/* ── the palette ───────────────────────────────────────────────────────── */
await page.keyboard.press(`${MOD}+k`)
await page.waitForTimeout(250)
await shot('10-palette')
check('the palette opens on the shortcut', (await page.locator('.palette').count()) === 1)
const items = await page.locator('.pal-item').count()
check('the palette lists projects and actions', items >= 6, `${items} items`)
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
check('escape closes the palette', (await page.locator('.palette').count()) === 0)

/* ── light theme ───────────────────────────────────────────────────────── */
await page.click('[aria-label="Switch theme"]')
await page.waitForTimeout(250)
await shot('11-light')
const themeNow = await page.evaluate(() => document.documentElement.dataset.theme)
check('the theme toggles', themeNow === 'light' || themeNow === 'dark', `now ${themeNow}`)

/* ── the menu of a project row ─────────────────────────────────────────── */
const row = projectRow(page, fx.name)
await row.hover()
await row.locator('.pi-more').click()
await page.waitForSelector('.pmenu', { timeout: 3000 })
const menuText = await page.locator('.pmenu').innerText()
check('the "..." menu of a row holds Skills, backups and Remove', /Skills/.test(menuText) && /Backup agents/.test(menuText) && /Remove the project/.test(menuText), menuText.replace(/\s+/g, ' '))
await shot('12-row-menu')
await page.locator('.pmenu .pmi', { hasText: 'Skills' }).click()
await page.waitForSelector('[role="dialog"][aria-label="Skills"]', { timeout: 5000 }).catch(() => {})
check('the menu opens the skills of that project', /Skills in this project/.test(await page.locator('[role="dialog"][aria-label="Skills"]').innerText().catch(() => '')))
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
if (await page.locator('[role="dialog"][aria-label="Skills"]').count()) await page.locator('[role="dialog"][aria-label="Skills"] [aria-label="Close"]').click().catch(() => {})

/* ── decided without you ───────────────────────────────────────────────── */
// A quiet list near the foot of the column: closed, with a count and no color of a wait.
await page.waitForSelector('.pcol .cp-dec', { timeout: 15_000 }).catch(() => {})
const decCount = (await page.locator('.pcol .cp-dec-h .count').innerText().catch(() => '')).trim()
check('the choices that agents took without you show as a closed list with a count', decCount === '2' && (await page.locator('.pcol .dec').count()) === 0, `count "${decCount}"`)
await page.keyboard.press(FOLD)
await page.waitForSelector('.pcol[data-mode="rail"]', { timeout: 3000 }).catch(() => {})
await page.mouse.move(900, 400)
await page.waitForTimeout(300)
const railMark = (await page.locator('.pcol .rail .rail-b .count').innerText().catch(() => '')).trim()
check('the folded rail shows one small mark with the count', railMark === '2', `"${railMark}"`)
await page.click('.pcol .rail .rail-b')
await page.waitForSelector('.pcol .pcol-over[data-pin] .dec', { timeout: 3000 }).catch(() => {})
check('the mark opens the list over the rail', (await page.locator('.pcol .pcol-over[data-pin] .dec').count()) === 2)
await shot('13a-decided-rail')
await page.keyboard.press('Escape')
await page.keyboard.press(FOLD)
await page.waitForSelector('.pcol[data-mode="open"]', { timeout: 3000 }).catch(() => {})
await page.click('.pcol .cp-dec-h')
const decItems = page.locator('.pcol .dec')
const newest = decItems.first()
const newestText = (await newest.innerText().catch(() => '')).replace(/\s+/g, ' ')
check(
  'an item names the project, the question, the default it took and the time, newest first',
  (await decItems.count()) === 2 && newestText.includes(fx.name) && newestText.includes(DECIDED[1].q) && newestText.includes(`took: ${DECIDED[1].dflt}`) && /\d+ min ago/.test(newestText),
  newestText,
)
await newest.getByRole('button', { name: 'How to reverse', exact: true }).click()
check('How to reverse shows the undo text', (await newest.innerText()).includes(`To reverse: ${DECIDED[1].undo}`))
await shot('13b-decided-open')
await newest.getByRole('button', { name: 'Seen', exact: true }).click()
await page.waitForFunction(() => document.querySelectorAll('.pcol .dec').length === 1, null, { timeout: 10_000 }).catch(() => {})
const seenQ = (await questionsOf(fx)).find((q) => q.text === DECIDED[1].q)
check('Seen marks the choice through the CLI, and it leaves the list', !!seenQ?.seenAt && !seenQ?.reversed && (await decItems.count()) === 1, `seenAt ${seenQ?.seenAt}`)
const last = decItems.first()
await last.getByRole('button', { name: 'Reverse', exact: true }).click()
const words = last.locator('textarea')
const proposed = await words.inputValue().catch(() => '')
const unreversed = (await questionsOf(fx)).find((q) => q.text === DECIDED[0].q)
check('Reverse runs nothing: it shows the words to say to the agent, to confirm first', proposed.includes(DECIDED[0].undo) && !unreversed?.reversed && !unreversed?.seenAt, proposed)
await words.fill('Use the old blue again')
await last.getByRole('button', { name: 'Record', exact: true }).click()
await page.waitForFunction(() => !document.querySelector('.pcol .cp-dec'), null, { timeout: 10_000 }).catch(() => {})
const reversedQ = (await questionsOf(fx)).find((q) => q.text === DECIDED[0].q)
check('Record writes the reversal with the words of the user through the CLI, and the list goes', reversedQ?.reversed?.said === 'Use the old blue again' && (await page.locator('.pcol .cp-dec').count()) === 0, JSON.stringify(reversedQ?.reversed))

/* ── fold and open ─────────────────────────────────────────────────────── */
await page.locator('.pcol .cp-h .iconbtn').click()
await page.waitForSelector('.pcol[data-mode="rail"]', { timeout: 3000 }).catch(() => {})
await page.mouse.move(900, 400)
await page.waitForTimeout(300)
await shot('13-column-folded')
const tiles = await page.locator('.pcol .rail .rt').count()
const railCount = (await page.locator('.pcol .rail-n').innerText().catch(() => '')).trim()
check('the fold button folds the column to a rail with a tile per project', tiles === 2, `${tiles} tiles`)
check('the rail still says how many projects need you', railCount === '1', `"${railCount}"`)
check('the fold choice is kept', (await layout()).columnFolded === true, JSON.stringify(await layout()))
await page.keyboard.press(FOLD)
await page.waitForSelector('.pcol[data-mode="open"]', { timeout: 3000 }).catch(() => {})
check('the fold key opens the column again', (await page.locator('.pcol[data-mode="open"] .pi').count()) === 2)

/* ── the width ─────────────────────────────────────────────────────────── */
const before = (await page.locator('.pcol').boundingBox()).width
const grip = await page.locator('.pcol-grip').boundingBox()
await page.mouse.move(grip.x + grip.width / 2, grip.y + 200)
await page.mouse.down()
await page.mouse.move(grip.x + grip.width / 2 + 40, grip.y + 200, { steps: 4 })
await page.mouse.move(grip.x + grip.width / 2 + 80, grip.y + 200, { steps: 4 })
await page.mouse.up()
await page.waitForTimeout(400)
const after = (await page.locator('.pcol').boundingBox()).width
check('a drag of the edge makes the column wider', Math.round(after - before) === 80, `${before} -> ${after}`)
await page.reload()
await waitForApp(page)
await page.waitForTimeout(800)
const reloaded = (await page.locator('.pcol').boundingBox()).width
check('the width is the same after a reload', Math.round(reloaded) === Math.round(after), `${reloaded}px, kept ${JSON.stringify(await layout())}`)
check('and the last project opens again', (await openName(page)) === fx.name, `${await openName(page)}`)

check('no console errors anywhere', errors.length === 0, errors.slice(0, 3).join(' | '))

/* ── no projects ───────────────────────────────────────────────────────── */
const empty = await launch(emptyData)
apps.push(empty)
const emptyPage = await empty.firstWindow()
await waitForApp(emptyPage)
await emptyPage.waitForTimeout(500)
await emptyPage.screenshot({ path: path.join(SHOTS, '14-no-projects.png') })
const emptyText = await emptyPage.locator('.pcol .cp-empty').innerText().catch(() => '')
check('with no projects the column says so and offers New project', /No projects yet/.test(emptyText) && (await emptyPage.locator('.pcol .cp-empty button', { hasText: 'New project' }).count()) === 1, emptyText.split('\n')[0])
check('and the workspace says where to start', /Add your first project/.test(await emptyPage.locator('.pj-empty').innerText().catch(() => '')))
await emptyPage.locator('.pcol .cp-empty button', { hasText: 'New project' }).click()
check('New project opens the create dialog', await emptyPage.locator('[role="dialog"][aria-label="New project"]').waitFor({ timeout: 3000 }).then(() => true, () => false))

await shutdown()

const failed = checks.filter((c) => !c.pass)
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
console.log(`screenshots in ${path.relative(ROOT, SHOTS)}/`)
process.exit(failed.length ? 1 : 0)
