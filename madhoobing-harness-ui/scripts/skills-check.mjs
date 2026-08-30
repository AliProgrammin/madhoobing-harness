// Skills in the two places they mean something: a default for new projects, and the real
// state of one that exists. Ticking a box has to reach that project's agreement on disk.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd()
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'sk-'))
const home = await fs.mkdtemp(path.join(os.tmpdir(), 'sh-'))
const project = path.join(home, 'skills-probe')
execFileSync('node', [path.join(ROOT, 'resources/harness/bin/factory.mjs'), 'create', project], { stdio: 'ignore' })
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: 'skills-probe', path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }
const agreement = () => fs.readFile(path.join(project, 'AGENTS.md'), 'utf8')

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
page.on('pageerror', (e) => console.log('RENDERER ERROR:', e.message))
app.process().stderr?.on('data', (d) => process.stdout.write('MAIN-ERR: ' + d))
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(800)

/* ── the default for new projects ─────────────────────────────────────── */
await page.click('[aria-label="Skills"]')
await page.waitForSelector('[aria-label="Skills"][role="dialog"], .palette[aria-label="Skills"]', { timeout: 5000 })
check('the topbar opens the defaults', (await page.locator('.palette[aria-label="Skills"]').count()) === 1)
await page.waitForSelector('.palette[aria-label="Skills"] .pick input', { timeout: 5000 })
check('optional skills are listed', (await page.locator('.palette[aria-label="Skills"] .pick input').count()) >= 1)
const defaultsText = await page.locator('.palette[aria-label="Skills"]').innerText()
// The heading is uppercased in CSS, so match on the words rather than on the painting.
check('and the ones the agreement needs are shown as fixed', /always on \(\d+\)/i.test(defaultsText))
await page.locator('.palette[aria-label="Skills"] .pick:has-text("unslop") input').check()
await page.waitForTimeout(600)
await page.screenshot({ path: '.factory/artifacts/e2e/27-skill-defaults.png' })
const prefs = JSON.parse(await fs.readFile(path.join(ud, 'preferences.json'), 'utf8'))
check('the choice is remembered', prefs.skills.includes('unslop'), JSON.stringify(prefs))
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

// And it is what the new-project dialog opens with.
await page.click('.topbar .btn-primary')
await page.waitForSelector('[aria-label="New project"]')
await page.waitForTimeout(500)
check('a new project starts from that default', await page.locator('[aria-label="New project"] .pick:has-text("unslop") input').isChecked())
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

