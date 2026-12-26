// The captain with real agents, in the built app with a hidden window, its own data folder and three
// scratch projects: orchard, beacon and harbor. The check does what a person does:
//   1. one request for two projects. Each project gets its own order, and the board shows both;
//   2. orchard finishes first: the captain says it at once and in a few words, while beacon works, and the
//      note of the app does not show in the chat;
//   3. the app quits while beacon works. After the next start, with no project open, beacon ends its work and
//      the captain says it one time;
//   4. an agent asks a question: it is on top of the board, and the answer there goes to the agent;
//   5. Stop on the board stops an agent, and the captain does not repeat what the user did;
//   6. a message in the chat of an agent that works goes in one time;
//   7. the captain takes a project off the list, and Undo puts it back.
// Steps 1 to 3 and steps 4 to 7 run at the same time, each in its own copy of the app.
// It uses the Claude login of this computer, with tiny requests.
//
// Run after `npm run build`: node scripts/captain-check.mjs
// HARNESS_T3_BIN=<path to t3> uses that T3 Code in place of a download. Pictures go to CHECK_SHOTS.
import { _electron as electron } from 'playwright'
import { promises as fs, existsSync, readFileSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { ROOT, projectId, setChat } from './_fixture.mjs'
import { composer, inGuest, scratch, shoot as picture, throughOnboarding, typeInGuest, until } from './_t3.mjs'

const PART = process.env.CAPTAIN_PART
if (!PART) {
  const run = (part) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [import.meta.filename], { env: { ...process.env, CAPTAIN_PART: part }, stdio: ['ignore', 'pipe', 'inherit'] })
      child.stdout.on('data', (d) => process.stdout.write(d))
      child.once('close', done)
    })
  process.exit((await Promise.all(['projects', 'agents'].map(run))).some(Boolean) ? 1 : 0)
}

const BASE = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), `captain-${PART}-`)))
const SHOTS = process.env.CHECK_SHOTS || path.join(os.tmpdir(), 'captain-shots')
const TURN = 300_000
const ud = path.join(BASE, 'user-data')
await fs.mkdir(ud)
await fs.mkdir(SHOTS, { recursive: true })
const dirs = {}
for (const name of ['orchard', 'beacon', 'harbor']) dirs[name] = await scratch(BASE, name)
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify(Object.entries(dirs).map(([name, p]) => ({ id: projectId(p), name, path: p, addedAt: Date.now() }))))

