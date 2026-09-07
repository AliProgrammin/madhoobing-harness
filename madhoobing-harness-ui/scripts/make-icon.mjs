// The app icon, the window icon and the Dock icon come from one source: the pixel octopus in
// resources/icon-source.png, generated with the Codex image tool and picked by the user on
// 2026-09-05 (ticket F036). This script puts it in the macOS icon shape - a rounded square,
// edge to edge - and renders every size the platforms ask for.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const source = fs.readFileSync(path.resolve('resources/icon-source.png'))
const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <clipPath id="shape"><rect width="1024" height="1024" rx="230"/></clipPath>
  </defs>
  <image href="data:image/png;base64,${source.toString('base64')}" width="1024" height="1024"
    preserveAspectRatio="xMidYMid slice" clip-path="url(#shape)"/>
</svg>`

const out = path.resolve('resources')
fs.mkdirSync(out, { recursive: true })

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
// The mark in the app's top bar and the browser tab's favicon are the octopus's head alone:
// at 24 pixels the whole scene is a purple blob, the visor and eyes still read. The crop is
// the head in source pixels, rounded so the CSS radius on the 24 pixel mark matches its edge.
const HEAD = { x: 370, y: 165, size: 520, rx: 152 }
const MARK = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${HEAD.x} ${HEAD.y} ${HEAD.size} ${HEAD.size}" width="100%" height="100%">
  <defs>
    <clipPath id="head"><rect x="${HEAD.x}" y="${HEAD.y}" width="${HEAD.size}" height="${HEAD.size}" rx="${HEAD.rx}"/></clipPath>
  </defs>
  <image href="data:image/png;base64,${source.toString('base64')}" width="1254" height="1254" clip-path="url(#head)"/>
</svg>`
for (const [file, size] of [
  ['src/renderer/src/assets/mark.png', 128],
  ['src/renderer/public/favicon.png', 64],
]) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true })
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<body style="margin:0;background:transparent">${MARK}</body>`)
  await page.screenshot({ path: path.resolve(file), omitBackground: true })
}
await browser.close()
console.log('icon written to resources/, mark and favicon written to src/renderer/')