/* ── one project's own skills ─────────────────────────────────────────── */
check('the project starts without the optional skill', !/## Unslop/.test(await agreement()))
if (!(await page.locator('.drawer-actions').count())) await page.click('.lane-head')
await page.waitForSelector('.drawer-actions', { timeout: 5000 })
await page.locator('.drawer-actions .btn:has-text("Skills")').click()
await page.waitForSelector('.palette[aria-label="Skills"]', { timeout: 5000 })
const projText = await page.locator('.palette[aria-label="Skills"]').innerText()
console.log('PROJECT DIALOG:', JSON.stringify(projText.slice(0, 300)))
// The list arrives from the CLI a moment after the dialog opens.
try {
  await page.waitForSelector('.palette[aria-label="Skills"] .pick input', { timeout: 15000 })
} catch {
  console.log('NO PICKS:', (await page.locator('.palette[aria-label="Skills"]').innerHTML()).slice(0, 400))
}
check('the drawer opens this project’s skills', /Skills in this project/.test(projText))

// The review gates are an ordinary optional skill now: off in a new project, and a
// checkbox rather than a greyed-out "on to start" row. How the agent writes is not a
// choice, so it sits with the fixtures.
const gateBox = page.locator('.palette[aria-label="Skills"] .pick:has-text("review-gates") input')
check('review-gates is a plain checkbox', (await gateBox.count()) === 1)
check('and a new project starts with it off', !(await gateBox.isChecked().catch(() => true)))
const fixedText = await page.locator('.palette[aria-label="Skills"]').innerText()
const alwaysOn = fixedText.split(/always on/i)[1] || ''
check('simple-english is always on, not a choice', /simple-english/.test(alwaysOn), alwaysOn.slice(0, 80).replace(/\n/g, ' '))
check('and it is not a checkbox', !(await page.locator('.palette[aria-label="Skills"] .pick:has-text("simple-english") input').count()))
await page.locator('.palette[aria-label="Skills"] .pick:has-text("unslop") input').click()
await page.waitForSelector('.palette[aria-label="Skills"] .pick:has-text("unslop") input:checked', { timeout: 20000 })
await page.screenshot({ path: '.factory/artifacts/e2e/28-skill-project.png' })

const on = await agreement()
check('ticking it installs the skill', !!(await fs.stat(path.join(project, '.claude/skills/unslop')).catch(() => null)))
check('and writes its words into the agreement', /## Unslop/.test(on) && /- `unslop`/.test(on))
check('the box now shows it as on', await page.locator('.palette[aria-label="Skills"] .pick:has-text("unslop") input').isChecked())

await page.locator('.palette[aria-label="Skills"] .pick:has-text("unslop") input').click()
await page.waitForSelector('.palette[aria-label="Skills"] .pick:has-text("unslop") input:not(:checked)', { timeout: 20000 })
await page.waitForTimeout(800)
const off = await agreement()
check('unticking takes the folder away', !(await fs.stat(path.join(project, '.claude/skills/unslop')).catch(() => null)))
check('and takes its words with it', !/## Unslop/.test(off) && !/`unslop`/.test(off))
check('while the rest of the agreement stands', /`grill`/.test(off) && /# Working Agreement/.test(off))

/* ── drift: the project's own words still teaching a retired tool ────────── */
// The agreement is rewritten when a skill goes. A README step is not, and a README step is
// what an agent reads when it looks for how to do something - which is how a tool nobody
// sanctions keeps getting used. The panel reads this when it opens, not only after a
// toggle, because a project that drifted before anyone touched a box is the common case.
execFileSync('git', ['init', '-q', '.'], { cwd: project })
await fs.writeFile(path.join(project, 'README.md'), 'Run `av inject -- pnpm verify` to check staging.\n')
execFileSync('git', ['add', '-A'], { cwd: project })

await page.keyboard.press('Escape')
await page.waitForTimeout(400)
if (!(await page.locator('.drawer-actions').count())) await page.click('.lane-head')
await page.locator('.drawer-actions .btn:has-text("Skills")').click()
await page.waitForSelector('.palette[aria-label="Skills"] textarea', { timeout: 20000 }).catch(() => {})

const panel = await page.locator('.palette[aria-label="Skills"]').innerText()
check('opening the panel names the files that still teach a retired tool', /README\.md/.test(panel), panel.slice(0, 140))
const prompt = await page.locator('.palette[aria-label="Skills"] textarea').inputValue().catch(() => '')
check('and hands over a goal-based prompt', /Done when:/.test(prompt) && /README\.md/.test(prompt))
check('naming what replaces the retired tool', /What replaces it:/.test(prompt))
check('bounded so it does not stop at the named files', /not as the boundary/.test(prompt))
await page.screenshot({ path: '.factory/artifacts/e2e/29-skill-drift.png' })

await page.locator('.palette[aria-label="Skills"] button:has-text("Copy the prompt")').click()
await page.waitForTimeout(400)
const copiedLabel = await page.locator('.palette[aria-label="Skills"]').innerText()
check('the prompt copies', /Copied/.test(copiedLabel))
await page.locator('.palette[aria-label="Skills"] button:has-text("Dismiss")').click()
await page.waitForTimeout(300)
check('and dismisses', !(await page.locator('.palette[aria-label="Skills"] textarea').count()))

await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
try { execFileSync('herdr', ['--session', 'skills-probe', 'server', 'stop'], { stdio: 'ignore' }) } catch {}
await fs.rm(path.join(os.homedir(), '.config/herdr/sessions/skills-probe'), { recursive: true, force: true })
await fs.rm(ud, { recursive: true, force: true })
await fs.rm(home, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} skills checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
