// Exercise the shipped renderer and core with isolated, legacy-compatible project files.
import { chromium } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'

const root = path.resolve(import.meta.dirname, '..')
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-milestone-'))
const dir = path.join(temp, 'milestone-probe')
const userData = path.join(temp, 'user-data')
const shots = path.resolve(root, '../.factory/artifacts')
execFileSync(process.execPath, [path.join(root, 'resources/harness/bin/factory.mjs'), 'create', dir], { stdio: 'ignore' })
await fs.mkdir(userData)
await fs.mkdir(shots, { recursive: true })
await fs.mkdir(path.join(dir, '.factory/milestones'), { recursive: true })
await fs.writeFile(path.join(dir, '.factory/milestones/M14-studio.md'), '# Studio reliability\n\n## Goal\n\nA studio run survives a replaced Web task.\n\n## Ships when\n\n- Two studio runs keep the Web task healthy.\n- A replacement task receives unfinished work.\n')
await fs.writeFile(path.join(dir, '.factory/milestones/M13.md'), '---\nid: M13\ntitle: Creative review\n---\n')
for (const [id, title, milestone, status] of [
  ['B211', 'A studio run survives a replaced Web task', 'M14', 'in-progress'],
  ['B213', 'The Web task hands over its studio runs', 'M14', 'todo'],
  ['B204', 'A look phase waits for proposed looks', 'M14', 'in-review'],
  ['B212', 'The model sees reserved corrections', 'M14', 'done'],
  ['F114', 'The studio revises creative work', 'M13', 'done'],
  ['F001', 'A ticket without a milestone', '', 'todo'],
  ['F002', 'A ticket with a missing milestone file', 'M99', 'todo'],
]) {
  await fs.writeFile(path.join(dir, `.factory/tickets/${status}/${id}-probe.md`), `---\nid: ${id}\ntitle: ${title}\nmilestone: ${milestone}\nblocked-by: []\n---\n\n## Goal\n\n${title}.\n`)
}
await fs.writeFile(path.join(userData, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(dir).digest('hex').slice(0, 10), name: 'milestone-probe', path: dir,
  kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

let browser
const port = 9000 + Math.floor(Math.random() * 1000)
const base = `http://127.0.0.1:${port}`
const server = spawn(process.execPath, ['out/server/index.mjs', '--projects', temp, '--port', String(port)], {
  cwd: root, env: { ...process.env, HARNESS_USER_DATA: userData }, stdio: ['ignore', 'pipe', 'pipe'],
})
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server start timed out')), 15000)
    server.once('error', reject)
    server.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)) })
    server.stdout.on('data', (data) => { if (data.toString().includes('harness web: http')) { clearTimeout(timer); resolve() } })
  })
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const token = (await fs.readFile(path.join(userData, 'setup-token'), 'utf8')).trim()
  const setup = await page.request.post(`${base}/setup`, { form: { token, password: 'isolated-milestone-test-password' } })
  assert.equal(setup.ok(), true)
  await page.goto(base)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const lane = page.locator('.lane').filter({ hasText: 'milestone-probe' })
  await lane.locator('.lane-head').click()
  await lane.getByRole('button', { name: 'Open project', exact: true }).click()
  const choose = async (...ids) => {
    const picker = page.locator('.milestone-picker')
    if (!(await picker.getAttribute('open') !== null)) await picker.locator('summary').click()
    await picker.getByRole('button', { name: 'All milestones', exact: true }).click()
    for (const id of ids) await picker.locator(`input[value="${id}"]`).check()
    await picker.locator('summary').click()
  }
  await choose('M14')
  assert.equal(await page.locator('.card').count(), 4)
  assert.deepEqual(await page.locator('.col-count').allTextContents(), ['1', '1', '1', '1'])
  await page.locator('.milestone-about summary').click()
  assert.match(await page.locator('.milestone-about .doc').innerText(), /A studio run survives a replaced Web task/)
  await page.locator('.toast').waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Switch theme' }).click()
  await choose('M14', 'M13')
  assert.equal(await page.locator('.card').count(), 5)
  assert.deepEqual(await page.locator('.col-count').allTextContents(), ['1', '1', '1', '2'])
  assert.equal(await page.locator('.milestone-about').count(), 2)
  await page.screenshot({ path: path.join(shots, 'F044-milestone-desktop.png'), animations: 'disabled' })
  await page.getByRole('tab', { name: /Files/ }).click()
  await page.getByRole('tab', { name: /Board/ }).click()
  assert.equal(await page.locator('.milestone-options input:checked').count(), 2)
  await choose('M99')
  await page.locator('.milestone-about summary').click()
  assert.match(await page.locator('.milestone-about').innerText(), /No milestone file was found/)
  await choose('M13')
  await page.locator('.milestone-about summary').click()
  assert.match(await page.locator('.milestone-about').innerText(), /no description yet/)
  await choose('M14', '__none__')
  assert.equal(await page.locator('.card').count(), 5)
  await choose('__none__')
  assert.equal(await page.locator('.card').count(), 1)
  await page.getByRole('button', { name: 'Clear filter' }).click()
  assert.equal(await page.locator('.card').count(), 7)
  await choose('M14', 'M13')
  await page.locator('.milestone-about summary').first().click()
  await page.setViewportSize({ width: 620, height: 850 })
  await page.locator('.milestone-picker summary').click()
  await page.screenshot({ path: path.join(shots, 'F044-milestone-narrow.png'), animations: 'disabled' })
  assert.equal(await page.locator('.milestone-filter').evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  assert.deepEqual(errors, [])
  console.log('PASS: multiple milestones, union counts, descriptions, legacy and missing files, tab restore, clear, and narrow checklist.')
} finally {
  await browser?.close()
  if (server.exitCode === null) {
    const exited = new Promise((resolve) => server.once('exit', resolve))
    server.kill('SIGTERM')
    await exited
  }
  console.log(`Isolated test files: ${temp}`)
}
