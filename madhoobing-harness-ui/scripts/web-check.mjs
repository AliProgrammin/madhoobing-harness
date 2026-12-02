// The web host, end to end: a Node server with no Electron in it serves the same page,
// and the page reaches the board, the files, the artifacts and a live terminal over one
// socket. Before any of that, the door: a first start writes a setup token, setup takes it
// once, login sets a session cookie, and nothing answers without it. Every fixture is
// made here, by the vendored CLI, in a folder that is removed at the end - a check that
// depends on a folder outside the repo is fragile.
import { chromium } from 'playwright'
import { WebSocketServer } from 'ws'
import { promises as fs } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { stopSession } from './_fixture.mjs'
import { newProjectButton, openProject, projectRow, showColumn, waitForApp } from './_open.mjs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const CLI = path.join(ROOT, 'resources', 'harness', 'bin', 'factory.mjs')
const SHOTS = path.join(ROOT, '.factory', 'artifacts', 'e2e')
const PORT = 8600 + Math.floor(Math.random() * 300)
const BASE = `http://127.0.0.1:${PORT}`
// Project files come from the second port and previews from the third: two more origins, each
// with a token in the path.
const CONTENT_PORT = PORT + 1
const CONTENT = `http://127.0.0.1:${CONTENT_PORT}`
const PREVIEW_PORT = PORT + 2
const PREVIEW_ORIGIN = `http://127.0.0.1:${PREVIEW_PORT}`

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
// Two links that leave the project: a file and a folder. Neither may be served.
await fs.symlink('/etc/hosts', path.join(alpha, 'leak.txt'))
await fs.symlink(elsewhere, path.join(alpha, 'outside'))
// A repository to clone from, made the same way and committed.
const gamma = path.join(elsewhere, 'web-gamma')
execFileSync(process.execPath, [CLI, 'create', gamma, '--json'], { stdio: 'ignore' })
execFileSync('git', ['init', '-q'], { cwd: gamma })
execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.com', 'add', '-A'], { cwd: gamma })
execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.com', 'commit', '-qm', 'scaffold'], { cwd: gamma })
await fs.mkdir(SHOTS, { recursive: true })

