// The dock, against a real herdr. Creates a workspace in a real harness project, opens
// that project in the app, and checks the dock shows the live pane and can talk to it.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd(), LAB = path.resolve(ROOT, '..')
const project = path.join(LAB, 'project9-lxin-lklrg')
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'hd-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: 'project9-lxin-lklrg', path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(1200)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.dock')
await page.waitForTimeout(800)

// With no workspace the dock offers to make one. A project that already has panes is a
// legitimate starting state, so this only asserts when it genuinely starts empty.
const startedEmpty = (await page.locator('.dock .ptab').count()) === 0
check(
  'with no workspace, the dock offers to start an agent',
  !startedEmpty || (await page.locator('.dock .btn:has-text("Start an agent")').count()) === 1,
  startedEmpty ? '' : 'project already had panes',
)
await page.screenshot({ path: '.factory/artifacts/e2e/15-dock-empty.png' })

// make a pane the way the app does, then confirm the dock picks it up
const made = JSON.parse(execFileSync('herdr', ['workspace', 'create', '--cwd', project, '--label', 'project9-lxin-lklrg'], { encoding: 'utf8' }))
const paneId = made.result.root_pane.pane_id
const wsId = made.result.workspace.workspace_id
execFileSync('herdr', ['pane', 'send-text', paneId, 'echo dock-is-live'], { stdio: 'ignore' })
execFileSync('herdr', ['pane', 'send-keys', paneId, 'enter'], { stdio: 'ignore' })
await page.waitForTimeout(2500)

// the app polls project state on its own timer; nudge it the way a user would
await page.click('.tab:has-text("Artifacts")'); await page.waitForTimeout(400)
await page.click('.tab:has-text("Board")'); await page.waitForTimeout(2500)

const tabs = await page.locator('.dock .ptab').count()
check('the dock lists the live pane', tabs > 0, `${tabs} pane tab(s)`)
const term = await page.locator('.dock .term').innerText()
check('the dock shows what the pane printed', term.includes('dock-is-live'), term.trim().split('\n').pop()?.slice(0, 50))
check('the dock has an input to talk to it', (await page.locator('.dock-say input').count()) === 1)
await page.screenshot({ path: '.factory/artifacts/e2e/16-dock-live.png' })

// type into it from the app and read the result back out of herdr
if (await page.locator('.dock-say input').count()) {
  await page.fill('.dock-say input', 'echo typed-from-the-app')
  await page.press('.dock-say input', 'Enter')
  await page.waitForTimeout(4000)
  for (const src of ['visible', 'recent']) {
    const t = execFileSync('herdr', ['pane', 'read', paneId, '--source', src, '--lines', '20'], { encoding: 'utf8' })
    console.log(`   ${src}:`, JSON.stringify(t.replace(/\s+/g, ' ').slice(-140)))
  }
  // `herdr pane read` prints the terminal, not JSON.
  // The dock types into whichever pane is selected, so the proof is that the text landed
  // in one of this project's panes - not that it landed in the one the test made.
  const panes = JSON.parse(execFileSync('herdr', ['pane', 'list'], { encoding: 'utf8' })).result.panes
  const realRoot = await fs.realpath(project)
  const mine = panes.filter((p) => String(p.cwd || '').startsWith(realRoot)).map((p) => p.pane_id)
  const seen = mine.some((id) =>
    ['visible', 'recent'].some((src) =>
      execFileSync('herdr', ['pane', 'read', id, '--source', src, '--lines', '40'], { encoding: 'utf8' })
        .includes('typed-from-the-app'),
    ),
  )
  check('typing in the dock reaches the real pane', seen, `checked ${mine.length} pane(s)`)
} else check('typing in the dock reaches the real pane', false)

execFileSync('herdr', ['workspace', 'close', wsId], { stdio: 'ignore' })
await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
await fs.rm(ud, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} dock checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
