// One tour of the built app, as a new user takes it: make a project, see its work, answer a question,
// try a slice, find things, and use the home page with its menus. Then move an old project, delete one
// and take the harness out of one. The Trash is a folder of this check: no file goes to the real one.
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { dataFolder, git, makeFixture, openApp, results, slice, stopSession, endPages } from './_fixture.mjs'

const { check, end } = results()
const parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'tour-')))
const trash = path.join(parent, 'trash')
const at = (name) => path.join(parent, name)
await fs.mkdir(trash)

// A project of the first harness, with one open ticket.
const old = async (rel, text) => {
  await fs.mkdir(path.dirname(path.join(at('old-shop'), rel)), { recursive: true })
  await fs.writeFile(path.join(at('old-shop'), rel), text)
}
await old('.factory/config', 'profile: standard\n')
await old('.factory/cli.mjs', "throw new Error('the old CLI ran')\n")
await old('.factory/tickets/todo/F001-refund.md', '---\nid: F001\ntitle: Refund an order\nowner: agent\n---\n\n## Goal\n\nA buyer gets the money back.\n')
await old('src/refund.js', 'refund()\n')

const alpha = await makeFixture({ name: 'alpha', parent })
const beta = await makeFixture({ name: 'beta', parent })
await makeFixture({ name: 'inner', parent: alpha.dir })
const inner = { id: 'inner00000', name: 'inner', dir: path.join(alpha.dir, 'inner') }
await beta.put('new.txt', 'work\n')