/* ── the server ────────────────────────────────────────────────────────── */
execFileSync('npm', ['run', 'build:web'], { cwd: ROOT, stdio: 'ignore' })
const server = spawn(process.execPath, ['out/server/index.mjs', '--projects', projects, '--port', String(PORT), '--content-port', String(CONTENT_PORT), '--preview-port', String(PREVIEW_PORT), '--trust-proxy'], {
  cwd: ROOT,
  env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: userData },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
server.stdout.on('data', (d) => (serverLog += d))
server.stderr.on('data', (d) => (serverLog += d))

let browser = null
let tiny = null
let closed = false
const shutdown = async () => {
  if (closed) return
  closed = true
  await browser?.close().catch(() => {})
  server.kill('SIGTERM')
  tiny?.close(() => {})
  for (const name of ['web-alpha', 'web-beta', 'web-gamma']) await stopSession(path.join(projects, name))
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

const request = (method, url, { headers = {}, body = '' } = {}) =>
  new Promise((resolve, reject) => {
    const r = http.request(url, { method, headers }, (res) => {
      let data = ''
      res.on('data', (d) => (data += d))
      res.on('end', () =>
        resolve({ status: res.statusCode, headers: res.headers, type: res.headers['content-type'] ?? '', body: data }),
      )
    })
    r.on('error', reject)
    r.end(body)
  })
const get = (url, headers = {}) => request('GET', url, { headers })
const post = (url, form, headers = {}) =>
  request('POST', url, {
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(form).toString(),
  })
/** The status the upgrade gets: 101 when a socket opens, else what the server refused with. */
const upgrade = (headers = {}, url = `${BASE}/ws`) =>
  new Promise((resolve, reject) => {
    const r = http.request(url, {
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        ...headers,
      },
    })
    r.on('upgrade', (_res, socket) => {
      socket.destroy()
      resolve(101)
    })
    r.on('response', (res) => {
      res.resume()
      resolve(res.statusCode)
    })
    r.on('error', reject)
    r.end()
  })
const location = (r) => r.headers.location ?? ''
const setCookie = (r) => String(r.headers['set-cookie']?.[0] ?? '')
const cookieOf = (r) => setCookie(r).split(';')[0]

for (let i = 0; i < 50; i++) {
  if (serverLog.includes('harness web:')) break
  await new Promise((r) => setTimeout(r, 100))
}
check('the server starts under node', serverLog.includes('harness web:'), serverLog.trim().split('\n')[0])

/* ── the door: setup ───────────────────────────────────────────────────── */
const tokenFile = path.join(userData, 'setup-token')
const tokenStat = await fs.stat(tokenFile).catch(() => null)
const token = tokenStat ? (await fs.readFile(tokenFile, 'utf8')).trim() : ''
check('a first start writes the setup token, mode 600', tokenStat && (tokenStat.mode & 0o777) === 0o600 && /^[0-9a-f]{64}$/.test(token), tokenFile)
const first = await get(`${BASE}/`)
check('with no password the page redirects to /setup', first.status === 302 && location(first) === '/setup', `${first.status} ${location(first)}`)
const firstLogin = await get(`${BASE}/login`)
check('with no password /login redirects to /setup', firstLogin.status === 302 && location(firstLogin) === '/setup', `${firstLogin.status} ${location(firstLogin)}`)
const firstFiles = await get(`${CONTENT}/files/x/AGENTS.md`)
check('with no password the content origin answers 403 to a path with no token', firstFiles.status === 403, `${firstFiles.status}`)
const firstWs = await upgrade()
check('with no password the socket upgrade is refused with 401', firstWs === 401, `${firstWs}`)
const setupPage = await get(`${BASE}/setup`)
check('/setup is a page with a token field and a password field', setupPage.status === 200 && setupPage.body.includes('name="token"') && setupPage.body.includes('name="password"'), `${setupPage.status}`)
const PASSWORD = 'proof-password-1'
const wrongToken = await post(`${BASE}/setup`, { token: token.slice(1) + '0', password: PASSWORD })
check('setup with a wrong token fails', wrongToken.status === 403 && !setCookie(wrongToken), `${wrongToken.status}`)
const shortPassword = await post(`${BASE}/setup`, { token, password: 'short' })
check('setup with a short password fails and keeps the token', shortPassword.status === 400 && (await fs.stat(tokenFile).then(() => true, () => false)), `${shortPassword.status}`)
const setup = await post(`${BASE}/setup`, { token, password: PASSWORD })
const setupCookie = setCookie(setup)
check('setup with the token sets the password and signs in', setup.status === 302 && location(setup) === '/' && /^harness_session=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+$/.test(setupCookie), `${setup.status} ${setupCookie.replace(/=[0-9a-f]{64}/, '=<id>')}`)
const tokenGone = await fs.stat(tokenFile).then(() => false, () => true)
const hashStat = await fs.stat(path.join(userData, 'password')).catch(() => null)
const hash = hashStat ? await fs.readFile(path.join(userData, 'password'), 'utf8') : ''
check('the token is deleted and an scrypt hash is stored, mode 600', tokenGone && hashStat && (hashStat.mode & 0o777) === 0o600 && hash.startsWith('scrypt:'), hash.slice(0, 18))
const setupAgain = await post(`${BASE}/setup`, { token, password: PASSWORD })
check('setup is closed once the password is set', setupAgain.status === 302 && location(setupAgain) === '/login', `${setupAgain.status} ${location(setupAgain)}`)

/* ── the door: without a session ───────────────────────────────────────── */
const noSession = await get(`${BASE}/`)
check('the page redirects to /login without a session', noSession.status === 302 && location(noSession) === '/login', `${noSession.status} ${location(noSession)}`)
const noSessionFiles = await get(`${BASE}/files/x/AGENTS.md`)
check('the app origin serves no /files: without a session it redirects to /login', noSessionFiles.status === 302 && location(noSessionFiles) === '/login', `${noSessionFiles.status}`)
const noSessionWs = await upgrade()
check('the socket upgrade is refused with 401 without a session', noSessionWs === 401, `${noSessionWs}`)
const fakeCookie = { cookie: 'harness_session=' + 'ab'.repeat(32) }
const forged = await get(`${BASE}/`, fakeCookie)
check('a made-up session id is no session', forged.status === 302 && (await upgrade(fakeCookie)) === 401, `${forged.status}`)
const noSessionAsset = await get(`${BASE}/assets/anything.js`)
check('an asset path redirects to /login without a session', noSessionAsset.status === 302 && location(noSessionAsset) === '/login', `${noSessionAsset.status}`)

/* ── the door: login ───────────────────────────────────────────────────── */
const wrongPassword = await post(`${BASE}/login`, { password: 'not-it-at-all' })
check('login with a wrong password fails', wrongPassword.status === 401 && !setCookie(wrongPassword) && wrongPassword.body.includes('Wrong password'), `${wrongPassword.status}`)
// The limit counts per address, and the address is the last entry of x-forwarded-for
// when a proxy adds one. A far address locks itself without touching this one.
const far = { 'x-forwarded-for': '203.0.113.9' }
const attempts = []
for (let i = 0; i < 6; i++) attempts.push((await post(`${BASE}/login`, { password: `wrong-${i}` }, far)).status)
const lockedRight = await post(`${BASE}/login`, { password: PASSWORD }, far)
check('six wrong attempts lock the address, even for the right password', attempts.join(',') === '401,401,401,401,401,429' && lockedRight.status === 429 && !setCookie(lockedRight), `${attempts.join(',')} then ${lockedRight.status}`)
const login = await post(`${BASE}/login`, { password: PASSWORD })
const cookie = cookieOf(login)
check('login with the right password sets the session cookie', login.status === 302 && location(login) === '/' && /^harness_session=[0-9a-f]{64}$/.test(cookie) && /HttpOnly; SameSite=Lax/.test(setCookie(login)) && !/Secure/.test(setCookie(login)), `${login.status} ${setCookie(login).replace(/=[0-9a-f]{64}/, '=<id>')}`)
const auth = { cookie }
const overHttps = await post(`${BASE}/login`, { password: PASSWORD }, { 'x-forwarded-proto': 'https' })
check('behind https the cookie is Secure', overHttps.status === 302 && /; Secure$/.test(setCookie(overHttps)), setCookie(overHttps).replace(/=[0-9a-f]{64}/, '=<id>'))
const page1 = await get(`${BASE}/`, auth)
check('with the session it serves the page', page1.status === 200 && page1.body.includes('<div id="root">'), `${page1.status}`)
const pagePolicy = String(page1.headers['content-security-policy'] ?? '')
check('only the app may frame the page, and its media comes from the content origin', pagePolicy.includes("frame-ancestors 'self'") && pagePolicy.includes(`img-src 'self' data: ${CONTENT}`), pagePolicy)
check('the page names no file:// url', !page1.body.includes('file:'))
check('with the session the socket upgrade opens', (await upgrade(auth)) === 101)
check('a socket opened by a page on another origin is refused', (await upgrade({ ...auth, origin: 'https://evil.example' })) === 403 && (await upgrade({ ...auth, origin: BASE })) === 101)
check('a socket opened by a page on the content origin is refused', (await upgrade({ ...auth, origin: CONTENT })) === 403)
check('a socket opened by a page on the preview origin is refused', (await upgrade({ ...auth, origin: PREVIEW_ORIGIN })) === 403)
check('the content origin has no /ws', (await upgrade(auth, `${CONTENT}/ws`)) === 403)
const loginAgain = await get(`${BASE}/login`, auth)
check('a signed-in visitor at /login goes to the app', loginAgain.status === 302 && location(loginAgain) === '/', `${loginAgain.status}`)
const spare = { cookie: cookieOf(overHttps) }
const logout = await post(`${BASE}/logout`, {}, spare)
const afterLogout = await get(`${BASE}/`, spare)
check('logout ends the session', logout.status === 302 && location(logout) === '/login' && /Max-Age=0/.test(setCookie(logout)) && afterLogout.status === 302 && (await upgrade(spare)) === 401, `${logout.status} then ${afterLogout.status}`)

/* ── the page ──────────────────────────────────────────────────────────── */
browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 920 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })

