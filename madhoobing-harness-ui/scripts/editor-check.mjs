// The Files editor, end to end: the built app on a temp project with a real git history.
// It opens a file in a tab, edits it and sees the change mark, saves it to disk, finds the
// change in the Changes view, reverts one change in the diff tab, and follows the blame note
// of a line to its real commit in the line history. It runs the desktop app, then the web
// host on the same flow (HARNESS_EDITOR_PORT, 3013 by default). Screenshots of the real app
// go to the repository's .factory/artifacts/editor/.
import { _electron as electron, chromium, expect } from 'playwright/test'
import { promises as fs } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import { makeFixture, removeFixture } from './_fixture.mjs'

const root = process.cwd()
const shots = path.join(root, '..', '.factory', 'artifacts', 'editor')
await fs.mkdir(shots, { recursive: true })
let count = 0
const check = (name, result, detail = '') => {
  assert.ok(result, `${name}${detail ? ` (${detail})` : ''}`)
  count++
  console.log(`PASS ${name}${detail ? ` - ${detail}` : ''}`)
}

const GATE = Array.from({ length: 40 }, (_, i) =>
  i === 0 ? 'from dataclasses import dataclass' :
  i === 2 ? 'MIN_PASS_RATE = 0.92' :
  i === 9 ? 'RETRIES = 1' :
  i === 19 ? 'def evaluate(case_ids):' :
  i === 20 ? '    return [run(c) for c in case_ids]' :
  `# line ${i + 1} of the gate`,
)
const text = (lines) => lines.join('\n') + '\n'
const SESSION = '7f3c2a10-5b4e-4c1d-9a8e-2d6f0b1c3e57'

async function project() {
  const fx = await makeFixture(root)
  const git = (...args) => execFileSync('git', args, { cwd: fx.dir, encoding: 'utf8' }).trim()
  git('init', '-b', 'main')
  git('config', 'user.name', 'Editor Check')
  git('config', 'user.email', 'editor-check@example.test')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'core.hooksPath', '/dev/null')
  await fs.mkdir(path.join(fx.dir, 'src'))
  await fs.writeFile(path.join(fx.dir, 'src', 'gate.py'), text(GATE))
  await fs.writeFile(path.join(fx.dir, 'src', 'big.ts'), Array.from({ length: 20000 }, (_, i) => `export const value${i} = ${i} // needle ${i}`).join('\n') + '\n')
  await fs.writeFile(path.join(fx.dir, 'notes.md'), '# Notes\n\nA page in the editor.\n')
  await fs.writeFile(path.join(fx.dir, 'Dockerfile'), 'FROM node:22\nRUN npm ci\n')
  await fs.writeFile(path.join(fx.dir, 'gone.txt'), 'bye\n')
  // Fourteen small files for a tab strip with more tabs than room.
  for (let i = 0; i < 14; i++) await fs.writeFile(path.join(fx.dir, 'src', `file_${i}.txt`), `file ${i}\n`)
  // The board: the agent session holds F001.
  const tickets = path.join(fx.dir, '.factory', 'tickets', 'todo')
  const f001 = (await fs.readdir(tickets)).find((f) => f.startsWith('F001'))
  const t = await fs.readFile(path.join(tickets, f001), 'utf8')
  await fs.writeFile(path.join(tickets, f001), t.replace(/^---\n/, `---\nsession: ${SESSION}\n`))
  git('add', '-A')
  git('commit', '-m', 'F031 Eval gate: first version')
  const v2 = [...GATE]
  v2[9] = 'RETRIES = 2'
  await fs.writeFile(path.join(fx.dir, 'src', 'gate.py'), text(v2))
  git('commit', '-am', 'F042 Retry gate for flaky evals')
  const f042 = git('rev-parse', '--short', 'HEAD')
  // Work an agent left uncommitted: one changed line and two new lines at the end.
  const work = [...v2]
  work[2] = 'MIN_PASS_RATE = 0.95'
  work.push('def is_flaky(runs):', '    return len(set(runs)) > 1')
  await fs.writeFile(path.join(fx.dir, 'src', 'gate.py'), text(work))
  // Files of the round-1 defects: text with no known extension, a binary file, an ignored file,
  // a new one-line file and a deleted one-line file.
  await fs.appendFile(path.join(fx.dir, '.gitignore'), 'scratch.txt\n')
  await fs.writeFile(path.join(fx.dir, 'scratch.txt'), 'ignored one\nignored two\n')
  await fs.writeFile(path.join(fx.dir, 'src', 'one.txt'), 'hello\n')
  await fs.rm(path.join(fx.dir, 'gone.txt'))
  await fs.writeFile(path.join(fx.dir, 'blob.bin'), Buffer.from([0x89, 0, 1, 2, 3, 0, 255]))
  // A new file that the agent session writes while the check looks at it (round 2).
  await fs.writeFile(path.join(fx.dir, 'src', 'live.py'), 'def live():\n    pass\n')
  // Agent transcripts, as Claude Code writes them, in a folder of this check alone: the
  // session holds F001 and wrote gate.py; its subagent wrote one.txt.
  const claude = path.join(fx.parent, 'transcripts', 'claude')
  const folder = path.join(claude, fx.dir.replace(/[^a-zA-Z0-9]/g, '-'))
  await fs.mkdir(path.join(folder, SESSION, 'subagents'), { recursive: true })
  const at = () => new Date().toISOString()
  const use = (id, name, input, extra = {}) => JSON.stringify({ type: 'assistant', sessionId: SESSION, slug: 'brave-quiet-otter', timestamp: at(), message: { content: [{ type: 'tool_use', id, name, input }] }, ...extra })
  const done = (id) => JSON.stringify({ type: 'user', sessionId: SESSION, timestamp: at(), message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } })
  await fs.writeFile(path.join(folder, `${SESSION}.jsonl`), [use('b1', 'Bash', { command: './factory ticket move F001 in-progress' }), use('e1', 'Edit', { file_path: path.join(fx.dir, 'src', 'gate.py') }), done('e1'), ''].join('\n'))
  const sub = { agentId: 'a5eadf4ca875881ce', attributionAgent: 'general-purpose' }
  await fs.writeFile(path.join(folder, SESSION, 'subagents', 'agent-a5eadf4ca875881ce.jsonl'), [use('w1', 'Write', { file_path: path.join(fx.dir, 'src', 'one.txt') }, sub), done('w1'), ''].join('\n'))
  process.env.HARNESS_CLAUDE_PROJECTS = claude
  process.env.HARNESS_CODEX_SESSIONS = path.join(fx.parent, 'transcripts', 'codex')
  // Round 2: the session writes live.py now. Appended to its transcript, as Claude Code does.
  const writeLive = () => fs.appendFile(path.join(folder, `${SESSION}.jsonl`), [use('e9', 'Write', { file_path: path.join(fx.dir, 'src', 'live.py') }), done('e9'), ''].join('\n'))
  return { fx, git, f042, v2, work, writeLive }
}

