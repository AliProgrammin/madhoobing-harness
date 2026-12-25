// The editor of the Files tab, where it can hurt the work of a person: text that is not saved, a file that
// changes or goes away on the disk, a save that fails, an undo that comes too late. And the parts that
// must match git: the marks beside the lines, the commit of a line. With the built copy of the Office editor,
// also a sheet, a document and a deck in it. changes-check.mjs has the first hour
// of a new user and the Changes tab.
import { execFileSync } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { utils, read as readBook, write } from 'xlsx'
import { OFFICE, ROOT, dataFolder, git, makeFixture, openApp, removeFixture, results } from './_fixture.mjs'

const { check, end } = results()
const fx = await makeFixture({ name: 'pen-shop' })
const tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'editor-')))
const at = (p) => path.join(fx.dir, p)
const read = (p) => fs.readFile(at(p), 'utf8')
const gate = (rate, retries, more = '') => `${Array.from({ length: 40 }, (_, i) => (i === 2 ? `RATE = ${rate}` : i === 9 ? `RETRIES = ${retries}` : `# line ${i + 1}`)).join('\n')}\n${more}`
await fx.put('src/gate.py', gate(1, 1))
await fx.put('src/big.ts', Array.from({ length: 20000 }, (_, i) => `export const value${i} = ${i}`).join('\n') + '\n')
await fx.put('Dockerfile', 'FROM node:22\nRUN npm ci\n')
await fx.put('src/live.py', 'live = 1\n')
for (let i = 0; i < 14; i++) await fx.put(`src/file_${i}.txt`, `file ${i}\n`)
await fx.put('src/bad.ts', "export const count: number = 1\nexport const label: number = 'gate'\n")
await fx.put('tsconfig.json', JSON.stringify({ compilerOptions: { strict: true, noEmit: true }, files: ['src/bad.ts'] }))
await fx.put('README.md', `# Pen shop\n\n## Commands\n\n- Type check: \`${path.join(ROOT, 'node_modules/.bin/tsc')} --pretty false -p tsconfig.json\`\n`)
await fs.appendFile(at('.gitignore'), 'scratch.txt\n')
git(fx.dir, 'add', '-A')
git(fx.dir, 'commit', '-qm', 'Add the gate')
await fx.put('src/gate.py', gate(1, 2))
git(fx.dir, 'commit', '-qam', 'Try each gate two times')
await fx.put('src/gate.py', gate(5, 2, 'one = 1\ntwo = 2\n'))
await fx.put('scratch.txt', 'one\ntwo\n')
const office = existsSync(path.join(OFFICE, 'server.mjs'))
await fx.put('office/prices.xlsx', write({ SheetNames: ['Pens'], Sheets: { Pens: utils.aoa_to_sheet([['Pen', 'Price'], ['Blue pen', 3], ['Red pen', 4]]) } }, { type: 'buffer', bookType: 'xlsx' }))
await fs.copyFile(path.join(ROOT, 'test/fixtures/note.docx'), at('office/note.docx'))
if (office) await fs.copyFile(path.join(OFFICE, 'Blank.pptx'), at('office/deck.pptx'))
await fx.put('docs/look.md', '# Look\n\n![The red pen](pictures/red.png)\n\nRead the [first note](first-note.md).\n')
await fx.put('blob.bin', Buffer.from([0x89, 0, 1, 2, 3, 0, 255]))

const log = path.join(tmp, 'claude', fx.dir.replace(/[^a-zA-Z0-9]/g, '-'))
await fs.mkdir(log, { recursive: true })
const session = '11111111-2222-3333-4444-555555555555'
const line = (type, content) => JSON.stringify({ type, sessionId: session, slug: 'brave-quiet-otter', timestamp: new Date().toISOString(), message: { content: [content] } })
const agentWrites = async (file, text) => {
  await fx.put(file, text)
  await fs.appendFile(path.join(log, `${session}.jsonl`), [
    line('assistant', { type: 'tool_use', id: 'e1', name: 'Write', input: { file_path: at(file) } }),
    line('user', { type: 'tool_result', tool_use_id: 'e1', content: 'ok' }), '',
  ].join('\n'))
}

