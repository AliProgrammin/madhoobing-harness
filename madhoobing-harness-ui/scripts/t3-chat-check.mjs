// F175: T3 Code as the chat of the new workspace, in the built app, with a real install and a
// real Claude. Three scratch projects, orchard, beacon and harbor (harbor never opens). The check:
//   1. opens the new workspace (a test run starts on the Harness chat) and picks T3 Code in the
//      setting "Chat": Harness downloads, checks and unpacks the pinned build once, with a
//      progress line (with HARNESS_T3_BIN set it uses that binary and downloads nothing);
//   2. checks the state folder: approvals on and the Midnight theme written before the first
//      start, one server, and no change to ~/.t3;
//   3. F177: orchard has no thread, so the chat column makes one by itself: the T3 Code page
//      shows it in the Midnight look, with its sidebar hidden and the third-party label (beacon
//      gets its thread when it opens in step 4, harbor never gets one, and a restart makes no
//      second empty thread);
//   4. asks Claude to write a file and goes to beacon: Needs you shows the waiting approval
//      with its project and choices, and one notification comes;
//   5. answers Allow from Needs you: the file is written and the thread goes on;
//   6. a file link in the reply opens the Files panel; the rail lists the threads, and a click
//      opens one;
//   7. quits (no T3 Code process stays), starts again: the same thread opens;
//   F168. the choice of New chat lists Claude, Codex, OpenCode and Cursor (Cursor off with its
//      reason when it is not signed in); where OpenCode is installed and signed in, an OpenCode
//      thread in beacon asks permission to write hello.txt, Needs you shows it, Approve from
//      there lets OpenCode write it, and the thread gets a plain title (no agent makes it);
//   F169. in orchard, Add a folder adds beacon (from the rail) and atlas (a plain folder, from the
//      folder dialog; a folder that holds orchard is refused). A new Claude thread of orchard
//      gets both folders (--add-dir), asks to write f169.txt in beacon, Needs you shows it,
//      Allow writes it; Changes switches to beacon and shows it, Files switches to atlas, and a
//      removal takes atlas away;
//   8. the setting goes to the Harness chat and back;
//   9. the captain, now with full access: from its row on the home page it sends a slow piece of
//      work to beacon and does none of it itself. The app quits while beacon works. After the next
//      start, with no project open, beacon ends its work, the app tells the captain one time, and a
//      click on the link in that note opens the chat in beacon;
//  10. a sheet of beacon opens beside that chat. A comment on two cells goes to the chat, the agent
//      puts a formula in the file, and the open sheet shows it with no click. Only with the built
//      copy of the Office editor;
//  11. an old folder joins with "Put my old notes in order": its first chat gets the order, writes
//      its slice and moves nothing.
// B089: the state folder starts as an old install made before B089 (the first settings, no text
// model, so T3 Code would make titles with Codex). The check proves that the start moves the
// text to Claude, that the Claude thread gets a title from Claude, that no Codex text process
// (`codex exec`) starts under the T3 Code server in the whole run (the process tree, sampled), that the T3 trace has
// no Codex text span, and that a restart leaves one access token of Harness.
// Claude runs for real, with the Claude login of this machine. The prompts are tiny.
//
// Run after `npx electron-vite build`:
//   T3_CHECK_DIR=<an empty scratch folder> node scripts/t3-chat-check.mjs
// Pictures go to a temporary folder, or to CHECK_SHOTS.
import { _electron as electron } from 'playwright'
import { promises as fs, existsSync, readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { read as readBook, utils, write } from 'xlsx'
import { OFFICE, setChat } from './_fixture.mjs'

const ROOT = process.cwd()
const SHOTS = process.env.CHECK_SHOTS || path.join(os.tmpdir(), 't3-shots')
const BASE = process.env.T3_CHECK_DIR || (await fs.mkdtemp(path.join(os.tmpdir(), 'f175-')))
const NOTES = path.join(BASE, 'notifications.jsonl')
const VERSION = /T3_VERSION = '([^']+)'/.exec(readFileSync(path.join(ROOT, 'src/shared/t3.ts'), 'utf8'))[1]
const PROMPT = 'Create a file named note.txt in this folder that contains the word hi. Then reply with one short line that links to the file as a markdown link to its absolute path.'
const TURN = 300_000
// F168: an OpenCode thread asks before it writes a file. OpenCode runs where it is installed and
// signed in on this Mac; else that part says that it did not run.
const OC_PROMPT = 'Create a file named hello.txt in this folder that contains the word hi. Do nothing else.'
const hasCli = (name) => {
  try {
    execFileSync('/bin/sh', ['-c', `command -v ${name}`], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}
const OPENCODE = hasCli('opencode')
/** The OpenCode processes of this Mac. The ones that the check started must stop with it. */
const openCodePids = () => {
  try {
    // The program itself, not each command line that has its name.
    const rows = execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' }).split('\n').map((r) => /^\s*(\d+)\s+(\S+)/.exec(r))
    return rows.filter((m) => m && path.basename(m[2]) === 'opencode').map((m) => m[1])
  } catch {
    return []
  }
}
const ocBefore = new Set(openCodePids())

const results = []
const check = (name, pass, detail = '') => {
  results.push(pass)
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`)
}
async function until(fn, ms, what) {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn().catch(() => null)
    if (v) return v
    if (Date.now() > end) throw new Error(`timed out: ${what}`)
    await new Promise((r) => setTimeout(r, 500))
  }
}

async function scratch(name) {
  const dir = path.join(BASE, name)
  await fs.rm(dir, { recursive: true, force: true })
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'README.md'), `# ${name}\n`)
  execFileSync('git', ['init', '-q'], { cwd: dir })
  execFileSync('git', ['add', '.'], { cwd: dir })
  execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.invalid', 'commit', '-qm', 'start'], { cwd: dir })
  return fs.realpath(dir)
}

await fs.mkdir(BASE, { recursive: true })
await fs.mkdir(SHOTS, { recursive: true })
await fs.rm(NOTES, { force: true })
const orchard = await scratch('orchard')
const beacon = await scratch('beacon')
// F177: harbor never opens in the check, so it must get no thread.
const harbor = await scratch('harbor')
// F169: atlas is a plain folder, not a project of Harness. It is added to a chat of orchard.
const atlas = await scratch('atlas')
await fs.writeFile(path.join(atlas, 'atlas-notes.md'), '# atlas\n')
const ud = path.join(BASE, 'user-data')
await fs.mkdir(ud, { recursive: true })
const entry = (p, color) => ({ id: crypto.createHash('sha1').update(p).digest('hex').slice(0, 10), name: path.basename(p), path: p, kind: 'develop', color, addedAt: Date.now() })
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([entry(orchard, '#79beff'), entry(beacon, '#60dcad'), entry(harbor, '#ffbf71')]))
/** F177: the threads that the rail lists for each project. */
const railThreads = (page) =>
  page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.mw-group')].map((g) => [g.querySelector('.mw-project-name')?.textContent ?? '', g.querySelectorAll('.mw-session[data-thread]').length])))

const home = path.join(ud, 't3', 'home')
const ocState = path.join(BASE, 'opencode-state')
await fs.mkdir(path.join(ocState, 'opencode'), { recursive: true })
await fs.writeFile(path.join(ocState, 'opencode', 'model.json'), JSON.stringify({ recent: [{ providerID: 'openai', modelID: 'gpt-6-luna' }] }))
/** The processes of the T3 Code server of this user data folder and the agents it started. */
const servers = () => {
  try {
    return execFileSync('pgrep', ['-f', home], { encoding: 'utf8' }).trim().split('\n').filter(Boolean)
  } catch {
    return []
  }
}
/** B089: each process under a T3 Code server of this user data folder, sampled while the check
 *  runs. T3 Code makes text with Codex by `codex exec` (runCodexJson): such a process there means
 *  that T3 Code sent text of the user to OpenAI. `codex app-server` is the provider check of
 *  T3 Code: it starts with each server, before any thread, to list the Codex models. */
const seen = new Map()
function sampleTree() {
  let rows
  try {
    rows = execFileSync('ps', ['-ax', '-o', 'pid=,ppid=,command='], { encoding: 'utf8' }).split('\n')
  } catch {
    return
  }
  const parent = new Map()
  const cmd = new Map()
  for (const r of rows) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(r)
    if (m) (parent.set(+m[1], +m[2]), cmd.set(+m[1], m[3]))
  }
  const roots = new Set([...cmd].filter(([, c]) => c.includes(' serve ') && c.includes(home)).map(([pid]) => pid))
  for (const pid of cmd.keys()) {
    let p = parent.get(pid)
    for (let i = 0; p && i < 40 && !roots.has(p); i++) p = parent.get(p)
    if (p && roots.has(p) && !seen.has(pid)) seen.set(pid, cmd.get(pid).slice(0, 8000))
  }
}
/** The Codex programs: `codex ...`, or `node .../codex.js ...`; not a tool that names the package. */
const codexAll = () => [...seen.values()].filter((c) => /(^|\/)codex$/.test(c.split(' ')[0]) || /^\S*node\S* \S*\/codex\.js(\s|$)/.test(c))
// `codex --version` is the version check of T3 Code: it sends no text either.
const codexText = () => codexAll().filter((c) => !/(^|[\s/])codex(\.js)?\s+(app-server|--version)(\s|$)/.test(c))
const traceSpans = () => {
  const file = path.join(home, 'userdata', 'logs', 'server.trace.ndjson')
  return existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/"name":"([^"]*TextGeneration[^"]*)"/g)].map((m) => m[1]) : []
}
/** The bearer tokens of Harness in the state folder, by the T3 Code CLI. */
const harnessTokens = (bin) =>
  JSON.parse(execFileSync(bin, ['auth', 'session', 'list', '--json', '--base-dir', home], { encoding: 'utf8', env: { ...process.env, T3CODE_HOME: home } })).filter(
    (s) => s.method === 'bearer-access-token' && s.client?.label === 'Harness',
  )

