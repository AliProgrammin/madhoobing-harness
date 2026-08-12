// The try-it-yourself notes: two files behind one panel, and the values never committed.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd()
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'hn-'))
const home = await fs.mkdtemp(path.join(os.tmpdir(), 'hp-'))
const project = path.join(home, 'notes-probe')
execFileSync('node', [path.join(ROOT, 'resources/harness/bin/factory.mjs'), 'create', project], { stdio: 'ignore' })

await fs.appendFile(path.join(project, '.factory/memory.md'),
  '\n- Staging: https://example.test/login\n- Seeded org: Acme, three users\n')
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
await icon.click()
await page.waitForSelector('.handy', { timeout: 5000 })
const text = await page.locator('.handy').innerText()
check('a url from memory.md is there', /example\.test\/login/.test(text))
check('and a note that is not a url', /Seeded org/.test(text))
check('a credential from credentials.md is there', /hunter2/.test(text), text.replace(/\s+/g, ' ').slice(0, 100))
const tags = await page.locator('.handy-row:has-text("hunter2") .handy-tag').allInnerTexts()
check('and it is marked as local', tags.map((s) => s.toLowerCase()).includes('local'), JSON.stringify(tags))
check('the template placeholders are not shown', !/someone@example\.com|demo@example\.com/.test(text))
await page.screenshot({ path: '.factory/artifacts/e2e/26-handy.png' })

// The whole point of the panel: one click and the app is on that page.
await page.locator('.handy-row:has-text("example.test/login") .btn:has-text("Open")').click()
await page.waitForTimeout(1500)
const bar = await page.inputValue('.url input').catch(() => '')
check('opening a url puts it in the app browser', bar.startsWith('https://example.test'), bar || '(empty)')

await page.locator('.handy .btn-flat').click()
await page.waitForTimeout(300)
check('and it hides again', (await page.locator('.handy').count()) === 0)

// The values must never be committable.
const ignore = await fs.readFile(path.join(project, '.gitignore'), 'utf8')
check('credentials.md is gitignored', /\.factory\/credentials\.md/.test(ignore))
const agreement = await fs.readFile(path.join(project, 'AGENTS.md'), 'utf8')
check('and agents are told to leave it alone', /credentials\.md/.test(agreement) && /do not read it/.test(agreement))

await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
try { execFileSync('herdr', ['--session', 'notes-probe', 'server', 'stop'], { stdio: 'ignore' }) } catch {}
await fs.rm(path.join(os.homedir(), '.config/herdr/sessions/notes-probe'), { recursive: true, force: true })
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(home, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} notes checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
