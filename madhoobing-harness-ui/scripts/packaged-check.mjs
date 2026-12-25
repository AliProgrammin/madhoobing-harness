// The packed app, not the source tree. Paths move when everything is inside an asar, so this check runs
// the real .app and looks at what breaks there: the signature, the terminal, the Office editor, and the
// harness that the app puts in a new project.
//   node scripts/packaged-check.mjs [path to Harness.app]
import { _electron as electron } from 'playwright'
import { existsSync, promises as fs } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { utils, write } from 'xlsx'
import { OFFICE, dataFolder, git, makeFixture, removeFixture, results, ROOT } from './_fixture.mjs'

const bundle = path.resolve(process.argv[2] ?? path.join(ROOT, 'dist/mac-arm64/Harness.app'))
const { check, end } = results()

const signed = spawnSync('codesign', ['--verify', '--deep', '--strict', bundle], { encoding: 'utf8' })
check('the signature is good', signed.status === 0, signed.stderr.trim())
// codesign writes its display output to stderr.
const signature = spawnSync('codesign', ['--display', '--verbose=4', bundle], { encoding: 'utf8' }).stderr
check('it is signed as this app', /^Identifier=dev\.madhoob\.harness$/m.test(signature))

// electron-builder can drop files with a dot in front: compare the names and the text.
const lean = path.join(bundle, 'Contents/Resources/lean')
const diff = spawnSync('diff', ['-rq', path.join(ROOT, 'resources/lean'), lean], { encoding: 'utf8' })
check('the harness ships complete', diff.status === 0, diff.stdout.trim().split('\n')[0])
const office = existsSync(path.join(OFFICE, 'server.mjs'))
if (office) {
  const d = spawnSync('diff', ['-rq', OFFICE, path.join(bundle, 'Contents/Resources/office')], { encoding: 'utf8' })
  check('the Office editor ships complete', d.status === 0, d.stdout.trim().split('\n')[0])
}
const scratch = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pkg-')))
const made = path.join(scratch, 'made')
execFileSync(path.join(bundle, 'Contents/MacOS/Harness'), [path.join(lean, '.harness/install.mjs'), made], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'pipe' })
git(made, 'init', '-q')
const test = spawnSync(process.execPath, ['--test', '.harness/test/harness.test.mjs'], { cwd: made, encoding: 'utf8' })
check('a project made by the packed harness passes its own tests', test.status === 0, test.stdout.match(/^(?:#|ℹ) pass \d+/m)?.[0] ?? test.stdout.slice(-200))

const fx = await makeFixture({ name: 'packed' })
await fx.put('prices.xlsx', write({ SheetNames: ['Pens'], Sheets: { Pens: utils.aoa_to_sheet([['Pen', 'Price'], ['Blue pen', 3]]) } }, { type: 'buffer', bookType: 'xlsx' }))
const ud = await dataFolder(fx)
let app
try {
  app = await electron.launch({
    executablePath: path.join(bundle, 'Contents/MacOS/Harness'),
    args: [],
    env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud, INTERROGATOR_BIN: '/usr/bin/false', INTERROGATOR_BROWSER: 'none' },
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(20_000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.locator('.lane', { hasText: 'packed' }).locator('.lane-more').click()
  await page.locator('.lane[data-open="true"] .drawer-actions .btn-primary').click()
  await page.locator('.mw-stage-tab', { hasText: 'Work' }).click()
  await page.locator('.mw-work-title', { hasText: 'A buyer pays by card' }).waitFor()
  check('it reads the slices of a project', true)
  // node-pty is the one part that the packing often breaks.
  await page.keyboard.press('Control+Backquote')
  await page.locator('.mw-drawer .xterm').waitFor()
  const text = async () => (await page.locator('.xterm-screen').first().innerText()).replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 50 && !(await text()).includes('packed'); i++) await page.waitForTimeout(200)
  check('the terminal runs', (await text()).includes('packed'), (await text()).slice(0, 60))
  if (office) {
    await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()
    await page.locator('.fx .tnode[title="prices.xlsx"]').click()
    const cell = page.locator('.fx .office iframe').contentFrame().locator('[data-ref="A2"]', { hasText: 'Blue pen' })
    check('a sheet opens in the Office editor', await cell.waitFor().then(() => true, () => false))
  } else console.log('skip the Office editor: this app has no copy of it')
  check('no error in the page', errors.length === 0, errors.slice(0, 2).join(' | '))
} catch (e) {
  check('the check ran to its end', false, e.message.split('\n').slice(0, 3).join(' '))
} finally {
  await app?.close().catch(() => app.process().kill('SIGKILL'))
  await removeFixture(fx)
  for (const d of [ud, scratch]) await fs.rm(d, { recursive: true, force: true })
}
end()
