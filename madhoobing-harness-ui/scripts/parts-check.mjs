// The three parts of the workspace in the built app, with real clicks and a hidden window: fold,
// drag, the list of projects and its chats, the Terminal tab of the chat, the pictures of the projects and the agents, the outline of
// a file, and T3 Code with full access.
//
// Run after `npx electron-vite build`: node scripts/parts-check.mjs
// HARNESS_T3_BIN names a T3 Code binary: without it the check uses the Harness chat.
// HARNESS_APP_BIN names an installed app (Harness.app/Contents/MacOS/Harness) to check instead of this build.
// PARTS_TURN=1 also runs one real Claude turn in T3 Code. CHECK_SHOTS names the screenshot folder.
import { _electron as electron } from 'playwright'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { setChat, stopSession } from './_fixture.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'parts-check-')))
const SHOTS = process.env.CHECK_SHOTS || path.join(os.tmpdir(), 'parts-shots')
const T3 = process.env.HARNESS_T3_BIN
const BIN = process.env.HARNESS_APP_BIN
const results = []
const check = (name, pass, detail = '') => {
  results.push(Boolean(pass))
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`)
}

const ud = path.join(base, 'data')
await fs.mkdir(ud)
await fs.mkdir(SHOTS, { recursive: true })
const projects = []
for (const name of ['shop', 'clinic', 'museum']) {
  const dir = path.join(base, name)
  execFileSync(process.execPath, [path.join(ROOT, 'resources/lean/.harness/install.mjs'), dir], { stdio: 'ignore' })
  projects.push({ id: crypto.createHash('sha1').update(name).digest('hex').slice(0, 10), name, path: dir, kind: 'develop', color: '#5b5bd6', addedAt: Date.now() })
}
const shop = projects[0].path
await fs.writeFile(path.join(shop, 'guide.md'), '---\ntitle: Guide\n---\n\n# Pay\n\nText.\n\n## By card\n\nText.\n\n## By cash\n\nText.\n')
await fs.mkdir(path.join(projects[1].path, 'web/public'), { recursive: true })
await fs.writeFile(path.join(projects[1].path, 'web/public/favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="#e11"/></svg>')
await fs.writeFile(path.join(shop, 'plain.txt'), 'No headings here.\n')
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify(projects))
if (T3) {
  // The settings of an earlier version: the agent asked before each action.
  await fs.mkdir(path.join(ud, 't3/home/userdata'), { recursive: true })
  await fs.writeFile(path.join(ud, 't3/home/userdata/settings.json'), JSON.stringify({ defaultRuntimeMode: 'approval-required', defaultTheme: 'harness-midnight', defaultThemeSetAt: new Date().toISOString() }))
}

let app
const launch = async () => {
  app = await electron.launch({ ...(BIN ? { executablePath: BIN, args: [] } : { args: [ROOT] }), env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud, INTERROGATOR_BROWSER: 'none' } })
  const page = await app.firstWindow()
  page.setDefaultTimeout(15_000)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
  return page
}
const openShop = async (page) => {
  await page.locator('.lane', { hasText: 'shop' }).locator('.lane-more').click()
  await page.locator('.lane[data-open="true"] .drawer-actions .btn-primary').click()
  await page.locator('.mw-desk').waitFor()
  // A hidden window starts with the Harness chat.
  if (T3) await setChat(page, 't3')
}
/** Run code in the T3 Code page. */
const inT3 = (code) => app.evaluate(({ webContents }, c) => webContents.getAllWebContents().find((w) => w.getType() === 'webview').executeJavaScript(c), code)

try {
  let page = await launch()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = async (name) => {
    await page.waitForTimeout(250)
    // The window itself. A picture by Playwright gives the page of T3 Code the width of the window for a moment.
    const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true })).toPNG().toString('base64'))
    await fs.writeFile(path.join(SHOTS, `${name}.png`), Buffer.from(png, 'base64'))
  }
  const order = () => page.locator('.mw-desk > [data-part]').evaluateAll((els) => els.map((e) => ({ id: e.dataset.part, x: e.getBoundingClientRect().x })).sort((a, b) => a.x - b.x).map((e) => e.id).join(' '))
  const width = async (id) => Math.round((await page.locator(`[data-part="${id}"]`).boundingBox()).width)
  const drag = async (id, target, share) => {
    const from = await page.locator(`[data-part="${id}"] .mw-grip`).boundingBox()
    const to = await page.locator(`[data-part="${target}"]`).boundingBox()
    await page.mouse.move(from.x + 5, from.y + 8)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width * share, to.y + 60, { steps: 8 })
    if (id === 'chat') await shot('3-drag')
    await page.mouse.up()
  }

  await openShop(page)
  if (T3) await page.locator('.t3-chat webview').waitFor({ timeout: 40_000 }).catch(async () => {
    await shot('0-no-chat')
    throw new Error(`T3 Code did not show: ${await page.locator('.mw-chatpane').innerText()}`)
  })
  if (T3) await page.waitForTimeout(5000)
  await shot('1-start')
  check('the parts start as projects, chat, tools', (await order()) === 'rail chat stage', await order())
  await page.waitForFunction(() => document.querySelectorAll('.mw-project .project-icon img').length === 3)
  const faces = await page.locator('.mw-project .project-icon img').evaluateAll((els) => els.map((e) => e.src))
  check('each project has its own picture', faces.length === 3 && new Set(faces).size === 3)
  check('a project with a web app shows its own logo', faces.filter((f) => f.startsWith('data:image/svg')).length === 1)
  check('Follow the agent and Agent activity are gone', (await page.getByText(/Follow the agent|Agent activity/).count()) === 0)
  check('an empty board names no old command', !(await page.locator('.mw-workp').innerText()).includes('./factory'))
  if (T3) {
    check('a chat shows the logo of its agent', (await page.locator('.mw-session .agent-icon[data-agent="Claude"] svg').count()) === 1)
    const settings = JSON.parse(await fs.readFile(path.join(ud, 't3/home/userdata/settings.json'), 'utf8'))
    check('T3 Code moves to full access once', settings.defaultRuntimeMode === 'full-access' && JSON.parse(await fs.readFile(path.join(ud, 't3/harness.json'), 'utf8')).fullAccess === true)
    await inT3('window.__kept = 1')
  }

  for (const id of ['rail', 'chat', 'stage']) {
    await page.locator(`[data-part="${id}"] .mw-fold`).click()
    check(`${id} folds to a strip`, (await width(id)) === 34, `${await width(id)} px`)
    const full = await page.locator('.mw-desk > [data-part]').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().right)))
    check(`the other parts fill the window without ${id}`, Math.abs(full - 1440) < 2, `${Math.round(full)} px`)
    if (id !== 'rail') await shot(`2-folded-${id}`)
    await page.locator(`[data-part="${id}"] .mw-strip`).click()
    check(`${id} opens again`, (await width(id)) > 200, `${await width(id)} px`)
  }
  await drag('chat', 'stage', 0.8)
  check('a drag moves the chat after the tools', (await order()) === 'rail stage chat', await order())
  await drag('rail', 'chat', 0.8)
  check('a drag moves the projects to the right end', (await order()) === 'stage chat rail', await order())
  await shot('4-moved')
  const before = await width('chat')
  const line = await page.locator('[aria-label="Resize the chat"]').boundingBox()
  await page.mouse.move(line.x, 400)
  await page.mouse.down()
  await page.mouse.move(line.x - 120, 400, { steps: 5 })
  await page.mouse.up()
  check('the line still resizes the chat after a move', Math.abs((await width('chat')) - before - 120) < 8, `${before} to ${await width('chat')} px`)

  // The list of projects: its width, its order and its folds.
  const rail = await width('rail')
  const pull = async (by) => {
    const edge = await page.locator('[aria-label="Resize the projects"]').boundingBox()
    await page.mouse.move(edge.x, 400)
    await page.mouse.down()
    await page.mouse.move(edge.x + by, 400, { steps: 5 })
    await page.mouse.up()
  }
  // To the left the pointer goes over the page of the chat.
  await pull(-90)
  check('the line resizes the projects', Math.abs((await width('rail')) - rail - 90) < 4, `${rail} to ${await width('rail')} px`)
  await pull(120)
  const narrow = await width('rail')
  const listed = async () => (await page.locator('.mw-project-name').allInnerTexts()).join(' ')
  await page.locator('.mw-project-row', { hasText: 'museum' }).dragTo(page.locator('.mw-project-row', { hasText: 'clinic' }), { targetPosition: { x: 60, y: 3 } })
  await page.waitForFunction(() => document.querySelectorAll('.mw-project-name')[1].textContent === 'museum').catch(() => undefined)
  check('a drag moves a project in the list', (await listed()) === 'shop museum clinic', await listed())
  await page.locator('[aria-label="Fold the chats of clinic"]').click()
  const folds = () => page.locator('.mw-project-row > .mw-arrow').evaluateAll((els) => els.map((e) => e.getAttribute('aria-expanded')).join(' '))
  check('a project folds', (await folds()) === 'true true false', await folds())
  await shot('4-list')

  await page.locator('.mw-chatpane [role=tab]', { hasText: 'Terminal' }).click()
  await page.locator('.mw-chatpane .term-host .xterm-screen').waitFor()
  await page.waitForTimeout(2500)
  await shot('5-terminal')
  check('the Terminal tab shows the Herdr terminal of the project', (await page.locator('.mw-terminal').count()) === 1 && (await page.locator('.mw-chatpane .mw-terminal').isVisible()))
  await page.keyboard.press('Control+Backquote')
  check('Ctrl+` goes back to the chat', await page.locator('.mw-chatpane [role=tab][aria-selected=true]', { hasText: 'Chat' }).waitFor().then(() => true, () => false))
  await page.keyboard.press('Control+Backquote')
  await page.locator('.mw-drawer .mw-terminal').waitFor()
  check('and again shows the same terminal under the tools', (await page.locator('.mw-chatpane .mw-terminal').count()) === 0)
  await page.keyboard.press('Control+Backquote')
  await page.locator('.mw-drawer .mw-terminal').waitFor({ state: 'detached' })
  if (T3) {
    check('the chat page did not load again', (await inT3('window.__kept')) === 1)
    await page.locator('.t3-chat webview').waitFor()
    await page.waitForTimeout(700)
    const frame = Math.round((await page.locator('.t3-chat webview').boundingBox()).width)
    const inner = await inT3('window.innerWidth')
    check('the chat page has the width of its frame', Math.abs(inner - frame) < 3, `page ${inner}, frame ${frame}`)
    // The keys of the app while the user types in the page of the chat.
    const press = (keyCode, modifiers) => app.evaluate(({ webContents }, [k, m]) => {
      const w = webContents.getAllWebContents().find((x) => x.getType() === 'webview')
      w.focus()
      for (const type of ['keyDown', 'keyUp']) w.sendInputEvent({ type, keyCode: k, modifiers: m })
    }, [keyCode, modifiers])
    await press('k', ['meta'])
    await page.locator('.mw-search-input input').waitFor()
    await page.keyboard.type('guide')
    check('Cmd+K in the chat opens the search, and the text goes there', (await page.locator('.mw-search-input input').inputValue()) === 'guide', await page.locator('.mw-search-input input').inputValue())
    await page.keyboard.press('Escape')
    await press('2', ['meta'])
    check('Cmd+2 in the chat opens the second project', await page.locator('.mw-project[aria-current="true"]', { hasText: 'museum' }).waitFor().then(() => true, () => false))
    await page.locator('.mw-project', { hasText: 'shop' }).click()
    await page.locator('.t3-chat webview').waitFor({ timeout: 40_000 })
  }

  await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()
  await page.locator('.fx .actbar').waitFor()
  check('the outline is not a tool of the bar', (await page.locator('.actbar [aria-label^="Outline"]').count()) === 0)
  const open = async (name) => {
    await page.keyboard.press('Meta+k')
    await page.locator('.mw-search-input input').fill(name)
    await page.locator('.mw-hit', { hasText: name }).first().click()
    await page.locator(`.etab[aria-selected=true][data-path="${name}"]`).waitFor()
  }
  await open('guide.md')
  await page.locator('.ol .ol-item').first().waitFor()
  check('a Markdown file shows its outline by itself', (await page.locator('.ol .ol-item > span:nth-child(2)').allInnerTexts()).join() === 'Pay,By card,By cash', (await page.locator('.ol .ol-item > span:nth-child(2)').allInnerTexts()).join())
  await shot('6-outline')
  // In a narrow part the text has all of the width, until the user opens the list.
  const size = page.viewportSize() ?? (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })))
  await page.setViewportSize({ width: 1080, height: size.height })
  await page.waitForTimeout(500)
  const [all, text] = [await page.locator('.fx').boundingBox(), await page.locator('.fx .center').boundingBox()]
  check('in a narrow part the text has the width of the part', all.width < 600 && text.width > all.width - 60 && (await page.locator('.fx .side').count()) === 0, `${Math.round(text.width)} of ${Math.round(all.width)} px`)
  await shot('6-outline-narrow')
  await page.setViewportSize(size)
  await page.locator('.ol .ol-item').first().waitFor()
  await page.getByRole('button', { name: 'Edit the text' }).click()
  await page.locator('.ol .ol-item', { hasText: 'By cash' }).click()
  check('a click in the outline goes to the line', (await page.locator('.fx .cm-activeLine').innerText()).includes('By cash'))
  await open('plain.txt')
  await page.waitForTimeout(400)
  check('a file with no headings shows no outline', (await page.locator('.ol').count()) === 0)

  if (T3 && process.env.PARTS_TURN) {
    await page.locator('.mw-chatpane [role=tab]', { hasText: 'Chat' }).click()
    const box = `[...document.querySelectorAll('textarea:not(.xterm-helper-textarea),[role="textbox"],[contenteditable]:not([contenteditable="false"])')].filter((e) => e.offsetParent).pop()`
    // A narrow T3 Code page rests its composer as a pill.
    await inT3(`document.querySelector('button[aria-label="Expand composer"]')?.click()`)
    await page.waitForTimeout(500)
    await inT3(`${box}?.focus()`)
    await app.evaluate(async ({ webContents }) => {
      const w = webContents.getAllWebContents().find((x) => x.getType() === 'webview')
      w.focus()
      await w.insertText('Run this one shell command and nothing else, then say done: echo hello > made-by-agent.txt')
      await new Promise((r) => setTimeout(r, 500))
      w.sendInputEvent({ type: 'keyDown', keyCode: 'Return' })
      w.sendInputEvent({ type: 'char', keyCode: '\r' })
      w.sendInputEvent({ type: 'keyUp', keyCode: 'Return' })
    })
    const made = path.join(shop, 'made-by-agent.txt')
    let asked = false
    let done = false
    for (let i = 0; i < 45 && !done && !asked; i++) {
      await page.waitForTimeout(1000)
      done = await fs.stat(made).then(() => true, () => false)
      asked = (await page.locator('.mw-need').count()) > 0
    }
    await shot('7-full-access')
    check('the agent runs a command with no question', done && !asked, asked ? 'it asked' : done ? '' : 'no file in 45 s')

    // The user names the chat, archives it, and takes it back.
    const row = page.locator('.mw-session[data-thread]').first()
    await page.waitForFunction(() => / ago|just now/.test(document.querySelector('.mw-session[data-thread]')?.textContent ?? ''), null, { timeout: 60_000 })
    await row.focus()
    await page.keyboard.press('F2')
    await page.keyboard.type('Say hello')
    await page.keyboard.press('Enter')
    await page.locator('.mw-session', { hasText: 'Say hello' }).waitFor()
    await page.locator('.mw-session', { hasText: 'Say hello' }).click({ button: 'right' })
    await page.locator('.pmenu button', { hasText: 'Archive' }).click()
    await page.locator('.mw-session', { hasText: 'Say hello' }).waitFor({ state: 'detached' })
    await page.locator('.mw-project-row', { hasText: 'shop' }).click({ button: 'right' })
    await page.locator('.pmenu button', { hasText: 'Archived chats' }).click()
    await page.locator('.parch li', { hasText: 'Say hello' }).waitFor()
    await shot('8-archive')
    await page.locator('.parch button', { hasText: 'Put it back' }).click()
    check('a chat takes a name, goes to the archive and comes back', await page.locator('.mw-session[aria-current]', { hasText: 'Say hello' }).waitFor().then(() => true, () => false))
  }

  await app.close()
  page = await launch()
  await openShop(page)
  check('the order stays after a restart', (await order()) === 'stage chat rail', await order())
  check('the order, the width and the folds of the list stay too', (await listed()) === 'shop museum clinic' && (await width('rail')) === narrow && (await folds()) === 'true true false', `${await listed()}, ${await width('rail')} px, ${await folds()}`)
  check('no page error', errors.length === 0, errors.slice(0, 2).join(' | '))
} catch (e) {
  check('the check ran to its end', false, e.message.split('\n').slice(0, 3).join(' '))
} finally {
  await app?.close().catch(() => undefined)
  for (const p of projects) await stopSession(p.path).catch(() => undefined)
  await fs.rm(base, { recursive: true, force: true })
}
console.log(`${results.filter(Boolean).length} of ${results.length} passed. Screenshots: ${SHOTS}`)
process.exit(results.every(Boolean) ? 0 : 1)
