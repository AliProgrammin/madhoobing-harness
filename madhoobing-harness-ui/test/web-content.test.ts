// Project files and dev-server previews come from a second port of the web host: a separate
// origin, reached by an unguessable token in the path, with no login cookie. A page there
// loads its own images, CSS and scripts, and it cannot open the app's socket or act as the app.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { spawn, type ChildProcess } from 'node:child_process'
import http from 'node:http'
import { promises as fs } from 'node:fs'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import WebSocket from 'ws'
import { chromium, type Browser } from 'playwright'

const APP = path.resolve(import.meta.dirname, '..')
const PORT = 8800 + Math.floor(Math.random() * 45) * 2
const CONTENT = PORT + 1
const BASE = `http://127.0.0.1:${PORT}`
const CONTENT_BASE = `http://127.0.0.1:${CONTENT}`
let base = ''
let server: ChildProcess
let dev: http.Server
let devPort = 0
let cookie = ''
let id = ''
let browser: Browser

// A page that shows whether its relative assets loaded and whether it reached the app's /ws.
const PROBE = `<!doctype html><html><head><title>probe</title><link rel="stylesheet" href="style.css"></head>
<body><img id="pic" src="pic.png"><p class="styled">styled</p><b id="ws">trying</b><script>
const show = (t) => (document.getElementById('ws').textContent = t)
const host = new URLSearchParams(location.search).get('app') || location.host
try {
  const ws = new WebSocket('ws://' + host + '/ws')
  ws.onopen = () => show('OPEN')
  ws.onerror = () => show('REFUSED')
} catch (e) { show('REFUSED') }
</script></body></html>`
const CSS = '.styled{color:rgb(0, 170, 0)}'
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

function socket(url: string, origin: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { cookie, origin } })
    ws.once('open', () => resolve(ws))
    ws.once('unexpected-response', (_req, res) => reject(new Error(String(res.statusCode))))
    ws.once('error', reject)
  })
}

let next = 1
function call(channel: string, ...args: unknown[]): Promise<any> {
  return socket(`ws://127.0.0.1:${PORT}/ws`, BASE).then(
    (ws) =>
      new Promise((resolve) => {
        const n = next++
        ws.on('message', (raw) => {
          const msg = JSON.parse(String(raw))
          if (msg.id !== n) return
          ws.close()
          resolve(msg)
        })
        ws.send(JSON.stringify({ id: n, channel, args }))
      }),
  )
}

beforeAll(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'hw-content-'))
  const projects = path.join(base, 'projects')
  const report = path.join(projects, 'alpha', 'report')
  await fs.mkdir(path.join(projects, 'alpha', '.factory', 'tickets', 'todo'), { recursive: true })
  await fs.mkdir(report)
  await fs.writeFile(path.join(report, 'page.html'), PROBE)
  await fs.writeFile(path.join(report, 'style.css'), CSS)
  await fs.writeFile(path.join(report, 'pic.png'), PNG)
  await fs.mkdir(path.join(base, 'user'))

  // A project's dev server: the probe at any page path, and an asset at a root path.
  dev = http.createServer((req, res) => {
    const url = req.url ?? '/'
    if (url.endsWith('style.css')) return res.writeHead(200, { 'content-type': 'text/css' }).end(CSS)
    if (url.endsWith('pic.png')) return res.writeHead(200, { 'content-type': 'image/png' }).end(PNG)
    if (url === '/root-asset.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end('// root asset')
    res.writeHead(200, { 'content-type': 'text/html' }).end(PROBE)
  })
  await new Promise<void>((resolve) => dev.listen(0, '127.0.0.1', resolve))
  devPort = (dev.address() as AddressInfo).port

  server = spawn(
    path.join(APP, 'node_modules', '.bin', 'vite-node'),
    ['src/server/index.ts', '--', '--projects', projects, '--port', String(PORT), '--content-port', String(CONTENT)],
    { cwd: APP, env: { ...process.env, HARNESS_USER_DATA: path.join(base, 'user') }, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  await new Promise<void>((resolve, reject) => {
    let log = ''
    const read = (d: Buffer): void => {
      log += d
      if (log.includes(`127.0.0.1:${PORT}`) && log.includes(`127.0.0.1:${CONTENT}`)) resolve()
    }
    server.stdout!.on('data', read)
    server.stderr!.on('data', read)
    server.once('exit', () => reject(new Error(log)))
  })
  const token = (await fs.readFile(path.join(base, 'user', 'setup-token'), 'utf8')).trim()
  const setup = await fetch(`${BASE}/setup`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token, password: 'a long password' }),
  })
  cookie = setup.headers.getSetCookie()[0].split(';')[0]
  id = (await call('projects:list')).data.find((p: { name: string }) => p.name === 'alpha').id
  browser = await chromium.launch()
}, 60_000)

afterAll(async () => {
  await browser?.close()
  server?.kill('SIGTERM')
  dev?.close()
  await fs.rm(base, { recursive: true, force: true })
})

async function pageUrl(): Promise<string> {
  const r = await call('files:frame', id, 'report/page.html')
  expect(r.ok).toBe(true)
  return r.data
}

