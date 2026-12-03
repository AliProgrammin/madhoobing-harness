// An image pasted or dropped on the desktop app's terminal is saved in the project and its
// path is typed into the prompt. Real app, real herdr, a synthetic paste and a synthetic drop.
import { _electron as electron } from 'playwright'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { makeFixture, removeFixture } from './_fixture.mjs'

const ROOT = process.cwd()
const fx = await makeFixture(ROOT)
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'paste-check-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(fx.dir).digest('hex').slice(0, 10),
  name: fx.session, path: fx.dir, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))
const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
const page = await app.firstWindow()
await page.waitForSelector('.lane', { timeout: 15000 })

let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`)
  if (!ok) failed++
}
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const send = (kind) =>
  page.locator(kind === 'paste' ? '.dock .xterm-helper-textarea' : '.dock .term-host').evaluate((target, [kind, b64]) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const dt = new DataTransfer()
    dt.items.add(new File([bytes], 'shot.png', { type: 'image/png' }))
    const ev = kind === 'paste'
      ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })
      : new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
    target.dispatchEvent(ev)
  }, [kind, PNG])
const pastedDir = path.join(fx.dir, '.factory', 'artifacts', 'pasted')
const files = () => fs.readdir(pastedDir).catch(() => [])
const shown = () => page.locator('.dock .xterm-screen').innerText()

await page.click('.lane-head')
await page.click('.drawer-actions .btn-primary')
await page.waitForSelector('.dock .xterm', { timeout: 15000 })
await page.waitForTimeout(3000)
await page.locator('.dock .term-host').click()
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

await page.keyboard.type(' ', { delay: 40 })
await page.waitForTimeout(500)
await send('paste')
await page.waitForTimeout(2500)
const day = new Date().toISOString().slice(0, 10)
check('a pasted image is saved as <day>-1.png under .factory/artifacts/pasted', (await files()).includes(`${day}-1.png`), (await files()).join(' '))
check('and its absolute path is typed into the terminal', (await shown()).replace(/[\s│]+/g, '').includes(`artifacts/pasted/${day}-1.png`), (await shown()).replace(/\s+/g, ' ').slice(-120))
await send('drop')
await page.waitForTimeout(2500)
check('a dropped image is the next number, <day>-2.png', (await files()).includes(`${day}-2.png`), (await files()).join(' '))
await page.keyboard.press('Control+U')
await app.close().catch(() => app.process().kill('SIGKILL'))
await removeFixture(fx)
console.log(`${3 - failed}/3 paste checks passed`)
process.exit(failed ? 1 : 0)
