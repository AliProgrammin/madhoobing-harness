// The first hour of a person who knows VS Code, in the built app: open a file, search, change a line,
// look at the change, commit one of two files. Then the parts that broke before: a long line, a long
// list, the ways to group the changes, the history, and the viewers. The agent that writes the line of a
// commit is a small program of this check, so no run uses the plan of the user.
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { utils, write } from 'xlsx'
import { dataFolder, git, makeFixture, openApp, removeFixture, results, slice } from './_fixture.mjs'

const { check, end } = results()
const fx = await makeFixture({ name: 'pen-shop' })
const tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'changes-')))
const long = `export const note = "${'0123456789'.repeat(40)}THE END"`
const cart = (price, last) => `${Array.from({ length: 80 }, (_, i) => (i === 5 ? `export const price5 = ${price}` : i === 70 ? last : `export const price${i} = ${i}`)).join('\n')}\n`
await fx.put('src/cart.ts', cart(5, 'export const note = "short"'))
await fx.put('src/old.ts', 'export const old = 1\n')
await fx.put('src/mail.ts', 'export const mail = 1\n')

// The three kinds of document that the Files tab shows itself.
await fx.put('docs/paper.pdf', `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`)
const word = path.join(tmp, 'letter.txt')
await fs.writeFile(word, 'A letter to the buyer\n')
if (process.platform === 'darwin') execFileSync('textutil', ['-convert', 'docx', word, '-output', path.join(fx.dir, 'docs/letter.docx')])
await fs.writeFile(path.join(fx.dir, 'docs/prices.xlsx'), write({ SheetNames: ['Pens'], Sheets: { Pens: utils.aoa_to_sheet([['Pen', 'Price'], ['Blue pen', 3]]) } }, { type: 'buffer', bookType: 'xlsx' }))
await fx.put('page.html', '<h1>A page of the shop</h1>\n')
git(fx.dir, 'add', '-A')
git(fx.dir, 'commit', '-qm', 'Add the cart')

// An agent works on a slice and writes one file. Its log is where the app finds it.
await fx.put('.harness/slices/pay-by-card.md', slice('A buyer pays by card', 'working'))
await fx.put('src/mail.ts', 'export const mail = 2\n')
const session = '11111111-2222-3333-4444-555555555555'
const log = path.join(tmp, 'claude', fx.dir.replace(/[^a-zA-Z0-9]/g, '-'))
await fs.mkdir(log, { recursive: true })
const line = (type, content) => JSON.stringify({ type, sessionId: session, slug: 'brave-quiet-otter', timestamp: new Date().toISOString(), message: { content: [content] } })
const wrote = (id, file) => [
  line('assistant', { type: 'tool_use', id, name: 'Edit', input: { file_path: path.join(fx.dir, file), old_string: 'a', new_string: 'b' } }),
  line('user', { type: 'tool_result', tool_use_id: id, is_error: false, content: 'ok' }),
]
await fs.writeFile(path.join(log, `${session}.jsonl`), [...wrote('a', '.harness/slices/pay-by-card.md'), ...wrote('b', 'src/mail.ts'), ''].join('\n'))
const writer = path.join(tmp, 'claude-bin')
await fs.writeFile(writer, '#!/bin/sh\ncat > /dev/null\nsleep 1\necho "The mail has a new number"\n', { mode: 0o755 })