describe('the content origin', () => {
  it('hands out project files on the second port, under a long token, with no cookie needed', async () => {
    const url = await pageUrl()
    expect(url.startsWith(`${CONTENT_BASE}/`)).toBe(true)
    const token = new URL(url).pathname.split('/')[1]
    expect(token.length).toBeGreaterThanOrEqual(32)
    expect(url).toContain(`/files/${id}/report/page.html`)
    const res = await fetch(url)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('id="ws"')
    for (const [name, type] of [['pic.png', 'image/png'], ['style.css', 'text/css']]) {
      const asset = await fetch(new URL(name, url))
      expect(asset.status).toBe(200)
      expect(asset.headers.get('content-type')).toContain(type)
    }
    // Every channel that hands out a file url hands out the same origin.
    const read = await call('files:read', id, 'report/pic.png')
    expect(read.data.url.startsWith(`${CONTENT_BASE}/${token}/files/`)).toBe(true)
    expect((await call('files:thumb', id, 'report/pic.png')).data.startsWith(`${CONTENT_BASE}/${token}/`)).toBe(true)
  })

  it('refuses a request with the token missing or wrong', async () => {
    const url = await pageUrl()
    const token = new URL(url).pathname.split('/')[1]
    const wrong = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a')
    expect((await fetch(`${CONTENT_BASE}/files/${id}/report/page.html`)).status).toBe(403)
    expect((await fetch(url.replace(token, wrong))).status).toBe(403)
    expect((await fetch(`${CONTENT_BASE}/`)).status).toBe(403)
    expect((await fetch(`${CONTENT_BASE}/${wrong}/preview/${devPort}/`)).status).toBe(403)
  })

  it('serves no project file and no preview on the app origin', async () => {
    const file = await fetch(`${BASE}/files/${id}/report/page.html`, { headers: { cookie } })
    expect(await file.text()).not.toContain('id="ws"')
    await call('preview:navigate', `http://localhost:${devPort}/page.html`)
    const preview = await fetch(`${BASE}/preview/${devPort}/page.html`, { headers: { cookie } })
    expect(await preview.text()).not.toContain('id="ws"')
  })

  it('refuses the app socket to the content origin, and has no socket of its own', async () => {
    await expect(socket(`ws://127.0.0.1:${PORT}/ws`, CONTENT_BASE)).rejects.toThrow('403')
    await expect(socket(`ws://127.0.0.1:${CONTENT}/ws`, CONTENT_BASE)).rejects.toThrow(/40[34]/)
    const url = await pageUrl()
    const token = new URL(url).pathname.split('/')[1]
    await expect(socket(`ws://127.0.0.1:${CONTENT}/${token}/ws`, CONTENT_BASE)).rejects.toThrow(/40[34]/)
  })

  it('proxies a dev server the app was told about, with its root-path assets', async () => {
    await call('preview:navigate', `http://localhost:${devPort}/page.html`)
    const url = (await call('preview:current')).data as string
    const token = new URL(url).pathname.split('/')[1]
    expect(url).toBe(`${CONTENT_BASE}/${token}/preview/${devPort}/page.html`)
    const res = await fetch(url)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('id="ws"')
    const remembered = res.headers.getSetCookie().find((c) => c.startsWith('harness_preview='))!
    expect(remembered).toBeTruthy()
    const jar = remembered.split(';')[0]
    const root = await fetch(`${CONTENT_BASE}/root-asset.js`, { headers: { cookie: jar } })
    expect(await root.text()).toBe('// root asset')
    expect((await fetch(`${CONTENT_BASE}/root-asset.js`)).status).toBe(403)
    expect((await fetch(`${CONTENT_BASE}/root-asset.js`, { headers: { cookie: `harness_preview=${devPort}` } })).status).toBe(403)
    // A port the app was never told about stays closed.
    expect((await fetch(`${CONTENT_BASE}/${token}/preview/1/`)).status).toBe(403)
  })

  it('never proxies the app or the content origin itself', async () => {
    for (const port of [PORT, CONTENT]) {
      await call('preview:navigate', `http://localhost:${port}/`)
      const url = (await call('preview:current')).data as string
      const token = new URL(url).pathname.split('/')[1]
      expect((await fetch(`${CONTENT_BASE}/${token}/preview/${port}/`, { headers: { cookie } })).status).toBe(403)
    }
  })
})

describe('a page on the content origin, in a real browser that holds the session cookie', () => {
  async function probe(url: string): Promise<{ ws: string; pic: number; color: string }> {
    const context = await browser.newContext()
    // The worst case: the browser is signed in to the app on the same host.
    const [name, value] = cookie.split('=')
    await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await context.newPage()
    await page.goto(`${url}?app=127.0.0.1:${PORT}`)
    await page.waitForFunction(() => document.getElementById('ws')?.textContent !== 'trying', null, { timeout: 10_000 })
    const out = {
      ws: (await page.locator('#ws').textContent()) ?? '',
      pic: await page.locator('#pic').evaluate((img: HTMLImageElement) => img.naturalWidth),
      color: await page.locator('.styled').evaluate((p) => getComputedStyle(p).color),
    }
    await context.close()
    return out
  }

  it('a project HTML file loads its relative image and CSS, and cannot open /ws', async () => {
    expect(await probe(await pageUrl())).toEqual({ ws: 'REFUSED', pic: 1, color: 'rgb(0, 170, 0)' })
  }, 30_000)

  it('a dev-server page through the preview cannot open /ws', async () => {
    await call('preview:navigate', `http://localhost:${devPort}/page.html`)
    const url = (await call('preview:current')).data as string
    expect(await probe(url)).toEqual({ ws: 'REFUSED', pic: 1, color: 'rgb(0, 170, 0)' })
  }, 30_000)
})