await page.goto(BASE)
await page.waitForURL(/\/login$/, { timeout: 10_000 })
await shot('29-web-login')
await page.fill('input[name="password"]', PASSWORD)
await page.click('button[type="submit"]')
await waitForApp(page, { timeout: 15_000 })
check('the browser signs in through /login and reaches the board', new URL(page.url()).pathname === '/', page.url())
// The app opens on the project, so wait for its board.
await page.waitForSelector('.pj .card', { timeout: 20_000 }).catch(() => {})
await page.waitForTimeout(400)
await shot('30-web-dashboard')
const platform = await page.evaluate(() => document.documentElement.dataset.platform)
check('the page runs the web bridge', platform === 'web', `platform ${platform}`)
const listed = await page.locator('.pcol .pi .pi-name').allInnerTexts()
check('the project list is the folder', listed.length === 1 && listed[0].trim() === 'web-alpha', listed.join(', '))

await openProject(page, 'web-alpha', { timeout: 5000 })
await page.waitForSelector('.card', { timeout: 5000 })
const cardText = await page.locator('.card').first().innerText()
check('the board shows the ticket', cardText.includes('Paint the door'), `${ticketId}: ${cardText.split('\n')[0]}`)
await shot('31-web-board')

// files
await page.click('.tab:has-text("Files")')
await page.waitForSelector('.tnode', { timeout: 5000 })
await page.locator('.tnode', { hasText: 'AGENTS.md' }).first().click()
await page.waitForSelector('.fx .md-page .doc h1, .fx .md-page .doc h2', { timeout: 5000 })
check('a file opens', (await page.locator('.fx .etab[aria-selected="true"] .etab-name').innerText()).includes('AGENTS.md'))
await shot('32-web-file')

