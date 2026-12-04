// Check real watcher updates and reconnect recovery against an isolated local server.
import { chromium } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'

const root = path.resolve(import.meta.dirname, '..')
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-state-proof-'))
const project = path.join(temp, 'recovery-probe')
const userData = path.join(temp, 'user-data')
const shots = path.resolve(root, '../.factory/artifacts')
execFileSync(process.execPath, [path.join(root, 'resources/harness/bin/factory.mjs'), 'create', project], { stdio: 'ignore' })
// A ticket in review waits on the user only with the review gates on.
await fs.mkdir(path.join(project, '.claude/skills/review-gates'), { recursive: true })
await fs.mkdir(userData)
await fs.mkdir(shots, { recursive: true })
const review = path.join(project, '.factory/tickets/in-review/B001-probe.md')
const done = path.join(project, '.factory/tickets/done/B001-probe.md')
const ticket = (title) => `---\nid: B001\ntitle: ${title}\nblocked-by: []\n---\n\n## Goal\n\nTest current attention.\n`
await fs.writeFile(review, ticket('Review from the current board'))
await fs.writeFile(path.join(userData, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10), name: 'recovery-probe', path: project,
  kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))
const port = 10000 + Math.floor(Math.random() * 1000)
const base = `http://127.0.0.1:${port}`
let server
let browser
async function start() {
  server = spawn(process.execPath, ['out/server/index.mjs', '--projects', temp, '--port', String(port)], {
    cwd: root, env: { ...process.env, HARNESS_USER_DATA: userData }, stdio: ['ignore', 'pipe', 'pipe'],
  })
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server start timed out')), 15000)
    server.once('error', reject)
    server.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)) })
    server.stdout.on('data', (data) => { if (data.toString().includes('harness web: http')) { clearTimeout(timer); resolve() } })
  })
}
async function stop() {
  if (!server || server.exitCode !== null) return
  const exited = once(server, 'exit')
  server.kill('SIGKILL') // This script's isolated server only, with an open WebSocket.
  await exited
}
try {
  await start()
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await page.addInitScript(() => {
    const NativeSocket = window.WebSocket
    window.WebSocket = class extends NativeSocket {
      constructor(...args) { super(...args); window.probeSocket = this }
    }
  })
  const token = (await fs.readFile(path.join(userData, 'setup-token'), 'utf8')).trim()
  assert.equal((await page.request.post(`${base}/setup`, { form: { token, password: 'isolated-state-proof-password' } })).ok(), true)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(base)
  // The card of the project counts what waits on you; its open drawer names the tickets.
  const waits = page.locator('.lane-need .need-pill', { hasText: '1 awaiting you' })
  await waits.waitFor()
  await page.click('.lane-head')
  await page.locator('.lane-drawer .tkt', { hasText: 'Review from the current board' }).waitFor()
  await page.screenshot({ path: path.join(shots, 'B029-current-attention.png'), animations: 'disabled' })
  await fs.rename(review, done)
  await waits.waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    window.recoveries = 0
    window.harness.on('connection:restored', () => { window.recoveries += 1 })
  })
  await page.evaluate(() => window.probeSocket.close())
  await fs.writeFile(review, ticket('Review created while disconnected'))
  await fs.rm(done)
  await page.locator('.lane-drawer .tkt', { hasText: 'Review created while disconnected' }).waitFor({ timeout: 20000 })
  await waits.waitFor()
  assert.equal(await page.evaluate(() => window.recoveries), 1)
  assert.deepEqual(errors, [])
  await page.screenshot({ path: path.join(shots, 'B029-reconnected-attention.png'), animations: 'disabled' })
  console.log('PASS: external ticket changes refresh attention; reconnect reloads offline changes without a page reload; no page errors.')
} finally {
  await browser?.close()
  await stop()
  await fs.rm(temp, { recursive: true, force: true })
}