let app
const ud = await dataFolder(fx)
try {
  let page, errors
  ;({ app, page, errors } = await openApp(ud, {
    HARNESS_CLAUDE_PROJECTS: path.join(tmp, 'claude'),
    HARNESS_CODEX_SESSIONS: path.join(tmp, 'codex'),
    HARNESS_OPENCODE_DB: path.join(tmp, 'opencode.db'),
    HARNESS_CLAUDE_BIN: writer,
  }))
  const size = (w, h) => app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s), [w, h])
  await size(1700, 1000)
  const tab = (name) => page.locator('.mw-stage-tab', { hasText: name })
  const node = (p) => page.locator(`.fx .tnode[title="${p}"]`)
  const file = (name) => page.locator('.cg-f', { has: page.locator('.n', { hasText: new RegExp(`^${name.replace('.', '\\.')}$`) }) })
  const names = () => page.locator('.cg-f:not(.old) .n').allInnerTexts()
  const has = (loc) => loc.first().waitFor().then(() => true, () => false)
  await page.locator('.lane-name').click()
  await page.waitForSelector('.mw')

  // ── open, search, change a line ──
  await tab('Files').click()
  await node('src').click()
  await node('src/cart.ts').click()
  await page.locator('.cm-content', { hasText: 'price5' }).waitFor()
  check('a click opens a file with its text', true)
  await page.keyboard.press('Meta+Shift+f')
  await page.keyboard.type('price5 =')
  await page.locator('.s-hit').first().click()
  await page.locator('.cm-activeLine', { hasText: 'price5' }).waitFor()
  check('Cmd+Shift+F finds a text and opens its line', true)
  await page.keyboard.press('End')
  await page.keyboard.type('5')
  await page.keyboard.press('Meta+s')
  await page.waitForFunction(() => !document.querySelector('.etab.dirty'))
  check('Cmd+S saves the line on the disk', (await fs.readFile(path.join(fx.dir, 'src/cart.ts'), 'utf8')).includes('price5 = 55\n'))
  await page.keyboard.press('Meta+p')
  check('Cmd+P opens the search', await has(page.locator('.mw-search input')))
  await page.keyboard.press('Escape')
  await page.keyboard.press('Meta+b')
  await page.waitForTimeout(100)
  const hidden = !(await page.locator('.fx .tnode').count())
  await page.keyboard.press('Meta+b')
  check('Cmd+B hides and shows the list of files', hidden && (await has(page.locator('.fx .tnode'))))

  // ── look at the change ──
  await page.keyboard.press('Control+Shift+g')
  await page.locator('.cg-msg').waitFor()
  check('Ctrl+Shift+G opens Changes with the cursor in the line of the commit', await page.waitForFunction(() => document.activeElement?.classList.contains('cg-msg')).then(() => true, () => false))
  await file('cart.ts').locator('.cg-open').click()
  await page.locator('.g-main .dl.add', { hasText: 'price5 = 55' }).or(page.locator('.g-main .half.add', { hasText: 'price5 = 55' })).waitFor()
  check('a click on a file shows what changed in it', true)
  check('the tab says how many files changed', (await page.locator('.mw-tab-count').innerText()) === '3', await page.locator('.mw-tab-count').innerText())

  // ── commit one of the files ──
  for (const other of ['mail.ts', 'pay-by-card.md']) await file(other).locator('input').click()
  await page.locator('.cg-msg').fill('The fifth pen costs more')
  await page.getByRole('button', { name: 'Commit 1 file' }).click()
  await page.locator('.toast', { hasText: '1 file committed' }).waitFor()
  check('the commit holds only the checked file', git(fx.dir, 'show', '--name-only', '--format=', 'HEAD') === 'src/cart.ts', git(fx.dir, 'show', '--name-only', '--format=', 'HEAD'))
  check('it has the name of the user, the line, and nothing else', git(fx.dir, 'log', '-1', '--format=%an|%cn|%B') === 'Sam|Sam|The fifth pen costs more', git(fx.dir, 'log', '-1', '--format=%an|%cn|%B'))
  check('the other files are as they were', git(fx.dir, 'status', '--porcelain').split('\n').length === 2)

  // ── each way to group the changes ──
  const by = (word) => page.locator('.cg-views button', { hasText: word }).click()
  const groups = () => page.locator('.cg-g .n').allInnerTexts()
  await by('Folder')
  check('by folder', (await groups()).join() === '.harness/slices,src', (await groups()).join())
  await by('Task')
  await page.locator('.cg-g', { hasText: 'A buyer pays by card' }).waitFor()
  check('by task: the files of the agent are under the title of its slice', (await names()).sort().join() === 'mail.ts,pay-by-card.md' && (await page.locator('.cg-title', { hasText: 'Commits of the last 30 days' }).count()) === 1, (await groups()).join())
  await by('Agent')
  check('by agent', (await page.locator('.cg-g').first().innerText()).includes('brave-quiet-otter'), (await page.locator('.cg-g').allInnerTexts()).join(' / ').replace(/\n/g, ' '))
  await by('Person')
  check('by person', (await groups()).join() === 'Claude, for you', (await groups()).join())
  await page.locator('.cg-card').first().click()
  await page.locator('.cg-f.old .cg-open').first().click()
  check('a commit of the last days opens in the same place', await has(page.locator('.cg-of')))
  await page.getByRole('button', { name: 'Back to your changes' }).click()
  await by('List')

  // ── the agent writes the line ──
  await file('mail.ts').locator('input').click()
  await page.getByRole('button', { name: 'Write it' }).click()
  await page.locator('.cg-msg').fill('My own line')
  await page.getByRole('button', { name: 'Commit 1 file' }).waitFor()
  await page.waitForTimeout(300)
  check('a line that the user types stays, also when the agent writes one', (await page.locator('.cg-msg').inputValue()) === 'My own line')
  await page.locator('.cg-msg').fill('')
  await page.getByRole('button', { name: 'Commit 1 file' }).click()
  await page.locator('.toast', { hasText: 'The mail has a new number' }).waitFor()
  check('with an empty line, the agent writes it and the file is committed', git(fx.dir, 'log', '-1', '--format=%an|%B') === 'Sam|The mail has a new number')

  await page.getByRole('button', { name: 'More ways to commit' }).click()
  await page.getByRole('menuitem', { name: 'Show commits that are not pushed' }).click()
  check('a project with no server lists its commits, with no Push button', (await has(page.locator('.cg-commit', { hasText: 'The mail has a new number' }))) && !(await page.locator('.cg-push').count()))
  await page.locator('.cg-back button').click()

  // ── history ──
  await tab('Files').click()
  await fx.put('src/cart.ts', cart(56, long))
  await tab('Changes').click()
  await file('cart.ts').waitFor()
  await file('cart.ts').locator('.cg-open').click()
  await page.getByRole('button', { name: 'More for this file' }).click()
  await page.getByRole('menuitem', { name: 'History of this file' }).click()
  await page.locator('.cg-commit', { hasText: 'Add the cart' }).waitFor()
  check('the history of a file lists its commits', (await page.locator('.cg-commit').allInnerTexts()).length === 3, (await page.locator('.cg-commit b').allInnerTexts()).join(' / '))
  await page.locator('.cg-back button').click()

  // ── a line of 400 letters ──
  await file('cart.ts').locator('.cg-open').click()
  for (const [name, columns] of [['One column', 1], ['Two columns', 2]]) {
    await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('button', { name: 'Next change' }).click()
    await page.locator('.g-main .dx', { hasText: 'THE END' }).waitFor()
    const seen = async () =>
      page.evaluate(() => {
        const cell = [...document.querySelectorAll('.g-main .dx')].find((e) => e.textContent.includes('THE END'))
        const box = cell.parentElement.getBoundingClientRect()
        const r = document.createRange()
        r.selectNodeContents(cell)
        const text = [...r.getClientRects()].reduce((x, b) => Math.max(x, b.right), 0)
        return text <= box.right + 1
      })
    const start = await seen()
    const rv = await page.locator('.rv').boundingBox()
    await page.mouse.move(rv.x + rv.width * 0.75, rv.y + 200)
    for (let i = 0; i < 12; i++) await page.mouse.wheel(600, 0)
    await page.waitForTimeout(150)
    check(`a line of 400 letters scrolls to its end, with ${columns} ${columns === 1 ? 'column' : 'columns'}`, !start && (await seen()))
    await page.getByRole('button', { name: 'Previous change' }).click()
  }

  // ── undo one change, and only that one ──
  await page.getByRole('button', { name: 'One column', exact: true }).click()
  await page.locator('.dh', { hasText: 'Line 6' }).getByRole('button', { name: /Undo/ }).click()
  await page.waitForFunction(() => document.querySelectorAll('.dh').length === 1)
  const now = await fs.readFile(path.join(fx.dir, 'src/cart.ts'), 'utf8')
  check('Undo puts back the lines of one change only', now.includes('price5 = 55\n') && now.includes('THE END'))

  // ── 258 changed files ──
  await tab('Work').click()
  await fs.mkdir(path.join(fx.dir, 'many'))
  await Promise.all(Array.from({ length: 256 }, (_, i) => fs.writeFile(path.join(fx.dir, 'many', `file-${i}.txt`), `File ${i}\n`)))
  await page.waitForTimeout(3000)
  const t0 = Date.now()
  await tab('Changes').click()
  await page.locator('.cg-sum', { hasText: '258 changed' }).waitFor()
  await page.locator('.g-main .rv, .rv-none').first().waitFor()
  const ms = Date.now() - t0
  check('a list of 258 files opens in under one second', ms < 1000, `${ms} ms`)
  check('only the rows in view are drawn', (await page.locator('.cg-f').count()) < 100, `${await page.locator('.cg-f').count()} rows`)

  // ── the viewers, in Files ──
  await tab('Files').click()
  await page.locator('.act[title="Files"], .act').first().click()
  if (!(await page.locator('.fx .tnode').count())) await page.locator('.act').first().click()
  await node('docs').click()
  const zoomed = async () => {
    await page.getByRole('button', { name: 'Zoom in' }).click()
    return (await page.locator('.br-zoom-pct').innerText()) !== '100%'
  }
  await node('docs/pictures').click()
  await node('docs/pictures/red.png').click()
  check('a picture shows, with zoom', (await has(page.locator('.viewer img'))) && (await zoomed()))
  await node('docs/letter.docx').click()
  check('a Word file shows, with zoom', (await has(page.locator('.viewer .doc', { hasText: 'A letter to the buyer' }))) && (await zoomed()))
  await node('docs/prices.xlsx').click()
  check('an Excel file shows, with zoom', (await has(page.locator('.viewer .sheet', { hasText: 'Blue pen' }))) && (await zoomed()))
  await node('docs/paper.pdf').click()
  check('a PDF shows', await has(page.locator('.viewer iframe, .viewer webview, .viewer embed, .viewer canvas')))
  await node('page.html').click()
  check('an HTML file opens as text', await has(page.locator('.cm-content', { hasText: 'A page of the shop' })))
  await page.getByRole('button', { name: 'Show it as a page' }).first().click()
  check('and as a page with one click', await has(page.locator('.viewer .frame, .viewer iframe')))
  check('no error in the window', !errors.length, errors.join(' | ').slice(0, 300))
} catch (error) {
  check('the check ran to its end', false, String(error.message).split('\n').slice(0, 3).join(' '))
  await app?.windows()[0]?.screenshot({ path: path.join(os.tmpdir(), 'changes-stop.png') }).catch(() => {})
  console.log(`Picture of the stop: ${path.join(os.tmpdir(), 'changes-stop.png')}`)
} finally {
  await app?.close().catch(() => {})
  await removeFixture(fx)
  await fs.rm(ud, { recursive: true, force: true })
  await fs.rm(tmp, { recursive: true, force: true })
}
end()