/** A stamp of ~/.t3, the T3 Code folder of the user: Harness must not touch it. */
const userT3 = () => {
  const dir = path.join(os.homedir(), '.t3')
  if (!existsSync(dir)) return 'none'
  const files = ['', 'userdata', 'userdata/settings.json', 'userdata/statev2.sqlite'].map((f) => path.join(dir, f)).filter(existsSync)
  return files.map((f) => `${f}:${statSync(f).mtimeMs}`).join('|')
}
const notes = () => (existsSync(NOTES) ? readFileSync(NOTES, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

const guestUrl = (app) => app.evaluate(({ webContents }) => webContents.getAllWebContents().find((w) => w.getType() === 'webview')?.getURL() ?? null)
const inGuest = (app, code) =>
  app.evaluate(async ({ webContents }, code) => {
    const w = webContents.getAllWebContents().find((x) => x.getType() === 'webview')
    return w ? w.executeJavaScript(code) : null
  }, code)
async function shoot(app, name) {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'))
  await fs.writeFile(path.join(SHOTS, name), Buffer.from(png, 'base64'))
}
/** The page has a T3 Code session: the server says so, not the text of the page. */
const signedIn = `fetch('/api/auth/session').then((r) => r.json()).then((s) => s.authenticated === true, () => false)`
/** The composer of T3 Code shows. */
// In a column under 640 px T3 Code uses its phone layout: the composer rests as a pill with
// "Expand composer", and a click opens it.
const composer = (app) => inGuest(app, `!!document.querySelector('button[aria-label="Expand composer"]') || [...document.querySelectorAll('textarea:not(.xterm-helper-textarea),[role="textbox"],[contenteditable]:not([contenteditable="false"])')].some((e) => e.offsetParent)`)
/** Type a prompt in the composer of T3 Code and send it with Enter, as a person does. */
async function typeInGuest(app, text) {
  await inGuest(app, `document.querySelector('button[aria-label="Expand composer"]')?.click()`)
  await new Promise((r) => setTimeout(r, 800))
  const focused = await inGuest(app, `(() => {
    const el = [...document.querySelectorAll('textarea:not(.xterm-helper-textarea),[role="textbox"],[contenteditable]:not([contenteditable="false"])')].filter((e) => e.offsetParent).pop()
    if (!el) return false
    el.focus()
    return true
  })()`)
  if (!focused) return false
  await app.evaluate(async ({ webContents }, text) => {
    const w = webContents.getAllWebContents().find((x) => x.getType() === 'webview')
    w.focus()
    w.insertText(text)
    await new Promise((r) => setTimeout(r, 400))
    w.sendInputEvent({ type: 'keyDown', keyCode: 'Return' })
    w.sendInputEvent({ type: 'char', keyCode: '\r' })
    w.sendInputEvent({ type: 'keyUp', keyCode: 'Return' })
  }, text)
  return true
}
/** Go through the first-run screens of T3 Code, as a person does. The buttons it pressed. */
async function throughOnboarding(app) {
  const pressed = []
  for (let i = 0; i < 6; i++) {
    const r = await inGuest(app, `(() => {
      if ([...document.querySelectorAll('textarea:not(.xterm-helper-textarea),[role="textbox"],[contenteditable]:not([contenteditable="false"])')].some((e) => e.offsetParent)) return 'composer'
      const b = [...document.querySelectorAll('button')].find((e) => e.offsetParent && /^(start|get started|continue|skip|next|done|got it)\\b/i.test(e.innerText.trim()))
      if (!b) return null
      b.click()
      return b.innerText.trim()
    })()`)
    if (r === 'composer') return pressed
    if (r) pressed.push(r)
    await new Promise((res) => setTimeout(res, 2500))
  }
  return pressed
}

async function launch() {
  // F168: a scratch state folder of OpenCode, whose last model is an OpenAI model of the login of
  // OpenCode. Harness starts a new OpenCode thread on the last model of OpenCode.
  const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud, INTERROGATOR_BROWSER: 'none', HARNESS_NOTIFY_LOG: NOTES, XDG_STATE_HOME: ocState } })
  // The lines of the T3 Code part of the main process, for a failure.
  const log = (d) => String(d).split('\n').filter((l) => l.includes('[t3]')).forEach((l) => console.log(`     main: ${l}`))
  app.process().stdout?.on('data', log)
  app.process().stderr?.on('data', log)
  const page = await app.firstWindow()
  await page.setViewportSize({ width: 1440, height: 900 }).catch(() => undefined)
  return { app, page }
}
async function openProject(page, name) {
  await page.waitForSelector('.lane', { timeout: 30_000 })
  await page.locator('.lane', { hasText: name }).locator('.lane-more').click()
  await page.locator('.lane[data-open="true"] .drawer-actions .btn-primary').click()
}

