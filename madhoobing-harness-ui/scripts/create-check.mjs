// Creating a project must produce a real harness project on disk, not a folder that
// only looks right in the UI. This drives the dialog and then checks the disk.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'

const ROOT = process.cwd()
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'hc-'))
const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'hp-'))
await fs.writeFile(path.join(ud, 'projects.json'), '[]')

const app = await electron.launch({
  args: [ROOT],
  env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud },
})
// The folder picker is a native dialog, so the test answers it directly.
await app.evaluate(({ dialog }, dir) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
}, parent)

app.process().stdout?.on('data', (d) => process.stdout.write('MAIN: ' + d))
app.process().stderr?.on('data', (d) => process.stdout.write('MAIN-ERR: ' + d))
const page = await app.firstWindow()
page.on('pageerror', (e) => console.log('RENDERER ERROR:', e.message))
page.on('console', (m) => console.log('R:', m.text().slice(0, 160)))
await page.waitForSelector('.empty', { timeout: 15000 })
await page.click('.empty .btn-primary')
await page.waitForSelector('[aria-label="New project"]')
await page.click('.btn:has-text("Browse")')
await page.waitForTimeout(800)
console.log('after browse, folder row reads:', (await page.locator('[aria-label="New project"] .btn').first().innerText()).replace(/\n/g, ' | '))
await page.fill('[aria-label="New project"] input', 'q3-launch')
await page.click('.btn:has-text("Market")')
await page.screenshot({ path: '.factory/artifacts/e2e/13-new-project.png' })
await page.click('.btn-primary:has-text("Create project")')
await page.waitForTimeout(12000)
const dlg = await page.locator('[aria-label="New project"]').count()
if (dlg) console.log('DIALOG SAYS:', (await page.locator('[aria-label="New project"]').innerText()).replace(/\n+/g, ' | '))
await page.waitForSelector('.pj', { timeout: 20000 }).catch(() => {})
await page.waitForTimeout(800)
await page.screenshot({ path: '.factory/artifacts/e2e/14-created.png' })
console.log('SCREEN:', (await page.locator('#app').innerText()).replace(/\n+/g, ' | ').slice(0, 300))

const made = path.join(parent, 'q3-launch')
const has = async (p) => !!(await fs.stat(path.join(made, p)).catch(() => null))
const memory = await fs.readFile(path.join(made, '.factory/memory.md'), 'utf8').catch(() => '')
const gitLog = await (async () => {
  try {
    const { execFileSync } = await import('node:child_process')
    return execFileSync('git', ['log', '--oneline'], { cwd: made, encoding: 'utf8' })
  } catch { return '' }
})()
const results = [
  ['the folder exists', await has('.')],
  ['it has the ticket tree', await has('.factory/tickets/todo')],
  ['it has the factory shim', await has('factory')],
  ['it has AGENTS.md', await has('AGENTS.md')],
  ['it has the skills', await has('.claude/skills/grill')],
  ['its kind was declared', /kind:\s*market/.test(memory)],
  ['the app opened it', (await page.locator('.pj').count()) === 1],
  ['it is a git repository with a first commit', /Scaffold from the harness/.test(gitLog)],
  // The template ships no dependencies, so the proof that npm ran is the lockfile it
  // leaves, never a node_modules folder that would have nothing to put in it.
  ['npm install ran', await has('package-lock.json')],
  ['herdr has a workspace in it', (await import('node:child_process')).execFileSync('herdr', ['pane', 'list'], { encoding: 'utf8' }).includes(await fs.realpath(made))],
]
for (const [name, pass] of results) console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}`)

// The workspace this test made points at a folder about to be deleted.
try {
  const { execFileSync } = await import('node:child_process')
  const panes = JSON.parse(execFileSync('herdr', ['pane', 'list'], { encoding: 'utf8' }))
  const real = await fs.realpath(made)
  for (const w of new Set(panes.result.panes.filter((p) => String(p.cwd || '').startsWith(real)).map((p) => p.workspace_id)))
    execFileSync('herdr', ['workspace', 'close', w], { stdio: 'ignore' })
} catch { /* herdr may be off */ }
await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(parent, { recursive: true, force: true })
process.exit(results.every(([, p]) => p) ? 0 : 1)