const results = []
const check = (name, pass, detail = '') => {
  results.push(pass)
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`)
}
const count = (text) => text.split(/\s+/).filter(Boolean).length
let app, page
const shoot = (name) => picture(app, path.join(SHOTS, name))
async function launch() {
  app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud, INTERROGATOR_BROWSER: 'none', INTERROGATOR_BIN: '/usr/bin/false' } })
  for (const out of [app.process().stdout, app.process().stderr]) out?.on('data', (d) => String(d).split('\n').filter((l) => l.includes('[t3]')).forEach((l) => console.log(`     main: ${l}`)))
  page = await app.firstWindow()
  await size(1440, 900)
}
/** The size of the window itself, because the page of T3 Code does not follow the size of a viewport. */
async function size(w, h) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [w, h])
  await until(async () => (await page.evaluate(() => innerWidth)) === w, 10_000, `a window of ${w} px`)
  const own = () => page.evaluate(() => document.querySelector('.t3-chat webview')?.clientWidth ?? 0)
  if (await own()) await until(async () => (await inGuest(app, 'innerWidth')) === (await own()), 10_000, 'the chat page to take its size')
  await page.waitForTimeout(500)
}
const threads = () => page.evaluate(() => window.harness.t3.snapshot().then((r) => r.data.threads))
const captain = async () => (await threads()).find((t) => t.projectId === 'captain')
const orderIn = async (name) => (await threads()).filter((t) => t.captain && t.projectId === projectId(dirs[name])).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
const idle = () => until(async () => (await captain()).status === 'completed', TURN, 'the captain to end its turn')
/** What the captain said, the newest last. */
const said = async () => page.evaluate((id) => window.harness.t3.said(id).then((r) => r.data.map((s) => s.text)), (await captain()).id)
/** The next thing that the captain says about `what`, after the `n` that it said before. */
const says = (n, what) => until(async () => (await said()).slice(n).find((t) => what.test(t)), TURN, `the captain to say ${what}`)
const card = (name) => page.locator('.mb-card', { has: page.locator('b', { hasText: name }) }).first()
const state = (name) => card(name).getAttribute('data-state')
const openCaptain = async () => {
  await page.locator('.lane-captain, .mw-captain').first().click()
  await until(() => composer(app), 120_000, 'the composer of the captain')
  await page.waitForTimeout(1500)
}
/** Each piece of the timeline of T3 Code, with its words and whether a person sees it. */
const timeline = () => inGuest(app, `[...document.querySelectorAll('[data-message-id]')].map((e) => ({ id: e.dataset.messageId, seen: !!e.offsetParent, text: e.textContent }))`)

try {
  await launch()
  await page.locator('.lane', { hasText: 'orchard' }).locator('.lane-more').click()
  await page.locator('.lane[data-open="true"] .drawer-actions .btn-primary').click()
  await page.waitForSelector('.mw')
  await setChat(page, 't3')
  await page.waitForSelector('.t3-chat[data-state="ready"]', { timeout: 20 * 60_000 })
  await page.waitForTimeout(3000)
  await throughOnboarding(app)
  await openCaptain()
  await throughOnboarding(app)
  await until(() => composer(app), 60_000, 'the composer of the captain')
  check('the board says that nothing runs', /Nothing runs/.test(await page.locator('.mb').innerText()) && (await page.locator('.mw-stage-tab:visible').count()) === 0)

  await page.getByRole('button', { name: 'Hide Orders' }).click()
  await page.waitForTimeout(400)
  const right = await page.evaluate(() => { const b = document.querySelector('.mw-stage').getBoundingClientRect(); return { board: b.width, space: innerWidth - b.right } })
  check('the folded board leaves its place to the chat', right.board < 60 && right.space < 20, JSON.stringify(right))
  await page.getByRole('button', { name: 'Show Orders' }).click()

  if (PART === 'projects') {
    /* ── 1. one request, two projects ─────────────────────────────────────── */
    await typeInGuest(app, 'In orchard run the shell command "sleep 15" and then write the word hi in a.txt. In beacon run the shell command "sleep 60" and then write the word hi in b.txt.')
    await until(async () => (await state('orchard')) === 'works' && (await state('beacon')) === 'works', TURN, 'two orders on the board')
    check('each project has its own order, and the board counts them', (await page.locator('.mb-sum').innerText()) === '2 at work', await page.locator('.mw-captain').innerText())
    await until(async () => (await card('orchard').locator('.mb-words').innerText()) !== 'No words yet', 60_000, 'the last words of the agent').catch(() => null)
    const words = await card('orchard').locator('.mb-words').innerText()
    check('the board has the last words of the agent', words !== 'No words yet' && words.length > 3, words)
    await shoot('board-works.png')
    const sent = (await said()).at(-1) ?? ''
    check('the captain says in one sentence that it sent the work', count(sent) <= 15, sent)

    /* ── 2. the first one finishes ────────────────────────────────────────── */
    let n = (await said()).length
    await until(async () => (await state('orchard')) === 'done', TURN, 'the end in orchard')
    const first = await says(n, /orchard/i)
    check('the captain says at once that orchard finished, while beacon works', (await state('beacon')) === 'works', first)
    check('it says it in at most 40 words', count(first) <= 40, `${count(first)} words`)
    const rows = await timeline()
    const notes = rows.filter((r) => r.id.startsWith('harness-note-'))
    check('the note of the app is in the chat, and the user does not see it', notes.length > 0 && notes.every((r) => !r.seen) && rows.some((r) => r.seen), `${notes.length} notes`)
    for (const [w, h] of [[1080, 720], [1720, 1000], [1440, 900]]) {
      await size(w, h)
      await shoot(`board-${w}.png`)
    }

    /* ── 3. a restart in the middle ───────────────────────────────────────── */
    await idle()
    n = (await said()).length
    await app.close()
    await launch()
    await page.waitForSelector('.lane-captain', { timeout: 30_000 })
    await until(async () => existsSync(path.join(dirs.beacon, 'b.txt')), TURN, 'b.txt')
    check('the work goes on after a restart, with no project open', (await page.locator('.mw').count()) === 0)
    await until(async () => (await orderIn('beacon')).status === 'completed', TURN, 'the end in beacon')
    await openCaptain()
    const second = await says(n, /beacon/i)
    await idle()
    await page.waitForTimeout(10_000)
    const after = (await said()).slice(n)
    check('the captain says one time that beacon finished', after.length === 1 && count(second) <= 50, after.join(' // '))
    check('the captain did none of the work itself', !existsSync(path.join(ud, 'captain/a.txt')) && !existsSync(path.join(ud, 'captain/b.txt')))

  } else {
    /* ── 4. a question of an agent ────────────────────────────────────────── */
    let n = (await said()).length
    await typeInGuest(app, 'In harbor: ask me with your question tool if the door must be blue or green, and then write my answer in door.txt. In orchard: run the shell command "sleep 240" and then write the word hi in c.txt.')
    await until(async () => (await state('harbor')) === 'needs', TURN, 'the question on the board')
    check('what needs the user is on top of the board', (await page.locator('.mb-card').first().getAttribute('data-state')) === 'needs', await page.locator('.mb-sum').innerText())
    const asks = await until(async () => (await said()).slice(n).filter((t) => !/^sent/i.test(t)).find((t) => /harbor/i.test(t)), TURN, 'the captain to say that harbor asks')
    check('the captain says it in one sentence', count(asks) <= 25, asks)
    await shoot('board-asks.png')
    await idle()
    await card('harbor').locator('.mb-acts button', { hasText: /green/i }).first().click()
    await until(async () => /green/i.test(readFileSync(path.join(dirs.harbor, 'door.txt'), 'utf8')), TURN, 'door.txt')
    check('the answer on the board goes to the agent', true)
    await until(async () => (await state('harbor')) === 'done', TURN, 'the end in harbor')

    /* ── 5. Stop, and 6. a message to an agent that works ─────────────────── */
    await page.waitForTimeout(8000)
    await idle()
    await card('orchard').locator('.mb-head').click()
    await card('orchard').locator('.mb-log li').first().waitFor({ timeout: 60_000 }).catch(() => null)
    await shoot('board-open.png')
    await card('orchard').getByRole('button', { name: 'Open the chat' }).click()
    await until(() => composer(app), 60_000, 'the composer of orchard')
    await page.waitForTimeout(4000)
    const steer = 'Also write the word blue in d.txt.'
    await typeInGuest(app, steer)
    await page.waitForTimeout(6000)
    const mine = (await timeline()).filter((r) => r.text.includes(steer))
    await shoot('steer.png')
    const inPage = await inGuest(app, `document.body.innerText.split(${JSON.stringify(steer)}).length - 1`)
    check('a message to an agent that works shows one time', new Set(mine.map((r) => r.id)).size <= 1 && inPage === 1, `${inPage} on the page, ${mine.length} rows: ${mine.map((r) => r.id).join(', ')}`)
    await openCaptain()
    await idle()
    n = (await said()).length
    if (!(await card('orchard').getByRole('button', { name: 'Stop' }).isVisible().catch(() => false))) await card('orchard').locator('.mb-head').click()
    await card('orchard').getByRole('button', { name: 'Stop' }).click()
    await until(async () => (await state('orchard')) === 'stopped', 60_000, 'the stop of orchard')
    await page.waitForTimeout(12_000)
    check('Stop on the board stops the agent, and the captain does not repeat it', (await said()).length === n && !existsSync(path.join(dirs.orchard, 'c.txt')), (await said()).slice(n).join(' // '))
    await shoot('board-stopped.png')

    /* ── 7. the list of projects ──────────────────────────────────────────── */
    await typeInGuest(app, 'Take beacon off my list of projects.')
    const names = () => page.locator('.mw-project-name').allInnerTexts()
    await until(async () => !(await names()).includes('beacon'), TURN, 'beacon to leave the list')
    await shoot('list-undo.png')
    await page.locator('.toast, [role="status"]').getByRole('button', { name: 'Undo' }).click()
    await until(async () => (await names()).includes('beacon'), 30_000, 'beacon to come back')
    check('the captain takes a project off the list, and Undo puts it back in its place', (await names()).join() === 'orchard,beacon,harbor', (await names()).join(', '))
    await idle()
    check('its folder is still there', existsSync(path.join(dirs.beacon, 'README.md')))
  }
} catch (err) {
  check('the check ran to the end', false, err?.message ?? String(err))
  await shoot('failure.png').catch(() => undefined)
  console.log((await said().catch(() => [])).map((s) => `     captain: ${s}`).join('\n'))
} finally {
  await app?.close().catch(() => undefined)
  await new Promise((r) => setTimeout(r, 6000))
  let left = ''
  try {
    left = execFileSync('pgrep', ['-f', BASE], { encoding: 'utf8' }).trim()
  } catch {
    // Nothing runs.
  }
  check('no process of the check runs at the end', !left, left)
  if (!process.env.T3_CHECK_KEEP) await fs.rm(BASE, { recursive: true, force: true })
}

const failed = results.filter((r) => !r).length
console.log(`${PART}: ${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