const before = userT3()
// The user chose to approve each action after Harness gave full access: that choice stays, and
// this check sees the permission requests. No text model, as before B089: T3 Code would use Codex.
await fs.mkdir(path.dirname(home), { recursive: true })
await fs.writeFile(path.join(path.dirname(home), 'harness.json'), JSON.stringify({ current: {}, fullAccess: true }))
await fs.mkdir(path.join(home, 'userdata'), { recursive: true })
await fs.writeFile(
  path.join(home, 'userdata', 'settings.json'),
  JSON.stringify({ defaultRuntimeMode: 'approval-required', defaultTheme: 'harness-midnight', defaultThemeSetAt: new Date().toISOString() }, null, 2),
)
const sampler = setInterval(sampleTree, 300)
let app
let threadId = null
let beaconThread = null
try {
  /* ── 1. the setting, and the install with a progress line ─────────── */
  ;({ app } = await launch())
  let page = await app.firstWindow()
  await openProject(page, 'orchard')
  await page.waitForSelector('.mw', { timeout: 10_000 })
  check('a test run starts on the Harness chat', (await setChat(page)) === 'harness' && (await page.locator('button:has-text("Start a Claude chat")').count()) === 1)
  const t0 = Date.now()
  await setChat(page, 't3')
  const download = !process.env.HARNESS_T3_BIN
  if (download) {
    await page.waitForSelector('.t3-chat[data-state="installing"] progress', { timeout: 60_000 })
    await until(async () => /Installing T3 Code [\d.]+ once: [1-9]\d* of \d+ MB/.test(await page.locator('.t3-wait').innerText()), 120_000, 'download progress')
    const line = await page.locator('.t3-wait').innerText()
    await shoot(app, 'install-progress.png')
    check('the chat column shows a progress line while T3 Code installs', /Installing T3 Code/.test(line), line.replace(/\s+/g, ' '))
  }
  await page.waitForSelector('.t3-chat[data-state="ready"]', { timeout: 20 * 60_000 })
  const runtime = path.join(ud, 't3', 'runtime', VERSION)
  check(
    download ? `T3 Code ${VERSION} is installed in the user data folder` : 'T3 Code starts with HARNESS_T3_BIN',
    !download || readFileSync(path.join(runtime, '.install-complete'), 'utf8').trim() === VERSION,
    `${Math.round((Date.now() - t0) / 1000)} s`,
  )

  /* ── 2. the state folder of Harness ────────────────────────────────── */
  const settings = JSON.parse(readFileSync(path.join(home, 'userdata', 'settings.json'), 'utf8'))
  const theme = JSON.parse(readFileSync(path.join(home, 'userdata', 'themes', 'harness-midnight.json'), 'utf8'))
  check('settings.json keeps the approvals that the user chose, and the Midnight theme', settings.defaultRuntimeMode === 'approval-required' && settings.defaultTheme === 'harness-midnight', JSON.stringify(settings))
  check(
    'the start moved the text of the old install (titles, commit messages) from Codex to Claude',
    settings.textGenerationModelSelection?.instanceId === 'claudeAgent' && !settings.sourceControlWriterModelSelection,
    JSON.stringify(settings.textGenerationModelSelection),
  )
  check('the Midnight theme file has the colors of the new workspace', theme.canvas === '#111317' && theme.accent === '#86b4ff')
  const procs = servers()
  check('one T3 Code server runs, with the state folder of Harness', procs.length >= 1, `${procs.length} processes name ${home}`)

  /* ── 3. a thread in the Midnight look, with no T3 Code sidebar ─────── */
  // F177: orchard has no thread: the chat column makes one by itself, with no click.
  const url = await until(async () => {
    const u = await guestUrl(app)
    return u && /^http:\/\/127\.0\.0\.1:\d+\/[^/]+\/[^/]+$/.test(u) && u
  }, 60_000, 'the thread in the webview')
  threadId = decodeURIComponent(url.split('/').pop())
  const firstRail = await railThreads(page)
  check(
    'F177: a project with no thread gets one when it opens, with no click; a project that did not open gets none',
    firstRail.orchard === 1 && firstRail.beacon === 0 && firstRail.harbor === 0 && (await page.locator('.t3-chat button:has-text("New chat")').count()) === 0,
    JSON.stringify(firstRail),
  )
  await until(async () => (await inGuest(app, 'document.body.innerText.length')) > 40, 60_000, 'the T3 Code page')
  await new Promise((r) => setTimeout(r, 3000))
  const steps = await throughOnboarding(app)
  if (steps.length) {
    console.log(`     first-run screens of T3 Code: ${steps.join(' > ')}`)
    await shoot(app, 'first-run.png')
    // The first run can leave the thread: the rail opens it again.
    if ((await guestUrl(app)) !== url) {
      await page.click(`.mw-session[data-thread="${threadId}"]`)
      await until(async () => (await guestUrl(app)) === url, 30_000, 'the thread again')
    }
  }
  await until(() => composer(app), 60_000, 'the composer of T3 Code')
  await new Promise((r) => setTimeout(r, 1500))
  await shoot(app, 'midnight-thread.png')
  const look = await inGuest(app, `(async () => {
    const bg = getComputedStyle(document.body).backgroundColor
    const side = [...document.querySelectorAll('[data-slot="sidebar"],[data-slot="sidebar-container"]')].filter((e) => e.offsetParent || getComputedStyle(e).display !== 'none')
    return { bg, dark: document.documentElement.classList.contains('dark'), sidebars: side.length, theme: localStorage.getItem('t3code:theme'), canvas: getComputedStyle(document.documentElement).getPropertyValue('--app-theme-canvas').trim(), signedIn: (await (await fetch('/api/auth/session')).json()).authenticated === true }
  })()`)
  check('the T3 Code page is signed in, dark, and in the Midnight colors', look?.signedIn && look.dark && look.theme === 'harness-midnight' && !!look.canvas, JSON.stringify(look))
  check('the T3 Code sidebar is hidden', look?.sidebars === 0)
  const label = await page.locator('.t3-label').innerText()
  check('the chat is labeled as third-party T3 Code, with no T3 logo', /T3 Code - third-party chat, not affiliated/.test(label) && (await page.locator('.t3-label img, .t3-label svg').count()) === 0, label.replace(/\s+/g, ' '))
  check('the rail lists the new thread', (await page.locator(`.mw-session[data-thread="${threadId}"]`).count()) === 1)

  /* ── 4. an approval in Needs you while another project shows ────────── */
  check('the prompt goes into the composer of T3 Code', await typeInGuest(app, PROMPT))
  await new Promise((r) => setTimeout(r, 2500))
  await page.keyboard.press('Meta+2')
  await page.waitForSelector('.tb-name:has-text("beacon")', { timeout: 15_000 })
  const need = page.locator('.mw-need-item[data-kind="agent-permission"]')
  await need.waitFor({ timeout: TURN })
  await page.waitForTimeout(800)
  await shoot(app, 'needs-you-approval.png')
  const meta = await need.locator('.mw-need-meta').innerText()
  const head = await need.locator('.mw-need b').innerText()
  const choices = await need.locator('.mw-need-answer button').allInnerTexts()
  check('Needs you shows the approval with its project, its kind and its choices', meta.includes('orchard') && /asks for permission/.test(meta) && choices.includes('Allow'), `${meta} | ${head} | ${choices.join(', ')}`)
  check('the approval names the file', /note\.txt/.test(head), head)
  // F177: beacon opened, so it got its own thread, with the composer ready.
  const beaconUrl = await until(async () => {
    const u = await guestUrl(app)
    return u && u !== url && /^http:\/\/127\.0\.0\.1:\d+\/[^/]+\/[^/]+$/.test(u) && u
  }, 60_000, 'the thread of beacon')
  beaconThread = decodeURIComponent(beaconUrl.split('/').pop())
  await until(() => composer(app), 60_000, 'the composer of beacon').catch(() => null)
  await page.waitForTimeout(1000)
  await shoot(app, 'F177-beacon-thread-by-itself.png')
  const beaconRail = await railThreads(page)
  check('F177: beacon opened and got one thread by itself, with the composer ready; harbor has none', beaconRail.beacon === 1 && beaconRail.harbor === 0 && !!(await composer(app)), JSON.stringify(beaconRail))
  const note = await until(async () => notes().find((n) => n.chat === `t3:${threadId}`), 15_000, 'the notification').catch(() => null)
  check('one notification comes for the wait of a thread that is not on the screen', !!note && notes().filter((n) => n.chat === `t3:${threadId}`).length === 1, note ? `${note.project} | ${note.question}` : 'none')

  /* ── 5. the answer from Needs you reaches the thread ─────────────────── */
  await need.locator('.mw-need-answer button', { hasText: /^Allow$/ }).click()
  await until(async () => existsSync(path.join(orchard, 'note.txt')), TURN, 'note.txt')
  check('Allow from Needs you lets Claude write the file', readFileSync(path.join(orchard, 'note.txt'), 'utf8').includes('hi'))
  await until(async () => (await page.locator('.mw-need-item').count()) === 0, 30_000, 'Needs you to empty')
  check('the wait leaves Needs you', true)

  /* ── 6. the thread goes on; a file link opens Files; the rail ──────── */
  await page.locator('.mw-project', { hasText: 'orchard' }).click()
  await page.waitForSelector('.tb-name:has-text("orchard")', { timeout: 15_000 })
  await until(async () => (await guestUrl(app)) === url, 30_000, 'the thread of orchard')
  // a finished chat has no dot
  const replied = await until(async () => (await page.locator(`.mw-session[data-thread="${threadId}"] .mw-session-dot`).count()) === 0, TURN, 'the end of the turn').catch(() => false)
  await page.waitForTimeout(1500)
  await shoot(app, 'thread-continued.png')
  const title = await page.locator(`.mw-session[data-thread="${threadId}"] .mw-session-text`).innerText()
  check('the thread continues after the answer and the rail shows it as ready', !!replied, title.replace(/\s+/g, ' '))
  const named = await until(async () => {
    const t = (await page.locator(`.mw-session[data-thread="${threadId}"] .mw-session-text`).innerText()).replace(/\s+/g, ' ').trim()
    return t && !t.startsWith('New thread') && t
  }, 60_000, 'the title of the thread').catch(() => null)
  const spans = traceSpans()
  check('the Claude thread gets a title, and Claude made it', !!named && spans.includes('ClaudeTextGeneration.generateThreadTitle'), `${named} | ${[...new Set(spans)].filter((s) => /\./.test(s)).join(', ')}`)
  check('the T3 trace has no Codex text span', !spans.some((s) => /^Codex/.test(s) && /\./.test(s)))
  const hasLink = await inGuest(app, `!!document.querySelector('a[data-markdown-copy],a.chat-markdown-file-link')`)
  if (hasLink) {
    await inGuest(app, `document.querySelector('a[data-markdown-copy],a.chat-markdown-file-link').click()`)
    const opened = await until(async () => (await page.locator('.mw-live .mw-stage-tab[aria-selected="true"]').innerText().catch(() => '')).includes('Files') && /note\.txt[\s\S]*Ln 1, Col 1/.test(await page.locator('[data-panel-frame="files"]').innerText()), 15_000, 'Files on note.txt').catch(() => false)
    await page.waitForTimeout(800)
    await shoot(app, 'file-link-files.png')
    check('a file link in the reply opens the file in the Files panel of Harness', !!opened)
    await page.locator('.mw-stage-tab', { hasText: 'Work' }).click()
  } else {
    console.log('     not checked: the reply of Claude has no file link to click')
  }
  await page.click('.mw-session.mw-new:has-text("New chat")')
  const second = await until(async () => {
    const ids = await page.locator('.mw-session[data-thread]').evaluateAll((els) => els.map((e) => e.dataset.thread))
    return ids.find((i) => i !== threadId && i !== beaconThread)
  }, 30_000, 'a second thread')
  await until(async () => (await guestUrl(app))?.endsWith(second), 30_000, 'the second thread in the webview')
  await page.click(`.mw-session[data-thread="${threadId}"]`)
  await until(async () => (await guestUrl(app)) === url, 30_000, 'the first thread again')
  check('the rail lists the threads of the project, and a click opens one', true, `${await page.locator('.mw-session[data-thread]').count()} threads`)

  /* ── 7. quit and start again: the same thread ────────────────────────── */
  await app.close()
  app = null
  await until(async () => servers().length === 0, 20_000, 'the T3 Code server to stop').catch(() => null)
  check('no T3 Code process runs after the app quits', servers().length === 0, servers().join(','))
  ;({ app } = await launch())
  page = await app.firstWindow()
  await openProject(page, 'orchard')
  await page.waitForSelector('.mw', { timeout: 30_000 })
  const reopened = await until(async () => {
    const u = await guestUrl(app)
    return u && u.endsWith(`/${threadId}`) && u
  }, 120_000, 'the same thread after a restart').catch(() => null)
  await until(() => composer(app), 60_000, 'the composer').catch(() => null)
  await page.waitForTimeout(1500)
  await shoot(app, 'restart-same-thread.png')
  check('a restart opens the same thread, signed in', !!reopened && (await inGuest(app, signedIn)), reopened ?? '')
  const tokens = harnessTokens(process.env.HARNESS_T3_BIN || path.join(runtime, 't3'))
  check('after a restart one access token of Harness is valid: the start revoked the old one', tokens.length === 1, tokens.map((t) => `${t.sessionId.slice(0, 8)} until ${t.expiresAt}`).join(', '))
  // F177: after the restart, beacon opens on its one empty thread: no second empty thread.
  await page.keyboard.press('Meta+2')
  await page.waitForSelector('.tb-name:has-text("beacon")', { timeout: 15_000 })
  const beaconAgain = await until(async () => (await guestUrl(app))?.endsWith(`/${beaconThread}`), 60_000, 'the thread of beacon after a restart').catch(() => false)
  await page.waitForTimeout(1500)
  const restartRail = await railThreads(page)
  await shoot(app, 'F177-restart-no-second-thread.png')
  check('F177: after a restart, each project keeps its threads: no second empty thread, none for harbor, and the rail hides the empty one of orchard', !!beaconAgain && restartRail.orchard === 1 && restartRail.beacon === 1 && restartRail.harbor === 0, JSON.stringify(restartRail))
  await page.keyboard.press('Meta+1')
  await page.waitForSelector('.tb-name:has-text("orchard")', { timeout: 15_000 })
  await until(async () => (await guestUrl(app))?.endsWith(`/${threadId}`), 30_000, 'the thread of orchard again')

  /* ── F168: OpenCode and Cursor in New chat; an OpenCode approval in Needs you ── */
  await page.keyboard.press('Meta+2')
  await page.waitForSelector('.tb-name:has-text("beacon")', { timeout: 15_000 })
  await page.click('button[aria-label="Pick the agent of a new chat"]')
  const menu = page.locator('.mw-agent-menu')
  await until(async () => (await menu.locator('button').count()) === 4, 30_000, 'the agents of New chat')
  await page.waitForTimeout(500)
  await shoot(app, 'F168-agent-choice.png')
  const items = await menu.locator('button').evaluateAll((els) => els.map((e) => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), off: e.disabled })))
  console.log(`     the choice: ${items.map((i) => `${i.text}${i.off ? ' (off)' : ''}`).join(' | ')}`)
  check('F168: New chat offers Claude, Codex, OpenCode and Cursor', items.map((i) => i.text.split(' ')[0]).join(',') === 'Claude,Codex,OpenCode,Cursor')
  const oc = items[2]
  const cursor = items[3]
  check('F168: Cursor shows why it cannot start when it is not signed in', !cursor.off || /Not signed in|cannot|install/i.test(cursor.text), cursor.text)
  if (!OPENCODE || oc.off) {
    console.log(`     not checked: OpenCode cannot start on this Mac (${oc.text})`)
    await page.keyboard.press('Escape')
  } else {
    const before = new Set(await page.locator('.mw-session[data-thread]').evaluateAll((els) => els.map((e) => e.dataset.thread)))
    const titleSpans = () => traceSpans().filter((x) => x.endsWith('generateThreadTitle')).length
    const spansBefore = titleSpans()
    await menu.locator('button', { hasText: 'OpenCode' }).click()
    const ocThread = await until(async () => {
      const ids = await page.locator('.mw-session[data-thread]').evaluateAll((els) => els.map((e) => e.dataset.thread))
      return ids.find((i) => !before.has(i))
    }, 60_000, 'the OpenCode thread')
    await until(async () => (await guestUrl(app))?.endsWith(`/${ocThread}`), 30_000, 'the OpenCode thread in the webview')
    await until(() => composer(app), 60_000, 'the composer of the OpenCode thread')
    const ocRow = page.locator(`.mw-session[data-thread="${ocThread}"] .mw-session-text`)
    const ocMeta = await page.locator(`.mw-session[data-thread="${ocThread}"] .mw-session-mark`).getAttribute('title')
    await page.waitForTimeout(1500)
    await shoot(app, 'F168-opencode-thread.png')
    check('F168: the OpenCode thread starts in beacon, and the rail names its agent', /OpenCode/.test(ocMeta), ocMeta)
    check('F168: the prompt goes into the composer of the OpenCode thread', await typeInGuest(app, OC_PROMPT))
    await new Promise((r) => setTimeout(r, 2500))
    await page.keyboard.press('Meta+1')
    await page.waitForSelector('.tb-name:has-text("orchard")', { timeout: 15_000 })
    // OpenCode can ask to run a command (pwd, ls) before it asks to edit the file: the check
    // answers each wait of the thread from Needs you, as a person does, until the file is there.
    const hello = path.join(beacon, 'hello.txt')
    const ocNeed = page.locator('.mw-need-item[data-kind="agent-permission"]', { hasText: 'OpenCode asks' })
    const heads = []
    let allow = 'Approve'
    for (let i = 0; i < 5 && !existsSync(hello); i++) {
      const asked = await until(async () => existsSync(hello) || await ocNeed.first().isVisible(), i === 0 ? TURN : 120_000, 'the file or another permission').catch(() => false)
      if (!asked || existsSync(hello)) break
      await page.waitForTimeout(800)
      const one = ocNeed.first()
      const meta = await one.locator('.mw-need-meta').innerText()
      const head = await one.locator('.mw-need b').innerText()
      const choices = await one.locator('.mw-need-answer button').allInnerTexts()
      heads.push(head)
      if (i === 0) {
        check('F168: Needs you shows the permission of the OpenCode thread, with its project, agent and choices', meta.includes('beacon') && /OpenCode asks for permission/.test(meta) && choices.length > 0, `${meta} | ${head} | ${choices.join(', ')}`)
        const ocNote = await until(async () => notes().find((n) => n.chat === `t3:${ocThread}`), 15_000, 'the notification').catch(() => null)
        check('F168: one notification comes for the OpenCode wait', !!ocNote, ocNote ? `${ocNote.project} | ${ocNote.question}` : 'none')
      }
      if (/hello\.txt/.test(head)) await shoot(app, 'F168-needs-you-opencode.png')
      allow = choices.find((c) => /^(Allow|Allow once|Approve)$/i.test(c.trim())) ?? choices[0]
      await one.locator('.mw-need-answer button', { hasText: allow }).first().click()
      await until(async () => existsSync(hello) || (await ocNeed.count()) === 0, 60_000, 'the answer to reach OpenCode').catch(() => null)
    }
    await until(async () => existsSync(hello), 120_000, 'hello.txt').catch(() => null)
    console.log(`     the waits of the OpenCode thread: ${heads.join(' | ') || 'none'}`)
    if (!heads.length) {
      check('F168: the OpenCode thread asks permission for the edit, in Needs you', false, existsSync(hello) ? 'OpenCode wrote hello.txt with no question' : 'no wait came')
    } else {
      check('F168: one wait of the OpenCode thread is the edit of hello.txt', heads.some((h) => /hello\.txt/.test(h)), heads.join(' | '))
      check(`F168: ${allow} from Needs you lets OpenCode write the file`, existsSync(hello) && readFileSync(hello, 'utf8').includes('hi'))
      await until(async () => (await page.locator('.mw-need-item').count()) === 0, 60_000, 'Needs you to empty').catch(() => null)
      check('F168: the OpenCode wait leaves Needs you', (await page.locator('.mw-need-item').count()) === 0)
    }
    // B089 for OpenCode: the text agent is Claude, so Harness writes the title from the first
    // words, and no agent makes a title for this thread.
    const ocTitle = await until(async () => {
      const t = (await ocRow.innerText()).replace(/\s+/g, ' ').trim()
      return t && !t.startsWith('New thread') && t
    }, 120_000, 'the title of the OpenCode thread').catch(() => null)
    await page.waitForTimeout(3000)
    check('F168: the OpenCode thread gets a plain title from its first words, and no agent made a title for it', !!ocTitle && ocTitle.startsWith('Create a file named hello.txt') && titleSpans() === spansBefore, `${ocTitle} | title spans ${spansBefore} -> ${titleSpans()}`)
    await page.keyboard.press('Meta+2')
    await page.waitForSelector('.tb-name:has-text("beacon")', { timeout: 15_000 })
    await until(async () => (await guestUrl(app))?.endsWith(`/${ocThread}`), 30_000, 'the OpenCode thread again').catch(() => null)
    await page.waitForTimeout(4000)
    await shoot(app, 'F168-opencode-thread-done.png')
  }
  await page.keyboard.press('Meta+1')
  await page.waitForSelector('.tb-name:has-text("orchard")', { timeout: 15_000 })
  await until(async () => (await guestUrl(app))?.endsWith(`/${threadId}`), 30_000, 'the thread of orchard again')

  /* ── F169: one chat across several folders ───────────────────────────── */
  // In orchard, Add a folder adds beacon (a project of the rail) and atlas (a folder from the
  // folder dialog). A new Claude thread in orchard writes a file in beacon after Allow from Needs
  // you. The Diff panel shows the change in beacon, the Files panel shows atlas, and a removal
  // takes atlas away.
  const chips = async () => (await page.locator('.t3-folder').allInnerTexts()).map((t) => t.trim())
  await until(async () => (await chips()).length > 0, 30_000, 'the folders of the chat')
  check('F169: the chat shows its folder: the project', JSON.stringify(await chips()) === '["orchard"]', (await chips()).join(', '))
  await page.click('.t3-folder-add')
  const folderMenu = (await page.locator('.t3-folder-menu button').allInnerTexts()).map((t) => t.split('\n')[0].trim())
  check('F169: Add a folder lists the other projects of the rail and the folder dialog', JSON.stringify(folderMenu) === '["beacon","harbor","Choose a folder"]', folderMenu.join(', '))
  await page.locator('.t3-folder-menu button', { hasText: 'beacon' }).click()
  await until(async () => (await chips()).includes('beacon'), 30_000, 'beacon in the folders')
  // The folder dialog of the OS cannot be driven: the check gives its answer, as a person picks.
  const pickInDialog = (dir) => app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
  }, dir)
  await pickInDialog(BASE)
  await page.click('.t3-folder-add')
  await page.locator('.t3-folder-menu button', { hasText: 'Choose a folder' }).click()
  const refusal = await until(async () => (await page.locator('.t3-folder-error').innerText().catch(() => '')) || null, 15_000, 'the refusal').catch(() => '')
  check('F169: a folder that holds the project is refused, with the reason', /holds this project/.test(refusal) && !(await chips()).includes(path.basename(BASE)), refusal)
  await pickInDialog(atlas)
  await page.click('.t3-folder-add')
  await page.locator('.t3-folder-menu button', { hasText: 'Choose a folder' }).click()
  await until(async () => (await chips()).includes('atlas'), 30_000, 'atlas in the folders')
  await page.waitForTimeout(800)
  await shoot(app, 'F169-folders.png')
  check('F169: the chat shows its folders: orchard, beacon and atlas', JSON.stringify(await chips()) === '["orchard","beacon","atlas"]', (await chips()).join(', '))

  const beforeF169 = new Set(await page.locator('.mw-session[data-thread]').evaluateAll((els) => els.map((e) => e.dataset.thread)))
  await page.click('.mw-session.mw-new:has-text("New chat")')
  const f169Thread = await until(async () => {
    const ids = await page.locator('.mw-session[data-thread]').evaluateAll((els) => els.map((e) => e.dataset.thread))
    return ids.find((i) => !beforeF169.has(i))
  }, 60_000, 'the F169 thread')
  await until(async () => (await guestUrl(app))?.endsWith(`/${f169Thread}`), 30_000, 'the F169 thread in the webview')
  await until(() => composer(app), 60_000, 'the composer of the F169 thread')
  check('F169: the prompt goes into a new Claude thread of orchard', await typeInGuest(app, `Create a file named f169.txt in the folder ${beacon} that contains the word hi. Do nothing else.`))
  await new Promise((r) => setTimeout(r, 2500))
  await page.keyboard.press('Meta+2')
  await page.waitForSelector('.tb-name:has-text("beacon")', { timeout: 15_000 })
  const f169File = path.join(beacon, 'f169.txt')
  const f169Need = page.locator('.mw-need-item[data-kind="agent-permission"]', { hasText: 'orchard' })
  const f169Heads = []
  for (let i = 0; i < 5 && !existsSync(f169File); i++) {
    const asked = await until(async () => existsSync(f169File) || await f169Need.first().isVisible(), i === 0 ? TURN : 120_000, 'the file or another permission').catch(() => false)
    if (!asked || existsSync(f169File)) break
    await page.waitForTimeout(800)
    const one = f169Need.first()
    const head = await one.locator('.mw-need b').innerText()
    f169Heads.push(head)
    if (/f169\.txt/.test(head)) await shoot(app, 'F169-needs-you-second-folder.png')
    const choices = await one.locator('.mw-need-answer button').allInnerTexts()
    const allow = choices.find((c) => /^(Allow|Allow once|Approve)$/i.test(c.trim())) ?? choices[0]
    await one.locator('.mw-need-answer button', { hasText: allow }).first().click()
    await until(async () => existsSync(f169File) || (await f169Need.count()) === 0, 60_000, 'the answer to reach Claude').catch(() => null)
  }
  await until(async () => existsSync(f169File), 120_000, 'f169.txt').catch(() => null)
  console.log(`     the waits of the F169 thread: ${f169Heads.join(' | ') || 'none'}`)
  check('F169: Needs you shows the approval of the edit in the second folder, under the project of the chat', f169Heads.some((h) => /f169\.txt/.test(h)), f169Heads.join(' | '))
  check('F169: Allow from Needs you lets Claude write the file in beacon', existsSync(f169File) && readFileSync(f169File, 'utf8').includes('hi'))
  const addDirs = [...seen.values()].filter((c) => c.includes('--add-dir'))
  check('F169: Claude got beacon and atlas from T3 Code as extra folders (--add-dir)', addDirs.some((c) => c.includes(beacon) && c.includes(atlas)), addDirs.map((c) => c.slice(c.indexOf('--add-dir'), c.indexOf('--add-dir') + 300)).join(' || ') || 'no --add-dir seen')

  // Changes switches to beacon and shows the new file; Files switches to atlas.
  await page.keyboard.press('Meta+1')
  await page.waitForSelector('.tb-name:has-text("orchard")', { timeout: 15_000 })
  await until(async () => (await guestUrl(app))?.endsWith(`/${f169Thread}`), 30_000, 'the F169 thread again').catch(() => null)
  await page.locator('.mw-stage-tab', { hasText: 'Changes' }).click()
  const changes = page.locator('[data-panel-frame="changes"]')
  const changesFolder = changes.locator('select[aria-label="Folder"]')
  await changesFolder.waitFor({ timeout: 15_000 })
  const folders = await changesFolder.locator('option').allInnerTexts()
  await changesFolder.selectOption({ label: 'beacon' })
  await changes.locator('.cg-f .cg-open', { hasText: 'f169.txt' }).first().click().catch(() => null)
  const changeShows = await until(async () => /f169\.txt/.test(await changes.innerText()) && /\bhi\b/.test(await changes.innerText()), 30_000, 'the change of f169.txt').catch(() => false)
  await page.waitForTimeout(800)
  await shoot(app, 'F169-changes-second-folder.png')
  check('F169: Changes switches between the folders and shows the change in beacon', !!changeShows && folders.join('|') === 'orchard (this project)|beacon|atlas', folders.join(', '))
  await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()
  const filesFolder = page.locator('[data-panel-frame="files"] select[aria-label="Folder"]')
  await filesFolder.waitFor({ timeout: 15_000 })
  await filesFolder.selectOption({ label: 'atlas' })
  const filesShows = await until(async () => /atlas-notes\.md/.test(await page.locator('[data-panel-frame="files"]').innerText()), 30_000, 'the files of atlas').catch(() => false)
  await page.waitForTimeout(800)
  await shoot(app, 'F169-files-plain-folder.png')
  check('F169: the Files panel opens atlas, a folder that is not a project of Harness', !!filesShows)

  // Remove takes atlas from the chats; the panel goes back to the project.
  await page.click('button[aria-label="Remove atlas from the chats of orchard"]')
  await until(async () => !(await chips()).includes('atlas'), 30_000, 'atlas to go')
  await page.waitForTimeout(800)
  await shoot(app, 'F169-removed.png')
  check('F169: Remove takes the folder from the chats, and Files goes back to the project', JSON.stringify(await chips()) === '["orchard","beacon"]' && (await filesFolder.inputValue()) === '', (await chips()).join(', '))
  await page.locator('.mw-stage-tab', { hasText: 'Work' }).click()
  await page.click(`.mw-session[data-thread="${threadId}"]`)
  await until(async () => (await guestUrl(app))?.endsWith(`/${threadId}`), 30_000, 'the thread of orchard again')

  /* ── 8. the setting: the Harness chat and back ───────────────────────── */
  await setChat(page, 'harness')
  await page.waitForSelector('button:has-text("Start a Claude chat")', { timeout: 10_000 })
  await page.waitForTimeout(500)
  await shoot(app, 'setting-harness-chat.png')
  check('the setting switches the chat to the Harness chat', (await page.locator('.t3-chat').count()) === 0)
  await setChat(page, 't3')
  await until(async () => (await guestUrl(app))?.endsWith(`/${threadId}`), 60_000, 'T3 Code again')
  check('and back to T3 Code on the same thread', true)

  /* ── 9. the captain ──────────────────────────────────────────────────── */
  await app.close()
  app = null
  await until(async () => servers().length === 0, 20_000, 'the T3 Code server to stop').catch(() => null)
  const settingsFile = path.join(home, 'userdata', 'settings.json')
  await fs.writeFile(settingsFile, JSON.stringify({ ...JSON.parse(readFileSync(settingsFile, 'utf8')), defaultRuntimeMode: 'full-access' }, null, 2))
  ;({ app } = await launch())
  page = await app.firstWindow()
  await page.locator('.lane-captain').click()
  await until(() => composer(app), 120_000, 'the composer of the captain')
  await page.waitForTimeout(1500)
  const captainDir = path.join(ud, 'captain')
  const files = () => execFileSync('find', [captainDir, '-type', 'f'], { encoding: 'utf8' }).trim().split('\n').sort().join('|')
  const ownFiles = files()
  const orders = () => page.evaluate(() => window.harness.t3.snapshot().then((r) => r.data.threads.filter((t) => t.captain)))
  check('the captain is a chat with no tools beside it', (await page.locator('.mw-captain[aria-current]').count()) === 1 && (await page.locator('.mw-stage-tab:visible').count()) === 0)
  await typeInGuest(app, 'In beacon: run the shell command "sleep 25", then write the word hi in captain.txt.')
  const order = await until(async () => (await orders()).find((t) => t.status === 'running'), TURN, 'the chat that the captain starts')
  check('the captain sends the work to a chat in beacon', order.projectId === entry(beacon, '').id, order.title)
  await until(async () => (await page.evaluate(() => window.harness.t3.snapshot().then((r) => r.data.threads.find((t) => t.projectId === 'captain').status))) === 'completed', TURN, 'the captain to end its turn')
  await shoot(app, 'captain.png')
  await app.close()
  ;({ app } = await launch())
  page = await app.firstWindow()
  await page.waitForSelector('.lane-captain', { timeout: 30_000 })
  await until(async () => existsSync(path.join(beacon, 'captain.txt')), TURN, 'captain.txt')
  check('the work goes on after a restart, with no project open', (await page.locator('.mw').count()) === 0)
  check('the captain wrote no file of its own', files() === ownFiles, files())
  await until(async () => (await orders()).every((t) => t.status === 'completed'), TURN, 'the end in beacon')
  await page.waitForTimeout(6000)
  await page.locator('.lane-captain').click()
  const told = `document.body.innerText.split('The Harness app writes this').length - 1`
  await until(() => inGuest(app, told), 60_000, 'the note of the app')
  await page.waitForTimeout(10_000)
  await shoot(app, 'captain-told.png')
  check('the app tells the captain one time that the chat ended', (await inGuest(app, told)) === 1)
  await inGuest(app, `setTimeout(() => [...document.querySelectorAll('a[href*="' + ${JSON.stringify(encodeURIComponent(order.id))} + '"]')].pop().click(), 50) && true`)
  const linked = await until(async () => (await page.locator('.mw-project-row[aria-current]').innerText()).includes('beacon') && (await page.locator(`.mw-session[data-thread="${order.id}"][aria-current]`).innerText()), 30_000, 'the chat of the link').catch(() => '')
  check('a link of the captain opens the chat in its project', /from the captain/.test(linked), linked.replace(/\s+/g, ' '))

  /* ── 10. a comment on a sheet ─────────────────────────────────────────── */
  if (existsSync(path.join(OFFICE, 'server.mjs'))) {
    const file = path.join(beacon, 'prices.xlsx')
    await fs.writeFile(file, write({ SheetNames: ['Pens'], Sheets: { Pens: utils.aoa_to_sheet([['Pen', 'Price'], ['Blue pen', 3], ['Red pen', 4]]) } }, { type: 'buffer', bookType: 'xlsx' }))
    await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()
    await page.locator('.fx .tnode[title="prices.xlsx"]').click({ timeout: 30_000 })
    const sheet = page.locator('.fx .office iframe').contentFrame()
    const cell = (ref) => sheet.locator(`[data-ref="${ref}"]`)
    await cell('B2').click({ timeout: 30_000 })
    await cell('B3').click({ modifiers: ['Shift'] })
    await sheet.getByRole('button', { name: 'Ask about B2:B3' }).click()
    await sheet.locator('.askbox textarea').fill('put the total of these below them, in B4')
    await page.keyboard.press('Enter')
    const total = () => readBook(readFileSync(file)).Sheets.Pens.B4
    await until(async () => total()?.f, TURN, 'a formula in B4').catch(() => null)
    check('a comment on two cells gives a formula in the file', /B2/.test(total()?.f ?? '') && total()?.v === 7, JSON.stringify(total() ?? null))
    check('the open sheet shows it with no click', await cell('B4').filter({ hasText: '7' }).waitFor({ timeout: 10_000 }).then(() => true, () => false))
    await shoot(app, 'office-ask.png')
  } else console.log('skip the Office editor: this computer has no built copy (npm run office)')

  /* ── 11. an old folder with notes ─────────────────────────────────────── */
  const cove = await scratch('cove')
  await fs.writeFile(path.join(cove, 'memory.md'), '# Memory\n\n2026-01-10 We rent boats only by the hour, because a day price lost money.\n')
  await page.locator('.mw-home, [aria-label="All projects"]').first().click()
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }) }, cove)
  await page.locator('.topbar .btn-primary').click()
  const add = page.getByRole('dialog', { name: 'New project' })
  await add.getByRole('button', { name: 'Use a folder that I have' }).click()
  await add.locator('.newp-folder').click()
  await add.getByLabel('Put my old notes in order').check()
  await shoot(app, 'adopt-dialog.png')
  await add.getByRole('button', { name: 'Add the harness' }).click()
  const slice = path.join(cove, '.harness/slices/old-notes.md')
  await until(async () => existsSync(slice), TURN, 'the slice of the old notes').catch(() => null)
  const covers = await page.evaluate(() => window.harness.t3.snapshot().then((r) => r.data.threads.map((t) => t.projectId)))
  check('the first chat of an old folder puts its notes in order, and there is only one chat', existsSync(slice) && covers.filter((id) => id === entry(cove, '').id).length === 1, JSON.stringify(covers))
  check('nothing moved', existsSync(path.join(cove, 'memory.md')))
  await shoot(app, 'adopt-chat.png')
} catch (err) {
  check('the check ran to the end', false, err?.message ?? String(err))
  if (app) await shoot(app, 'failure.png').catch(() => undefined)
} finally {
  if (app) await app.close().catch(() => undefined)
  await new Promise((r) => setTimeout(r, 6000))
  clearInterval(sampler)
  const agents = [...seen.values()].filter((c) => /(^|\/)(claude|codex)(\s|$)/.test(c.split(' ')[0]))
  console.log(`     the agent processes under the T3 Code server: ${agents.map((c) => c.slice(0, 90)).join(' || ') || 'none'}`)
  check(
    'no Codex text process (codex exec) started under the T3 Code server in the whole run',
    seen.size > 0 && codexText().length === 0,
    `${seen.size} processes seen; codex text: ${codexText().join(' || ') || 'none'}; codex provider checks (app-server): ${codexAll().length - codexText().length}`,
  )
  check('no T3 Code process runs at the end', servers().length === 0, servers().join(','))
  const ocLeft = openCodePids().filter((p) => !ocBefore.has(p))
  check('F168: no OpenCode process that the check started runs at the end', ocLeft.length === 0, ocLeft.join(','))
  check('~/.t3 of the user did not change', userT3() === before)
  if (!process.env.T3_CHECK_KEEP) await fs.rm(BASE, { recursive: true, force: true })
}

const failed = results.filter((r) => !r).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
