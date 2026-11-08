// How far the dock terminal scrolls for a given wheel movement. A native terminal moves one
// line for each line-height of pixels the wheel travels. This prints the lines the herdr pane
// really moved for a trackpad swipe and for mouse-wheel notches, against that native count.
import { _electron as electron } from 'playwright'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'
import { stopSession } from './_fixture.mjs'

const ROOT = process.cwd()
const project = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ws-')))
const ud = await fs.mkdtemp(path.join(os.tmpdir(), 'ws-ud-'))
await fs.writeFile(path.join(ud, 'projects.json'), JSON.stringify([{
  id: crypto.createHash('sha1').update(project).digest('hex').slice(0, 10),
  name: path.basename(project), path: project, kind: 'develop', color: '#6B5CFF', addedAt: Date.now(),
}]))

const app = await electron.launch({ args: [ROOT], env: { ...process.env, HARNESS_E2E: '1', HARNESS_USER_DATA: ud } })
let failed = false
try {
  const page = await app.firstWindow()
  await page.waitForSelector('.lane', { timeout: 15000 })
  await page.waitForTimeout(1000)
  await page.click('.lane-head')
  await page.click('.drawer-actions .btn-primary')
  await page.waitForSelector('.dock .xterm', { timeout: 15000 })
  await page.waitForTimeout(3000)
  await page.locator('.dock .term-host').click()
  await page.keyboard.type('clear; seq -f "row%g" 1 600', { delay: 5 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(2500)

  // The first "rowN" on screen tells where the view is. The bottom line can be the prompt.
  const bottomRow = async () => {
    const text = await page.locator('.dock .xterm-screen').innerText()
    const rows = [...text.matchAll(/row(\d+)/g)].map((m) => Number(m[1]))
    return rows.length ? Math.min(...rows) : NaN
  }
  const cellPx = await page.evaluate(() => {
    const r = document.querySelector('.dock .xterm-rows > div')
    return r ? r.getBoundingClientRect().height : NaN
  })
  const host = await page.locator('.dock .term-host').boundingBox()
  await page.mouse.move(host.x + host.width / 2, host.y + host.height / 2)

  const measure = async (label, steps, deltaY, gap) => {
    const before = await bottomRow()
    const t0 = Date.now()
    for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, deltaY); await page.waitForTimeout(gap) }
    await page.waitForTimeout(800)
    const after = await bottomRow()
    const moved = before - after
    const native = Math.round((steps * Math.abs(deltaY)) / cellPx)
    console.log(`${label}: moved ${moved} lines, native ${native} lines (${(moved / native).toFixed(2)}x), ${Date.now() - t0 - 800} ms`)
    return { moved, native }
  }

  console.log(`cell height ${cellPx.toFixed(1)} px`)
  // A trackpad sends many small pixel deltas; a mouse wheel sends fewer, larger ones.
  const pad = await measure('trackpad swipe 40 x 6 px', 40, -6, 16)
  await page.keyboard.press('q').catch(() => {})
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 400)
  await page.waitForTimeout(800)
  const mouse = await measure('mouse 4 notches x 100 px', 4, -100, 60)
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 400)
  await page.waitForTimeout(800)
  // A fast trackpad flick sends events over 50 px, which xterm treats as a mouse.
  const flick = await measure('fast trackpad flick 12 x 70 px', 12, -70, 16)
  // Herdr moves 3 lines a report, so a count can sit up to 3 lines under native.
  failed = [pad, mouse, flick].some((m) => !(m.moved >= m.native - 3))
} finally {
  await app.close().catch(() => {})
  await stopSession(project)
  await fs.rm(ud, { recursive: true, force: true })
  await fs.rm(project, { recursive: true, force: true })
}
console.log(failed ? 'FAIL the dock terminal scrolls slower than a native terminal' : 'ok the dock terminal scrolls at native speed')
process.exit(failed ? 1 : 0)
