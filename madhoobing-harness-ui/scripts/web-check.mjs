// The web host, end to end: a Node server with no Electron in it serves the same page,
// and the page reaches the board, the files, the artifacts and a live terminal over one
// socket. Every fixture is made here, by the vendored CLI, in a folder that is removed
// at the end - a check that depends on a folder outside the repo is fragile.
import { chromium } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const CLI = path.join(ROOT, 'resources', 'harness', 'bin', 'factory.mjs')
const SHOTS = path.join(ROOT, '.factory', 'artifacts', 'e2e')
const PORT = 8600 + Math.floor(Math.random() * 300)
const BASE = `http://127.0.0.1:${PORT}`

const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

/* ── fixtures ──────────────────────────────────────────────────────────── */
const projects = await fs.mkdtemp(path.join(os.tmpdir(), 'hw-projects-'))
const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'hw-userdata-'))
const elsewhere = await fs.mkdtemp(path.join(os.tmpdir(), 'hw-remote-'))
const alpha = path.join(projects, 'web-alpha')
execFileSync(process.execPath, [CLI, 'create', alpha, '--json'], { stdio: 'ignore' })
const ticket = JSON.parse(
  execFileSync(process.execPath, [path.join(alpha, '.factory', 'cli.mjs'), 'ticket', 'new', 'Paint the door', '--json'], {
    cwd: alpha,
    encoding: 'utf8',
  }),
)
const ticketId = ticket.id ?? ticket.ticket?.id ?? 'F001'
// One image and one page in the artifacts shelf. The PNG is a real 2x2 red one.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFUlEQVR4nGP4z8DwHwyBFJDNAGQBAF9tB/1Mb1w9AAAAAElFTkSuQmCC',
  'base64',
)
await fs.mkdir(path.join(alpha, '.factory', 'artifacts'), { recursive: true })
await fs.writeFile(path.join(alpha, '.factory', 'artifacts', 'shot.png'), png)
await fs.writeFile(path.join(alpha, '.factory', 'artifacts', 'mock.html'), '<h1>A mock</h1>')
// A repository to clone from, made the same way and committed.
const gamma = path.join(elsewhere, 'web-gamma')
execFileSync(process.execPath, [CLI, 'create', gamma, '--json'], { stdio: 'ignore' })
execFileSync('git', ['init', '-q'], { cwd: gamma })
execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.com', 'add', '-A'], { cwd: gamma })
execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.com', 'commit', '-qm', 'scaffold'], { cwd: gamma })
await fs.mkdir(SHOTS, { recursive: true })

/* ── the server ────────────────────────────────────────────────────────── */
execFileSync('npm', ['run', 'build:web'], { cwd: ROOT, stdio: 'ignore' })
const server = spawn(process.execPath, ['out/server/index.mjs', '--projects', projects, '--port', String(PORT)], {
  cwd: ROOT,
  env: { ...process.env, HARNESS_USER_DATA: userData },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
server.stdout.on('data', (d) => (serverLog += d))
server.stderr.on('data', (d) => (serverLog += d))

let browser = null
let closed = false
const shutdown = async () => {
  if (closed) return
  closed = true
  await browser?.close().catch(() => {})
  server.kill('SIGTERM')
  for (const name of ['web-alpha', 'web-beta', 'web-gamma'])
    try {
      execFileSync('herdr', ['--session', name, 'server', 'stop'], { stdio: 'ignore' })
    } catch {
      /* none running */
    }
  for (const d of [projects, userData, elsewhere]) await fs.rm(d, { recursive: true, force: true }).catch(() => {})
}
process.on('exit', () => void shutdown())
process.on('SIGINT', () => void shutdown().then(() => process.exit(130)))
for (const event of ['uncaughtException', 'unhandledRejection'])
  process.on(event, async (err) => {
    console.error('\n' + (err?.message || err))
    console.error(serverLog)
    await shutdown()
    process.exit(1)
  })

const get = (url) =>
  new Promise((resolve, reject) =>
    http.get(url, (res) => {
      let body = ''
      res.on('data', (d) => (body += d))
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'] ?? '', body }))
    }).on('error', reject),
  )
for (let i = 0; i < 50; i++) {
  if (serverLog.includes('harness web:')) break
  await new Promise((r) => setTimeout(r, 100))
}
check('the server starts under node', serverLog.includes('harness web:'), serverLog.trim().split('\n')[0])
const page1 = await get(`${BASE}/`)
check('it serves the page', page1.status === 200 && page1.body.includes('<div id="root">'), `${page1.status}`)
check('the page names no file:// url', !page1.body.includes('file:'))

/* ── the page ──────────────────────────────────────────────────────────── */
browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 920 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })

await page.goto(BASE)
await page.waitForSelector('.lane', { timeout: 15_000 })
await page
  .waitForFunction(
    () => [...document.querySelectorAll('.lane-app')].some((e) => !/^0 tickets/.test(e.textContent || '')),
    { timeout: 20_000 },
  )
  .catch(() => {})
await page.waitForTimeout(400)
await shot('30-web-dashboard')
const platform = await page.evaluate(() => document.documentElement.dataset.platform)
check('the page runs the web bridge', platform === 'web', `platform ${platform}`)
check('the project list is the folder', (await page.locator('.lane').count()) === 1 && (await page.locator('.lane').innerText()).includes('web-alpha'))

await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.pj', { timeout: 5000 })
await page.waitForSelector('.card', { timeout: 5000 })
const cardText = await page.locator('.card').first().innerText()
check('the board shows the ticket', cardText.includes('Paint the door'), `${ticketId}: ${cardText.split('\n')[0]}`)
await shot('31-web-board')

