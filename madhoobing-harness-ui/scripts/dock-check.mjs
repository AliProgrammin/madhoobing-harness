// The dock, against a real herdr. It must be a genuine terminal: the project's own herdr
// session, running live, able to answer an interactive prompt with arrow keys.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = process.cwd()
const fx = await makeFixture(ROOT)
const project = fx.dir
const session = fx.session
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'hd-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: session, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

// A herdr session keeps the environment it was born with, so a leftover one from an
// earlier run would answer for that run and not this one.
try { execFileSync('herdr', ['--session', session, 'server', 'stop'], { stdio: 'ignore' }) } catch { /* none running */ }

// Reproduce a named session whose restored workspace starts at home. The app must
// attach to the project, not assume its client's cwd changes this existing server.
const serverEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('CLAUDE_') && key !== 'NO_COLOR'))
const server = spawn('herdr', ['--session', session, 'server'], {
  cwd: os.homedir(), env: serverEnv, stdio: 'ignore',
})
const listPanes = () => JSON.parse(execFileSync('herdr', ['--session', session, 'pane', 'list'], { encoding: 'utf8' })).result.panes
for (let i = 0; i < 50; i++) {
  try { listPanes(); break } catch {}
  await new Promise((r) => setTimeout(r, 100))
}
execFileSync('herdr', ['--session', session, 'workspace', 'create', '--cwd', os.homedir(), '--label', 'home', '--focus'])
const originalPane = listPanes()[0].pane_id

