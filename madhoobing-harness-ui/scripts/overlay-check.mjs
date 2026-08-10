// The embedded browser is a native view above the renderer, so anything drawn over the app
// is invisible until the page steps aside.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd(), LAB = path.resolve(ROOT, '..')
const project = path.join(LAB, 'project9-lxin-lklrg')
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'ov-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: 'project9-lxin-lklrg', path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const checks = []
const check = (n, pass, d = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`) }

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(1000)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.pj')
await page.click('.tab:has-text("Browser")')
await page.waitForTimeout(1500)

const previewSize = () =>
  app.evaluate(({ BrowserWindow }) => {
    const views = BrowserWindow.getAllWindows()[0].contentView.children
    const b = views[0]?.getBounds?.()
    return b ? b.width * b.height : 0
  })

check('the browser is showing', (await previewSize()) > 0)

await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k')
await page.waitForTimeout(900)
check('opening the palette hides the page behind it', (await previewSize()) === 0)
check('and the palette is actually rendered', (await page.locator('.palette').count()) === 1)
await page.screenshot({ path: '.factory/artifacts/e2e/24-overlay.png' })

await page.keyboard.press('Escape')
await page.waitForTimeout(1200)
check('closing it brings the page back', (await previewSize()) > 0)

// ── artifacts: filters and arrows, working on the same list ─────────────────
await page.click('.tab:has-text("Artifacts")')
await page.waitForTimeout(1500)

const cards = await page.locator('.art').count()
check('artifacts are listed', cards > 1, `${cards}`)

// Narrowing to images and counting again
await page.click('.filters .fbtn:has-text("Images")')
await page.waitForTimeout(500)
const images = await page.locator('.art').count()
check('a filter narrows the shelf', images > 0 && images <= cards, `${images} of ${cards}`)

// Opening one and walking it with the keyboard
await page.locator('.art').first().click()
await page.waitForSelector('.veil .pal-input', { timeout: 5000 })
const positionText = async () => (await page.locator('.veil .pal-input .mono').innerText()).trim()
check('the viewer says where you are', /1 of \d+/.test(await positionText()), await positionText())

await page.keyboard.press('ArrowRight')
await page.waitForTimeout(600)
check('right arrow moves to the next one', /2 of \d+/.test(await positionText()), await positionText())
await page.keyboard.press('ArrowLeft')
await page.waitForTimeout(600)
check('left arrow moves back', /1 of \d+/.test(await positionText()), await positionText())

const total = Number((await positionText()).split('of')[1].trim())
check('arrows walk the filtered list, not everything', total === images, `${total} vs ${images} shown`)
await page.screenshot({ path: '.factory/artifacts/e2e/25-artifacts.png' })
await page.keyboard.press('Escape')
await page.waitForTimeout(400)
check('escape closes the viewer', (await page.locator('.veil').count()) === 0)

await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
try { execFileSync('herdr', ['--session', 'project9-lxin-lklrg', 'server', 'stop'], { stdio: 'ignore' }) } catch {}
await fs.rm(ud, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} overlay checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
