// Print how far one wheel gesture scrolls the herdr pane in the dock, and xterm's own
// scroll position. A diagnostic: it prints values and asserts nothing.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'
import { closeApp, openProject } from './_open.mjs'
const ROOT = process.cwd()
const fx = await makeFixture(ROOT)
const project = fx.dir, session = fx.session
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'wh-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: fx.name, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now() }]))
const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
try {
  const page = await app.firstWindow()
  await openProject(page)
  await page.waitForSelector('.dock .xterm')
  await page.waitForTimeout(4500)
  await page.locator('.dock .term-host').click()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
  await page.keyboard.type(' seq 1 300', { delay: 15 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(3500)
  const scroll = () => JSON.parse(execFileSync('herdr', ['--session', session, 'pane', 'list'], { encoding: 'utf8' })).result.panes.find((p) => p.focused).scroll
  console.log('before wheel:', JSON.stringify(scroll()))
  const box = await page.locator('.dock .term-host').boundingBox()
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -240)
    await page.waitForTimeout(220)
  }
  console.log('after wheel up:', JSON.stringify(scroll()))
  console.log('xterm own viewport scrollTop:', await page.evaluate(() => document.querySelector('.dock .xterm-viewport')?.scrollTop))
} finally {
  await closeApp(app)
  await removeFixture(fx)
  await fs.rm(ud, { recursive: true, force: true })
}