let app
const ud = await dataFolder()
const interrogator = path.join(os.homedir(), '.local/bin/plannotator')
try {
  let page, errors
  ;({ app, page, errors } = await openApp(ud, {
    INTERROGATOR_DATA_DIR: path.join(parent, 'pages'),
    ...(existsSync(interrogator) ? { INTERROGATOR_BIN: interrogator } : {}),
  }))
  const pick = (dir) => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }) }, dir)
  await app.evaluate(({ BrowserWindow, Menu, shell }, bin) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1440, 900)
    globalThis.popups = 0
    Menu.prototype.popup = () => { globalThis.popups += 1 }
    shell.trashItem = async (dir) => process.getBuiltinModule('node:fs').renameSync(dir, `${bin}/${dir.split('/').pop()}`)
  }, trash)
  const tab = (name) => page.locator('.mw-stage-tab', { hasText: name })
  const texts = (sel) => page.locator(sel).allInnerTexts()
  const gone = (loc) => loc.waitFor({ state: 'detached' })
  const dialog = page.getByRole('dialog', { name: 'New project' })

  // ── the first project ──
  await pick(parent)
  await page.click('.empty .btn-primary')
  await dialog.locator('.newp-folder').click()
  await dialog.locator('input').fill('New Shop')
  await dialog.getByRole('button', { name: 'Create project' }).click()
  await page.waitForSelector('.mw')
  const shop = { dir: at('new-shop'), put: (rel, text) => fs.writeFile(path.join(at('new-shop'), rel), text) }
  const made = ['.harness/setup.mjs', 'AGENTS.md', 'docs/PRODUCT.md', 'docs/MEMORY.md', 'README.md'].filter((f) => !existsSync(path.join(shop.dir, f)))
  check('Create project makes the harness and the documents', !made.length && !existsSync(path.join(shop.dir, '.factory')), made.join(', '))
  check('it starts with one commit, and nothing is left over', git(shop.dir, 'log', '--oneline').split('\n').length === 1 && !git(shop.dir, 'status', '--porcelain'))

  // ── the Work tab ──
  await tab('Work').click()
  await page.getByText('No work yet').waitFor()
  await shop.put('.harness/slices/pay.md', slice('A buyer pays by card', 'needs you - Which bank do we use?'))
  await shop.put('.harness/slices/cart.md', slice('A buyer changes the cart', 'ready'))
  await shop.put('.harness/slices/mail.md', slice('A buyer gets a receipt', 'later'))
  const row = (id, state) => page.locator(`.mw-work-row[data-id="${id}"][data-state="${state}"]`)
  await row('cart', 'To do').waitFor()
  check('a slice that an agent writes shows at once', true)
  check('a question and a later slice have their own state', (await row('pay', 'Waits for you').count()) === 1 && (await row('mail', 'Later').count()) === 1)
  await shop.put('.harness/slices/cart.md', slice('A buyer changes the cart', 'done - Checked in the browser.'))
  await row('cart', 'Done').waitFor()
  await row('cart', 'Done').getByRole('button', { name: 'Try it' }).click()
  await page.locator('.mw-try').getByText('Pay for one pen').waitFor()
  check('Try it shows the steps of a finished slice', true)
  for (const w of [1080, 1440]) {
    await app.evaluate(({ BrowserWindow }, n) => BrowserWindow.getAllWindows()[0].setContentSize(n, 900), w)
    await page.waitForFunction((n) => innerWidth === n, w)
    await page.waitForTimeout(200)
    const bad = await page.evaluate(() => {
      const bar = document.querySelector('.br-bar')
      const all = [...bar.children].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect())
      const end = bar.getBoundingClientRect().right
      return all.filter((r, i) => r.right > end + 1 || (i && r.left < all[i - 1].right - 1)).length
    })
    check(`${w} px: beside Try it, each button of the Browser bar has its own place`, !bad, `${bad} over another`)
  }
  await page.locator('.mw-try-close').click()
  await gone(page.locator('.mw-try'))
  await tab('Work').click()
  await page.getByRole('button', { name: 'Board', exact: true }).click()
  check('the board starts with what waits for the user', (await texts('.mw-lane h4')).map((t) => t.replace(/\s*\d+$/, '')).join() === 'Waits for you,Later,To do,In progress,Done', (await texts('.mw-lane h4')).join())
  await page.getByRole('button', { name: 'List', exact: true }).click()

  // ── the question page ──
  if (existsSync(interrogator)) {
    await row('pay', 'Waits for you').getByRole('button', { name: 'Answer' }).click()
    const asked = await app.evaluate(async ({ webContents }) => {
      for (let i = 0; i < 60; i++) {
        for (const w of webContents.getAllWebContents()) {
          if (!/^http:\/\/(localhost|127)/.test(w.getURL())) continue
          const text = await w.executeJavaScript('document.body.innerText').catch(() => '')
          if (text.includes('Which bank do we use?')) return text
        }
        await new Promise((r) => setTimeout(r, 300))
      }
      return ''
    })
    check('Answer opens the page with the question, in the Browser tab', !!asked && (await tab('Browser').getAttribute('aria-selected')) === 'true')
    check('the page names the project', asked.includes('new-shop'))
    // A question that the user left for later can come back.
    await shop.put('.harness/slices/mail.md', slice('A buyer gets a receipt', 'later - The user answers this later. The question: Which address sends it?'))
    await tab('Work').click()
    await row('mail', 'Later').getByRole('button', { name: 'Answer' }).click()
    await page.waitForTimeout(500)
    check('Answer on a question left for later asks it again', (await fs.readFile(path.join(shop.dir, '.harness/slices/mail.md'), 'utf8')).includes('**Status** needs you - Which address sends it?'))
    await shop.put('.harness/slices/mail.md', slice('A buyer gets a receipt', 'later'))
  }

  // ── the notes of the project ──
  await tab('Files').click()
  await page.getByRole('button', { name: 'Project notes and credentials' }).click()
  await page.getByRole('button', { name: 'Create the file' }).click()
  await page.locator('.toast', { hasText: 'Created credentials.md' }).waitFor()
  check('the logins file is made, and Git never sees it', existsSync(path.join(shop.dir, '.harness/local/credentials.md')) && !git(shop.dir, 'status', '--porcelain').includes('local'))
  await page.locator('.handy').getByRole('button', { name: 'Close' }).click()

  // ── search ──
  await page.keyboard.press('Meta+k')
  await page.keyboard.type('receipt')
  check('search finds a slice by its title', (await page.locator('.mw-hit').first().innerText()).includes('A buyer gets a receipt'))
  await page.keyboard.press('Enter')
  await page.locator('.g-crumbs', { hasText: 'mail.md' }).waitFor()
  check('Enter opens it in Files', true)
  await page.keyboard.press('Meta+p')
  await page.keyboard.type('PRODUCT.md')
  await page.keyboard.press('Enter')
  await page.locator('.g-crumbs', { hasText: 'PRODUCT.md' }).waitFor()
  await page.keyboard.press('Meta+p')
  check('Cmd+P with nothing typed starts with the last file', (await page.locator('.mw-hit').first().innerText()).includes('mail.md'), (await page.locator('.mw-hit').first().innerText()).replace(/\s+/g, ' '))
  await page.keyboard.press('Escape')

  // ── the home page: add the folders that exist ──
  await page.keyboard.press('Meta+k')
  await page.keyboard.type('Show all projects')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.dash')
  const offered = []
  for (const fx of [alpha, beta]) {
    await pick(fx.dir)
    await page.locator('.topbar .btn-primary').click()
    await dialog.getByRole('button', { name: 'Use a folder that I have' }).click()
    await dialog.locator('.newp-folder').click()
    await dialog.getByText('This project already has the harness, so nothing in it changes.').waitFor()
    offered.push(await dialog.getByLabel('Put my old notes in order').count())
    await dialog.getByRole('button', { name: 'Add it to the list' }).click()
    await page.waitForSelector('.mw')
    await page.locator('.mw-home, [aria-label="All projects"]').first().click()
    await page.waitForSelector('.dash')
  }
  check('a folder with the harness joins the list with no change', git(alpha.dir, 'status', '--porcelain').replace(/^\?\? inner\/$/, '') === '', git(alpha.dir, 'status', '--porcelain'))

  // ── the move of an old project ──
  await pick(at('old-shop'))
  await page.locator('.topbar .btn-primary').click()
  await dialog.getByRole('button', { name: 'Use a folder that I have' }).click()
  await dialog.locator('.newp-folder').click()
  await dialog.getByText('This project has the old harness').waitFor()
  const said = (await dialog.innerText()).replace(/\s+/g, ' ')
  check('the dialog says what a move does, and changes nothing yet', said.includes('1 open task becomes a slice') && !existsSync(at('old-shop/.harness')), said.match(/This project has[^.]*\.[^.]*\./)?.[0])
  check('an old folder can also get its notes in order, only when the user ticks it', !offered.some(Boolean) && !(await dialog.getByLabel('Put my old notes in order').isChecked()))
  await dialog.getByRole('button', { name: 'Move the project' }).click()
  await page.waitForSelector('.mw')
  await tab('Work').click()
  await page.locator('.mw-work-title', { hasText: 'Refund an order' }).waitFor()
  check('after the move there is one folder, and the open ticket is a slice', !existsSync(at('old-shop/.factory')) && existsSync(at('old-shop/.harness/setup.mjs')) && existsSync(at('old-shop/src/refund.js')))
  await page.locator('.mw-home, [aria-label="All projects"]').first().click()
  await page.waitForSelector('.dash')

  // ── the home page at three sizes ──
  const lane = (name) => page.locator('.lane', { has: page.getByText(name, { exact: true }) })
  check('the home page shows what waits for the user', (await page.locator('.hneed').first().innerText()).includes('Which bank do we use?'))
  for (const [w, h] of [[1080, 760], [1281, 882], [1720, 1000]]) {
    await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s), [w, h])
    await page.waitForFunction((n) => innerWidth === n, w)
    await page.waitForTimeout(200)
    const m = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect()
      return {
        beside: box('.hneeds').right <= box('.hprojects').left,
        cut: [...document.querySelectorAll('.lane-head,.hneed')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
      }
    })
    check(`${w} px: Needs you is beside the projects, and nothing is cut`, m.beside && !m.cut)
  }

  // ── the menu of a project ──
  const menu = page.locator('.pmenu')
  const item = (label) => menu.getByRole('menuitem', { name: label })
  const head = (name) => lane(name).locator('.lane-head')
  await head('beta').click({ button: 'right' })
  check('a right-click opens the menu of the project, and no other menu', (await texts('.pmenu button')).join() === 'Open,Show in Finder,Move up,Move down,Remove from the list,Delete project...' && (await app.evaluate(() => globalThis.popups)) === 0)
  const before = JSON.parse(await fs.readFile(path.join(ud, 'projects.json'), 'utf8')).map((p) => p.name).join()
  await item('Remove from the list').click()
  await gone(lane('beta'))
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click()
  await lane('beta').waitFor()
  check('Undo puts a removed project back at its place', JSON.parse(await fs.readFile(path.join(ud, 'projects.json'), 'utf8')).map((p) => p.name).join() === before, before)

  // A folder that holds another project of the list must not go.
  const list = JSON.parse(await fs.readFile(path.join(ud, 'projects.json'), 'utf8'))
  await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([...list, { id: inner.id, name: inner.name, path: inner.dir, addedAt: 2 }]))
  await page.reload()
  await lane('inner').waitFor()
  const doom = page.getByRole('alertdialog')
  await head('alpha').click({ button: 'right' })
  await item('Delete project...').click()
  await doom.locator('.pdel-error').waitFor()
  check('a folder that holds another project is refused', (await doom.innerText()).includes('inner is inside this folder') && (await doom.getByRole('button', { name: 'Move to Trash' }).isDisabled()))
  const forced = await page.evaluate((id) => window.harness.projects.delete(id), list.find((p) => p.name === 'alpha').id)
  check('the app refuses it also with no dialog', !forced.ok && existsSync(alpha.dir))
  await page.keyboard.press('Escape')
  await gone(doom)

  // ── delete ──
  await head('beta').click({ button: 'right' })
  await item('Delete project...').click()
  await doom.locator('.pdel-facts').waitFor()
  const facts = await texts('.pdel-facts li')
  check('the dialog says what is only here', facts.includes('This project has no copy online.') && facts.includes('1 changed file is not committed.'), facts.join(' '))
  check('the safe button has the focus', (await page.evaluate(() => document.activeElement?.textContent)) === 'Keep it')
  await page.keyboard.press('Enter')
  await gone(doom)
  check('Keep it changes nothing', existsSync(beta.dir))
  await head('beta').click({ button: 'right' })
  await item('Delete project...').click()
  await doom.getByRole('button', { name: 'Move to Trash' }).click()
  await gone(lane('beta'))
  check('Move to Trash moves the folder', !existsSync(beta.dir) && existsSync(path.join(trash, 'beta/new.txt')))

  // ── take the harness out ──
  await lane('old-shop').locator('.lane-more').click()
  await page.getByRole('button', { name: 'Remove the harness' }).click()
  await doom.locator('.pdel-files li').first().waitFor()
  await doom.getByRole('button', { name: 'Move to Trash' }).click()
  await gone(lane('old-shop'))
  check('Remove the harness leaves the code', !existsSync(at('old-shop/.harness')) && existsSync(at('old-shop/src/refund.js')), (await fs.readdir(at('old-shop'))).join(', '))

  // ── settings and the board of all projects ──
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  check('the settings show three choices', (await settings.locator('select').count()) >= 3, `${await settings.locator('select').count()}`)
  await settings.locator('label', { hasText: 'Web pages open in' }).locator('select').selectOption('outside')
  await page.waitForTimeout(200)
  await page.keyboard.press('Escape')
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  check('a choice stays after a restart of the page', (await settings.locator('label', { hasText: 'Web pages open in' }).locator('select').inputValue()) === 'outside')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'One board' }).click()
  await page.locator('.hcard', { hasText: 'A buyer gets a receipt' }).click()
  await page.waitForSelector('.mw')
  check('a card of the board opens its project', (await page.locator('.mw-project[aria-current="true"]').innerText()).includes('new-shop'))
  check('no error in the window', !errors.length, errors.join(' | ').slice(0, 300))
} catch (error) {
  check('the tour ran to its end', false, String(error.message).split('\n').slice(0, 3).join(' '))
  await app?.windows()[0]?.screenshot({ path: path.join(os.tmpdir(), 'tour-stop.png') }).catch(() => {})
  console.log(`Picture of the stop: ${path.join(os.tmpdir(), 'tour-stop.png')}`)
} finally {
  await app?.close().catch(() => {})
  for (const name of ['new-shop', 'alpha', 'beta', 'old-shop', 'alpha/inner']) { await stopSession(at(name)); await endPages(at(name)) }
  await fs.rm(parent, { recursive: true, force: true })
  await fs.rm(ud, { recursive: true, force: true })
}
end()
