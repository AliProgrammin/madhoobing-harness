// The Browser tab of the built app. The page is a native view that lies over a slot of the window, so
// this check looks at what is easy to break: the view fills its slot at each zoom of the app, the page
// has its own zoom, a dialog hides the page, a page that closes itself does not leave a white box, and
// an agent can hand a page over. The default browser of the machine is replaced by a list.
import { promises as fs } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { dataFolder, makeFixture, openApp, removeFixture, results } from './_fixture.mjs'

const { check, end } = results()
let hits = 0
const server = http.createServer((req, res) => {
  hits++
  res.writeHead(200, { 'content-type': 'text/html' })
  res.end(`<title>page ${req.url}</title><body style="margin:0;height:100vh"><h1>page ${req.url}</h1><script>console.log('loaded ${req.url}')</script>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const SITE = `http://127.0.0.1:${server.address().port}`

const fx = await makeFixture()
const ud = await dataFolder(fx)
let app
try {
  let page, errors
  ;({ app, page, errors } = await openApp(ud))
  await app.evaluate(({ BrowserWindow, shell }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1500, 950)
    globalThis.outside = []
    shell.openExternal = async (url) => { globalThis.outside.push(url) }
  })
  const until = async (fn) => {
    for (let i = 0; i < 80; i++) {
      if (await fn()) return true
      await page.waitForTimeout(100)
    }
    return false
  }
  const view = () => app.evaluate(async ({ BrowserWindow }) => {
    const all = BrowserWindow.getAllWindows()[0].contentView.children
    const wc = all[0]?.webContents
    if (!wc || wc.isDestroyed()) return { views: all.length, title: '' }
    try {
      const title = await Promise.race([wc.executeJavaScript('document.title'), new Promise((r) => setTimeout(() => r(''), 2000))])
      return { views: all.length, title, url: wc.getURL(), zoom: wc.getZoomFactor(), ...all[0].getBounds() }
    } catch {
      return { views: all.length, title: '' }
    }
  })
  const shows = (p) => until(async () => (await view()).title === `page ${p}`)
  const go = async (url) => {
    await page.fill('.br-bar .url input', url)
    await page.press('.br-bar .url input', 'Enter')
  }
  const inPage = (code) => app.evaluate(({ BrowserWindow }, c) => void BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.executeJavaScript(c, true).catch(() => {}), code)
  const outside = () => app.evaluate(() => globalThis.outside.join())
  const hand = async (url) => {
    await fs.mkdir(path.join(fx.dir, '.harness/state'), { recursive: true })
    await fs.writeFile(path.join(fx.dir, '.harness/state/browser.url'), `${url}\n`)
  }

  await page.locator('.lane-name').click()
  await page.locator('.mw-stage-tab', { hasText: 'Browser' }).click()
  check('with no page open, the tab says what to do', await page.getByText('No page is open').waitFor().then(() => true, () => false))
  await go(`${SITE.replace('http://', '')}/one`)
  check('an address loads its page', await shows('/one'), (await view()).url)
  check('the console shows what the page says', await until(async () => (await page.locator('.cons-body').innerText()).includes('loaded /one')))
  check('the console has nothing about the app itself', !(await page.locator('.cons-body').innerText()).includes('Electron'))

  // ── an address where nothing answers yet ──
  const later = http.createServer((_, res) => res.end('<title>page of the app</title>'))
  await new Promise((r) => later.listen(0, '127.0.0.1', r))
  const port = later.address().port
  await new Promise((r) => later.close(r))
  await go(`127.0.0.1:${port}`)
  check('an app that does not run gives a plain page', await until(async () => (await view()).title === `Nothing answers at 127.0.0.1:${port}`), (await view()).title)
  await page.locator('.br-bar [title="Back"]').click()
  check('Back returns to the page before', await shows('/one'))
  await go(`127.0.0.1:${port}`)
  await until(async () => (await view()).title.startsWith('Nothing answers'))
  await new Promise((r) => later.listen(port, '127.0.0.1', r))
  await page.locator('.br-bar [title="Reload"]').click()
  check('Reload shows the app after it started', await until(async () => (await view()).title === 'page of the app'), (await view()).title)
  later.closeAllConnections()
  later.close()
  await go(`${SITE}/one`)
  await shows('/one')

  // ── a page that closes itself, as a review page does after the answer. Only the first page of a
  // view can close itself ──
  await inPage('window.close()')
  const isClosed = () => page.getByText('This page is closed').waitFor({ timeout: 8000 }).then(() => true, () => false)
  check('a page that closes itself leaves a sentence, not a white box', (await until(async () => (await view()).views === 0)) && (await isClosed()))
  await page.locator('.mw-stage-tab', { hasText: 'Files' }).click()
  await page.locator('.mw-stage-tab', { hasText: 'Browser' }).click()
  check('it stays closed when the user comes back to the tab', (await isClosed()) && (await view()).views === 0)
  check('the app does not call it an open page', (await page.evaluate(async () => (await window.harness.preview.current((await window.harness.projects.list()).data[0].id)).data)) === '')
  await page.locator('.br-bar [title="Reload"]').click()
  check('Reload opens it again', await shows('/one'))
  await inPage('window.close()')
  await until(async () => (await view()).views === 0)
  await hand(`${SITE}/three`)
  check('a page that an agent hands over loads after that', await shows('/three'))

  // ── the view fills its slot ──
  const off = async () => {
    const slot = await page.evaluate(() => {
      const r = document.querySelector('.br-view').getBoundingClientRect()
      return { x: r.x, y: r.y, r: r.right, b: r.bottom, inner: innerWidth }
    })
    const k = (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize()[0])) / slot.inner
    const v = await view()
    return Math.max(Math.abs(v.x - slot.x * k), Math.abs(v.y - slot.y * k), Math.abs(v.x + v.width - slot.r * k), Math.abs(v.y + v.height - slot.b * k))
  }
  const fits = () => until(async () => (await off()) <= 1)
  const appZoom = (f) => app.evaluate(({ BrowserWindow }, z) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents
    if (z) wc.setZoomFactor(z)
    return wc.getZoomFactor()
  }, f)
  for (const z of [0.8, 1.1, 1.25]) {
    await appZoom(z)
    check(`with the app at ${Math.round(z * 100)}%, the page fills its place`, await fits(), `off by ${(await off()).toFixed(1)} px`)
  }
  await page.locator('.br-console').getByRole('button', { name: 'Hide' }).click()
  check('with the console hidden too', await fits())
  await page.getByRole('button', { name: /Show console/ }).click()
  await appZoom(1)
  await fits()

  // ── the zoom of the page ──
  const zoomed = (f) => until(async () => Math.abs((await view()).zoom - f) < 0.001 && (await page.locator('.br-zoom-pct').innerText()) === `${Math.round(f * 100)}%`)
  await page.locator('.br-bar [title="Zoom in"]').click()
  await page.locator('.br-bar [title="Zoom in"]').click()
  check('Zoom in goes to 125%, and the app keeps its own size', (await zoomed(1.25)) && Math.abs((await appZoom()) - 1) < 0.001)
  await go(`${SITE}/two`)
  await shows('/two')
  check('the zoom stays on the next page', await zoomed(1.25))
  await page.locator('.br-zoom-pct').click()
  check('a click on the percent goes back to 100%', await zoomed(1))
  const mod = process.platform === 'darwin' ? 'meta' : 'control'
  const key = (keyCode) => app.evaluate(({ BrowserWindow }, [k, m]) => {
    const wc = BrowserWindow.getAllWindows()[0].contentView.children[0].webContents
    wc.focus()
    for (const type of ['keyDown', 'keyUp']) wc.sendInputEvent({ type, keyCode: k, modifiers: [m] })
  }, [keyCode, mod])
  await key('=')
  check('Cmd + in the page zooms the page only', (await zoomed(1.1)) && Math.abs((await appZoom()) - 1) < 0.001)
  await key('0')
  check('Cmd 0 puts it back', await zoomed(1))
  const wheel = (deltaY, modifiers) => app.evaluate(({ BrowserWindow }, [d, m]) => {
    const v = BrowserWindow.getAllWindows()[0].contentView.children[0]
    const b = v.getBounds()
    v.webContents.sendInputEvent({ type: 'mouseWheel', x: b.width >> 1, y: b.height >> 1, deltaX: 0, deltaY: d, modifiers: m })
  }, [deltaY, modifiers])
  await wheel(120, [mod])
  check('Cmd and the wheel zoom the page too', await zoomed(1.1))
  await page.locator('.br-zoom-pct').click()
  await zoomed(1)

  // ── what lies over the window ──
  const area = async () => { const v = await view(); return (v.width ?? 0) * (v.height ?? 0) }
  await page.locator('.topbar').click({ position: { x: 500, y: 6 } })
  for (const [name, open] of [
    ['the search', () => page.keyboard.press('Meta+k')],
    ['the settings', () => page.getByRole('button', { name: 'Settings' }).click()],
    ['a new project', () => page.locator('.topbar .btn-primary').click()],
  ]) {
    await open()
    const away = await until(async () => (await area()) === 0)
    await page.keyboard.press('Escape')
    check(`${name} is over the page, and the page comes back after it`, away && (await until(async () => (await area()) > 0)))
  }

  // ── the browser of the user ──
  const where = async (value) => {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.locator('.settings-menu label', { hasText: 'Web pages open in' }).locator('select').selectOption(value)
    await page.keyboard.press('Escape')
    await until(async () => JSON.parse(await fs.readFile(path.join(ud, 'preferences.json'), 'utf8').catch(() => '{}')).browserOutside === (value === 'outside'))
  }
  await where('outside')
  const before = hits
  await hand(`${SITE}/four`)
  check('with "My own browser", a page of an agent goes there', await until(async () => (await outside()) === `${SITE}/four`), await outside())
  check('the tab keeps its page, and the app says where the page went', hits === before && (await page.locator('.toast', { hasText: /default browser/ }).waitFor().then(() => true, () => false)))
  await go(`${SITE}/five`)
  check('the address bar still loads in the tab', await shows('/five'))
  await where('app')
  await hand(`${SITE}/six`)
  check('with "The Browser tab", a page of an agent loads in the tab', (await shows('/six')) && (await outside()) === `${SITE}/four`)
  check('no error in the window', !errors.length, errors.join(' | ').slice(0, 300))
} catch (error) {
  check('the check ran to its end', false, String(error.message).split('\n').slice(0, 3).join(' '))
} finally {
  await app?.close().catch(() => {})
  server.closeAllConnections()
  server.close()
  await removeFixture(fx)
  await fs.rm(ud, { recursive: true, force: true })
}
end()
