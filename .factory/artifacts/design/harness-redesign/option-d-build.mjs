// Joins the option-d source parts into one self-contained HTML file.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('.', import.meta.url);
const read = n => readFileSync(new URL(n, dir), 'utf8');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Harness UI - option D, Arcade night</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
${read('option-d-src.css')}</style>
</head>
<body>
<div id="app">
  <header class="top" id="top"></header>
  <nav class="rail" id="rail" aria-label="Projects and agents"></nav>
  <main class="main">
    <section class="center" id="center" aria-label="Agent"></section>
    <aside class="sheet" id="sheet" aria-label="Side sheet" aria-hidden="true"></aside>
    <div class="strip" id="strip" role="toolbar" aria-label="Side sheets"></div>
  </main>
</div>
<div id="queue"></div>
<div id="palette"></div>
<div id="pop" role="menu"></div>
<dialog id="dlg"></dialog>
<div id="toasts"></div>
<div id="party"></div>
<script>
${read('option-d-src-1.js')}
${read('option-d-src-2.js')}</script>
</body>
</html>
`;
writeFileSync(new URL('option-d-arcade.html', dir), html);
console.log('wrote option-d-arcade.html', html.length, 'bytes');
