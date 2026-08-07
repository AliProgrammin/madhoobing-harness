// One mark, drawn once, rendered everywhere: the app icon, the window icon, and the
// glyph in the top bar. The subject is the lane - a project's board as four segments,
// with the live agent dot beside it. That is the one idea this app is built on, so it
// is the thing worth putting on the icon.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/** The mark itself, on a 24 grid so it can also be used inline in the UI. */
export const MARK = `
<g>
  <rect x="2.5" y="4.5" width="12" height="3.6" rx="1.8" fill="var(--m-done, #17C4A0)"/>
  <rect x="15.6" y="4.5" width="5.9" height="3.6" rx="1.8" fill="var(--m-wait, #FFB020)"/>
  <rect x="2.5" y="10.2" width="19" height="3.6" rx="1.8" fill="var(--m-now, #FFFFFF)"/>
  <rect x="2.5" y="15.9" width="8.8" height="3.6" rx="1.8" fill="var(--m-todo, #FFFFFF)" opacity="0.45"/>
</g>`

const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#8375FF"/><stop offset="0.5" stop-color="#6B5CFF"/>
      <stop offset="1" stop-color="#4433CE"/>
    </linearGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.20"/>
      <stop offset="0.45" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <filter id="lift" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="14" stdDeviation="24" flood-color="#150E3D" flood-opacity="0.42"/>
    </filter>
  </defs>

  <rect width="1024" height="1024" rx="230" fill="url(#bg)"/>
  <rect width="1024" height="1024" rx="230" fill="url(#gloss)"/>

  <g filter="url(#lift)" fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round">
    <!-- The prompt: a shell caret. What you type into, and what an agent answers from. -->
    <path d="M330 372 L470 512 L330 652" stroke-width="74"/>
    <!-- The agents on the line, one still working. -->
    <path d="M566 652 H700" stroke-width="74" stroke-opacity="0.55"/>
  </g>
  <circle cx="762" cy="372" r="52" fill="#17C4A0"/>
  <circle cx="762" cy="372" r="92" fill="none" stroke="#17C4A0" stroke-opacity="0.45" stroke-width="16"/>
</svg>`

const out = path.resolve('resources')
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(path.join(out, 'icon.svg'), SVG.trim())

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
await page.setContent(`<body style="margin:0;background:transparent">${SVG}</body>`)
await page.screenshot({ path: path.join(out, 'icon.png'), omitBackground: true })

if (process.platform === 'darwin') {
  const set = path.join(out, 'icon.iconset')
  fs.rmSync(set, { recursive: true, force: true })
  fs.mkdirSync(set)
  for (const size of [16, 32, 64, 128, 256, 512, 1024]) {
    await page.setViewportSize({ width: size, height: size })
    await page.screenshot({ path: path.join(set, `icon_${size}x${size}.png`), omitBackground: true })
    if (size <= 512)
      fs.copyFileSync(
        path.join(set, `icon_${size}x${size}.png`),
        path.join(set, `icon_${size / 2 || 16}x${size / 2 || 16}@2x.png`),
      )
  }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', path.join(out, 'icon.icns')])
  fs.rmSync(set, { recursive: true, force: true })
}
await browser.close()
console.log('icon written to resources/')
