// The app icon. Drawn once as SVG, rendered at every size the platforms want.
// The glyph is the lane: four segments of a board, stacked into a mark.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7A6BFF"/><stop offset="0.55" stop-color="#6B5CFF"/>
      <stop offset="1" stop-color="#4A39D6"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.22"/>
      <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="14" stdDeviation="22" flood-color="#1B1246" flood-opacity="0.35"/>
    </filter>
  </defs>
  <rect width="1024" height="1024" rx="228" fill="url(#bg)"/>
  <rect width="1024" height="1024" rx="228" fill="url(#sheen)"/>
  <g filter="url(#soft)">
    <!-- the lane: done, in review, building, to do -->
    <rect x="188" y="322" width="300" height="86" rx="43" fill="#17C4A0"/>
    <rect x="512" y="322" width="146" height="86" rx="43" fill="#FFB020"/>
    <rect x="188" y="469" width="470" height="86" rx="43" fill="#FFFFFF" opacity="0.95"/>
    <rect x="188" y="616" width="222" height="86" rx="43" fill="#FFFFFF" opacity="0.45"/>
    <circle cx="754" cy="365" r="44" fill="#17C4A0"/>
    <circle cx="754" cy="365" r="78" fill="none" stroke="#17C4A0" stroke-opacity="0.42" stroke-width="14"/>
  </g>
</svg>`;

const out = path.resolve('resources');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.svg'), SVG.trim());

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.setContent(`<body style="margin:0;background:transparent">${SVG}</body>`);
await page.screenshot({ path: path.join(out, 'icon.png'), omitBackground: true });

// macOS wants an .icns built from an iconset of every size.
if (process.platform === 'darwin') {
  const set = path.join(out, 'icon.iconset');
  fs.rmSync(set, { recursive: true, force: true });
  fs.mkdirSync(set);
  for (const size of [16, 32, 64, 128, 256, 512, 1024]) {
    await page.setViewportSize({ width: size, height: size });
    await page.screenshot({ path: path.join(set, `icon_${size}x${size}.png`), omitBackground: true });
    if (size <= 512) fs.copyFileSync(
      path.join(set, `icon_${size}x${size}.png`),
      path.join(set, `icon_${size / 2 || 16}x${size / 2 || 16}@2x.png`),
    );
  }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', path.join(out, 'icon.icns')]);
  fs.rmSync(set, { recursive: true, force: true });
}
await browser.close();
console.log('icon written to resources/');
