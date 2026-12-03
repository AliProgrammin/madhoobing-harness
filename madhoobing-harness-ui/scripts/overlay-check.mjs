// The embedded browser is a native view above the renderer, so anything drawn over the app
// is invisible until the page steps aside.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = process.cwd()
const fx = await makeFixture(ROOT)
const project = fx.dir
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'ov-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: fx.name, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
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
await page.screenshot({ path: '../.factory/artifacts/e2e/24-overlay.png' })

await page.keyboard.press('Escape')
await page.waitForTimeout(1200)
check('closing it brings the page back', (await previewSize()) > 0)

// ── artifacts: filters and the viewer, working on the same list ─────────────
await page.click('.tab:has-text("Artifacts")')
await page.waitForTimeout(1500)

const rows = '.arts-split .tnode:not(.agroup)'
const cards = await page.locator(rows).count()
check('artifacts are listed', cards > 1, `${cards}`)

// Narrowing to images and counting again
await page.click('.filters .fbtn:has-text("Images")')
await page.waitForTimeout(500)
const images = await page.locator(rows).count()
check('a filter narrows the shelf', images > 0 && images <= cards, `${images} of ${cards}`)

// Opening one shows it in the pane beside the list
const first = page.locator(rows).first()
const name = await first.getAttribute('title')
await first.click()
await page.waitForTimeout(600)
check('the viewer shows the one you picked', (await page.locator('.ed-head .chip').innerText()).trim() === name, name)
check('the picked row is marked', (await page.locator(`${rows}[aria-current="true"]`).count()) === 1)
await page.screenshot({ path: '../.factory/artifacts/e2e/25-artifacts.png' })

await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
await removeFixture(fx)
await fs.rm(ud, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} overlay checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
