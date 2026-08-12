import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
const ROOT = process.cwd(), LAB = path.resolve(ROOT, '..')
const project = path.join(LAB, 'project9-lxin-lklrg'), session = 'project9-lxin-lklrg'
try { execFileSync('herdr', ['--session', session, 'server', 'stop'], { stdio: 'ignore' }) } catch {}
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'wh-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: session, path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now() }]))
const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })
await page.waitForTimeout(800)
await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.dock .xterm')
await page.waitForTimeout(4500)
await page.locator('.dock .term-host').click()
await page.keyboard.press('Escape')
await page.waitForTimeout(600)
await page.keyboard.type(' seq 1 300', { delay: 15 })
await page.keyboard.press('Enter')
await page.waitForTimeout(3500)
const scroll = () => JSON.parse(execFileSync('herdr', ['--session', session, 'pane', 'list'], { encoding: 'utf8' })).result.panes[0].scroll
console.log('before wheel:', JSON.stringify(scroll()))
const box = await page.locator('.dock .term-host').boundingBox()
for (let i = 0; i < 6; i++) {
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, -240)
  await page.waitForTimeout(220)
}
console.log('after wheel up:', JSON.stringify(scroll()))
console.log('xterm own viewport scrollTop:', await page.evaluate(() => document.querySelector('.dock .xterm-viewport')?.scrollTop))
await app.close().catch(() => {})
try { execFileSync('pkill', ['-9', '-f', path.join(ROOT, 'node_modules/electron/dist')], { stdio: 'ignore' }) } catch {}
try { execFileSync('herdr', ['--session', session, 'server', 'stop'], { stdio: 'ignore' }) } catch {}
await fs.rm(ud, { recursive: true, force: true })
