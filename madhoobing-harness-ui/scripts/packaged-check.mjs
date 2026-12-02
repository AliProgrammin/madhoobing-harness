// The packaged app, not the source tree. Paths shift once everything is inside an asar
// and the resources move, so this runs the real .app and checks the things that break:
// the native terminal binding, the embedded harness, and reading a project off disk.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { stopSession } from './_fixture.mjs'
import { closeApp, openProject, waitForApp } from './_open.mjs'
import assert from 'node:assert/strict'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd()
const APP = path.join(ROOT, 'dist/mac-arm64/Harness.app/Contents/MacOS/Harness')
const bundle = path.resolve(APP, '../../..')
execFileSync('codesign', ['--verify', '--deep', '--strict', bundle], { stdio: 'pipe' })
const identity = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleIdentifier', path.join(bundle, 'Contents/Info.plist')], { encoding: 'utf8' }).trim()
assert.equal(identity, 'dev.madhoob.harness')
// codesign writes its display output to stderr. Assert the signing identity too.
const signature = spawnSync('codesign', ['--display', '--verbose=4', bundle], { encoding: 'utf8' })
assert.equal(signature.status, 0, signature.stderr)
assert.match(signature.stderr, /^Identifier=dev\.madhoob\.harness$/m)

const bundledCli = path.join(ROOT, 'dist/mac-arm64/Harness.app/Contents/Resources/harness/bin/factory.mjs')

// The probe project is scaffolded fresh by the bundle under test, so this check never
// depends on a scratch project someone may have reset since the last run.
const probe = await fs.mkdtemp(path.join(os.tmpdir(), 'pk-probe-'))
const probeName = `packaged-probe-${path.basename(probe)}`
const project = path.join(probe, probeName)
execFileSync(process.execPath, [bundledCli, 'create', project])
execFileSync(process.execPath, [bundledCli, 'ticket', 'new', 'Probe one', '--project', project])
execFileSync(process.execPath, [bundledCli, 'ticket', 'new', 'Probe two', '--project', project])
execFileSync(process.execPath, [bundledCli, 'ticket', 'move', 'F001', 'done', '--project', project])

const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'pk-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: probeName, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

const app = await electron.launch({
  executablePath: APP,
  args: [],
  env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud },
})
try {
const page = await app.firstWindow()
await waitForApp(page)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.waitForTimeout(2500)

check('the packaged app opens its window', (await page.locator('#app').count()) === 1)
const rows = await page.locator('.pcol .pi .pi-name').allInnerTexts()
check('it reads a real project', rows.length === 1 && rows[0].trim() === probeName, rows.join(', '))

await openProject(page, probeName, { timeout: 10_000 })
await page.waitForSelector('.board .col', { timeout: 10_000 })
await page.waitForTimeout(1200)
// The probe has 1 ticket done (F001) and 1 to do: the Done column must show what the disk says.
const done = page.locator('.board .col').filter({ has: page.locator('.col-title', { hasText: /^Done$/ }) })
const doneText = (await done.count()) ? await done.innerText() : ''
check('the board comes off disk', /Probe one/.test(doneText) && !/Probe two/.test(doneText), doneText.split('\n').join(' · ').slice(0, 60))
check('the CLI runs from inside the bundle', (await page.locator('.card').count()) > 0, `${await page.locator('.card').count()} tickets`)

// node-pty is the one thing asar packaging reliably breaks.
await page.waitForTimeout(5000)
const hasTerminal = (await page.locator('.dock .xterm').count()) === 1
check('the terminal binding loads', hasTerminal)
if (hasTerminal) {
  const shown = await page.locator('.dock .xterm-screen').innerText()
  check('herdr runs in the packaged terminal', shown.trim().length > 10, shown.replace(/\s+/g, ' ').slice(0, 50))
} else check('herdr runs in the packaged terminal', false)

// The embedded harness has to be found at its packaged location.
const cli = path.join(ROOT, 'dist/mac-arm64/Harness.app/Contents/Resources/harness/bin/factory.mjs')
check('the harness ships with the app', await fs.stat(cli).then(() => true).catch(() => false))
// Compared against the repo's embedded copy rather than a count, so adding a skill to the
// harness can never leave this check behind.
const skills = await fs.readdir(path.join(path.dirname(cli), '../templates/basic/.claude/skills')).catch(() => [])
const expected = await fs.readdir(path.join(ROOT, 'resources/harness/templates/basic/.claude/skills')).catch(() => [])
const missing = expected.filter((s) => !skills.includes(s))
check('every skill ships with it', expected.length > 0 && missing.length === 0, missing.length ? `missing ${missing.join(', ')}` : `${skills.length} skills`)

// Shipping the harness is not the same as it working once shipped. The installer strips
// directories that hold nothing but a .gitkeep, which silently produced projects with no
// ticket tree - so the check is a real project made by the copy inside the bundle.
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'pkg-'))
const made = path.join(scratch, 'packaged-create')
let scaffold = ''
try {
  execFileSync(process.execPath, [cli, 'create', made, '--json'], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'pipe',
  })
} catch (err) {
  scaffold = String(err.stdout || err.message).slice(0, 120)
}
const inMade = async (rel) => !!(await fs.stat(path.join(made, rel)).catch(() => null))
check('the bundled harness can scaffold a project', !scaffold, scaffold)
check('and it has its ticket tree', await inMade('.factory/tickets/todo'), 'tickets/todo')
check('and the rest of the tree', (await Promise.all(
  ['.factory/milestones', '.factory/artifacts', '.factory/plans', '.factory/state'].map(inMade),
)).every(Boolean))
// How the agent speaks is a file plus one key in settings.json, and a packaged project
// with neither reads exactly like a working one until you look at the prose.
check('and the output style that says how the agent speaks', await inMade('.claude/output-styles/simple-english.md'))
const packagedSettings = await fs.readFile(path.join(made, '.claude/settings.json'), 'utf8').catch(() => '{}')
check('asked for by name in its settings', JSON.parse(packagedSettings).outputStyle === 'simple-english', packagedSettings.slice(0, 60))
await fs.rm(scratch, { recursive: true, force: true })

await page.screenshot({ path: '../.factory/artifacts/e2e/21-packaged.png' })
check('no console errors', errors.length === 0, errors.slice(0, 2).join(' | '))

} finally {
  await closeApp(app)
  await stopSession(project)
  await fs.rm(ud, { recursive: true, force: true })
  await fs.rm(probe, { recursive: true, force: true })
}
console.log(`\n${checks.filter(Boolean).length}/${checks.length} packaged checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
