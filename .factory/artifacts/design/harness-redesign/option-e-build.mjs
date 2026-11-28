// Puts option-e-app.js inline into option-e-mono.html, between the script tags.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('.', import.meta.url).pathname;
const html = readFileSync(dir + 'option-e-mono.html', 'utf8');
const js = readFileSync(dir + 'option-e-app.js', 'utf8');
const a = html.indexOf('<script>'), b = html.lastIndexOf('</script>');
if (a < 0 || b < 0) throw new Error('script tags not found');
writeFileSync(dir + 'option-e-mono.html', html.slice(0, a) + '<script>\n' + js + html.slice(b));
console.log('built', js.length, 'bytes of script');
