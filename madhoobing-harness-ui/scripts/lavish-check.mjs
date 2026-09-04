// Lavish, in the app's terminal. An agent working inside this window must not have the
// system browser thrown at it; the session should appear in the app's own list instead.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = process.cwd()
const fx = await makeFixture(ROOT)
const project = fx.dir
const session = fx.session
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'lv-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: session, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

const artifact = path.join(project, '.lavish', 'nope-probe.html')
await fs.mkdir(path.dirname(artifact), { recursive: true })
await fs.writeFile(artifact, '<title>No-open probe</title><h1>probe</h1>')

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
page.on('console', (m) => m.text().includes('[openUrl]') && console.log('R:', m.text()))
app.process().stdout?.on('data', (d) => { const t = String(d); if (t.includes('[watch')) process.stdout.write('MAIN: ' + t) })
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(1000)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.dock .xterm', { timeout: 15000 })
await page.waitForTimeout(4000)

// Ask, from inside the app's terminal, what Lavish will do about the browser.
//
// A herdr session that has just been started cold takes longer to reach a prompt than one
// already running, so ask until it answers rather than assuming it was listening the first
// time. Typing into a shell that is not up yet is how this check used to fail in a full run
// and pass on its own.
await page.locator('.dock .term-host').click()
// Start from a known-empty prompt. A lone Escape here is the wrong reset: herdr holds the
// key, and under the load of a full check run it flushes the escape late, so the shell reads
// a raw ESC and turns the next keystrokes into emacs Meta chords that mangle the command.
// Ctrl-C is passed straight through and abandons whatever the line held - a partial command,
// or history an earlier script's wheel-scroll recalled - so typing lands on a clean line.
await page.keyboard.press('Control+c')
await page.waitForTimeout(700)
let screen = ''
for (let tries = 0; tries < 6 && !/NOOPEN=1/.test(screen); tries++) {
  await page.keyboard.type(' ', { delay: 40 })
  await page.keyboard.type('echo NOOPEN=$LAVISH_AXI_NO_OPEN UI=$HARNESS_UI', { delay: 20 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(2500)
  screen = await page.locator('.dock .xterm-screen').innerText()
}
check('agents in the app inherit the no-open setting', /NOOPEN=1/.test(screen), screen.replace(/\s+/g, ' ').slice(-70))
check('agents in the app know they are in it', /UI=1/.test(screen))
await page.screenshot({ path: '.factory/artifacts/e2e/17-lavish-env.png' })

// And the same agent's session shows up in the app rather than in a browser.
execFileSync('npx', ['-y', 'lavish-axi', artifact, '--no-open'], { cwd: project, stdio: 'ignore', timeout: 60_000 })
await page.click('[aria-label="All projects"]')
await page.waitForTimeout(4000)
const box = await page.locator('.box-lavish').count()
check('an open session appears on the dashboard', box === 1)
if (box) {
  // The probe artifact lives inside the registered project, so the row must say so - a
  // list of urls with no owner is exactly what made the dashboard hard to act on. Read
  // the probe's own row: a leftover session from an earlier run names the project too,
  // and over the whole box that alone would satisfy this.
  const text = await page.locator('.lav', { hasText: 'No-open probe' }).innerText().catch(() => '')
  check('a session names the project it belongs to', new RegExp(session).test(text), text.replace(/\s+/g, ' ').slice(0, 90))
  check('it names the artifact and its url', /No-open probe/.test(text) && /127\.0\.0\.1/.test(text), text.replace(/\s+/g, ' ').slice(0, 80))
  await page.screenshot({ path: '.factory/artifacts/e2e/18-lavish-sessions.png' })

  // And it is reachable from inside the project, not only from the dashboard.
  // The lane remembers whether its drawer was open, so open it only when it is shut.
  if (!(await page.locator('.drawer-actions').count())) await page.click('.lane-head')
  await page.waitForSelector('.drawer-actions .btn-primary', { timeout: 10000 })
  await page.click('.drawer-actions .btn-primary')
  await page.waitForSelector('.pj', { timeout: 10000 })
  await page.waitForTimeout(1200)
  check('the project header shows its own review session', (await page.locator('.chip-live').count()) >= 1)
  await page.screenshot({ path: '.factory/artifacts/e2e/25-lavish-chip.png' })
  await page.click('[aria-label="All projects"]')
  await page.waitForTimeout(800)

  // Ending it from the app really ends it.
  await page.locator('.lav', { hasText: 'No-open probe' }).locator('.btn-ghost').click()
  await page.waitForTimeout(6000)
  const state = JSON.parse(await fs.readFile(path.join(os.homedir(), '.lavish-axi/state.json'), 'utf8'))
  const mine = Object.values(state.sessions).find((s) => s.file === artifact || s.file.endsWith('nope-probe.html'))
  check('ending it from the app closes the session', !mine || mine.status !== 'open', mine?.status ?? 'gone')
} else {
  check('a session names the project it belongs to', false)
  check('it names the artifact and its url', false)
  check('ending it from the app closes the session', false)
}

// The browser skill: an agent writes a url down, and it opens where the user is looking.
//
// This uses a project of its own. A handoff is consumed by whichever viewer sees it first,
// so testing against a project the real app is also watching is a race with the user's own
// window - and one this test lost, silently, for an afternoon.
const solo = await fs.mkdtemp(path.join(os.tmpdir(), 'solo-'))
// Its herdr session takes this name, so the dock and the cleanup both need it.
const solop = 'handoff-probe'
execFileSync('node', [path.join(ROOT, 'resources/harness/bin/factory.mjs'), 'create', path.join(solo, solop)], { stdio: 'ignore' })
const soloPath = path.join(solo, solop)
const registry = JSON.parse(await fs.readFile(path.join(ud, 'projects.json'), 'utf8'))
registry.push({
  id: crypto.createHash('sha1').update(soloPath).digest('hex').slice(0, 10),
  name: solop, path: soloPath, kind: 'develop', color: '#17C4A0', addedAt: Date.now(),
})
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify(registry, null, 2))

await page.click('[aria-label="All projects"]')
await page.waitForTimeout(600)
await page.reload()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(2500)

const handoff = path.join(soloPath, '.factory', 'state', 'browser.url')
await fs.mkdir(path.dirname(handoff), { recursive: true })
await fs.writeFile(handoff, 'http://127.0.0.1:4387/\n')
console.log('   wrote handoff:', handoff, 'exists:', await fs.stat(handoff).then(() => true).catch(() => false))
await page.waitForTimeout(3500)
console.log('   screen:', (await page.locator('#app').innerText()).replace(/\s+/g, ' ').slice(0, 90))
console.log('   tabs:', await page.locator('.tab').count(), 'selected:', await page.locator('.tab[aria-selected="true"]').innerText().catch(() => 'none'))
const onBrowserTab = (await page.locator('.tab[aria-selected="true"]:has-text("Browser")').count()) === 1
check('a url handed over opens in the app', onBrowserTab)
// Switching tab is not opening. The address bar and the view both have to hold the url,
// or the user lands on a blank browser and has to type it themselves.
const bar = await page.inputValue('.url input').catch(() => '')
check('the address bar holds the url that was handed over', bar.startsWith('http://127.0.0.1:4387'), bar || '(empty)')
const loaded = await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows()[0].contentView.children.map((v) => {
    try { return v.webContents.getURL() } catch { return '' }
  }),
)
check('the page itself is loaded', loaded.some((u) => u.startsWith('http://127.0.0.1:4387')), loaded.join(' '))
const consumed = await fs.stat(handoff).then(() => false).catch(() => true)
check('the handoff file is cleared after use', consumed)
await page.screenshot({ path: '.factory/artifacts/e2e/19-handoff.png' })

