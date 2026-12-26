// The questions of agents in the built app, with real clicks and a hidden window: one card for each
// project, all its questions on one page of the real Interrogator, the answers in the slices, and a
// real Claude that asks in the Herdr terminal.
//
// Run after `npx electron-vite build`: node scripts/ask-check.mjs
// ASK_CLAUDE=0 leaves out the real Claude (one short turn on Haiku).
// HARNESS_T3_BIN names a T3 Code binary: then an answer also starts a real agent turn.
// HARNESS_APP_BIN names an installed app to check. CHECK_SHOTS names the screenshot folder.
import { _electron as electron } from 'playwright'
import { execFileSync } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { sessionName, setChat, stopSession, endPages } from './_fixture.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ask-check-')))
const SHOTS = process.env.CHECK_SHOTS || path.join(os.tmpdir(), 'ask-shots')
const T3 = process.env.HARNESS_T3_BIN
const BIN = process.env.HARNESS_APP_BIN
const results = []
const check = (name, pass, detail = '') => {
  results.push(Boolean(pass))
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`)
}
const until = async (read, ms, what) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    const v = await read()
    if (v) return v
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`Timed out: ${what}`)
}

const ud = path.join(base, 'data')
await fs.mkdir(ud)
await fs.mkdir(SHOTS, { recursive: true })
const projects = []
for (const name of ['shop', 'clinic']) {
  const dir = path.join(base, name)
  execFileSync(process.execPath, [path.join(ROOT, 'resources/lean/.harness/install.mjs'), dir], { stdio: 'ignore' })
  projects.push({ id: crypto.createHash('sha1').update(name).digest('hex').slice(0, 10), name, path: dir, kind: 'develop', color: '#5b5bd6', addedAt: Date.now() })
}
const [shop, clinic] = projects.map((p) => p.path)
const slice = (dir, id, title, status, more) => fs.writeFile(path.join(dir, '.harness/slices', `${id}.md`), `# ${title}\n\n**Status** ${status}\n\n**Outcome** ${more}\n`)
const run = Date.now()
await slice(shop, 'booking', 'A driver books a trip', 'needs you - The look of the booking page', `A driver books a trip in one minute (${run}).

## Questions

![A. Map](../state/map.html)

:::question
Which design do I build?

Drivers use the page on a phone.

- [ ] A. Map - Shows where a trip starts
- [ ] B. List - Opens fast

Recommended: B. List
:::

:::question-text
Which number do drivers call?
:::`)
await fs.mkdir(path.join(shop, '.harness/state'), { recursive: true })
await fs.writeFile(path.join(shop, '.harness/state/map.html'), '<html><body style="font:16px sans-serif;background:#eef"><h1>Map design</h1><button id="go" onclick="this.dataset.used=1">Book now</button></body></html>')
await slice(shop, 'guests', 'Guests can buy', 'needs you - Can a guest buy with no account? A. Yes (recommended): more people buy. B. No: each sale has a member. - default: only members buy', 'A visitor pays with no sign-in.')
await slice(shop, 'word', 'The shop has its word', 'needs you - Which word goes in the file word.txt? - default: no file', 'The file `word.txt` in the project folder holds one word. Then this slice is done.')
await slice(clinic, 'hours', 'The site shows the hours', 'needs you - May I put the file go.txt in this folder? - default: no file. Recommended: Yes', 'A patient sees when the clinic is open.')
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify(projects))
const text = (dir, id) => fs.readFile(path.join(dir, '.harness/slices', `${id}.md`), 'utf8')
const status = async (dir, id) => /^\*\*Status\*\* (.*)$/m.exec(await text(dir, id))[1]

/** The port of the newest review page of a project that still runs. */
const reviewAt = async (dir) => {
  const reviews = path.join(dir, '.harness/state/reviews')
  const all = await Promise.all((await fs.readdir(reviews).catch(() => [])).map(async (n) => JSON.parse(await fs.readFile(path.join(reviews, n, 'request.json'), 'utf8').catch(() => '{}'))))
  const url = all.filter((r) => r.url).sort((a, b) => String(b.started).localeCompare(String(a.started)))[0]?.url
  return url && `:${new URL(url).port}/`
}