// artifacts, through the content origin
await page.click('.tab:has-text("Artifacts")')
const rows = '.arts-split .tnode:not(.agroup)'
await page.waitForSelector(rows, { timeout: 5000 })
const arts = await page.locator(rows).count()
check('artifacts are listed', arts === 2, `${arts} artifacts`)
await page.locator(rows, { hasText: 'shot.png' }).click()
await page.waitForSelector('.editor img', { timeout: 5000 })
await page.waitForFunction(() => document.querySelector('.editor img')?.naturalWidth > 0, { timeout: 5000 })
const img = await page.evaluate(() => {
  const el = document.querySelector('.editor img')
  return { src: el.getAttribute('src'), width: el.naturalWidth }
})
const [, contentToken, filesRoute] = new URL(img.src).pathname.split('/')
check('an artifact shows through the content origin, under a token', img.src.startsWith(`${CONTENT}/`) && contentToken.length >= 32 && filesRoute === 'files' && img.width === 2, `${img.width}px`)
await shot('33-web-artifact')

// the files route refuses what is outside the project
const id = new URL(img.src).pathname.split('/')[3]
const FILES = `${CONTENT}/${contentToken}/files`
// A dot-dot the URL parser would fold away never reaches the route, so the attempts that
// do are an encoded slash and an absolute path.
const outside = await get(`${FILES}/${id}/..%2F..%2Fetc%2Fpasswd`)
check('/files refuses a path outside the project', outside.status === 403, `${outside.status}`)
const absolute = await get(`${FILES}/${id}//etc/passwd`)
check('/files refuses an absolute path', absolute.status === 403, `${absolute.status}`)
const linkedFile = await get(`${FILES}/${id}/leak.txt`)
check('/files refuses a symlink to a file outside the project', linkedFile.status === 403, `${linkedFile.status}`)
const linkedDir = await get(`${FILES}/${id}/outside/web-gamma/AGENTS.md`)
check('/files refuses a path through a symlinked folder outside the project', linkedDir.status === 403, `${linkedDir.status}`)
const unknown = await get(`${FILES}/nope/AGENTS.md`)
check('/files refuses an unknown project: the token is for another', unknown.status === 403, `${unknown.status}`)
const mock = await get(`${FILES}/${id}/.factory/artifacts/mock.html`)
check('/files serves a page as html, with no cookie', mock.status === 200 && mock.type.startsWith('text/html') && mock.body.includes('A mock'), `${mock.status} ${mock.type}`)
const wrongFilesToken = await get(`${CONTENT}/${contentToken.slice(1)}x/files/${id}/.factory/artifacts/mock.html`)
check('/files refuses a wrong token', wrongFilesToken.status === 403, `${wrongFilesToken.status}`)
const appFiles = await get(`${BASE}/files/${id}/.factory/artifacts/mock.html`, auth)
check('the app origin serves no project file, even with the session', !appFiles.body.includes('A mock'), `${appFiles.status}`)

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