// The plan-review skill, typed into the dock.
//
// The commands are the skill's own, run in an agent's terminal rather than by this
// process, because what is under test is the instruction an agent receives. The serve
// deliberately carries no --no-open: the dock's LAVISH_AXI_NO_OPEN=1 is what keeps a
// system browser shut, and passing the flag here would hide it if that ever stopped.
// Still the solo project, for the reason above.
await page.click('.tab:has-text("Board")')
await page.waitForSelector('.dock .xterm', { timeout: 20000 })
await page.waitForTimeout(4000)
const plan = path.join(soloPath, '.factory', 'plans', 'plan.html')
await fs.mkdir(path.dirname(plan), { recursive: true })
await fs.writeFile(plan, '<title>Plan probe</title><body style="background:#111;color:#eee"><h1>plan</h1>')
await page.locator('.dock .term-host').click()
// Clear the line the same way, and for the same reason as above: a leaked ESC here is what
// made this block fail inside the chain and pass alone. Ctrl-C leaves a clean prompt.
await page.keyboard.press('Control+c')
await page.waitForTimeout(900)
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type('npx -y lavish-axi .factory/plans/plan.html', { delay: 20 })
await page.keyboard.press('Enter')

// Serving prints a long block after the url, so the url scrolls out of the visible
// screen. Read the pane's scrollback instead, unwrapped so a narrow dock cannot break
// the url across lines.
// A session left behind by an earlier run answers on an older protocol, which should
// fail this check rather than take the script down before it cleans up.
const readPane = () => {
  try {
    const panes = JSON.parse(execFileSync('herdr', ['--session', solop, 'pane', 'list'], { encoding: 'utf8' })).result.panes
    const id = (panes.find((p) => p.focused) ?? panes[0]).pane_id
    return execFileSync('herdr', ['--session', solop, 'pane', 'read', id, '--source', 'recent-unwrapped', '--lines', '400'], { encoding: 'utf8' })
  } catch { return '' }
}
let planUrl = ''
for (let tries = 0; tries < 30 && !planUrl; tries++) {
  await page.waitForTimeout(2000)
  planUrl = readPane().match(/http:\/\/127\.0\.0\.1:\d+\/session\/[0-9a-f]+/)?.[0] ?? ''
}
check('serving a plan from the dock prints a url', !!planUrl, planUrl || '(none on the pane)')
await page.screenshot({ path: '.factory/artifacts/e2e/26-plan-served.png' })