// This script is launched from a Claude Code session, so the app inherits CLAUDE_CODE_*
// exactly as it does when a person starts it that way. That is the condition under test.
const app = await electron.launch({ args: [ROOT], env: { ...process.env, NO_COLOR: '1', HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(1000)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.dock')
await page.waitForTimeout(4000)

check('the dock renders a terminal', (await page.locator('.dock .xterm').count()) === 1)
const projectPane = listPanes().find((p) => p.focused)
check('a restored home workspace does not replace the project folder', projectPane.cwd === project, projectPane.cwd)
await page.locator('.dock .term-host').click()
await page.keyboard.press('Control+b')
await page.keyboard.press('c')
await page.waitForTimeout(400)
await page.keyboard.press('Enter')
await page.waitForTimeout(1200)
const newPane = listPanes().find((p) => p.focused)
check('a new terminal tab starts in the project folder', newPane.pane_id !== projectPane.pane_id && newPane.cwd === project, newPane.cwd)
if (newPane.pane_id !== projectPane.pane_id) execFileSync('herdr', ['--session', session, 'tab', 'close', newPane.tab_id])
await page.waitForTimeout(500)
const workspaceCount = new Set(listPanes().map((p) => p.workspace_id)).size
const shown = () => page.locator('.dock .xterm-screen').innerText()
check("herdr's own interface is on screen", /herdr|workspace|\$|%/i.test(await shown()), (await shown()).replace(/\s+/g, ' ').slice(0, 70))
await page.screenshot({ path: '../.factory/artifacts/e2e/15-dock-terminal.png' })

// The host clips what does not fit, so a grid wider or taller than the host loses its last
// column or row with nothing to say so.
const fit = await page.evaluate(() => {
  const host = document.querySelector('.dock .term-host').getBoundingClientRect()
  const grid = document.querySelector('.dock .xterm-screen').getBoundingClientRect()
  return { right: grid.right - host.right, bottom: grid.bottom - host.bottom }
})
check('the terminal grid fits inside the visible dock', fit.right <= 0 && fit.bottom <= 0, `overflow right ${fit.right}px, bottom ${fit.bottom}px`)

// It is a terminal, so type into it the way a person would.
const marker = 'realterm' + Math.floor(Date.now() / 1000)
// herdr opens with a shell pane focused, so typing lands there without any setup.
await page.locator('.dock .term-host').click()
// Reset the line with Ctrl-C, not a lone Escape. herdr holds an escape and flushes it late
// under load, so the shell reads a raw ESC and the next keys become Meta chords. Ctrl-C is
// passed through and clears the line, so the marker below is typed onto a clean prompt.
await page.keyboard.press('Control+c')
await page.waitForTimeout(900)
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type(`echo ${marker}`, { delay: 30 })
await page.keyboard.press('Enter')
await page.waitForTimeout(3000)
const screen = await shown()
check('typing goes to the real shell', screen.includes(marker), screen.replace(/\s+/g, ' ').slice(-90))
await page.screenshot({ path: '../.factory/artifacts/e2e/16-dock-typed.png' })

// An agent in here is its own session. Inheriting CLAUDE_CODE_CHILD_SESSION from whatever
// launched the app turns its transcript off, which is discovered only when someone goes
// looking for a transcript that was never written.
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type("echo leaked:$(env | grep -c '^CLAUDE_')", { delay: 20 })
await page.keyboard.press('Enter')
await page.waitForTimeout(2500)
const env = await shown()
check(
  'the app does not leak its own Claude Code session into agents',
  /leaked:0\b/.test(env),
  (env.match(/leaked:\d+/g) || ['(no answer)']).join(' '),
)

// A log setting in the parent must not suppress colors in the interactive child.
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type("node -e 'console.log(\"color-disabled:\" + (\"NO_COLOR\" in process.env)); console.log(\"color-depth:\" + process.stdout.getColorDepth())'", { delay: 10 })
await page.keyboard.press('Enter')
await page.waitForTimeout(2500)
const colorEnv = await shown()
check('automation does not disable interactive colors', /color-disabled:false\b/.test(colorEnv))
check('the terminal supports at least 256 colors', /color-depth:(8|24)\b/.test(colorEnv))

// A url printed in the terminal is the main thing worth clicking in there.
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type('echo http://127.0.0.1:4387/', { delay: 20 })
await page.keyboard.press('Enter')
await page.waitForTimeout(2500)
const spot = await page.evaluate(() => {
  // A narrow dock wraps the typed command, so `echo http://…` can split as `echo ht` and
  // `tp://…4387/` - a plain-text fragment, not a link. Click the span that holds the whole
  // url (the echoed output line, which xterm marks up as one link), not any span with 4387.
  const spans = [...document.querySelectorAll('.dock .xterm-rows span')]
  const hit =
    spans.find((s) => s.textContent && s.textContent.includes('http://127.0.0.1:4387')) ??
    spans.filter((s) => s.textContent && s.textContent.includes('4387')).pop()
  if (!hit) return null
  const r = hit.getBoundingClientRect()
  // The row span pads the url with trailing spaces to the pane width, so its centre lands past
  // the url on empty cells. The font is monospace, so aim at the middle of the url's own
  // characters instead - otherwise the click misses the link and nothing opens.
  const url = hit.textContent.match(/https?:\/\/\S+/)
  const frac = url ? (url.index + url[0].length / 2) / hit.textContent.length : 0.5
  return { x: r.x + r.width * frac, y: r.y + r.height / 2 }
})
if (spot) {
  await page.mouse.click(spot.x, spot.y)
  await page.waitForTimeout(2500)
  const bar = await page.inputValue('.url input').catch(() => '')
  check('clicking a url in the terminal opens it here', bar.startsWith('http://127.0.0.1:4387'), bar || '(empty)')
  await page.screenshot({ path: '../.factory/artifacts/e2e/20-terminal-link.png' })
} else {
  check('clicking a url in the terminal opens it here', false, 'no url on screen')
}

// The wheel belongs to the focused application. Herdr uses it for shell history and Claude
// Code uses it for earlier conversation messages. xterm's own duplicate history stays off.
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type('seq 1 300', { delay: 10 })
await page.keyboard.press('Enter')
await page.waitForTimeout(3000)
const paneScroll = () =>
  JSON.parse(execFileSync('herdr', ['--session', session, 'pane', 'list'], { encoding: 'utf8' }))
    .result.panes.find((p) => p.focused).scroll
const rested = paneScroll()
const hostBox = await page.locator('.dock .term-host').boundingBox()
for (let i = 0; i < 6; i++) {
  await page.mouse.move(hostBox.x + hostBox.width / 2, hostBox.y + hostBox.height / 2)
  await page.mouse.wheel(0, -240)
  await page.waitForTimeout(200)
}
const scrolled = paneScroll()
check('herdr keeps scrollback to scroll through', rested.max_offset_from_bottom > 100, `${rested.max_offset_from_bottom} lines`)
check(
  'the wheel reaches the focused pane',
  scrolled.offset_from_bottom > 0,
  `offset ${rested.offset_from_bottom} -> ${scrolled.offset_from_bottom}`,
)
const outerScroll = await page.evaluate(() => {
  const viewport = document.querySelector('.dock .xterm-viewport')
  const terminal = document.querySelector('.dock .xterm')
  return {
    top: viewport?.scrollTop ?? -1,
    extra: viewport && terminal ? viewport.scrollHeight - terminal.clientHeight : -1,
  }
})
check(
  'xterm does not keep a second history of herdr redraws',
  outerScroll.top === 0 && outerScroll.extra <= 1,
  `scrollTop ${outerScroll.top}, extra height ${outerScroll.extra}`,
)
await page.screenshot({ path: '../.factory/artifacts/e2e/21-dock-scroll.png' })
for (let i = 0; i < 10; i++) {
  await page.mouse.wheel(0, 240)
  await page.waitForTimeout(160)
}
check('scrolling down returns to the live view', paneScroll().offset_from_bottom === 0)

// Reattaching used to replay every byte herdr had printed, which painted its interface
// over itself. What comes back now is one frame, so the sidebar appears exactly once.
await page.click('[aria-label="All projects"]')
await page.waitForSelector('.lane', { timeout: 10000 })
await page.waitForTimeout(600)
// The lane remembers whether its drawer was open, so open it only when it is shut.
if (!(await page.locator('.drawer-actions').count())) await page.click('.lane-head')
await page.waitForSelector('.drawer-actions .btn-primary', { timeout: 10000 })
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.dock .xterm')
await page.waitForTimeout(3500)
const back = (await shown()).replace(/\s+/g, ' ')
check('reattaching reuses the project workspace', new Set(listPanes().map((p) => p.workspace_id)).size === workspaceCount)
check('the original home pane stays alive', listPanes().some((p) => p.pane_id === originalPane))
check(
  'reattaching redraws rather than replaying',
  (back.match(/spaces/g) || []).length <= 1,
  `"spaces" appears ${(back.match(/spaces/g) || []).length} time(s)`,
)
await page.screenshot({ path: '../.factory/artifacts/e2e/24-dock-reattach.png' })

// The wheel after a reattach is the real test of the attach: the new xterm only knows
// herdr owns the mouse if the attach told it so. A reused client never says it again,
// and the fallback - the wheel typing arrow keys into the agent - is what this catches.
const backBox = await page.locator('.dock .term-host').boundingBox()
for (let i = 0; i < 6; i++) {
  await page.mouse.move(backBox.x + backBox.width / 2, backBox.y + backBox.height / 2)
  await page.mouse.wheel(0, -240)
  await page.waitForTimeout(200)
}
check(
  'the wheel still scrolls after reattaching',
  paneScroll().offset_from_bottom > 0,
  `offset ${paneScroll().offset_from_bottom}`,
)
for (let i = 0; i < 10; i++) {
  await page.mouse.wheel(0, 240)
  await page.waitForTimeout(160)
}
check('and returns to the live view', paneScroll().offset_from_bottom === 0)

// The session outlives the window: that is the whole reason herdr owns the processes.
const sock = path.join(os.homedir(), '.config/herdr/sessions', session, 'herdr.sock')
check("the project has its own herdr session", await fs.stat(sock).then(() => true).catch(() => false), sock.split('/').slice(-3).join('/'))

await app.close().catch(() => app.process().kill('SIGKILL'))
await new Promise((r) => setTimeout(r, 1500))
const alive = await fs.stat(sock).then(() => true).catch(() => false)
check('closing the app leaves the session running', alive)

await removeFixture(fx)
if (server.exitCode === null) await new Promise((resolve) => server.once('exit', resolve))
await fs.rm(ud, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} dock checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