// an image pasted on the terminal lands in the project, and its path lands in the prompt
await page.locator('.dock .xterm-helper-textarea').evaluate((target) => {
  const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
  const dt = new DataTransfer()
  dt.items.add(new File([bytes], 'shot.png', { type: 'image/png' }))
  target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }))
})
await page.waitForTimeout(3000)
const pastedDirs = (await fs.readdir(projects)).map((d) => path.join(projects, d, '.factory', 'artifacts', 'pasted'))
const pasted = (await Promise.all(pastedDirs.map((d) => fs.readdir(d).then((f) => f.map((n) => path.join(d, n)), () => [])))).flat()
check('a pasted image is saved under .factory/artifacts/pasted', pasted.length === 1 && /\d{4}-\d{2}-\d{2}-1\.png$/.test(pasted[0] ?? ''), pasted.join(' '))
check('and its path is typed into the terminal', (await shown()).replace(/[\s│]+/g, '').includes('artifacts/pasted/'), (await shown()).replace(/\s+/g, ' ').slice(-120))
await page.keyboard.press('Control+U')

// a new project, in the one folder, with no dialog
await newProjectButton(page).click()
await page.waitForSelector('[role="dialog"][aria-label="New project"]')
check('no folder is asked for', (await page.locator('[role="dialog"][aria-label="New project"] .btn:has-text("Browse")').count()) === 0)
await page.fill('[role="dialog"][aria-label="New project"] input:not([type="checkbox"])', 'web-beta')
await page.click('.btn-primary:has-text("Create project")')
// Creating installs the project's dependencies, so this is the slow step of the run.
await page.waitForSelector('[role="dialog"][aria-label="New project"]', { state: 'detached', timeout: 180_000 })
await page.waitForFunction(() => document.querySelector('.topbar')?.textContent?.includes('web-beta'), { timeout: 10_000 })
const made = await fs.stat(path.join(projects, 'web-beta', '.factory', 'tickets', 'todo')).then(() => true, () => false)
check('a new project is created in the folder', made, path.join(projects, 'web-beta'))
await shot('35-web-created')

// a repository cloned into the same folder
await newProjectButton(page).click()
await page.waitForSelector('[role="dialog"][aria-label="New project"]')
await page.click('[role="dialog"][aria-label="New project"] .seg button:has-text("Clone a repository")')
await page.fill('[role="dialog"][aria-label="New project"] input:not([type="checkbox"])', `file://${gamma}`)
await page.click('.btn-primary:has-text("Clone it")')
await page.waitForSelector('[role="dialog"][aria-label="New project"]', { state: 'detached', timeout: 60_000 })
await page.waitForFunction(() => document.querySelector('.topbar')?.textContent?.includes('web-gamma'), { timeout: 10_000 })
const cloned = await fs.stat(path.join(projects, 'web-gamma', '.git')).then(() => true, () => false)
check('a git url is cloned into the folder', cloned, path.join(projects, 'web-gamma'))

await page.waitForFunction(() => document.querySelectorAll('.pcol .pi').length >= 3, { timeout: 10_000 }).catch(() => {})
const projectRows = await page.locator('.pcol .pi').count()
check('the list shows every project in the folder', projectRows === 3, `${projectRows} rows`)
await shot('36-web-three')

