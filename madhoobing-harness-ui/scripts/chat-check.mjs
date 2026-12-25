// The chat of the app with a real agent, as one story: a question with choices, an edit and two commands
// that ask first, Stop, a message that waits, and a restart that continues the same talk. It uses the
// login of this Mac, and some of its quota.
//
//   node scripts/chat-check.mjs          with Claude
//   node scripts/chat-check.mjs codex    with Codex
import { existsSync, promises as fs, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { dataFolder, git, makeFixture, openApp, removeFixture, results } from './_fixture.mjs'

const codex = process.argv[2] === 'codex'
const Agent = codex ? 'Codex' : 'Claude'
const PROCESS = codex ? / app-server\b/ : /claude-agent-acp.*dist\/index\.js/
const TURN = 300_000
const WORD = `PELICAN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
const DRAFT = 'A draft that stays while I look at another project'
const SHOTS = process.env.CHECK_SHOTS || path.join(os.tmpdir(), `chat-shots-${codex ? 'codex' : 'claude'}`)
const { check, end } = results()

async function until(test, ms, what) {
  const stop = Date.now() + ms
  for (;;) {
    const v = await test()
    if (v) return v
    if (Date.now() > stop) throw new Error(`timed out: ${what}`)
    await new Promise((r) => setTimeout(r, 200))
  }
}

/** A project with no rules for agents: the agent follows the words of this check only. */
async function plain(name, files = {}) {
  const fx = await makeFixture({ name })
  for (const f of ['CLAUDE.md', 'AGENTS.md', '.claude', '.agents', '.codex', '.cursor', '.opencode', 'opencode.json'])
    await fs.rm(path.join(fx.dir, f), { recursive: true, force: true })
  await fx.put('.claude/settings.json', JSON.stringify({ permissions: { defaultMode: 'default' } }))
  for (const [f, text] of Object.entries(files)) await fx.put(f, text)
  git(fx.dir, 'add', '-A')
  git(fx.dir, 'commit', '-qm', 'Only the shop')
  return fx
}

await fs.mkdir(SHOTS, { recursive: true })
const shop = await plain('shop', { 'color.txt': 'door\nred\nwindow\n' })
const cafe = await plain('cafe')
const ud = await dataFolder(shop, cafe)
const NOTES = path.join(ud, 'notes.jsonl')
const at = (f) => path.join(shop.dir, f)
const notes = () => (existsSync(NOTES) ? readFileSync(NOTES, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

/** The agent processes whose folder is the shop. */
function agents() {
  const list = execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' }).split('\n').filter((l) => PROCESS.test(l))
  return list.map((l) => l.trim().split(/\s+/)[0]).filter((pid) => {
    try { return execFileSync('lsof', ['-a', '-p', pid, '-d', 'cwd', '-Fn'], { encoding: 'utf8' }).includes(shop.dir) } catch { return false }
  })
}

let app, page, errors
const start = async (env = {}) => {
  ;({ app, page, errors } = await openApp(ud, { HARNESS_NOTIFY_LOG: NOTES, OPENAI_API_KEY: 'not-a-key', ...env }))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
  await page.locator('.lane', { hasText: 'shop' }).locator('.lane-more').click()
  await page.locator('.lane[data-open="true"] .drawer-actions .btn-primary').click()
  await page.waitForSelector('.mw-desk')
}
const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
const chat = () => page.locator('[data-panel-frame="chat"]')
const send = async (text) => {
  await page.fill('.mw-prompt', text)
  await page.press('.mw-prompt', 'Enter')
}
const state = () => page.locator('.mw-state').innerText()
const ready = () => until(async () => /Ready/.test(await state()), TURN, `${Agent} to be ready`)
const said = async () => (await chat().locator('.mw-agent-text').allInnerTexts()).at(-1) ?? ''
const card = () => page.locator(`[aria-label="${Agent} asks for permission"]`)
const press = (kind) => card().locator(`button[data-kind^="${kind}"]`).first().click()
const openBlocks = async () => {
  const closed = chat().locator('.mw-work-sum[aria-expanded=false]')
  while (await closed.count()) await closed.first().click()
}
/** The state of the tool line that names this text. */
const line = (text) => chat().locator('.mw-call', { hasText: text }).last()

try {
  await start()
  await page.getByRole('button', { name: `Start a ${Agent} chat` }).click()

  /* ── a question ──────────────────────────────────────────────────────── */
  await send(`Remember the code word ${WORD}. Ask me with your question tool which color the door gets: offer Blue and Green. Wait for my answer. Then use your edit tool on color.txt to change the line red to the color I chose, one word. Do not run a command. Keep messages short.`)
  const ask = page.locator(`form[aria-label="${Agent} asks"]`)
  await ask.waitFor({ timeout: TURN })
  const options = (await ask.locator('.mw-option').allInnerTexts()).join(' | ').replace(/\s+/g, ' ')
  check('the question is a card with its choices and a box for an own answer', /Blue/.test(options) && /Green/.test(options) && (await ask.locator('.mw-other').count()) === 1, options)
  check(`the chat says that ${Agent} waits on the user`, /Waiting on you/.test(await state()), await state())
  await shot('1-question')

  await page.fill('.mw-prompt', DRAFT)
  await page.keyboard.press('Meta+2')
  await page.locator('.mw-project[aria-current="true"]', { hasText: 'cafe' }).waitFor()
  const need = page.locator('.mw-need[data-kind="agent-question"]')
  await need.waitFor()
  check('another project shows the question in Needs you, and no card', (await need.innerText()).includes(`shop · ${Agent} asks`) && (await ask.count()) === 0, (await need.innerText()).replace(/\n/g, ' '))
  const told = notes().filter((n) => n.kind === 'chat')
  check('one message of the Mac names the project and the question', told.length === 1 && told[0].project === `shop: ${Agent} asks`, JSON.stringify(told[0] ?? null))
  await need.click()
  await ask.waitFor()
  check('a click goes to the question, and the draft is still there', (await page.inputValue('.mw-prompt')) === DRAFT)
  await page.fill('.mw-prompt', '')
  await ask.locator('.mw-option', { hasText: 'Blue' }).click()
  await ask.getByRole('button', { name: 'Send' }).click()

  /* ── an edit that asks first ─────────────────────────────────────────── */
  await card().waitFor({ timeout: TURN })
  const diff = (await card().locator('.mw-line').allInnerTexts()).join(' ').replace(/\s+/g, ' ')
  check('the edit asks first, and shows the change', /color\.txt/.test(await card().locator('h3').innerText()) && /red/.test(diff) && /blue/i.test(diff), diff)
  await shot('2-permission')
  await press('allow_once')
  await ready()
  check('the answer and the edit reached the file', /^door\nblue\nwindow\n$/i.test(readFileSync(at('color.txt'), 'utf8')), JSON.stringify(readFileSync(at('color.txt'), 'utf8')))
  await openBlocks()
  await chat().getByRole('button', { name: 'Open in Changes' }).first().click()
  await page.locator('.g-main .dl.add, .g-main .half.add', { hasText: /blue/i }).first().waitFor()
  check('the edit opens in Changes', true)
  await chat().getByRole('button', { name: 'Open in Files' }).first().click()
  await page.locator('.fx .etab[data-path="color.txt"][aria-selected="true"]').waitFor()
  check('and in Files', true)
  await shot('3-edit')

  /* ── two commands: one yes, one no ───────────────────────────────────── */
  await send('Run these two shell commands one at a time, each as its own command: first `echo yes > allowed.txt`, then `touch refused.txt`. If one is refused, do not try it again and do not use another way. Keep messages short.')
  await card().waitFor({ timeout: TURN })
  check('a command asks first, and shows its text', /allowed\.txt/.test(await card().locator('.mw-cmd').innerText()))
  await press('allow_once')
  await until(async () => (await card().count()) > 0 && /refused\.txt/.test(await card().locator('.mw-cmd').innerText().catch(() => '')), TURN, 'the second command')
  await press('reject')
  await ready()
  check('Yes runs the command, and No stops it', existsSync(at('allowed.txt')) && !existsSync(at('refused.txt')))
  await openBlocks()
  check('each line says how it ended', (await line('allowed.txt').locator('.mw-call-state').innerText()) === 'Done' && (await line('refused.txt').locator('.mw-call-state').innerText()) === 'Not allowed')

  /* ── Stop, and a message that waits ──────────────────────────────────── */
  await send('Run this shell command once, as it is, and wait for it: for i in $(seq 1 60); do echo tick $i; sleep 1; done')
  await until(async () => {
    if (await card().count()) await press('allow_once').catch(() => undefined)
    return /tick 3\b/.test(await line('seq 1 60').locator('.mw-term-out').innerText().catch(() => ''))
  }, TURN, 'the output of the command')
  check('a command shows its output while it runs', (await line('seq 1 60').locator('.mw-call-state').innerText()) === 'Running')
  await send('What is the code word? Do not use a tool. Answer with the code word only.')
  await page.waitForSelector('.mw-queued')
  await shot('4-queued')
  const from = Date.now()
  await page.click('.mw-stop')
  await chat().locator('.mw-notice', { hasText: `You stopped ${Agent}` }).waitFor()
  check('Stop ends the work at once', Date.now() - from < 3000, `${Date.now() - from} ms`)
  await until(async () => (await said()).includes(WORD), TURN, 'the answer to the message that waited')
  check('the message that waited goes next, in the same talk', true, await said())
  await openBlocks()
  check('the stopped command says so', (await line('seq 1 60').locator('.mw-call-state').innerText()) === 'Stopped')
  await ready()

  /* ── a restart ───────────────────────────────────────────────────────── */
  check('an agent process works in the project', agents().length > 0)
  const lines = await chat().locator('.mw-bubble').count()
  await page.fill('.mw-prompt', DRAFT)
  await page.waitForTimeout(800)
  check('no page error', errors.length === 0, errors.slice(0, 2).join(' | '))
  await app.close()
  app = null
  await new Promise((r) => setTimeout(r, 2500))
  check('no agent process stays after the app closes', agents().length === 0, agents().join(' '))
  await start()
  await page.waitForSelector('.mw-prompt')
  check('the chat is back with its lines and its draft', (await chat().locator('.mw-bubble').count()) === lines && (await page.inputValue('.mw-prompt')) === DRAFT && /Continues when you send/.test(await state()), await state())
  await send('Once more: what is the code word? Do not use a tool. Answer with the code word only.')
  await until(async () => (await chat().locator('.mw-bubble').count()) === lines + 1 && /Ready/.test(await state()), TURN, 'the answer after the restart')
  check('the same talk continues', (await said()).includes(WORD), await said())
  await shot('5-restart')
  await app.close()
  app = null

  /* ── an agent that cannot start ──────────────────────────────────────── */
  await start(codex ? { HARNESS_CODEX_BIN: path.join(ud, 'no-codex') } : { HARNESS_ACP_ENTRY: path.join(ud, 'no-adapter.js') })
  await page.getByRole('button', { name: `New ${Agent} chat` }).click()
  await send('Hello')
  await page.waitForSelector('.mw-failed', { timeout: 30_000 })
  check('an agent that cannot start says why', (await page.locator('.mw-failed').innerText()).includes(`${Agent} cannot run in this chat`), (await page.locator('.mw-failed p').first().innerText()))
  await shot('6-failed')
  await page.getByRole('button', { name: 'Open the terminal' }).click()
  await page.locator('.mw-terminal .xterm').first().waitFor()
  check('and the terminal is one click away', true)
} catch (e) {
  check('the check ran to its end', false, e.message.split('\n').slice(0, 3).join(' '))
  await page?.screenshot({ path: path.join(SHOTS, 'end.png') }).catch(() => undefined)
} finally {
  await app?.close().catch(() => undefined)
  for (const fx of [shop, cafe]) await removeFixture(fx)
  await fs.rm(ud, { recursive: true, force: true })
}
console.log(`Pictures: ${SHOTS}`)
end()
