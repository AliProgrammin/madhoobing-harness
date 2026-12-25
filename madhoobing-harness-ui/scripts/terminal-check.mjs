// The terminal of a project in the built app, with the real herdr: it opens in the folder of the project,
// Ctrl+` opens and closes it, a pasted or dropped image becomes a file whose path is typed in the prompt,
// and a right-click stays with herdr.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { dataFolder, git, makeFixture, openApp, removeFixture, results } from './_fixture.mjs'

const { check, end } = results()
const fx = await makeFixture()
const ud = await dataFolder(fx)
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
let app
try {
  let page, errors
  ;({ app, page, errors } = await openApp(ud))
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1500, 950)
    globalThis.menus = 0
    BrowserWindow.getAllWindows()[0].webContents.on('context-menu', () => { globalThis.menus += 1 })
  })
  const menus = () => app.evaluate(() => globalThis.menus)
  const host = page.locator('.term-host').first()
  const text = async () => (await page.locator('.xterm-screen').first().innerText()).replace(/[\s│]+/g, '')
  const until = async (fn) => {
    for (let i = 0; i < 100; i++) {
      if (await fn()) return true
      await page.waitForTimeout(100)
    }
    return false
  }

  await page.locator('.lane-name').click()
  await page.waitForSelector('.mw')
  await page.keyboard.press('Control+Backquote')
  check('Ctrl+` opens the terminal', await host.waitFor().then(() => true, () => false))
  await page.waitForTimeout(2500)
  await host.click()
  // A clean prompt. Not Escape: the shell takes it together with the next letters as a shortcut, and they are lost.
  await page.keyboard.press('Control+c')
  await page.waitForTimeout(400)
  // The last folder of the path: a prompt can cut a long line in two.
  await page.keyboard.type(' basename "$PWD" | tr a-z A-Z', { delay: 15 })
  await page.keyboard.press('Enter')
  check('it runs in the folder of the project', await until(async () => (await text()).includes(fx.name.toUpperCase())))

  const shown = (await page.locator('.xterm-screen').first().innerText()).split('\n').map((l) => l.trim())
  check('no second list of projects beside it', !shown.some((l) => /^(spaces|agents)\b/i.test(l)), shown.filter(Boolean).slice(0, 3).join(' | '))

  const send = (kind) =>
    (kind === 'paste' ? page.locator('.xterm-helper-textarea').first() : host).evaluate((target, [k, b64]) => {
      const data = new DataTransfer()
      data.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'shot.png', { type: 'image/png' }))
      target.dispatchEvent(k === 'paste' ? new ClipboardEvent('paste', { clipboardData: data, bubbles: true }) : new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }))
    }, [kind, PNG])
  const folder = path.join(fx.dir, '.harness/state/pasted')
  const files = async () => (await fs.readdir(folder).catch(() => [])).sort()
  const day = new Date().toISOString().slice(0, 10)
  await send('paste')
  check('a pasted image becomes a file', await until(async () => (await files()).includes(`${day}-1.png`)), (await files()).join(' '))
  check('its path is in the prompt', await until(async () => (await text()).includes(`pasted/${day}-1.png`)))
  await send('drop')
  check('a dropped image is the next file', await until(async () => (await files()).includes(`${day}-2.png`)), (await files()).join(' '))
  check('Git does not see the images', !git(fx.dir, 'status', '--porcelain'), git(fx.dir, 'status', '--porcelain'))
  await page.keyboard.press('Control+u')

  await host.click({ button: 'right', position: { x: 60, y: 60 } })
  await page.waitForTimeout(400)
  check('a right-click on the terminal opens no menu of the app', (await menus()) === 0)
  await page.keyboard.press('Escape')
  await page.locator('.topbar').click({ button: 'right', position: { x: 420, y: 8 } })
  await page.waitForTimeout(400)
  check('a right-click elsewhere opens it', (await menus()) === 1, `${await menus()}`)
  await page.keyboard.press('Escape')
  await host.click()
  await page.keyboard.press('Control+Backquote')
  check('Ctrl+` closes the terminal, also from inside it', await until(async () => !(await host.isVisible())))
  check('no error in the window', !errors.length, errors.join(' | ').slice(0, 300))
} catch (error) {
  check('the check ran to its end', false, String(error.message).split('\n').slice(0, 3).join(' '))
} finally {
  await app?.close().catch(() => {})
  await removeFixture(fx)
  await fs.rm(ud, { recursive: true, force: true })
}
end()