async function flow(page, label, p) {
  const gate = path.join(p.fx.dir, 'src', 'gate.py')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('.lane-head').first().click()
  await page.getByRole('button', { name: 'Open project', exact: true }).click()
  await page.waitForSelector('.pj', { timeout: 15000 })
  const fold = page.locator('.fold-btn[title="Fold the terminal"]')
  if (await fold.count()) await fold.click()
  await page.click('.tab:has-text("Files")')
  await page.waitForSelector('.fx .actbar')
  check(`${label}: the Files tab shows the activity bar, the tree and the status bar`,
    (await page.locator('.fx .act').count()) === 4 && (await page.locator('.fx .tree-body').count()) === 1 && (await page.locator('.fx .sbar').count()) === 1)

  // The live note: the session wrote gate.py and its subagent one.txt in the last minute.
  // Both transcript writes are seconds old: the newest of the two shows.
  await expect(page.locator('.fx .sb-live')).toContainText(/(brave-quiet-otter is writing gate\.py|general-purpose a5eadf is writing one\.txt)/, { timeout: 10000 })
  check(`${label}: the status bar names the agent that is writing a file now`, true)

  // Round 1, defects 2 to 4: text by content, binary as text on request, no marks on an
  // ignored file, and marks that equal git's counts.
  await page.locator('.fx .tree-head button:has-text("All files")').click()
  await page.locator('.fx .tnode[title="Dockerfile"]').click()
  await expect(page.locator('.fx .cm-content')).toContainText('FROM node:22')
  check(`${label}: a Dockerfile, with no known extension, opens as text`, true)
  await page.locator('.fx .tnode[title=".gitignore"]').click()
  await expect(page.locator('.fx .cm-content')).toContainText('scratch.txt')
  await expect(page.locator('.fx .cm-gutterElement.m-add')).toHaveCount(1, { timeout: 10000 })
  check(`${label}: .gitignore opens as text with its added line marked`, true)
  await page.locator('.fx .tnode[title="blob.bin"]').click()
  await expect(page.locator('.fx .g-state')).toContainText("Can't show blob.bin as text")
  check(`${label}: a binary file offers Reveal in Finder only in the desktop app`, (await page.locator('.fx .g-state button:has-text("Reveal in Finder")').count()) === (label === 'desktop' ? 1 : 0))
  await page.locator('.fx .g-state button:has-text("Open as text anyway")').click()
  await expect(page.locator('.fx .cm-editor')).toHaveCount(1)
  check(`${label}: Open as text anyway shows a binary file as read-only text`, (await page.locator('.fx .g-crumbs').innerText()).includes('Read only'))
  await page.locator('.fx .tnode[title="scratch.txt"]').click()
  await expect(page.locator('.fx .cm-content')).toContainText('ignored two')
  await page.waitForTimeout(1500)
  check(`${label}: a file git ignores shows no change marks`, (await page.locator('.fx .cm-gutterElement.m-add, .fx .cm-gutterElement.m-mod').count()) === 0)
  await page.locator('.fx .tnode:has-text("src")').first().click()
  await page.locator('.fx .tnode[title="src/one.txt"]').click()
  await expect(page.locator('.fx .cm-content')).toContainText('hello')
  await page.waitForTimeout(1500)
  check(`${label}: a new one-line file has one added mark, as git counts +1`, (await page.locator('.fx .cm-gutterElement.m-add').count()) === 1)
  for (const p of ['Dockerfile', '.gitignore', 'blob.bin', 'scratch.txt', 'src/one.txt']) await page.locator(`.fx .etab[data-path="${p}"] .etab-x`).click()

  // A file opens in a tab, a second file in a second tab.
  await page.locator('.fx .tnode[title="src/gate.py"]').click()
  await expect(page.locator('.fx .etab[aria-selected="true"] .etab-name')).toHaveText('gate.py')
  await expect(page.locator('.fx .cm-content')).toContainText('MIN_PASS_RATE = 0.95')
  await page.locator('.fx .tnode[title="notes.md"]').click()
  await expect(page.locator('.fx .md-page .doc h1')).toHaveText('Notes')
  check(`${label}: a file opens in a tab, a second file in a second tab, markdown as a page`, (await page.locator('.fx .etab').count()) === 2)
  await page.locator('.fx .etab[data-path="src/gate.py"]').click()
  await expect(page.locator('.fx .cm-content')).toContainText('MIN_PASS_RATE')
  const crumbs = (await page.locator('.fx .g-crumbs').innerText()).replace(/\s+/g, ' ')
  check(`${label}: the breadcrumbs name the path`, crumbs.startsWith('src') && crumbs.endsWith('gate.py'), crumbs)

  // The work tree change shows in the gutter before any edit.
  await expect(page.locator('.fx .cm-gutterElement.m-mod')).toHaveCount(1, { timeout: 10000 })
  // The agent wrote gate.py seconds ago: its bar above the text can push the last lines below
  // the fold, and only drawn lines have a gutter.
  await page.locator('.fx .cm-scroller').evaluate((e) => { e.scrollTop = e.scrollHeight })
  await expect(page.locator('.fx .cm-gutterElement.m-add')).toHaveCount(2)
  await page.locator('.fx .cm-scroller').evaluate((e) => { e.scrollTop = 0 })
  check(`${label}: lines that differ from HEAD carry a mark in the gutter`, true)

  // An edit: its own mark, the tab says unsaved, Cmd+S writes the file.
  await page.locator('.fx .cm-line', { hasText: 'line 18 of the gate' }).click()
  await page.keyboard.press('End')
  await page.keyboard.type('  # edited in the editor')
  await expect(page.locator('.fx .cm-gutterElement.m-own')).toHaveCount(1, { timeout: 5000 })
  check(`${label}: an edit shows an unsaved-change mark and the tab says unsaved`, (await page.locator('.fx .etab.dirty').count()) === 1)
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.locator('.fx .etab.dirty')).toHaveCount(0, { timeout: 5000 })
  const saved = await fs.readFile(gate, 'utf8')
  check(`${label}: Cmd+S writes the text to the file on disk`, saved.includes('# line 18 of the gate  # edited in the editor'))
  await expect(page.locator('.fx .cm-gutterElement.m-mod')).toHaveCount(2, { timeout: 5000 })
  await page.screenshot({ path: path.join(shots, `editor-${label}-classic.png`) })

  // The status bar: only the lines on screen are drawn, even for a 20 000 line file.
  await page.locator('.fx .tnode[title="src/big.ts"]').click()
  await expect(page.locator('.fx .sb-draw')).toContainText('of 20,001 lines drawn', { timeout: 10000 })
  const drawn = await page.locator('.fx .cm-line').count()
  const heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1))
  check(`${label}: a 20 000 line file draws only the lines in view`, drawn < 200, `${drawn} lines in the DOM, JS heap ${heap} MB`)
  check(`${label}: three tabs, one CodeMirror view`, (await page.locator('.fx .etab').count()) === 3 && (await page.locator('.fx .cm-editor').count()) === 1)
  await page.locator('.fx .etab[data-path="src/big.ts"] .etab-x').click()

  // Search in all files, and a hit opens the file at its line.
  await page.locator('.fx .act[aria-label="Search in all files"]').click()
  await page.locator('.fx .srch-in input').fill('is_flaky')
  await expect(page.locator('.fx .s-hit').first()).toBeVisible({ timeout: 10000 })
  await page.locator('.fx .s-hit').first().click()
  await expect(page.locator('.fx .cm-activeLine')).toContainText('def is_flaky')
  check(`${label}: search in all files finds a real line and opens it`, true)

  // The Changes view lists the change, with git's counts, and the commits by ticket.
  await page.locator('.fx .act[aria-label="Changes"]').click()
  const work = page.locator('.fx .tk-card[data-group="none"]')
  await expect(work).toContainText('gate.py', { timeout: 10000 })
  const gateRow = (await work.locator('.cf:has-text("gate.py")').innerText())
  check(`${label}: the Changes view lists the changed file with git's counts`, gateRow.includes('+4') && gateRow.includes('−2'), gateRow.replace(/\s+/g, ' '))
  check(`${label}: a file changed after the agent's write is in "Not from a ticket"`, (await work.innerText()).includes('Not from a ticket'))
  const agent = page.locator('.fx .tk-card[data-group="F001"]')
  await expect(agent).toContainText('one.txt')
  check(`${label}: a file an agent session wrote is in the card of its ticket, with the agent`, (await agent.innerText()).includes('general-purpose a5eadf') && (await agent.innerText()).includes('Fixture ticket one'))
  await agent.locator('.cf-open:has-text("one.txt")').click()
  await expect(page.locator('.fx .cbar:not(.writing)')).toContainText('general-purpose a5eadf')
  check(`${label}: the diff bar says which agent changed the file, for which ticket`, (await page.locator('.fx .cbar:not(.writing)').innerText()).includes('F001'))
  check(`${label}: a new one-line file is one added line in the diff`, (await page.locator('.fx .dl.add').count()) === 1)
  await work.locator('.cf-open:has-text("gone.txt")').click()
  await expect(page.locator('.fx .dh em')).toHaveText('1 line removed')
  check(`${label}: a deleted one-line file is one removed line, as git counts -1`, (await page.locator('.fx .dl.del').count()) === 1)
  await work.locator('.cf-open:has-text(".gitignore")').click()
  await expect(page.locator('.fx .dh')).toHaveCount(1)
  check(`${label}: the diff of a changed .gitignore shows`, (await page.locator('.fx .dl.add').innerText()).includes('scratch.txt'))
  await page.locator('.fx .cv-by button:has-text("By agent")').click()
  await expect(page.locator('.fx .tk-card[data-group="agent:general-purpose a5eadf"]')).toContainText('one.txt')
  check(`${label}: uncommitted changes group by agent`, true)
  await page.locator('.fx .cv-by button:has-text("By ticket")').click()
  await expect(page.locator('.fx .tk-card[data-group="F042"]')).toContainText('Retry gate for flaky evals')
  check(`${label}: recent commits group by the ticket id of the subject`, (await page.locator('.fx .tk-card[data-group="F031"]').count()) === 1)
  check(`${label}: the group control names what it groups by: ticket, agent, author`,
    (await page.locator('.fx .cv-by button').allInnerTexts()).join('|') === 'By ticket|By agent|By author')
  await page.locator('.fx .cv-by button:has-text("By agent")').click()
  await expect(page.locator('.fx .cv-note')).toContainText('Git records the author of a commit, not the agent')
  check(`${label}: by agent lists no commit as if git knew its agent, and says why`, (await page.locator('.fx .tk-card[data-group="Editor Check"]').count()) === 0)
  await page.locator('.fx .cv-by button:has-text("By author")').click()
  await expect(page.locator('.fx .tk-card[data-group="Editor Check"]')).toContainText('2 commits')
  check(`${label}: recent commits group by author`, (await page.locator('.fx .tk-card[data-group="F042"]').count()) === 0)
  await expect(page.locator('.fx .tk-card[data-group="agent:general-purpose a5eadf"]')).toContainText('one.txt')
  await page.screenshot({ path: path.join(shots, `editor-${label}-group-by-author.png`) })
  await page.locator('.fx .cv-by button:has-text("By ticket")').click()

  // The diff tab: three changes; the first reverts on disk, the others stay.
  await work.locator('.cf-open:has-text("gate.py")').click()
  await expect(page.locator('.fx .dh')).toHaveCount(3, { timeout: 10000 })
  await page.screenshot({ path: path.join(shots, `editor-${label}-changes.png`) })
  await page.locator('.fx .dh').first().locator('button:has-text("Revert this change")').click()
  await expect(page.locator('.fx .dh')).toHaveCount(2, { timeout: 10000 })
  const after = (await fs.readFile(gate, 'utf8')).split('\n')
  check(`${label}: Revert this change puts the HEAD line back on disk and keeps the other changes`,
    after[2] === p.v2[2] && after[17].endsWith('# edited in the editor') && after.includes('def is_flaky(runs):'))
  // A revert that comes too late: the file changed after the diff was read.
  await fs.writeFile(gate, (await fs.readFile(gate, 'utf8')).replace('# edited in the editor', '# edited by an agent'))
  await page.locator('.fx .dh').first().locator('button:has-text("Revert this change")').click()
  await expect(page.locator('.fx .g-notice')).toContainText("Couldn't revert this change", { timeout: 10000 })
  check(`${label}: a revert of lines that changed on disk is refused, and nothing is written`, (await fs.readFile(gate, 'utf8')).includes('# edited by an agent'))
  await page.locator('.fx .g-notice button:has-text("Dismiss")').click()

  // Blame on the current line, and its history from git log -L.
  await page.locator('.fx .cbar button:has-text("Edit file")').click()
  await page.waitForSelector('.fx .cm-editor')
  await page.waitForTimeout(400)
  await page.locator('.fx .cm-content').focus()
  await page.keyboard.press('ControlOrMeta+Home')
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown')
  await expect(page.locator('.fx .cm-activeLine')).toHaveText('RETRIES = 2')
  await expect(page.locator('.fx .bl')).toContainText('F042', { timeout: 10000 })
  check(`${label}: the current line names its last commit`, (await page.locator('.fx .bl').innerText()).includes('Retry gate for flaky evals'))
  await page.locator('.fx .bl').click()
  await expect(page.locator('.fx .lh .hs').first()).toContainText(p.f042, { timeout: 10000 })
  check(`${label}: line history lists the real commits of the line`, (await page.locator('.fx .lh .hs').count()) === 2 && (await page.locator('.fx .lh').innerText()).includes('F031'))
  // The uncommitted change is on other lines: it belongs under the commits of the file.
  const order = await page.locator('.fx .cv-body').evaluate((b) => [...b.children].map((c) => (c.classList.contains('lh') ? 'line' : c.textContent.includes('All commits of the file') ? 'file' : c.textContent.includes('not committed') ? 'work' : '')).filter(Boolean))
  check(`${label}: line history lists only the commits of the line, the uncommitted row is under the file`, order.join(',') === 'line,file,work', order.join(','))
  await page.screenshot({ path: path.join(shots, `editor-${label}-line-history.png`) })

  // The inline change from a gutter mark.
  await page.locator('.fx .cm-gutterElement.m-add').first().click()
  await expect(page.locator('.fx .pk')).toContainText('Change 2 of 2')
  await page.screenshot({ path: path.join(shots, `editor-${label}-peek.png`) })
  // Round 2: on a narrow window the buttons of the inline change stay inside the visible text.
  await page.setViewportSize({ width: 1080, height: 900 })
  await page.waitForTimeout(400)
  const room = await page.locator('.fx .cm-scroller').boundingBox()
  const btns = await Promise.all(['button:has-text("Revert this change")', 'button:has-text("Open diff")', 'button[aria-label="Close"]'].map((b) => page.locator(`.fx .pk ${b}`).boundingBox()))
  check(`${label}: the inline change shows Revert, Open diff and Close inside the text, not under the minimap`,
    btns.every((b) => b && b.x >= room.x && b.x + b.width <= room.x + room.width + 1), JSON.stringify(btns.map((b) => b && Math.round(b.x + b.width))) + ' <= ' + Math.round(room.x + room.width))
  await page.screenshot({ path: path.join(shots, `editor-${label}-peek-narrow.png`) })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.keyboard.press('Escape')

  // An image opens in the viewer, with a way out to the app that owns it.
  await page.locator('.fx .act[aria-label="Files"]').click()
  await page.locator('.fx .tnode[title=".factory/artifacts"]').click()
  await page.locator('.fx .tnode[title=".factory/artifacts/fixture-shot.png"]').click()
  await expect(page.locator('.fx .g-state.viewer img')).toBeVisible()
  check(`${label}: an image opens in the viewer, with Open elsewhere`, (await page.locator('.fx .g-state.viewer button:has-text("Open elsewhere")').count()) === 1)
  await page.locator('.fx .etab[data-path=".factory/artifacts/fixture-shot.png"] .etab-x').click()
  await page.locator('.fx .etab[data-path="src/gate.py"]').click()
  await expect(page.locator('.fx .cm-editor')).toHaveCount(1)

  // Split: two panes, two views; a tab switch keeps two.
  await page.locator('.fx .g-acts [aria-label="Split editor"]').click()
  await expect(page.locator('.fx .grp')).toHaveCount(2)
  await page.locator('.fx .tnode[title="notes.md"]').click()
  await page.locator('.fx .grp').nth(1).locator('.g-acts [aria-label="Preview"]').click()
  check(`${label}: split shows two groups, each with its own CodeMirror view`, (await page.locator('.fx .cm-editor').count()) === 2)
  await page.screenshot({ path: path.join(shots, `editor-${label}-split.png`) })
  await page.locator('.fx .grp').nth(1).locator('.g-acts [aria-label="Close this side"]').click()
  await expect(page.locator('.fx .grp')).toHaveCount(1)
  // Round 1, defect 1: the X of the left side closes it too, and the right one after it.
  await page.locator('.fx .g-acts [aria-label="Split editor"]').click()
  await expect(page.locator('.fx .grp')).toHaveCount(2)
  await page.locator('.fx .grp').nth(0).locator('.g-acts [aria-label="Close this side"]').click()
  await expect(page.locator('.fx .grp')).toHaveCount(1, { timeout: 3000 })
  await page.locator('.fx .g-acts [aria-label="Split editor"]').click()
  await page.locator('.fx .grp').nth(0).locator('.etab').first().click()
  await page.locator('.fx .grp').nth(1).locator('.g-acts [aria-label="Close this side"]').click()
  await expect(page.locator('.fx .grp')).toHaveCount(1, { timeout: 3000 })
  check(`${label}: the X of either side closes it, the left one first`, true)

  // Round 1, item 5: Reveal in Finder in the desktop app; the web page copies the path.
  await page.locator('.fx .g-acts [aria-label="More actions"]').click()
  const items = await page.locator('.fx .menu-item').allInnerTexts()
  check(`${label}: More actions offers ${label === 'desktop' ? 'Reveal in Finder' : 'Copy path and no Reveal in Finder'}`,
    items.some((t) => t.includes('Copy path')) && items.some((t) => t.includes('Reveal in Finder')) === (label === 'desktop'))
  await page.locator('.fx .menu-item:has-text("Copy path")').click()
  await round2(page, label, p)
}