let app
try {
  app = await electron.launch({ ...(BIN ? { executablePath: BIN, args: [] } : { args: [ROOT] }), env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud, INTERROGATOR_BROWSER: 'none' } })
  const page = await app.firstWindow()
  page.setDefaultTimeout(15_000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
  const shot = async (name) => {
    await page.waitForTimeout(250)
    // The window itself. A picture by Playwright gives the page of T3 Code the width of the window for a moment.
    const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true })).toPNG().toString('base64'))
    await fs.writeFile(path.join(SHOTS, `${name}.png`), Buffer.from(png, 'base64'))
  }
  await page.locator('.lane', { hasText: 'shop' }).locator('.lane-more').click()
  await page.locator('.lane[data-open="true"] .drawer-actions .btn-primary').click()
  await page.locator('.mw-desk').waitFor()
  if (T3) {
    await setChat(page, 't3')
    await page.locator('.t3-chat webview').waitFor({ timeout: 40_000 })
  }

  /* ── one card for each project, and one page for its questions ──────── */
  const cards = page.locator('.mw-need')
  await until(async () => (await cards.count()) === 2, 10_000, 'two cards')
  const first = cards.filter({ hasText: 'shop' })
  const words = (await first.innerText()).replace(/\n/g, ' ')
  const alone = cards.filter({ hasText: 'clinic' })
  check('one question alone comes last and says that it has no plan', (await cards.last().innerText()).includes('clinic · One question, no plan yet'), (await alone.innerText()).replace(/\n/g, ' '))
  check('a project has one card, with the number of its questions and the first one', words.includes('shop · 4 questions') && words.includes('Which design do I build?') && words.includes('Then: Which number'), words)
  await shot('1-cards')

  // The page is in the Browser panel, which is a view of its own. Its title is what it asks, so the check finds it by the
  // address that the review tool wrote down.
  const guestOf = (dir) => async (code) => app.evaluate(({ webContents }, [at, js]) => webContents.getAllWebContents().find((w) => at && !w.isDestroyed() && w.getURL().includes(at))?.executeJavaScript(js), [await reviewAt(dir), code])
  const pictureOf = async (dir, name) => {
    const png = await app.evaluate(async ({ webContents }, at) => (await webContents.getAllWebContents().find((w) => w.getURL().includes(at)).capturePage(undefined, { stayHidden: true })).toPNG().toString('base64'), await reviewAt(dir))
    await fs.writeFile(path.join(SHOTS, `${name}.png`), Buffer.from(png, 'base64'))
  }
  const guest = guestOf(shop)
  const pageUrl = () => guest('location.href').catch(() => undefined)
  const body = () => guest('document.body.innerText').catch(() => '')
  const shotGuest = (name) => pictureOf(shop, name)
  await first.click()
  const one = await until(async () => /1 of 4/i.test((await body()) ?? '') && pageUrl(), 25_000, 'the question page')
  const shown = await body()
  check('a click opens all questions of the project on one page', ['Which design do I build?', 'Which number do drivers call?', 'Can a guest buy with no account?', 'If you do not answer: only members buy', 'Which word goes in the file'].every((t) => shown.includes(t)))
  check('the page has the mock as a page of its own, and no question of another project', shown.includes('Opens as a full page') && !shown.includes('tax'))
  check('no dialog covers the page', (await page.locator('.ask').count()) === 0)
  check('an open question page is no plan review', (await page.locator('.mw-need[data-kind="plan"]').count()) === 0)
  const size = await guest('({ inner: innerWidth, wide: document.documentElement.scrollWidth })')
  check('the page fits the Browser panel', size.wide <= size.inner, JSON.stringify(size))
  await shot('2-page')
  await shotGuest('2-page-inside')

  await first.click()
  await page.waitForTimeout(1500)
  check('a second click keeps the same page', (await pageUrl()) === one)
  // An agent asks one more thing while nobody answers: the next click shows it too.
  await slice(shop, 'zone', 'The clock is right', 'needs you - Which time zone does the shop use?', 'A receipt has the right hour.')
  await until(async () => (await first.innerText()).includes('5 questions'), 8000, 'the fifth question')
  await first.click()
  await until(async () => /1 of 5/i.test(await body()), 25_000, 'the fifth question on the page')
  check('a new question joins the open page', (await pageUrl()) === one)

  const click = (label, at = 0) => guest(`(() => { const all = [...document.querySelectorAll('button, label, [role=radio], [role=checkbox]')].filter((e) => e.innerText.trim().startsWith(${JSON.stringify(label)})); all[${at}]?.click(); return all.length })()`)
  const type = (at, text) => guest(`(() => { const e = [...document.querySelectorAll('textarea')].filter((t) => t.placeholder.startsWith('Type your answer'))[${at}]; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  // The mock as a full page: click one button in it and comment on that button.
  await click('Accept recommended')
  await guest(`document.querySelector('[data-mock-page]').click()`)
  await until(async () => /2 of 2/.test(await body()), 8000, 'the full page of the mock')
  const inMock = async (code) => app.evaluate(async ({ webContents }, [at, js]) => {
    const main = webContents.getAllWebContents().find((w) => w.getURL().includes(at)).mainFrame
    for (const f of main.framesInSubtree.slice(1)) {
      const r = await f.executeJavaScript(`document.querySelector('#go') ? (${js}) : null`).catch(() => null)
      if (r !== null) return r
    }
    return null
  }, [await reviewAt(shop), code])
  const full = await until(() => inMock('({ width: innerWidth, height: innerHeight })'), 8000, 'the mock')
  const panel = await guest('({ width: innerWidth, height: innerHeight })')
  check('the mock opens as a full page', full.width > panel.width - 20 && full.height > panel.height - 80, JSON.stringify({ full, panel }))
  await inMock(`(() => { const e = document.querySelector('#go'), r = e.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, clientX: r.x + 5, clientY: r.y + 5, button: 0 }; for (const t of ['pointermove', 'mousemove', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) e.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, at)); return true })()`)
  await until(() => guest(`[...document.querySelectorAll('textarea')].some((t) => t.offsetParent)`), 8000, 'the comment box')
  await guest(`(() => { const e = [...document.querySelectorAll('textarea')].filter((t) => t.offsetParent).at(-1); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Change the text of this button to Reserve'); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true })) })()`)
  await page.waitForTimeout(900)
  await shotGuest('3-comment-on-button')
  await guest(`[...document.querySelectorAll('button')].find((b) => /previous file/i.test(b.title + b.ariaLabel)).click()`)
  await until(async () => /1 of 5/i.test(await body()), 8000, 'the questions again')
  await type(0, '1700 0000')
  await click('Accept recommended')
  await type(1, 'mango')
  await until(async () => /4\/5/.test(await body()), 8000, 'four answers')
  await shotGuest('3-answered')
  // The user started to answer: a click on the card must not lose it.
  await first.click()
  await page.waitForTimeout(1500)
  check('a started answer stays', (await pageUrl()) === one && /4\/5/.test(await body()))
  await guest(`[...document.querySelectorAll('button')].find((b) => /send/i.test(b.title + b.textContent + b.ariaLabel) && !/close/i.test(b.textContent)).click()`)
  await until(async () => (await status(shop, 'word')).startsWith('ready'), 10_000, 'the answers in the slices')
  check('each answer is in its slice', /^ready - The user answered on [\d-]+: "A\. Yes"\. The question was: Can a guest/.test(await status(shop, 'guests')) && /"mango"/.test(await status(shop, 'word')), await status(shop, 'guests'))
  check('a slice with several questions has each answer under Questions', (await status(shop, 'booking')).startsWith('ready') && (await text(shop, 'booking')).includes('"B. List - Opens fast"') && (await text(shop, 'booking')).includes('"1700 0000"'), await status(shop, 'booking'))
  const sessions = path.join(shop, '.harness/state/reviews')
  const sentResults = await Promise.all((await fs.readdir(sessions)).map((n) => fs.readFile(path.join(sessions, n, 'result.json'), 'utf8').catch(() => '')))
  check('the comment names the button of the mock', sentResults.some((r) => r.includes('Change the text of this button to Reserve') && r.includes('#go')))
  check('a question with no answer stays open', (await status(shop, 'zone')).startsWith('needs you'))
  const toast = page.locator('.toast')
  await toast.filter({ hasText: T3 ? '4 answers saved. An agent continues in shop' : '4 answers saved. The next agent in shop' }).waitFor({ timeout: 20_000 })
  check('the app says what happens with the answers', true, (await toast.innerText()).replace(/\n/g, ' '))
  await until(async () => (await first.innerText()).includes('Which time zone'), 8000, 'the card with the rest')
  await shot('4-sent')
  await shotGuest('4-sent-inside').catch(() => undefined)

  if (T3) {
    const made = await until(async () => existsSync(path.join(shop, 'word.txt')) && (await fs.readFile(path.join(shop, 'word.txt'), 'utf8')).trim(), 180_000, 'the agent writes the file')
    check('one agent starts with all answers and continues the slices', made === 'mango', made)
    // The user chose the other design, so the button can be in the mock or in the real page.
    const pages = async () => (await fs.readdir(shop, { recursive: true })).filter((f) => /\.(html|m?js)$/.test(f) && !/node_modules|\.harness\/(skills|test)/.test(f))
    const changed = await until(async () => { for (const f of await pages()) if (/<button[^>]*>\s*Reserve/.test(await fs.readFile(path.join(shop, f), 'utf8'))) return f }, 180_000, 'the agent changes the button')
    check('the agent changes the button that has the comment', true, changed)
    const threads = page.locator('.mw-session[data-thread]')
    check('it is one thread in the rail', (await threads.count()) === 1, (await threads.allInnerTexts()).join(' | ').replace(/\n/g, ' '))
    await shot('5-thread')
  }

  /* ── one question alone becomes a plan. Answers show it again, and only Start starts it ── */
  if (T3) {
    await page.locator('.mw-need-item', { hasText: 'clinic' }).getByRole('button', { name: 'Get the plan' }).click()
    await until(async () => (await alone.count()) === 0, 8000, 'the single question leaves the list')
    await until(async () => /clinic · Plan/.test((await alone.innerText().catch(() => '')).replace(/\n/g, ' ')), 240_000, 'the plan of the agent')
    check('an agent makes a plan of the single question', !existsSync(path.join(clinic, 'go.txt')), (await alone.innerText()).replace(/\n/g, ' '))
    await shot('5-plan-card')
    await alone.click()
    const guest = guestOf(clinic)
    await until(async () => /The plan of clinic/.test((await guest('document.body.innerText').catch(() => '')) ?? ''), 25_000, 'the plan page')
    await page.waitForTimeout(1200)
    const pageShot = (name) => pictureOf(clinic, name)
    await pageShot('5-plan-page')
    const answer = async (option) => {
      check('the page ends with the question what happens next', /What do I do next\?/.test(await guest('document.body.innerText')))
      await guest(`(() => { const all = [...document.querySelectorAll('*')].filter((e) => e.textContent.trim().startsWith('${option}')); all.at(-1).click() })()`)
      await page.waitForTimeout(800)
      await pageShot('5-last-question')
      await guest(`[...document.querySelectorAll('button')].find((b) => /Send Feedback/.test(b.textContent)).click()`)
    }
    // The plan is the agent's own, so any new file of the project shows that it started.
    const before = await fs.readdir(clinic)
    const slices = async () => (await Promise.all((await fs.readdir(path.join(clinic, '.harness/slices'))).filter((f) => f !== 'README.md').map((f) => fs.readFile(path.join(clinic, '.harness/slices', f), 'utf8')))).join('\n')
    // Every question gets an answer, as on 2026-12-23, when the agent then asked for the start in the chat.
    // A question can have no recommendation, so this picks the first option of each group.
    await guest(`[...document.querySelectorAll('[role=radiogroup], [role=group]')].map((g) => g.querySelector('input[type=radio], input[type=checkbox]')).filter(Boolean).slice(0, -1).forEach((i) => i.click())`)
    await page.waitForTimeout(500)
    await answer('Show me the plan again')
    // The card can stay in the list, because a question that needs text is still open. So this waits for the turn of the agent.
    const turn = async () => (await page.locator('.mw-group', { hasText: 'clinic' }).locator('.mw-session').first().innerText()).includes('Working')
    await until(turn, 30_000, 'the agent reads the answers')
    await until(async () => !(await turn()), 240_000, 'the agent ends its turn')
    await until(async () => /clinic · Plan/.test((await alone.innerText().catch(() => '')).replace(/\n/g, ' ')), 240_000, 'the plan comes back')
    check('without a start the plan comes back, and nothing is built', (await fs.readdir(clinic)).every((f) => before.includes(f)) && !/\*\*Plan\*\* agreed/.test(await slices()))
    await shot('5-plan-again')
    await alone.click()
    await until(async () => /What do I do next/.test((await guest('document.body.innerText').catch(() => '')) ?? ''), 25_000, 'the plan page again')
    await page.waitForTimeout(1200)
    await answer('Start')
    const agreed = await until(async () => (await slices()).match(/^\*\*Plan\*\*.*$/m)?.[0], 20_000, 'the slice says that the user agreed').catch(async () => `no: ${await slices()}`)
    check('Start writes in the slice that the user agreed', /agreed - the user said start|approved by the user/.test(agreed), agreed)
    const made = await until(async () => (await fs.readdir(clinic)).find((f) => !before.includes(f)), 240_000, 'the agent does the plan')
    check('Start on the page starts an agent that does the plan', true, made)
  }

  /* ── a real Claude that asks in the terminal ───────────────────────── */
  if (process.env.ASK_CLAUDE !== '0') {
    const session = sessionName(shop)
    const herdr = (...args) => JSON.parse(execFileSync('herdr', ['--session', session, ...args], { encoding: 'utf8' })).result
    const chatTab = (name) => page.locator('[data-part="chat"]').getByRole('tab', { name })
    // The part before this one can leave the other project open.
    await page.locator('.mw-project', { hasText: 'shop' }).click()
    await chatTab('Terminal').click()
    const pane = await until(async () => { try { return herdr('pane', 'list').panes[0]?.pane_id } catch { return null } }, 20_000, 'the terminal of the project')
    // A second terminal in front: a click on the card must bring the one that asks.
    herdr('tab', 'create', '--cwd', shop, '--focus')
    await chatTab('Chat').click()
    execFileSync('herdr', ['--session', session, 'pane', 'run', pane, `claude --model haiku 'Use the AskUserQuestion tool now to ask me one question: Which payment provider does the shop use? Options: Stripe, Tap, Benefit. Then write only the word that I chose, and stop.'`], { stdio: 'ignore' })
    const terminal = page.locator('.mw-need-item[data-kind="terminal"], .mw-need[data-kind="terminal"]').first()
    await terminal.waitFor({ timeout: 60_000 })
    if (/trust/i.test(await terminal.innerText())) {
      await shot('6-trust')
      check('the first question of Claude about the folder is a card', (await terminal.getByRole('button', { name: /^Yes/ }).count()) === 1, (await terminal.innerText()).replace(/\n/g, ' '))
      await terminal.getByRole('button', { name: /^Yes/ }).click()
    }
    const ask = page.locator('.mw-need-item[data-kind="terminal"]', { hasText: 'Which payment provider' })
    await ask.waitFor({ timeout: 90_000 })
    const choices = await ask.locator('.mw-need-answer button').allInnerTexts()
    check('the question of Claude is a card with its choices', ['Stripe', 'Tap', 'Benefit'].every((c) => choices.includes(c)), choices.join(', '))
    await shot('7-terminal-question')
    await ask.locator('.mw-need').click()
    await until(async () => (await chatTab('Terminal').getAttribute('aria-selected')) === 'true', 5000, 'the Terminal tab')
    const front = herdr('pane', 'list').panes.find((p) => p.focused)?.pane_id
    check('a click opens the terminal that asks', front === pane, `${front}, asked in ${pane}`)
    await page.waitForTimeout(1200)
    await shot('8-terminal-open')
    await ask.getByRole('button', { name: 'Tap', exact: true }).click()
    const screen = () => execFileSync('herdr', ['--session', session, 'pane', 'read', pane, '--source', 'visible'], { encoding: 'utf8' })
    const said = () => [...screen().matchAll(/^\s*[●⏺•]\s*(\S.*)$/gm)].at(-1)?.[1].trim() ?? ''
    await until(async () => /tap\W*$/i.test(said()), 60_000, 'Claude continues with the answer')
    check('a choice on the card answers Claude', /tap\W*$/i.test(said()), said())
    await until(async () => (await ask.count()) === 0, 8000, 'the card goes away')
    check('the card goes away after the answer', true)
    await shot('9-answered')
  }
  /* ── a question in the T3 Code chat, while the terminal is in front ── */
  if (T3) {
    await page.locator('[data-part="chat"]').getByRole('tab', { name: 'Terminal' }).click()
    await page.evaluate((id) => window.harness.t3.tell(id, 'Use the AskUserQuestion tool now to ask me one question: Which color has the door? Options: Red, Green. Then write only the word that I chose, and stop. Do not change a file.'), projects[0].id)
    const ask = page.locator('.mw-need-item[data-kind="agent-question"]', { hasText: 'Which color has the door' })
    // The agent of the answers can still work: this message waits in its queue.
    await ask.waitFor({ timeout: 300_000 })
    await shot('a-chat-question')
    await ask.locator('.mw-need').click()
    check('a click on a question of the chat brings the chat to the front', await until(async () => (await page.locator('[data-part="chat"]').getByRole('tab', { name: 'Chat' }).getAttribute('aria-selected')) === 'true', 5000, 'the Chat tab'))
    await page.waitForTimeout(1500)
    const [guest, box] = [await app.evaluate(({ webContents }) => webContents.getAllWebContents().find((w) => w.getType() === 'webview').executeJavaScript('({ inner: innerWidth, right: Math.max(...[...document.querySelectorAll("textarea,[contenteditable=true],[role=radio],button")].map((e) => e.getBoundingClientRect().right)) })')), await page.locator('.t3-chat webview').boundingBox()]
    check('the chat fits its part after the Terminal', Math.abs(guest.inner - box.width) < 2 && guest.right <= box.width, JSON.stringify({ ...guest, part: Math.round(box.width) }))
    await shot('b-chat-open')
    await ask.getByRole('button', { name: 'Green' }).click()
    await until(async () => (await ask.count()) === 0, 8000, 'the chat card goes away')
    check('a choice on the card answers the chat', true)
  }
  /* ── the page belongs to the user, so it stays when the app ends ── */
  if (!T3) {
    await first.click()
    const left = await until(async () => /1 of 1|Which time zone/i.test((await body()) ?? '') && pageUrl(), 25_000, 'the page with the last question')
    await app.close()
    app = null
    await new Promise((done) => setTimeout(done, 2000))
    check('a review page stays open when the app ends', (await fetch(new URL('/api/plan', left)).catch(() => ({}))).ok === true, left)
  }
  check('no page error', errors.length === 0, errors.slice(0, 2).join(' | '))
} catch (e) {
  check('the check ran to its end', false, e.message.split('\n').slice(0, 3).join(' '))
  const page = await app?.firstWindow().catch(() => null)
  await page?.screenshot({ path: path.join(SHOTS, 'end.png') }).catch(() => undefined)
} finally {
  await app?.close().catch(() => undefined)
  for (const p of projects) await stopSession(p.path).catch(() => undefined)
  for (const p of projects) await endPages(p.path)
  await fs.rm(base, { recursive: true, force: true })
}
console.log(`${results.filter(Boolean).length} of ${results.length} passed. Screenshots: ${SHOTS}`)
process.exit(results.every(Boolean) ? 0 : 1)
