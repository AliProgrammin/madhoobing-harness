// Reproduce the reported breakage: scrolling the claude pane in the dock garbles.
// The test of truth: after scrolling, xterm's painted screen must hold the same lines
// herdr says are on screen. Screenshots land in ../.factory/artifacts/e2e/ for eyes.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd(), LAB = path.resolve(ROOT, '..')
const project = path.join(LAB, 'project9-lxin-lklrg')
const session = 'project9-lxin-lklrg'
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'sr-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: session, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

try { execFileSync('herdr', ['--session', session, 'server', 'stop'], { stdio: 'ignore' }) } catch {}

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(1000)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.dock .xterm', { timeout: 15000 })
await page.waitForTimeout(4000)

const paneId = () =>
  JSON.parse(execFileSync('herdr', ['--session', session, 'pane', 'list'], { encoding: 'utf8' }))
    .result.panes.find((p) => p.focused)?.pane_id
const herdrScreen = (p) =>
  execFileSync('herdr', ['--session', session, 'pane', 'read', p, '--lines', '60'], { encoding: 'utf8' })
const xtermScreen = () => page.locator('.dock .xterm-screen').innerText()

// start claude in the focused pane and make a long transcript
await page.locator('.dock .term-host').click()
await page.keyboard.press('Escape')
await page.waitForTimeout(900)
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type('claude --dangerously-skip-permissions', { delay: 15 })
await page.keyboard.press('Enter')
await page.waitForTimeout(12000)
await page.keyboard.type('print the numbers 1 to 150 one per line with a bash loop, no commentary', { delay: 8 })
await page.keyboard.press('Enter')
await page.waitForTimeout(30000)
await page.screenshot({ path: '../.factory/artifacts/e2e/26-scroll-before.png' })

const host = await page.locator('.dock .term-host').boundingBox()
const mid = [host.x + host.width / 2, host.y + host.height / 2]

// wheel up a lot, like a person hunting for something
for (let i = 0; i < 12; i++) {
  await page.mouse.move(mid[0], mid[1])
  await page.mouse.wheel(0, -240)
  await page.waitForTimeout(150)
}
await page.waitForTimeout(1500)
await page.screenshot({ path: '../.factory/artifacts/e2e/27-scroll-up.png' })
const p = paneId()
const truthUp = herdrScreen(p)
const paintedUp = await xtermScreen()

// compare: every non-trivial herdr line should be painted somewhere in xterm's screen
const norm = (s) => s.replace(/\s+/g, ' ').trim()
const missing = truthUp.split('\n').map(norm).filter((l) => l.length > 12)
  .filter((l) => !norm(paintedUp).includes(l))
console.log('after wheel-up: herdr lines missing from xterm paint:', missing.length)
for (const m of missing.slice(0, 6)) console.log('  missing:', m.slice(0, 90))

// wheel down and also keep output flowing while scrolling - the tearing case
for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(120) }
await page.waitForTimeout(1000)
await page.keyboard.type('now print 150 down to 1, no commentary', { delay: 8 })
await page.keyboard.press('Enter')
await page.waitForTimeout(4000)
// scroll against the stream
for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(130) }
await page.waitForTimeout(12000)
await page.screenshot({ path: '../.factory/artifacts/e2e/28-scroll-against-stream.png' })
const truthMid = herdrScreen(p)
const paintedMid = await xtermScreen()
const missing2 = truthMid.split('\n').map(norm).filter((l) => l.length > 12)
  .filter((l) => !norm(paintedMid).includes(l))
console.log('after scrolling against live output: herdr lines missing from xterm paint:', missing2.length)
for (const m of missing2.slice(0, 6)) console.log('  missing:', m.slice(0, 90))

// settle and final compare
for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(100) }
await page.waitForTimeout(2500)
await page.screenshot({ path: '../.factory/artifacts/e2e/29-scroll-settled.png' })
const truthEnd = herdrScreen(p)
const paintedEnd = await xtermScreen()
const missing3 = truthEnd.split('\n').map(norm).filter((l) => l.length > 12)
  .filter((l) => !norm(paintedEnd).includes(l))
console.log('settled: herdr lines missing from xterm paint:', missing3.length)
for (const m of missing3.slice(0, 6)) console.log('  missing:', m.slice(0, 90))

await page.keyboard.type('/exit', { delay: 30 })
await page.keyboard.press('Enter')
await page.waitForTimeout(2500)
await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
try { execFileSync('herdr', ['--session', session, 'server', 'stop'], { stdio: 'ignore' }) } catch {}
await fs.rm(ud, { recursive: true, force: true })