/** The defects of the second independent check, each as a person meets it. */
async function round2(page, label, p) {
  const src = (n) => path.join(p.fx.dir, 'src', n)
  const gate = src('gate.py')
  const tab = (rel) => page.locator(`.fx .etab[data-path="${rel}"]`)
  const open = async (rel) => {
    if (!(await page.locator('.fx .tree-body').count())) await page.locator('.fx .act[aria-label="Files"]').click()
    await page.locator(`.fx .tnode[title="${rel}"]`).click()
    await expect(tab(rel)).toHaveAttribute('aria-selected', 'true')
  }
  const showChanges = async () => {
    if (!(await page.locator('.fx .cv').count())) await page.locator('.fx .act[aria-label="Changes"]').click()
    if (await page.locator('.fx .cv-head button[aria-pressed="false"]:has-text("Changes")').count()) await page.locator('.fx .cv-head button:has-text("Changes")').click()
  }
  const typeAtTop = async (t) => {
    await expect(page.locator('.fx .cm-content')).toBeVisible()
    await page.waitForTimeout(300)
    await page.locator('.fx .cm-line').first().click()
    await page.keyboard.press('ControlOrMeta+Home')
    await page.keyboard.type(t)
  }

  // 1. Side by side: two columns of normal code, each line on one row.
  await showChanges()
  await page.locator('.fx .tk-card[data-group="none"] .cf-open:has-text("gate.py")').click()
  await page.locator('.fx .cbar .seg button:has-text("Side by side")').click()
  await expect(page.locator('.fx .rv-sbs .dl2').first()).toBeVisible()
  const rows = await page.locator('.fx .rv-sbs .half .dt').evaluateAll((cells) => cells.filter((c) => c.querySelector('i')).slice(0, 12).map((c) => {
    const tops = [...c.querySelectorAll('i')].map((i) => Math.round(i.getBoundingClientRect().top))
    return { flat: new Set(tops).size === 1, inline: [...c.querySelectorAll('i')].every((i) => getComputedStyle(i).display === 'inline') }
  }))
  check(`${label}: side by side draws each line on one row, its tokens inline`, rows.length > 0 && rows.every((r) => r.flat && r.inline), JSON.stringify(rows.slice(0, 3)))
  await page.screenshot({ path: path.join(shots, `editor-${label}-side-by-side.png`) })
  await page.locator('.fx .cbar .seg button:has-text("Inline")').click()

  // 10. Revert one change, then Undo from the toast puts the text back on disk.
  const before = await fs.readFile(gate, 'utf8')
  await page.locator('.fx .dh').first().locator('button:has-text("Revert this change")').click()
  await expect(page.locator('.toast')).toContainText('Reverted 1 change in gate.py')
  check(`${label}: the revert wrote the file`, (await fs.readFile(gate, 'utf8')) !== before)
  await page.screenshot({ path: path.join(shots, `editor-${label}-revert-undo-toast.png`) })
  await page.locator('.toast button:has-text("Undo")').click()
  await expect(page.locator('.toast')).toContainText('Undid the revert in gate.py')
  check(`${label}: Undo on the "Reverted 1 change" toast puts the text before the revert back on disk`, (await fs.readFile(gate, 'utf8')) === before)

  // 2b. Revert file with unsaved edits refuses with the same message as Revert this change.
  await page.locator('.fx .cbar button:has-text("Edit file")').click()
  await typeAtTop('# unsaved line\n')
  await expect(tab('src/gate.py')).toHaveClass(/dirty/)
  await page.locator('.fx .g-acts [aria-label="More actions"]').click()
  await page.locator('.fx .menu-item:has-text("Open changes of this file")').click()
  await page.locator('.fx .cbar button:has-text("Revert file")').click()
  await expect(page.locator('.toast')).toContainText('Save or undo your edits in gate.py first.')
  check(`${label}: Revert file with unsaved edits refuses by name, with no dialog, and the disk keeps its text`,
    (await page.locator('.fx .dlg').count()) === 0 && (await fs.readFile(gate, 'utf8')) === before)
  await page.screenshot({ path: path.join(shots, `editor-${label}-revert-file-refused.png`) })
  await page.locator('.fx .cbar button:has-text("Edit file")').click()

  // 8. Escape on the "has unsaved changes" bar is its Cancel; the project stays open.
  await tab('src/gate.py').locator('.etab-x').click()
  await expect(page.locator('.fx .g-notice')).toContainText('gate.py has unsaved changes')
  await page.keyboard.press('Escape')
  await expect(page.locator('.fx .g-notice')).toHaveCount(0)
  check(`${label}: Escape dismisses the unsaved-changes bar, the tab and the project stay`,
    (await page.locator('.pj').count()) === 1 && (await tab('src/gate.py').getAttribute('class')).includes('dirty'))

  // 3. A failed save: the "Couldn't save" bar, a plain reason, and its three actions.
  const ro = src('file_0.txt')
  const failSave = async (t) => {
    await open('src/file_0.txt')
    await typeAtTop(t)
    await fs.chmod(ro, 0o444)
    await page.keyboard.press('ControlOrMeta+s')
    await expect(page.locator('.fx .g-notice.err')).toContainText("Couldn't save file_0.txt")
  }
  await failSave('ro one ')
  const bar = await page.locator('.fx .g-notice.err').innerText()
  check(`${label}: a failed save shows the "Couldn't save" bar with a plain reason, no errno and no success toast`,
    bar.includes('The file is read-only on disk (permission denied).') && !/EACCES|EPERM/.test(bar) && !(await page.locator('.toast').innerText().catch(() => '')).includes('Saved') && (await tab('src/file_0.txt').getAttribute('class')).includes('dirty'))
  await page.screenshot({ path: path.join(shots, `editor-${label}-save-error.png`) })
  await page.locator('.fx .g-notice button:has-text("Make writable and save")').click()
  await expect(tab('src/file_0.txt')).not.toHaveClass(/dirty/)
  check(`${label}: Make writable and save writes the file`, (await fs.readFile(ro, 'utf8')) === 'ro one file 0\n')
  await failSave('ro two ')
  await page.locator('.fx .g-notice button:has-text("Save a copy")').click()
  await expect(tab('src/file_0.copy.txt')).toHaveAttribute('aria-selected', 'true')
  check(`${label}: Save a copy writes the text beside the file and opens it; the file keeps its text`,
    (await fs.readFile(src('file_0.copy.txt'), 'utf8')) === 'ro two ro one file 0\n' && (await fs.readFile(ro, 'utf8')) === 'ro one file 0\n' && !(await tab('src/file_0.txt').getAttribute('class')).includes('dirty'))
  await failSave('ro three ')
  await page.locator('.fx .g-notice button:has-text("Discard changes")').click()
  await expect(tab('src/file_0.txt')).not.toHaveClass(/dirty/)
  check(`${label}: Discard changes gives the tab the text on disk again`, !(await page.locator('.fx .cm-content').innerText()).includes('ro three'))
  await fs.chmod(ro, 0o644)

  // 2a. A file with unsaved edits is deleted on disk: the text stays, and Cmd+S writes it again.
  await open('Dockerfile')
  await typeAtTop('# mine\n')
  await fs.rm(path.join(p.fx.dir, 'Dockerfile'))
  await expect(page.locator('.fx .g-notice')).toContainText('Dockerfile was deleted on disk', { timeout: 10000 })
  check(`${label}: a deleted file keeps the unsaved text and its mark in the tab`,
    (await tab('Dockerfile').getAttribute('class')).includes('dirty') && (await page.locator('.fx .cm-content').innerText()).includes('# mine'))
  await page.screenshot({ path: path.join(shots, `editor-${label}-deleted-with-edits.png`) })
  await page.locator('.fx .cm-content').focus()
  await page.keyboard.press('ControlOrMeta+s')
  await expect(tab('Dockerfile')).not.toHaveClass(/dirty/)
  check(`${label}: Cmd+S writes the deleted file again`, (await fs.readFile(path.join(p.fx.dir, 'Dockerfile'), 'utf8')) === '# mine\nFROM node:22\nRUN npm ci\n')

  // 9 and 7. An agent writes the open file: the bar in the editor, and one name for the writer.
  await open('src/live.py')
  await p.writeLive()
  await expect(page.locator('.fx .cbar.writing')).toContainText('is writing this file. Your edits can collide.', { timeout: 10000 })
  const writing = (await page.locator('.fx .cbar.writing').innerText()).replace(/\s+/g, ' ')
  check(`${label}: the editor says which agent is writing the open file, for which ticket`, writing.includes('brave-quiet-otter is writing this file. Your edits can collide.') && writing.includes('F001'), writing)
  await page.locator('.fx .cm-line').first().click()
  await expect(page.locator('.fx .bl')).toHaveText('F001 · brave-quiet-otter · not committed', { timeout: 10000 })
  await showChanges()
  await expect(page.locator('.fx .tk-card[data-group="F001"]')).toContainText('live.py')
  check(`${label}: the blame note and the Changes view name the same agent and ticket for an uncommitted write`,
    (await page.locator('.fx .tk-card[data-group="F001"]').innerText()).includes('brave-quiet-otter'))
  await page.screenshot({ path: path.join(shots, `editor-${label}-agent-writing.png`) })

  // 4. Many tabs: the active one is in view, and the chevron lists every tab.
  for (let i = 1; i < 14; i++) await open(`src/file_${i}.txt`)
  const inView = async () => {
    const strip = await page.locator('.fx .g-tabs').boundingBox()
    const t = await page.locator('.fx .etab[aria-selected="true"]').boundingBox()
    return t.x >= strip.x - 1 && t.x + t.width <= strip.x + strip.width + 1
  }
  check(`${label}: with many tabs the active tab is in view`, await inView())
  await page.locator('.fx .g-more').click()
  const listed = await page.locator('.fx .menu .menu-item').count()
  check(`${label}: the chevron lists every open tab`, listed === (await page.locator('.fx .etab').count()), `${listed} items`)
  await page.screenshot({ path: path.join(shots, `editor-${label}-many-tabs.png`) })
  await page.locator('.fx .menu .menu-item:has-text("gate.py")').click()
  await expect(tab('src/gate.py')).toHaveAttribute('aria-selected', 'true')
  check(`${label}: a tab picked from the list scrolls into view`, await inView())

  // 5. The tab menu: Close, Close the other tabs, Open changes, File history. A close asks first.
  await tab('src/gate.py').click({ button: 'right' })
  const items = await page.locator('.fx .menu .menu-item').allInnerTexts()
  check(`${label}: a right click on a tab shows the menu of the mock`, ['Close', 'Close the other tabs', 'Open changes', 'File history', 'Show in the file tree'].every((n) => items.some((t) => t.startsWith(n))), items.join(' | '))
  await page.screenshot({ path: path.join(shots, `editor-${label}-tab-menu.png`) })
  await page.locator('.fx .menu .menu-item:has-text("Open changes")').click()
  await expect(page.locator('.fx .dh').first()).toBeVisible()
  await tab('src/gate.py').click({ button: 'right' })
  await page.locator('.fx .menu .menu-item:has-text("File history")').click()
  await expect(page.locator('.fx .cv-head button[aria-pressed="true"]')).toHaveText('File history')
  check(`${label}: Open changes and File history of the tab menu work`, (await page.locator('.fx .cv .hs').count()) > 0)
  await open('src/file_3.txt')
  await expect(page.locator('.fx .cm-content')).toContainText('file 3')
  await typeAtTop('x')
  await expect(tab('src/file_3.txt')).toHaveClass(/dirty/)
  await tab('src/file_5.txt').click({ button: 'right' })
  await page.locator('.fx .menu .menu-item:has-text("Close the other tabs")').click()
  await expect(page.locator('.fx .g-notice')).toContainText('has unsaved changes')
  const left = await page.locator('.fx .etab').evaluateAll((t) => t.map((x) => x.dataset.path))
  check(`${label}: Close the other tabs closes the clean ones and asks for each with unsaved text`,
    left.includes('src/file_5.txt') && left.includes('src/file_3.txt') && left.includes('src/gate.py') && !left.includes('src/file_1.txt'), left.join(', '))
  await tab('src/file_5.txt').click({ button: 'right' })
  await page.locator('.fx .menu .menu-item:has-text("Close")').first().click()
  await expect(tab('src/file_5.txt')).toHaveCount(0)
  for (let i = 0; i < 10 && (await page.locator('.fx .etab').count()); i++) {
    const drop = page.locator('.fx .g-notice button:has-text("Close without saving")')
    if (await drop.count()) await drop.click()
    else await page.locator('.fx .etab').first().locator('.etab-x').click()
    await page.waitForTimeout(150)
  }

  // 11. No file open: the full-width group, and Recent opens a file again.
  await expect(page.locator('.fx .grp.empty')).toHaveCount(1)
  const head = await page.locator('.fx .grp.empty .g-head').boundingBox()
  const group = await page.locator('.fx .grp.empty').boundingBox()
  check(`${label}: the empty editor has no stray bar: its head is as wide as the group, at the top`, Math.abs(head.width - group.width) < 2 && Math.abs(head.y - group.y) < 2)
  const recent = await page.locator('.fx .launch.recent .launch-row').allInnerTexts()
  check(`${label}: the empty editor lists the recent files`, recent.length === 5 && recent[0].includes('file_3.txt'), recent.join(' | ').replace(/\s+/g, ' '))
  await page.screenshot({ path: path.join(shots, `editor-${label}-empty-recent.png`) })
  await page.locator('.fx .launch.recent .launch-row:has-text("gate.py")').click()
  await expect(tab('src/gate.py')).toHaveAttribute('aria-selected', 'true')
  check(`${label}: a recent file opens again from the empty editor`, true)
}