/* ── the phone ─────────────────────────────────────────────────────────── */
// The same page at 390x844. Nothing scrolls sideways, the dock and the panel take turns
// at the full width, and no folder on this machine is printed anywhere. The terminal's
// own text is the session's business and is out of view whenever the check reads.
const folder = path.basename(projects)
const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
const printsFolder = () => page.evaluate((f) => document.body.innerText.includes(f), folder)
const seen = (sel) => page.locator(sel).first().isVisible()
await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(300)
check('at 390 wide the home page does not scroll sideways', await fits(), `${await page.evaluate(() => document.documentElement.scrollWidth)}px wide`)
// At this width the column takes no width. The button in the top bar shows it over the page.
const colWidth = (await page.locator('.pcol').boundingBox())?.width ?? -1
check('at 390 wide the projects column takes no width, and a button in the top bar shows it', (await page.locator('.pcol[data-mode="phone"]').count()) === 1 && colWidth === 0 && (await page.locator('.tb-col').isVisible()), `column ${colWidth}px`)
await showColumn(page)
const drawerBox = await page.locator('.pcol-over .colp').boundingBox()
check('the column shows over the page and fits the phone', drawerBox && drawerBox.x >= 0 && drawerBox.x + drawerBox.width <= 390 && (await fits()), drawerBox ? `x ${drawerBox.x} width ${drawerBox.width}` : 'not shown')
await projectRow(page, 'web-alpha').hover()
await projectRow(page, 'web-alpha').locator('.pi-more').click()
await page.waitForSelector('.pmenu', { timeout: 3000 })
check('the menu of a project prints no folder and offers no Copy for one', !(await printsFolder()) && (await page.locator('.pmenu .pmi', { hasText: 'Copy the path' }).count()) === 0)
await page.keyboard.press('Escape')
await page.mouse.move(300, 600)
await shot('37-phone-home')
await showColumn(page)
await newProjectButton(page).click()
await page.waitForSelector('[role="dialog"][aria-label="New project"]')
const dialog = await page.locator('[role="dialog"][aria-label="New project"]').boundingBox()
check('the New project dialog fits the phone', dialog.x >= 0 && dialog.x + dialog.width <= 390 && (await fits()), `x ${Math.round(dialog.x)} width ${Math.round(dialog.width)}`)
await shot('38-phone-new')
await page.keyboard.press('Escape')
await page.waitForSelector('[role="dialog"][aria-label="New project"]', { state: 'detached' })
await openProject(page, 'web-alpha', { timeout: 5000 })
await page.waitForSelector('.pj .card', { timeout: 5000 })
await page.waitForTimeout(300)
check('in a project the board shows and the dock is hidden', (await seen('.board')) && !(await seen('.dock')) && (await fits()))
check('the project page prints no folder', !(await printsFolder()))
await shot('39-phone-board')
await page.click('.tab-dock')
await page.waitForSelector('.dock .xterm', { timeout: 10_000 })
await page.waitForTimeout(500)
const dockBox = await page.locator('.dock').boundingBox()
// On a phone the projects column takes no width: the dock takes all of it.
check('Terminal shows the dock at the full width and hides the board', !(await seen('.board')) && dockBox.x === 0 && dockBox.width === 390 && (await fits()), `x ${dockBox.x} width ${dockBox.width}`)
// The panel that does not fit is named with its width, so a failure says how far it goes.
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth)
await shot('40-phone-dock')
await page.click('.tab:has-text("Board")')
await page.waitForTimeout(300)
check('Board brings the board back and hides the dock', (await seen('.board')) && !(await seen('.dock')))
for (const name of ['Files', 'Artifacts', 'Browser']) {
  await page.click(`.tab:has-text("${name}")`)
  await page.waitForTimeout(500)
  if (name === 'Files') await page.locator('.tnode', { hasText: 'AGENTS.md' }).first().click()
  await page.waitForTimeout(300)
  check(`the ${name} panel fits the phone`, await fits(), `${await overflow()}px wide`)
  if (!(await fits())) await shot(`41-phone-${name.toLowerCase()}-too-wide`)
}
await shot('41-phone-browser')
await page.setViewportSize({ width: 1440, height: 920 })
await page.waitForTimeout(300)

