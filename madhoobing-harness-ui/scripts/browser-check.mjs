import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'

const ROOT = process.cwd(), LAB = path.resolve(ROOT, '..')
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-'))
const p = path.join(LAB, 'madhoobing-harness-ui')
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(p).digest('hex').slice(0,10),
  name: 'madhoobing-harness-ui', path: p, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))
const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(1500)

// open the project, go to Browser, point it at a page that logs an error
await page.click('.lane-head'); await page.waitForTimeout(300)
await page.click('.drawer-actions .btn-primary'); await page.waitForSelector('.pj')
await page.click('.tab:has-text("Browser")'); await page.waitForTimeout(600)

const probe = path.join(ud, 'probe.html')
await fs.writeFile(probe, `<h1 id=t>Loaded</h1><script>console.error("boom from the page");console.warn("a warning")</script>`)
await page.fill('.url input', 'file://' + probe)
await page.press('.url input', 'Enter')
await page.waitForTimeout(2500)

const consoleText = await page.locator('.cons-body').innerText()
const urlShown = await page.inputValue('.url input')
const bounds = await page.evaluate(() => { const r = document.querySelector('.br-view').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) } })
console.log('address bar   :', urlShown.slice(-24))
console.log('viewport slot :', bounds.w + 'x' + bounds.h)
console.log('console shows :', JSON.stringify(consoleText.replace(/\s+/g,' ').slice(0, 140)))
await page.screenshot({ path: '.factory/artifacts/e2e/12-browser-live.png' })
await app.close().catch(()=>{})
try { execFileSync('pkill',['-9','-f',path.join(ROOT,'node_modules','electron','dist')],{stdio:'ignore'}) } catch {}
await fs.rm(ud, { recursive: true, force: true })