async function desktop() {
  const p = await project()
  const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'editor-check-'))
  let app
  try {
    const id = crypto.createHash('sha1').update(p.fx.dir).digest('hex').slice(0, 10)
    await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{ id, name: p.fx.name, path: p.fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now() }]))
    app = await electron.launch({ args: [root], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
    const page = await app.firstWindow()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.stack || e.message))
    await page.waitForSelector('.lane-head', { timeout: 20000 })
    await page.evaluate(() => document.documentElement.dataset.theme !== 'dark' && document.querySelector('[aria-label="Switch theme"]')?.click())
    await flow(page, 'desktop', p).catch(async (e) => {
      await page.screenshot({ path: path.join(os.tmpdir(), 'editor-check-desktop-failure.png') }).catch(() => {})
      throw e
    })
    check('desktop: no runtime errors in the page', errors.length === 0, errors.join(' | '))
  } finally {
    if (app) await app.close().catch(() => app.process().kill('SIGKILL'))
    await removeFixture(p.fx)
    await fs.rm(ud, { recursive: true, force: true })
  }
}

async function web() {
  const p = await project()
  const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'editor-check-web-'))
  let server
  let browser
  try {
    const id = crypto.createHash('sha1').update(p.fx.dir).digest('hex').slice(0, 10)
    await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{ id, name: p.fx.name, path: p.fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now() }]))
    const port = Number(process.env.HARNESS_EDITOR_PORT || 3013)
    server = spawn(process.execPath, ['out/server/index.mjs', '--projects', p.fx.parent, '--port', String(port)], { cwd: root, env: { ...process.env, HARNESS_USER_DATA: ud }, stdio: ['ignore', 'pipe', 'pipe'] })
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Web host start timed out')), 20000)
      server.stdout.on('data', (chunk) => { if (chunk.toString().includes('harness web:')) { clearTimeout(timer); resolve() } })
      server.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Web host exited ${code}`)) })
    })
    browser = await chromium.launch()
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.stack || e.message))
    await page.goto(`http://127.0.0.1:${port}`)
    await page.locator('input[name="token"]').fill((await fs.readFile(path.join(ud, 'setup-token'), 'utf8')).trim())
    await page.locator('input[name="password"]').fill('editor-check-test-password')
    await page.locator('button[type="submit"]').click()
    await page.waitForSelector('.lane-head', { timeout: 20000 })
    await page.evaluate(() => document.documentElement.dataset.theme !== 'dark' && document.querySelector('[aria-label="Switch theme"]')?.click())
    await flow(page, 'web', p).catch(async (e) => {
      await page.screenshot({ path: path.join(os.tmpdir(), 'editor-check-web-failure.png') }).catch(() => {})
      throw e
    })
    // xterm's own requestMode throws "i is not defined" in the web build when the shell asks
    // for a terminal mode. It is in the terminal dock, not the editor: parked in M20.
    const own = errors.filter((e) => !e.includes('requestMode'))
    check('web: no runtime errors in the page', own.length === 0, own.join(' | '))
  } finally {
    if (browser) await browser.close()
    if (server && server.exitCode === null) {
      const ended = new Promise((resolve) => server.once('exit', resolve))
      server.kill()
      await ended
    }
    await removeFixture(p.fx)
    await fs.rm(ud, { recursive: true, force: true })
  }
}

if (!process.env.HARNESS_EDITOR_WEB_ONLY) await desktop()
await web()
console.log(`${count} editor checks passed`)
