// The try-it-yourself notes: two files behind one panel, and the values never committed.
// The committed notes come from verify.md, and win over an old "Try it yourself" section of
// memory.md.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { stopSession } from './_fixture.mjs'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd()
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'hn-'))
const home = await fs.mkdtemp(path.join(os.tmpdir(), 'hp-'))
const project = path.join(home, 'notes-probe')
execFileSync('node', [path.join(ROOT, 'resources/harness/bin/factory.mjs'), 'create', project], { stdio: 'ignore' })

const verifyFile = path.join(project, '.factory/verify.md')
const verify = (await fs.readFile(verifyFile, 'utf8'))
  .replace(/^- Start from zero: <.*>$/m, '- Start from zero: npm ci && npm run dev')
  .replace(/^- Drive: <.*>$/m, '- Staging: https://example.test/login')
  .replace(/^### <feature>.*$/m, '### Seeded org (F012)\n- Get to it: Acme, three users\n\n$&')
await fs.writeFile(verifyFile, verify)
await fs.appendFile(path.join(project, '.factory/memory.md'),
  '\n# Try it yourself\n- Old staging: https://old.example.test\n')
await fs.writeFile(path.join(project, '.factory/credentials.md'),
  '# Credentials\n\n- Staging admin: admin@example.test / hunter2\n')

await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: 'notes-probe', path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(800)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.pj', { timeout: 10000 })
await page.waitForTimeout(1500)

const icon = page.locator('.tabs .iconbtn[title="What you need to try this project"]')
check('the header offers the notes', (await icon.count()) === 1)
check('the notes and credentials start closed', (await page.locator('.handy').count()) === 0)
await icon.click()
await page.waitForSelector('.handy')
check('the toggle opens the notes and credentials', (await icon.getAttribute('aria-pressed')) === 'true')
const groups = page.locator('.handy-group')
check('two groups, each named after its file',
  /verify\.md/.test(await groups.nth(0).locator('.handy-head').innerText()) &&
  /credentials\.md/.test(await groups.nth(1).locator('.handy-head').innerText()))
const memory = await groups.nth(0).innerText()
check('a url from verify.md is there', /example\.test\/login/.test(memory))
check('and a note that is not a url', /Acme, three users/.test(memory))
check('the recipe and the feature map are titles', /Recipe/i.test(memory) && /Feature map/i.test(memory) && /Seeded org/i.test(memory))
check('the template placeholders are not shown', !/<the commands|<feature>|someone@example\.com|demo@example\.com/.test(memory))
check('and the old memory.md section is not shown', !/old\.example\.test/.test(memory))
await page.locator('.handy').screenshot({ path: '../.factory/artifacts/editor/try-it-verify-md.png' })
let creds = await groups.nth(1).innerText()
check('a credential label from credentials.md is there', /Staging admin/.test(creds), creds.replace(/\s+/g, ' ').slice(0, 100))
check('and its value is masked', !/hunter2/.test(creds) && (await page.locator('.handy-body[data-masked]').count()) === 1)
await page.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve() } })
await page.locator('.handy-row:has-text("Staging admin") .btn:has-text("Copy")').click()
check('Copy hands over the real value while masked', (await page.evaluate(() => window.__copied)) === 'admin@example.test / hunter2')
await groups.nth(1).locator('.btn-flat:has-text("Reveal")').click()
await page.waitForTimeout(200)
creds = await groups.nth(1).innerText()
check('Reveal shows the value', /hunter2/.test(creds))
await page.screenshot({ path: '../.factory/artifacts/e2e/26-handy.png' })

// The whole point of the panel: one click and the app is on that page.
await page.locator('.handy-row:has-text("example.test/login") .btn:has-text("Open")').click()
await page.waitForTimeout(1500)
const bar = await page.inputValue('.url input').catch(() => '')
check('opening a url puts it in the app browser', bar.startsWith('https://example.test'), bar || '(empty)')

// Edit opens the file itself, in the Files tab.
await groups.nth(0).locator('.btn-flat:has-text("Edit")').click()
await page.waitForTimeout(1200)
check('Edit opens verify.md in the Files tab',
  (await page.locator('.tab[aria-selected="true"]').innerText()) === 'Files' &&
  (await page.locator('.fx .etab[aria-selected="true"] .etab-name').innerText().catch(() => '')) === 'verify.md')
await groups.nth(1).locator('.btn-flat:has-text("Edit")').click()
await page.waitForTimeout(1200)
check('Edit opens credentials.md in the Files tab',
  (await page.locator('.tab[aria-selected="true"]').innerText()) === 'Files' &&
  (await page.locator('.fx .etab[aria-selected="true"] .etab-name').innerText().catch(() => '')) === 'credentials.md')

await page.locator('.handy .btn-flat:has-text("hide")').click()
await page.waitForTimeout(300)
check('and it hides again', (await page.locator('.handy').count()) === 0)
await icon.click()
await page.waitForTimeout(300)
check('and the header brings it back', (await page.locator('.handy').count()) === 1)

await page.click('[aria-label="All projects"]')
await page.waitForSelector('.lane')
if (!(await page.locator('.drawer-actions').count())) await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.pj')
check('reopening the project closes the notes and credentials', (await icon.getAttribute('aria-pressed')) === 'false' && (await page.locator('.handy').count()) === 0)

// The values must never be committable.
const ignore = await fs.readFile(path.join(project, '.gitignore'), 'utf8')
check('credentials.md is gitignored', /\.factory\/credentials\.md/.test(ignore))
const agreement = await fs.readFile(path.join(project, 'AGENTS.md'), 'utf8')
check(
  'and agents are told never to print or commit its values',
  /\.factory\/credentials\.md/.test(agreement) &&
    /gitignored/i.test(agreement) &&
    /never print/i.test(agreement) &&
    /never commit/i.test(agreement),
)

// Stop this run's own app by its pid: a pattern kill also stops the app of another check.
const pid = app.process().pid
await app.close().catch(() => {})
try { process.kill(pid, 'SIGKILL') } catch {}
await stopSession(project)
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(home, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} notes checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