// the browser tab: a project's own server on the VM, reached through this origin.
// A tiny dev server stands in for it: a page with one root-relative script and one
// root-relative image, a second page, a redirect to it, and a socket that echoes.
const served = []
tiny = http.createServer((req, res) => {
  served.push(req.url)
  if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<h1 id="hello">Hello from the port</h1><img id="pic" src="/pic.png"><script src="/app.js"></script>')
  if (req.url === '/second') return res.writeHead(200, { 'content-type': 'text/html' }).end(`<h1 id="hello">The second page from ${req.headers.host}</h1><a id="home" href="/">home</a>`)
  if (req.url === '/go') return res.writeHead(302, { location: '/second' }).end()
  if (req.url === '/app.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end('document.documentElement.dataset.asset = "loaded"')
  if (req.url === '/pic.png') return res.writeHead(200, { 'content-type': 'image/png' }).end(png)
  if (req.url === '/cookies') return res.writeHead(200, { 'content-type': 'text/plain' }).end(req.headers.cookie ?? 'none')
  res.writeHead(404).end()
})
new WebSocketServer({ server: tiny, path: '/echo' }).on('connection', (ws) => ws.on('message', (m) => ws.send(`echo ${m}`)))
await new Promise((r) => tiny.listen(0, '127.0.0.1', r))
const port = tiny.address().port
const other = port + 1

// an agent hands the url over: the handoff file opens the project on its browser tab
await fs.mkdir(path.join(alpha, '.factory', 'state'), { recursive: true })
await fs.writeFile(path.join(alpha, '.factory', 'state', 'browser.url'), `http://localhost:${port}/\n`)
await page.waitForSelector('iframe[title="Preview"]', { timeout: 10_000 })
const preview = page.frameLocator('iframe[title="Preview"]')
await preview.locator('#hello').waitFor({ timeout: 10_000 })
const barShows = () => page.locator('.br-bar .url input').inputValue()
const previewToken = new URL(await barShows()).pathname.split('/')[1]
const PREVIEW = `${PREVIEW_ORIGIN}/${previewToken}/preview/${port}`
check('a handed-over localhost url opens the project on the browser tab, on the preview origin', previewToken !== contentToken && (await barShows()) === `${PREVIEW}/` && (await page.locator('.topbar').innerText()).includes('web-alpha'), await barShows())
check('the frame shows the page from the port', (await preview.locator('#hello').innerText()) === 'Hello from the port')
await preview.locator('html[data-asset="loaded"]').waitFor({ timeout: 5000 })
const asset = await preview.locator('#pic').evaluate((el) => ({ width: el.naturalWidth, src: el.src }))
check('its root-relative script and image load through the proxy', served.includes('/app.js') && served.includes('/pic.png') && asset.width === 2, `${asset.src} ${asset.width}px`)
await shot('37-web-preview')

// the bar: navigate, back, reload
await page.fill('.br-bar .url input', `localhost:${port}/second`)
await page.press('.br-bar .url input', 'Enter')
await preview.locator('#hello', { hasText: 'second page' }).waitFor({ timeout: 5000 })
check('a url typed in the bar opens through the proxy, and the port sees localhost', (await barShows()) === `${PREVIEW}/second` && (await preview.locator('#hello').innerText()) === `The second page from localhost:${port}`, await barShows())
await preview.locator('#home').click()
await preview.locator('#hello', { hasText: 'Hello from' }).waitFor({ timeout: 5000 })
check('a link followed inside the frame moves the bar', (await barShows()) === `${PREVIEW}/`, await barShows())
await page.click('.br-bar [title="Back"]')
await preview.locator('#hello', { hasText: 'second page' }).waitFor({ timeout: 5000 })
check('back returns to the page before', (await barShows()) === `${PREVIEW}/second`, await barShows())
const before = served.length
await page.click('.br-bar [title="Reload"]')
for (let i = 0; i < 20 && served.length === before; i++) await page.waitForTimeout(100)
check('reload asks the port again', served.length > before && served[served.length - 1] === '/second', `${served.length - before} requests`)
// the page's own zoom: the frame lays the page out smaller and scales it up to fill the slot
const frameWidth = () => preview.locator('html').evaluate(() => window.innerWidth)
const slotWidth = await page.locator('.br-view').evaluate((el) => el.clientWidth)
await page.click('.br-bar [title="Zoom in"]')
await page.click('.br-bar [title="Zoom in"]')
await page.locator('.br-zoom-pct', { hasText: '125%' }).waitFor({ timeout: 5000 })
const zoomedBox = await page.locator('iframe[title="Preview"]').boundingBox()
check('zoom in scales the page in the frame and the frame still fills the slot', Math.abs((await frameWidth()) - slotWidth / 1.25) <= 1 && Math.abs(zoomedBox.width - slotWidth) <= 1, `${await frameWidth()} css px in a ${slotWidth} px slot`)
await shot('37b-web-preview-zoomed')
await page.click('.br-zoom-pct')
await page.locator('.br-zoom-pct', { hasText: '100%' }).waitFor({ timeout: 5000 })
check('the percent resets the frame to 100%', Math.abs((await frameWidth()) - slotWidth) <= 1, `${await frameWidth()} css px`)
const echo = await page.evaluate(
  (p) =>
    new Promise((resolve) => {
      const ws = new WebSocket(`${p.replace('http:', 'ws:')}/echo`)
      ws.onopen = () => ws.send('ping')
      ws.onmessage = (e) => {
        resolve(String(e.data))
        ws.close()
      }
      ws.onerror = () => resolve('error')
      setTimeout(() => resolve('timeout'), 5000)
    }),
  PREVIEW,
)
check('a websocket to the port goes through the proxy', echo === 'echo ping', echo)

// the rules, at the door
const forbidden = await get(`${PREVIEW_ORIGIN}/${previewToken}/preview/${other}/`)
check('/preview refuses a port the app was not told about', forbidden.status === 403, `${forbidden.status}`)
const noTokenPreview = await get(`${PREVIEW_ORIGIN}/preview/${port}/`)
check('/preview answers 403 without the token', noTokenPreview.status === 403, `${noTokenPreview.status}`)
check('the socket upgrade to /preview is refused without the token', (await upgrade({}, `${PREVIEW_ORIGIN}/preview/${port}/echo`)) === 403)
const filesPreview = await get(`${CONTENT}/${previewToken}/preview/${port}/`)
check('the files origin proxies no port', filesPreview.status === 403, `${filesPreview.status}`)
const appPreview = await get(`${BASE}/preview/${port}/`, auth)
check('the app origin proxies no port, even with the session', !appPreview.body.includes('Hello from the port'), `${appPreview.status}`)
const direct = await get(`${PREVIEW}/`)
const previewCookie = String(direct.headers['set-cookie'] ?? '')
check('/preview with the token serves the page and remembers the port and token in a cookie', direct.status === 200 && direct.body.includes('Hello from the port') && previewCookie.includes(`harness_preview=${port}.${previewToken}; Path=/; HttpOnly`), previewCookie.replace(previewToken, '<token>'))
const portCookie = { cookie: `harness_preview=${port}.${previewToken}` }
const rootAsset = await get(`${PREVIEW_ORIGIN}/app.js`, portCookie)
check('a root path with the port cookie goes to the port', rootAsset.status === 200 && rootAsset.body.includes('dataset.asset'), `${rootAsset.status} ${rootAsset.type}`)
const rootNoCookie = await get(`${PREVIEW_ORIGIN}/app.js`)
check('a root path without the port cookie is refused', rootNoCookie.status === 403, `${rootNoCookie.status}`)
const portOnly = await get(`${PREVIEW_ORIGIN}/app.js`, { cookie: `harness_preview=${port}` })
check('a port cookie without the token is refused', portOnly.status === 403, `${portOnly.status}`)
const rootPage = await get(`${BASE}/`, { cookie: `${cookie}; harness_preview=${port}.${previewToken}`, 'sec-fetch-dest': 'iframe' })
check('the page at / stays the app, even for a frame with the port cookie', rootPage.status === 200 && rootPage.body.includes('<div id="root">'), `${rootPage.status}`)
const staleCookie = await get(`${PREVIEW_ORIGIN}/app.js`, { cookie: `harness_preview=${other}.${previewToken}` })
check('a port cookie the app was not told about is refused', staleCookie.status === 403, `${staleCookie.status}`)
const redirected = await get(`${PREVIEW}/go`)
check('a redirect from the port stays under /preview', redirected.status === 302 && location(redirected) === `/${previewToken}/preview/${port}/second`, location(redirected).replace(previewToken, '<token>'))
const upstreamCookies = await get(`${PREVIEW}/cookies`, { cookie: `${cookie}; harness_preview=${port}.${previewToken}; theirs=1` })
check('the session and port cookies never reach the port', upstreamCookies.body === 'theirs=1', upstreamCookies.body)
tiny.closeAllConnections()
await new Promise((r) => tiny.close(r))
const gone = await get(`${PREVIEW}/`)
check('a port with nothing listening answers 502', gone.status === 502, `${gone.status}`)

// sign out from the page, and the door is shut again
await page.click('[aria-label="Sign out"]')
await page.waitForURL(/\/login$/, { timeout: 10_000 })
await page.goto(BASE)
await page.waitForURL(/\/login$/, { timeout: 10_000 })
check('sign out in the page ends the session', new URL(page.url()).pathname === '/login', page.url())

check('no console errors anywhere', errors.length === 0, errors.slice(0, 3).join(' | '))

await shutdown()
const failed = checks.filter((c) => !c).length
console.log(`\n${checks.length - failed}/${checks.length} passed`)
process.exit(failed ? 1 : 0)
