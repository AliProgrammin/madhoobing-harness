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
await page.fill('[aria-label="New project"] input[type="text"], [aria-label="New project"] input:not([type])', 'q3-launch')
await page.click('.btn:has-text("Market")')
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Create project' && !b.disabled))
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
const { spawnSync } = await import('node:child_process')
const terminal = spawnSync('herdr', ['pane', 'list'], { encoding: 'utf8' })
const terminalAvailable = terminal.status === 0
if (!terminalAvailable && terminal.error?.code !== 'ENOENT' && !terminal.stderr?.includes('server_not_running')) {
  throw new Error(terminal.stderr || terminal.error?.message || 'Could not check the terminal workspace')
}
if (!terminalAvailable) console.log('SKIP optional terminal workspace: herdr is not running')
const results = [
  ['the folder exists', await has('.')],
  ['it has the ticket tree', await has('.factory/tickets/todo')],
  ['it has the factory shim', await has('factory')],
  ['it has AGENTS.md', await has('AGENTS.md')],
  ['it has the skills', await has('.claude/skills/grill')],
  ['it has a CLAUDE.md importing the agreement', (await fs.readFile(path.join(made, 'CLAUDE.md'), 'utf8').catch(() => '')).includes('@AGENTS.md')],
  ['its kind was declared', /kind:\s*market/.test(memory)],
  ['it selected the marketing template', /^template: marketing$/m.test(await fs.readFile(path.join(made, '.factory/config'), 'utf8'))],
  ['it has marketing setup and operations', await has('.claude/skills/marketing-setup/SKILL.md') && await has('.claude/skills/marketing-operations/SKILL.md')],
  ['it carries event and analytics skills', await has('.claude/skills/events/SKILL.md') && await has('.claude/skills/analytics/SKILL.md')],
  ['it has no company context before setup', !(await has('.agents/product-marketing.md'))],
  ['it does not require the plan review service', !(await has('.claude/skills/plan-review'))],
  ['the app opened it', (await page.locator('.pj').count()) === 1],
  ['it is a git repository with a first commit', /Scaffold from the harness/.test(gitLog)],
  ['marketing does not install software dependencies', !(await has('package.json')) && !(await has('package-lock.json'))],
  // An optional skill is off unless it is ticked, and off has to mean the words go too.
  ['the optional skill is not installed', !(await has('.claude/skills/unslop'))],
  ['nor is it in the agreement', !/## Unslop|`unslop`/.test(await fs.readFile(path.join(made, 'AGENTS.md'), 'utf8'))],
  ...(terminalAvailable ? [['herdr has a workspace in it', terminal.stdout.includes(await fs.realpath(made))]] : []),
]
for (const [name, pass] of results) console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}`)

// ── taking over a repository that already exists ────────────────────────────
// The bar is that nothing of theirs moves. A brownfield project is real work.
const brown = await fs.mkdtemp(path.join(os.tmpdir(), 'brown-'))
await fs.writeFile(path.join(brown, 'README.md'), '# Their readme\nDo not touch.\n')
await fs.writeFile(path.join(brown, 'AGENTS.md'), '# Their agreement\nAlready here.\n')
await fs.mkdir(path.join(brown, 'src'), { recursive: true })
await fs.writeFile(path.join(brown, 'src/app.ts'), 'export const x = 1\n')

await page.click('[aria-label="All projects"]')
await page.waitForTimeout(500)
await app.evaluate(({ dialog }, dir) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
}, brown)
await page.click('.topbar .btn-primary')
await page.waitForSelector('[aria-label="New project"]')
await page.click('.seg button:has-text("Take over an existing one")')
await page.click('.btn:has-text("Browse")')
await page.waitForTimeout(600)
// Tick the optional skill on this one, so the same dialog is proven both ways.
await page.locator('[aria-label="New project"] .pick:has-text("unslop") input').check()
await page.click('.btn-primary:has-text("Add the harness")')
await page.waitForTimeout(9000)

const brownHas = async (rel) => !!(await fs.stat(path.join(brown, rel)).catch(() => null))
const theirAgents = await fs.readFile(path.join(brown, 'AGENTS.md'), 'utf8').catch(() => '')
const theirReadme = await fs.readFile(path.join(brown, 'README.md'), 'utf8').catch(() => '')
for (const row of [
  ['an existing repo gets the ticket tree', await brownHas('.factory/tickets/todo')],
  ['it gets the factory shim', await brownHas('factory')],
  ['it gets the skills', await brownHas('.claude/skills/grill')],
  ['their AGENTS.md is left alone', theirAgents.includes('Their agreement')],
  ['their README is left alone', theirReadme.includes('Do not touch')],
  ['their source is untouched', await brownHas('src/app.ts')],
  ['a ticked skill is installed', await brownHas('.claude/skills/unslop')],
  ['and its words are in the agreement', /## Unslop/.test(await fs.readFile(path.join(brown, '.factory/working-agreement.md'), 'utf8'))],
  // Claude Code reads CLAUDE.md, so without this the agreement reaches every agent but Claude.
  ['Claude Code is pointed at the agreement', (await fs.readFile(path.join(brown, 'CLAUDE.md'), 'utf8').catch(() => '')).includes('working-agreement.md')],
  ['their AGENTS.md points at it too', theirAgents.includes('working-agreement.md')],
  ['the app opened it', (await page.locator('.pj').count()) === 1],
]) {
  results.push(row)
  console.log(`${row[1] ? 'ok  ' : 'FAIL'} ${row[0]}`)
}
await page.screenshot({ path: '.factory/artifacts/e2e/22-brownfield.png' })

// ── removing the harness, then adopting a current one ───────────────────────
// A project vendors its CLI on the day it is adopted, so an old one has no `uninstall`
// in it at all. Removal has to come from the app's own harness, and the way to prove
// that is to take the project's copy away entirely first.
for (const dir of [made, brown]) await fs.rm(path.join(dir, '.factory/cli.mjs'), { force: true })

await page.click('[aria-label="All projects"]')
await page.waitForTimeout(600)
const lane = page.locator('.lane').first()
await lane.locator('.lane-head').click()
await page.waitForSelector('.lane-drawer .drawer-actions', { timeout: 5000 })
await lane.locator('.drawer-actions .btn:has-text("Remove")').click()
await page.waitForSelector('[aria-label="Remove project"]')
await page.waitForTimeout(1200)
await page.screenshot({ path: '.factory/artifacts/e2e/23-remove.png' })
const listed = await page.locator('[aria-label="Remove project"] .mono').innerText().catch(() => '')
const removedFor = (await page.locator('[aria-label="Remove project"] b').innerText()).replace('Remove ', '')
for (const row of [
  ['removing shows what it would take', /\.factory/.test(listed), listed.split('\n')[0]],
]) { results.push([row[0], row[1]]); console.log(`${row[1] ? 'ok  ' : 'FAIL'} ${row[0]}${row[2] ? ' — ' + row[2] : ''}`) }

await page.locator('[aria-label="Remove project"] .btn:has-text("Remove")').last().click()
await page.waitForTimeout(6000)

const gone = removedFor.includes('q3-launch') ? made : brown
const stillThere = async (rel) => !!(await fs.stat(path.join(gone, rel)).catch(() => null))
for (const row of [
  ['the harness is gone from disk', !(await stillThere('.factory'))],
  ['the shim is gone too', !(await stillThere('factory'))],
  ['the project itself is still there', await stillThere('.')],
]) { results.push(row); console.log(`${row[1] ? 'ok  ' : 'FAIL'} ${row[0]}`) }

// And a current harness can go straight back in.
const { execFileSync: run2 } = await import('node:child_process')
run2('node', [path.join(ROOT, 'resources/harness/bin/factory.mjs'), 'init', gone], { stdio: 'ignore' })
for (const row of [
  ['it can be adopted again', !!(await fs.stat(path.join(gone, '.factory/tickets/todo')).catch(() => null))],
  ['and gets the current CLAUDE.md', (await fs.readFile(path.join(gone, 'CLAUDE.md'), 'utf8').catch(() => '')).includes('@')],
]) { results.push(row); console.log(`${row[1] ? 'ok  ' : 'FAIL'} ${row[0]}`) }

await fs.rm(brown, { recursive: true, force: true })

// Every project this test opened got its own herdr session, named after it, and each one
// outlives the app by design. Left behind they accumulate, one per run, all pointing at
// folders that are about to be deleted.
for (const dir of [made, brown]) {
  try {
    execFileSync('herdr', ['--session', path.basename(dir), 'server', 'stop'], { stdio: 'ignore' })
  } catch { /* it may never have started */ }
  await fs.rm(path.join(os.homedir(), '.config/herdr/sessions', path.basename(dir)), {
    recursive: true,
    force: true,
  })
}
await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(parent, { recursive: true, force: true })
process.exit(results.every(([, p]) => p) ? 0 : 1)