await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type(`mkdir -p .factory/state && echo "${planUrl}" > .factory/state/browser.url`, { delay: 15 })
await page.keyboard.press('Enter')
await page.waitForTimeout(4000)
check('a plan handed over from the dock opens in the app', (await page.locator('.tab[aria-selected="true"]:has-text("Browser")').count()) === 1)
const planBar = await page.inputValue('.url input').catch(() => '')
check('the address bar holds the plan url', planUrl !== '' && planBar.startsWith(planUrl), planBar || '(empty)')
check('the plan handoff is cleared after use', await fs.stat(handoff).then(() => false).catch(() => true))
await page.screenshot({ path: '.factory/artifacts/e2e/27-plan-handoff.png' })
try { execFileSync('npx', ['-y', 'lavish-axi', 'end', plan], { cwd: soloPath, stdio: 'ignore', timeout: 60_000 }) } catch {}

await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
await removeFixture(fx)
// The solo project got a session of its own, and it outlives the app by design. Left
// behind they accumulate, one per run, all pointing at a folder about to be deleted.
try { execFileSync('herdr', ['session', 'stop', solop], { stdio: 'ignore' }) } catch {}
await fs.rm(path.join(os.homedir(), '.config/herdr/sessions', solop), { recursive: true, force: true })
await fs.rm(path.dirname(artifact), { recursive: true, force: true })
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(solo, { recursive: true, force: true }).catch(() => {})
console.log(`\n${checks.filter(Boolean).length}/${checks.length} lavish checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