let app
const ud = await dataFolder(fx)
try {
  let page, errors
  ;({ app, page, errors } = await openApp(ud, { HARNESS_CLAUDE_PROJECTS: path.join(tmp, 'claude'), HARNESS_CODEX_SESSIONS: path.join(tmp, 'codex'), HARNESS_OPENCODE_DB: path.join(tmp, 'opencode.db'), HARNESS_OFFICE: OFFICE }))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1700, 1000))
  const tab = (p) => page.locator(`.fx .etab[data-path="${p}"]`)
  const node = (p) => page.locator(`.fx .tnode[title="${p}"]`)
  const has = (loc, timeout = 10_000) => loc.first().waitFor({ timeout }).then(() => true, () => false)
  const until = async (fn) => {
    for (let i = 0; i < 100; i++) {
      if (await fn()) return true
      await page.waitForTimeout(100)
    }
    return false
  }
  const open = async (p) => {
    await node(p).click()
    await page.locator(`.fx .etab[data-path="${p}"][aria-selected="true"]`).waitFor()
  }
  const text = () => page.locator('.fx .cm-content').innerText()
  const dirty = async (p) => ((await tab(p).getAttribute('class')) ?? '').includes('dirty')
  const type = async (t) => {
    await page.locator('.fx .cm-line').first().click()
    await page.keyboard.press('Meta+ArrowUp')
    await page.keyboard.type(t)
  }
  const bar = page.locator('.fx .g-notice')
  const act = (name) => bar.getByRole('button', { name }).click()
  const marks = (k) => page.locator(`.fx .cm-gutterElement.m-${k}`).count()

  await page.locator('.lane-name').click()
  await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()

  // ── what opens as text ──
  await open('Dockerfile')
  check('a file with no known ending opens as text', await has(page.locator('.cm-content', { hasText: 'FROM node:22' })))
  await open('blob.bin')
  check('a file that is not text says so, and offers its own app', await has(page.locator('.g-state', { hasText: 'blob.bin is not text' })))
  await page.getByRole('button', { name: 'Open as text anyway' }).click()
  check('it can open as text, to read only', await has(page.locator('.g-crumbs', { hasText: 'Read only' })))
  await open('scratch.txt')
  await page.waitForTimeout(800)
  check('a file that Git ignores has no marks', !(await marks('add')) && !(await marks('mod')))
  await node('src').click()
  await open('src/big.ts')
  await has(page.locator('.cm-line', { hasText: 'value0' }))
  check('a file of 20,000 lines draws only the lines in view', (await page.locator('.cm-line').count()) < 200, `${await page.locator('.cm-line').count()} lines`)

  // ── the marks beside the lines, and the commit of a line ──
  await open('src/gate.py')
  await has(page.locator('.cm-gutterElement.m-mod'))
  await page.locator('.fx .cm-scroller').evaluate((e) => { e.scrollTop = e.scrollHeight })
  await has(page.locator('.cm-gutterElement.m-add'))
  check('two new lines have the mark of a new line', (await marks('add')) === 2)
  await page.locator('.fx .cm-gutterElement.m-add').first().click()
  await has(page.locator('.fx .pk'))
  check('a click on a mark shows the change under its lines', (await page.locator('.fx .pk .dl.add').count()) === 2)
  await page.keyboard.press('Escape')
  await page.locator('.fx .cm-scroller').evaluate((e) => { e.scrollTop = 0 })
  await page.locator('.cm-line', { hasText: 'RETRIES = 2' }).click()
  check('the line names its last commit', await has(page.locator('.fx .bl', { hasText: 'Try each gate two times' })), await page.locator('.fx .bl').innerText().catch(() => ''))
  await page.locator('.fx .bl').click()
  check('a click on it shows the commits of the line, in Changes', (await has(page.locator('.cg-title', { hasText: 'Line 10' }))) && (await until(async () => (await page.locator('.cg section .cg-commit').count()) === 2)), (await page.locator('.cg section .cg-commit b').allInnerTexts()).join(' / '))
  await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()

  // ── text that is not saved ──
  await type('# mine\n')
  await until(() => dirty('src/gate.py'))
  await tab('src/gate.py').locator('.etab-x').click()
  check('a close asks first, when the text is not saved', await has(page.locator('.g-notice', { hasText: 'gate.py has unsaved changes' })))
  await page.keyboard.press('Escape')
  await bar.waitFor({ state: 'detached' })
  check('Escape keeps the tab and its text', (await dirty('src/gate.py')) && (await text()).includes('# mine') && (await page.locator('.mw').count()) === 1)
  await page.locator('.mw-stage-tab', { hasText: 'Changes' }).click()
  await page.locator('.cg-back button').click()
  const row = page.locator('.cg-f', { hasText: 'gate.py' })
  check('Changes lists the file as not saved yet', await has(page.locator('.cg-title', { hasText: 'Not saved yet' })))
  await row.last().locator('.cg-open').click()
  await page.locator('.dh').first().getByRole('button', { name: /Undo/ }).click()
  check('an undo of a change is refused while the text is not saved', await has(page.locator('.toast', { hasText: 'Save or undo your edits in gate.py first.' })))
  await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()

  // ── the disk changes under the text ──
  await fx.put('src/gate.py', gate(7, 2, 'one = 1\ntwo = 2\n'))
  check('a file that changed on the disk asks which text stays', await has(page.locator('.g-notice', { hasText: 'gate.py changed on disk while you edited' })))
  check('and the disk keeps its text until the answer', (await read('src/gate.py')).includes('RATE = 7'))
  await act('Take the version on disk')
  check('"Take the version on disk" shows it', await until(async () => (await text()).includes('RATE = 7') && !(await dirty('src/gate.py'))))
  await open('Dockerfile')
  await type('# mine\n')
  await fs.rm(at('Dockerfile'))
  check('a deleted file keeps the text that was not saved', (await has(page.locator('.g-notice', { hasText: 'Dockerfile was deleted on disk' }))) && (await text()).includes('# mine'))
  await act('Save')
  check('Save writes the file again', await until(async () => (await read('Dockerfile').catch(() => '')) === '# mine\nFROM node:22\nRUN npm ci\n'))

  // ── a save that fails ──
  const failed = async (t) => {
    await open('src/file_0.txt')
    await type(t)
    await fs.chmod(at('src/file_0.txt'), 0o444)
    await page.keyboard.press('Meta+s')
    return has(page.locator('.g-notice.err', { hasText: "Couldn't save file_0.txt" }))
  }
  const said = (await failed('A ')) && (await bar.innerText())
  check('a save that fails says why, in plain words', /read-only/.test(said) && !/EACCES|EPERM/.test(said), String(said).split('\n')[1])
  await act('Make writable and save')
  check('"Make writable and save" writes it', await until(async () => (await read('src/file_0.txt')) === 'A file 0\n'))
  await failed('B ')
  await act('Save a copy')
  check('"Save a copy" writes the text beside the file', await until(async () => (await read('src/file_0.copy.txt').catch(() => '')) === 'B A file 0\n' && (await read('src/file_0.txt')) === 'A file 0\n'))
  await page.locator('.fx .etab[data-path="src/file_0.copy.txt"][aria-selected="true"]').waitFor()
  await failed('C ')
  await act('Discard changes')
  check('"Discard changes" shows the text of the disk', await until(async () => !(await dirty('src/file_0.txt')) && !(await text()).includes('C A')))
  await fs.chmod(at('src/file_0.txt'), 0o644)

  // ── an undo, and the way back ──
  await page.locator('.mw-stage-tab', { hasText: 'Changes' }).click()
  await row.last().locator('.cg-open').click()
  await page.locator('.dh').first().waitFor()
  const before = await read('src/gate.py')
  await page.locator('.dh').first().getByRole('button', { name: /Undo/ }).click()
  await until(async () => (await read('src/gate.py')).includes('RATE = 1'))
  await page.locator('.toast').getByRole('button', { name: 'Take it back' }).click()
  check('"Take it back" puts a change back after its undo', await until(async () => (await read('src/gate.py')) === before))
  await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()

  // ── an agent writes the open file ──
  await open('src/live.py')
  await agentWrites('src/live.py', 'live = 2\n')
  check('the editor says that an agent writes this file now', await has(page.locator('.cbar.writing', { hasText: 'writes this file now' }), 15_000))
  check('the new text shows with no click', await until(async () => (await text()).includes('live = 2')))

  // ── many tabs, two sides, the tree ──
  for (let i = 1; i < 14; i++) await open(`src/file_${i}.txt`)
  const inView = await page.evaluate(() => {
    const strip = document.querySelector('.fx .g-tabs').getBoundingClientRect()
    const t = document.querySelector('.fx .etab[aria-selected="true"]').getBoundingClientRect()
    return t.left >= strip.left - 1 && t.right <= strip.right + 1
  })
  check('with many tabs, the open one is in view', inView)
  await page.locator('.fx .g-more').click()
  check('the list of the tabs has them all', (await page.locator('.menu .menu-item').count()) === (await page.locator('.fx .etab').count()), `${await page.locator('.menu .menu-item').count()}`)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Split editor' }).click()
  check('the editor splits in two', (await page.locator('.fx .grp').count()) === 2)
  await page.getByRole('button', { name: 'Close this side' }).first().click()
  check('and one side closes', await until(async () => (await page.locator('.fx .grp').count()) === 1))
  await tab('src/file_13.txt').click({ button: 'right' })
  await page.locator('.menu .menu-item', { hasText: 'Close the other tabs' }).click()
  check('"Close the other tabs" leaves one', await until(async () => (await page.locator('.fx .etab').count()) === 1))
  const live = async (what, run, p, there) => {
    const t0 = Date.now()
    await run()
    const ok = await node(p).waitFor({ state: there ? 'visible' : 'detached', timeout: 3000 }).then(() => true, () => false)
    check(`${what} shows in the tree at once`, ok, `${Date.now() - t0} ms`)
  }
  await live('a new file', () => fx.put('src/made.txt', 'x\n'), 'src/made.txt', true)
  await live('a deleted file', () => fs.rm(at('src/made.txt')), 'src/made.txt', false)

  // ── new files, other names, the Trash. The Trash is a folder of this check ──
  await fs.mkdir(path.join(tmp, 'trash'))
  await app.evaluate(({ shell }, bin) => {
    shell.trashItem = async (p) => process.getBuiltinModule('node:fs').renameSync(p, `${bin}/${p.split('/').pop()}`)
  }, path.join(tmp, 'trash'))
  const field = page.locator('.fx .tree-name input')
  const item = (name) => page.locator('.menu .menu-item', { hasText: name }).click()
  const exists = (p) => fs.access(at(p)).then(() => true, () => false)
  await node('src').click({ button: 'right' })
  await item('New file')
  await field.fill('gate.py')
  await field.press('Enter')
  check('a name that exists is refused, and the field stays', (await has(page.locator('.toast', { hasText: 'gate.py exists already.' }))) && (await field.count()) === 1)
  await field.fill('new/idea.md')
  await field.press('Enter')
  await tab('src/new/idea.md').waitFor()
  await page.keyboard.type('# Idea')
  await page.keyboard.press('Meta+s')
  check('a new file opens, and typing goes in it', await until(async () => (await read('src/new/idea.md')).startsWith('# Idea')))
  await node('src/new/idea.md').focus()
  await page.keyboard.press('F2')
  await field.fill('plan.md')
  await field.press('Enter')
  check('F2 gives another name, and the tab follows', (await has(tab('src/new/plan.md'))) && (await exists('src/new/plan.md')) && !(await exists('src/new/idea.md')) && (await tab('src/new/idea.md').count()) === 0)
  await node('src/new').click({ button: 'right' })
  await item('Move to Trash')
  check('Move to Trash takes the folder and its tab', (await until(async () => (await tab('src/new/plan.md').count()) === 0)) && !(await exists('src/new')) && (await fs.readdir(path.join(tmp, 'trash'))).join() === 'new')

  // ── a Markdown page with its picture and its link ──
  await node('docs').click()
  await open('docs/look.md')
  const seen = () => page.evaluate(() => document.querySelector('.md-page img')?.naturalWidth > 0)
  check('a Markdown file opens as a page, with its picture', await until(seen))
  await page.locator('.md-page a', { hasText: 'first note' }).click()
  check('a link of the page opens its file', await has(page.locator('.fx .etab[data-path="docs/first-note.md"][aria-selected="true"]')))

  // ── go to a line, and a narrow window ──
  await open('src/gate.py')
  await page.locator('.fx .cm-line').first().click()
  await page.keyboard.press('Control+g')
  await page.locator('.fx .cm-dialog input').fill('30')
  await page.keyboard.press('Enter')
  check('Ctrl+G goes to a line', await has(page.locator('.cm-activeLine', { hasText: /^# line 30$/ })))
  const wide = (w) => app.evaluate(({ BrowserWindow }, n) => BrowserWindow.getAllWindows()[0].setContentSize(n, 1000), w)
  await wide(1080)
  check('in a small window the text has all of the width', await until(async () => (await page.locator('.fx[data-narrow]').count()) === 1 && (await page.locator('.fx .side').count()) === 0))
  await page.locator('.fx .act').first().click()
  await node('src/live.py').click()
  check('the list comes with one click, and goes after a file opens', (await has(page.locator('.fx .etab[data-path="src/live.py"][aria-selected="true"]'))) && (await until(async () => (await page.locator('.fx .side').count()) === 0)))
  await wide(1700)
  check('in a big window the list is back', await until(async () => (await page.locator('.fx .side').count()) === 1))

  // ── a sheet, a document and a deck in the Office editor ──
  if (office) {
    await node('office').click()
    await open('office/prices.xlsx')
    const sheet = page.locator('.fx .office iframe').contentFrame()
    const cell = (ref) => sheet.locator(`[data-ref="${ref}"]`)
    const book = async (ref) => readBook(await fs.readFile(at('office/prices.xlsx'))).Sheets.Pens[ref]
    check('a sheet opens in the editor', await has(cell('A2').filter({ hasText: 'Blue pen' }), 20_000))
    await cell('B2').click()
    await page.keyboard.type('5')
    await page.keyboard.press('Enter')
    check('a typed cell is in the file, with no Save', await until(async () => (await book('B2'))?.v === 5))
    // An agent writes with the tool of the app while the person is in the middle of a cell.
    const { tool } = await page.evaluate((id) => window.harness.files.edit(id, 'office/prices.xlsx').then((r) => r.data), fx.id)
    await fs.writeFile(path.join(tmp, 'edits.json'), JSON.stringify([{ sheet: 'Pens', ref: 'A4', input: 'Total' }, { sheet: 'Pens', ref: 'B4', input: '=SUM(B2:B3)' }]))
    await cell('C2').click()
    await page.keyboard.type('half')
    execFileSync('/bin/sh', ['-c', `${tool} edit "$1" "Added the total" "$2"`, 'sh', at('office/prices.xlsx'), path.join(tmp, 'edits.json')])
    check('the change of an agent shows at once, with its name', (await has(cell('B4').filter({ hasText: '9' }))) && (await has(sheet.locator('.note-bar', { hasText: 'Added the total' }))))
    check('the file has the result too, for a program that does not calculate', (await book('B4'))?.v === 9, JSON.stringify(await book('B4')))
    await cell('B3').click()
    await page.keyboard.type('6')
    await page.keyboard.press('Enter')
    check('a new number changes the total, on the page and in the file', (await has(cell('B4').filter({ hasText: '11' }))) && (await until(async () => (await book('B4'))?.v === 11)))
    await open('office/note.docx')
    const note = page.locator('.fx .office iframe').contentFrame()
    check('a document opens in the editor', await has(note.locator('.de-page', { hasText: 'The build is green.' }), 20_000))
    await tab('office/prices.xlsx').click()
    await page.keyboard.type(' done')
    await cell('C3').click()
    check('a cell that is half typed is still there after a look at another file', await until(async () => String((await book('C2'))?.v).startsWith('half')), String((await book('C2'))?.v))
    await cell('B2').click()
    await sheet.getByRole('button', { name: 'Ask about B2' }).click()
    check('Ask opens a box that names the cell', await has(sheet.locator('.ask-part', { hasText: 'B2' })))
    await page.keyboard.press('Escape')
    await page.keyboard.press('Meta+p')
    check('a key of the app works while the sheet has the keys', await has(page.locator('.fx .ov input, .palette input, [role="dialog"] input')))
    await page.keyboard.press('Escape')
    if (existsSync('/Applications/LibreOffice.app')) {
      await open('office/deck.pptx')
      const deck = page.locator('.fx .office iframe').contentFrame()
      check('a deck shows its slides', await until(() => deck.locator('.slide-img').first().evaluate((i) => i.naturalWidth > 100).catch(() => false)))
    }
  } else console.log('skip the Office editor: this computer has no built copy (npm run office)')

  // ── the checks of the project ──
  await page.keyboard.press('Meta+j')
  check('the panel names the check and runs nothing by itself', await has(page.locator('.bp-none', { hasText: 'No check has run yet' })))
  await page.getByRole('button', { name: 'Run checks' }).click()
  check('a problem shows with its message, its file and its line', await has(page.locator('.pb', { hasText: 'bad.ts:2:14' }), 60_000))
  await page.locator('.pb').first().click()
  check('a click on it opens the line', await has(page.locator('.cm-activeLine', { hasText: 'label' })))
  await page.keyboard.press('Meta+j')
  check('no error in the window', !errors.length, errors.join(' | ').slice(0, 300))
} catch (error) {
  check('the check ran to its end', false, String(error.message).split('\n').slice(0, 3).join(' '))
  await app?.windows()[0]?.screenshot({ path: path.join(os.tmpdir(), 'editor-stop.png') }).catch(() => {})
  console.log(`Picture of the stop: ${path.join(os.tmpdir(), 'editor-stop.png')}`)
} finally {
  await app?.close().catch(() => {})
  await removeFixture(fx)
  await fs.rm(ud, { recursive: true, force: true })
  await fs.rm(tmp, { recursive: true, force: true })
}
end()
