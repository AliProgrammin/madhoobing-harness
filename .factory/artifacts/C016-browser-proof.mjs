import { spawn, execFile } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
const run = promisify(execFile);
const url = 'https://d34gensxckzcy7.cloudfront.net/login';
const expected = process.env.PROOF_TITLE;
const destination = process.env.PROOF_DEST;
if (!['Orbit2', 'Orbit1', 'Orbit'].includes(expected) || !/^\/tmp\/C0(16|19)-/.test(destination ?? '')) throw new Error('Invalid proof target');
const profile = await mkdtemp(tmpdir() + '/C016-chrome-');
let browser, socket, xvfb;
let seq = 0;
const pending = new Map();
function rpc(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timed out')); }, 20000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
try {
  xvfb = spawn('Xvfb', ['-displayfd', '1', '-screen', '0', '1280x900x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const display = await new Promise((resolve, reject) => {
    let output = '';
    xvfb.stdout.on('data', chunk => { output += chunk; if (output.includes('\n')) resolve(':' + output.trim()); });
    xvfb.once('error', reject);
    xvfb.once('exit', code => reject(new Error('Xvfb exited: ' + code)));
  });
  browser = spawn('/home/ubuntu/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',
    ['--no-sandbox', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
     '--disable-dev-shm-usage', '--remote-debugging-port=0', '--window-size=1280,900',
     '--window-position=0,0', '--user-data-dir=' + profile, url],
    { env: { ...process.env, DISPLAY: display }, stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    let output = '';
    browser.stderr.on('data', chunk => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) resolve(match[1]);
    });
    browser.once('error', reject);
    browser.once('exit', code => reject(new Error('Chrome exited: ' + code)));
  });
  const base = new URL(endpoint);
  let target;
  const deadline = Date.now() + 60000;
  while (!target && Date.now() < deadline) {
    const pages = await (await fetch('http://' + base.host + '/json/list')).json();
    target = pages.find(p => p.type === 'page' && p.url === url);
    if (!target) await new Promise(resolve => setTimeout(resolve, 200));
  }
  if (!target) throw new Error('Production page did not open');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const response = JSON.parse(event.data);
    const entry = pending.get(response.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(response.id);
    if (response.error) entry.reject(new Error(response.error.message));
    else entry.resolve(response.result);
  };
  let page;
  do {
    const result = await rpc('Runtime.evaluate', { expression: '({title:document.title,url:location.href,state:document.readyState,text:document.body.innerText})', returnByValue: true });
    page = result.result.value;
    if (page?.state === 'complete' && page.title === 'Sign in — ' + expected && page.text.includes(expected)) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  } while (Date.now() < deadline);
  if (page?.title !== 'Sign in — ' + expected || page.state !== 'complete') throw new Error('Wrong production title: ' + JSON.stringify(page));
  await rpc('Runtime.evaluate', { expression: 'document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))', awaitPromise: true });
  await run('scrot', ['--silent', destination], { env: { ...process.env, DISPLAY: display } });
  console.log(JSON.stringify({ screenshot: destination, url: page.url, title: page.title, browserChrome: true }));
} finally {
  for (const entry of pending.values()) clearTimeout(entry.timer);
  socket?.close();
  browser?.kill('SIGTERM');
  xvfb?.kill('SIGTERM');
}
