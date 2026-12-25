// What the browser checks share: a project made for one run, and the built app with a hidden window and
// its own data folder. No check reads a project, a chat or a setting of the user.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

export const ROOT = path.resolve(import.meta.dirname, '..')
/** The built copy of the Office editor. A clone has none, so the checks run without it unless they name it. */
export const OFFICE = path.join(ROOT, 'resources/office')
const installer = path.join(ROOT, 'resources/lean/.harness/install.mjs')

// Two 1x1 PNGs, one red and one blue: two real pictures to open and to step through.
const RED_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const BLUE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

/** The text of a slice. `status` is the word, with a note after a dash: 'needs you - Which bank?'. */
export const slice = (title, status, more = '') =>
  `# ${title}\n\n**Status** ${status}\n\n**Outcome** A buyer finishes an order.\n${more}\n## How to try it\n\n1. Open the shop.\n2. Pay for one pen.\n`

export const git = (dir, ...args) =>
  execFileSync('git', args, {
    cwd: dir, encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_NAME: 'Sam', GIT_AUTHOR_EMAIL: 'sam@example.com', GIT_COMMITTER_NAME: 'Sam', GIT_COMMITTER_EMAIL: 'sam@example.com' },
  }).trim()

/** The menu Settings has the chat of the app. */
export async function setChat(page, value) {
  await page.click('button[aria-label="Settings"]')
  const select = page.locator('.settings-menu select[aria-label="Chat"]')
  const was = await select.inputValue()
  if (value) await select.selectOption(value)
  await page.keyboard.press('Escape')
  return was
}

/** Make a project with the harness, two slices, two notes, two pictures and one commit. Its folder has
 *  its own name, so its herdr session is its own too. */
export async function makeFixture({ name = 'fx-' + crypto.randomBytes(4).toString('hex'), parent } = {}) {
  // macOS gives /var for /private/var, and herdr reports the real path: use the real one everywhere.
  parent ??= await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'fx-')))
  const dir = path.join(parent, name)
  execFileSync(process.execPath, [installer, dir], { stdio: 'pipe' })
  const put = async (file, body) => {
    const full = path.join(dir, file)
    await fs.mkdir(path.dirname(full), { recursive: true })
    await fs.writeFile(full, body)
    return full
  }
  await put('.harness/slices/pay-by-card.md', slice('A buyer pays by card', 'ready'))
  await put('.harness/slices/change-the-cart.md', slice('A buyer changes the cart', 'later'))
  await put('docs/pictures/red.png', RED_PNG)
  await put('docs/pictures/blue.png', BLUE_PNG)
  await put('docs/first-note.md', '# First note\n\nA note that the viewer can show.\n')
  await put('docs/second-note.md', '# Second note\n\nAnother note.\n')
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.name', 'Sam')
  git(dir, 'config', 'user.email', 'sam@example.com')
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', 'Start the shop')
  return { parent, dir, name, session: sessionName(dir), id: projectId(dir), put }
}

/** The id of a project in the app: src/core/registry.ts. */
export const projectId = (dir) => crypto.createHash('sha1').update(dir).digest('hex').slice(0, 10)

/** The app's session name for a project, as in src/core/session-identity.ts. */
export function sessionName(real) {
  const hash = crypto.createHash('sha256').update(real).digest('hex').slice(0, 24)
  return `h-${path.basename(real).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40).slice(0, 12)}-${hash}`
}

/** Stop the herdr session that the app opened for a project, and delete its session folder. Call it
 *  before the project folder goes: the name comes from the real path of the folder. */
export async function stopSession(projectPath) {
  let real = path.resolve(projectPath)
  try { real = await fs.realpath(projectPath) } catch { /* already gone */ }
  const name = sessionName(real)
  try {
    execFileSync('herdr', ['--session', name, 'server', 'stop'], { stdio: 'ignore' })
  } catch {
    /* it may never have started */
  }
  await fs.rm(path.join(os.homedir(), '.config/herdr/sessions', name), { recursive: true, force: true })
}

/** End the review pages of a project. They live longer than the app and the agent that opened them. */
export async function endPages(dir) {
  const reviews = path.join(dir, '.harness/state/reviews')
  for (const id of await fs.readdir(reviews).catch(() => [])) {
    try { process.kill(JSON.parse(await fs.readFile(path.join(reviews, id, 'request.json'), 'utf8')).pid) } catch { /* it ended */ }
  }
}

/** Stop the session of the fixture and delete its folder. Safe to call more than once. */
export async function removeFixture(fx) {
  if (!fx) return
  await stopSession(fx.dir)
  await endPages(fx.dir)
  await fs.rm(fx.parent, { recursive: true, force: true })
}

/** The list of projects that the app reads. */
export async function dataFolder(...fixtures) {
  const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'ud-'))
  await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify(fixtures.map((f) => ({ id: f.id, name: f.name, path: f.dir, addedAt: 1 }))))
  return ud
}

/** Start the built app with a hidden window. `env` adds to the environment. */
export async function openApp(ud, env = {}) {
  const app = await electron.launch({
    args: [ROOT],
    env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud, INTERROGATOR_BIN: '/usr/bin/false', INTERROGATOR_BROWSER: 'none', HARNESS_OFFICE: '', ...env },
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(15_000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForSelector('.dash, .empty h3')
  return { app, page, errors }
}

/** Collect the results of a check. `end` prints the sum and sets the exit code. */
export function results() {
  let ok = 0, bad = 0
  return {
    check(name, pass, detail = '') {
      pass ? ok++ : bad++
      console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`)
      return Boolean(pass)
    },
    end() {
      console.log(`\n${ok}/${ok + bad} passed`)
      process.exitCode = bad ? 1 : 0
    },
  }
}
