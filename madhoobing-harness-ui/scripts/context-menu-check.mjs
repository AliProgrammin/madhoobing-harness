// The app's right-click menu stays off the terminal, where herdr has its own, and stays on
// the rest of the window. Counts the main process's context-menu events per right-click.
import { _electron as electron } from 'playwright'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = process.cwd()
const fx = await makeFixture(ROOT)
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'menu-check-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(fx.dir).digest('hex').slice(0, 10),
  name: fx.session, path: fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))
const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await app.evaluate(({ BrowserWindow }) => {
  const wc = BrowserWindow.getAllWindows()[0].webContents
  globalThis.__menus = 0
  wc.on('context-menu', () => { globalThis.__menus += 1 })
})
const menus = () => app.evaluate(() => globalThis.__menus)

let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`)
  if (!ok) failed++
}

await page.locator('.lane-head').first().click()
await page.locator('.drawer-actions .btn-primary').click()
await page.waitForSelector('.term-host', { timeout: 15000 })
await page.waitForTimeout(800)
await page.locator('.term-host').click({ button: 'right', position: { x: 60, y: 60 } })
await page.waitForTimeout(400)
check('a right-click on the terminal raises no app menu', (await menus()) === 0, `events: ${await menus()}`)
await page.keyboard.press('Escape')
await page.locator('.topbar').click({ button: 'right', position: { x: 300, y: 20 } })
await page.waitForTimeout(400)
check('a right-click elsewhere still raises the app menu', (await menus()) === 1, `events: ${await menus()}`)
await page.keyboard.press('Escape')
await app.close().catch(() => app.process().kill('SIGKILL'))
await removeFixture(fx)
console.log(`${2 - failed}/2 context-menu checks passed`)
process.exit(failed ? 1 : 0)