// files
await page.click('.tab:has-text("Files")')
await page.waitForSelector('.tnode', { timeout: 5000 })
await page.locator('.tnode', { hasText: 'AGENTS.md' }).first().click()
await page.waitForSelector('.ed-body .doc h1, .ed-body .doc h2', { timeout: 5000 })
check('a file opens', (await page.locator('.ed-head .chip').innerText()).includes('AGENTS.md'))
await shot('32-web-file')

// artifacts, through /files on the same origin
await page.click('.tab:has-text("Artifacts")')
await page.waitForSelector('.art', { timeout: 5000 })
const arts = await page.locator('.art').count()
check('artifacts are listed', arts === 2, `${arts} artifacts`)
await page.locator('.art', { hasText: 'shot.png' }).click()
await page.waitForSelector('.veil img', { timeout: 5000 })
await page.waitForFunction(() => document.querySelector('.veil img')?.naturalWidth > 0, { timeout: 5000 })
const img = await page.evaluate(() => {
  const el = document.querySelector('.veil img')
  return { src: el.getAttribute('src'), width: el.naturalWidth }
})
check('an artifact shows through /files on this origin', img.src.startsWith('/files/') && img.width === 2, `${img.src} ${img.width}px`)
await shot('33-web-artifact')
await page.keyboard.press('Escape')
await page.waitForTimeout(200)

// the files route refuses what is outside the project
const id = img.src.split('/')[2]
// A dot-dot the URL parser would fold away never reaches the route, so the attempts that
// do are an encoded slash and an absolute path.
const outside = await get(`${BASE}/files/${id}/..%2F..%2Fetc%2Fpasswd`)
check('/files refuses a path outside the project', outside.status === 403, `${outside.status}`)
const absolute = await get(`${BASE}/files/${id}//etc/passwd`)
check('/files refuses an absolute path', absolute.status === 403, `${absolute.status}`)
const unknown = await get(`${BASE}/files/nope/AGENTS.md`)
check('/files refuses an unknown project', unknown.status === 404, `${unknown.status}`)
const mock = await get(`${BASE}/files/${id}/.factory/artifacts/mock.html`)
check('/files serves a page as html', mock.status === 200 && mock.type.startsWith('text/html') && mock.body.includes('A mock'), `${mock.status} ${mock.type}`)

// the terminal: node-pty on the server, xterm on the page, one socket between them
await page.waitForSelector('.dock .xterm', { timeout: 10_000 })
await page.waitForTimeout(3000)
const shown = () => page.locator('.dock .xterm-screen').innerText()
const marker = 'webterm' + Math.floor(Date.now() / 1000)
await page.locator('.dock .term-host').click()
await page.keyboard.press('Escape')
await page.waitForTimeout(900)
await page.keyboard.type(' ', { delay: 40 })
await page.keyboard.type(`echo ${marker}`, { delay: 30 })
await page.keyboard.press('Enter')
await page.waitForTimeout(3000)
const screen = await shown()
check('the terminal echoes a typed command', screen.includes(marker), screen.replace(/\s+/g, ' ').slice(-80))
await shot('34-web-terminal')

// a new project, in the one folder, with no dialog
await page.click('header .btn-primary')
await page.waitForSelector('[aria-label="New project"]')
check('no folder is asked for', (await page.locator('[aria-label="New project"] .btn:has-text("Browse")').count()) === 0)
await page.fill('[aria-label="New project"] input:not([type="checkbox"])', 'web-beta')
await page.click('.btn-primary:has-text("Create project")')
// Creating installs the project's dependencies, so this is the slow step of the run.
await page.waitForSelector('[aria-label="New project"]', { state: 'detached', timeout: 180_000 })
await page.waitForFunction(() => document.querySelector('.topbar')?.textContent?.includes('web-beta'), { timeout: 10_000 })
const made = await fs.stat(path.join(projects, 'web-beta', '.factory', 'tickets', 'todo')).then(() => true, () => false)
check('a new project is created in the folder', made, path.join(projects, 'web-beta'))
await shot('35-web-created')

// a repository cloned into the same folder
await page.click('header .btn-primary')
await page.waitForSelector('[aria-label="New project"]')
await page.click('[aria-label="New project"] .seg button:has-text("Clone a repository")')
await page.fill('[aria-label="New project"] input:not([type="checkbox"])', `file://${gamma}`)
await page.click('.btn-primary:has-text("Clone it")')
await page.waitForSelector('[aria-label="New project"]', { state: 'detached', timeout: 60_000 })
await page.waitForFunction(() => document.querySelector('.topbar')?.textContent?.includes('web-gamma'), { timeout: 10_000 })
const cloned = await fs.stat(path.join(projects, 'web-gamma', '.git')).then(() => true, () => false)
check('a git url is cloned into the folder', cloned, path.join(projects, 'web-gamma'))

await page.click('[aria-label="All projects"]')
await page.waitForSelector('.dash', { timeout: 5000 })
await page.waitForFunction(() => document.querySelectorAll('.lane').length >= 3, { timeout: 10_000 }).catch(() => {})
const lanes = await page.locator('.lane').count()
check('the list shows every project in the folder', lanes === 3, `${lanes} lanes`)
await shot('36-web-three')

check('no console errors anywhere', errors.length === 0, errors.slice(0, 3).join(' | '))

await shutdown()
const failed = checks.filter((c) => !c).length
console.log(`\n${checks.length - failed}/${checks.length} passed`)
process.exit(failed ? 1 : 0)
