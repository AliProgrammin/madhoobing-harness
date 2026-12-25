// Project files come from a second port of the web host and dev-server previews from a third:
// two separate origins, each reached by an unguessable token in the path, with no login cookie.
// A files token opens one project. A page there loads its own images, CSS and scripts, and it
// cannot open the app's socket, act as the app, or read project files from the preview.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { spawn, type ChildProcess } from 'node:child_process'
import http from 'node:http'
import { existsSync, promises as fs } from 'node:fs'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import WebSocket from 'ws'
import { asProject } from './host'
import { chromium, type Browser } from 'playwright'

const APP = path.resolve(import.meta.dirname, '..')
const PORT = 8800 + Math.floor(Math.random() * 30) * 3
const CONTENT = PORT + 1
const PREVIEW = PORT + 2
const BASE = `http://127.0.0.1:${PORT}`
const CONTENT_BASE = `http://127.0.0.1:${CONTENT}`
const PREVIEW_BASE = `http://127.0.0.1:${PREVIEW}`
let base = ''
let server: ChildProcess
let dev: http.Server
let devPort = 0
let cookie = ''
let id = ''
let betaId = ''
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
// A page that tries to read each url in its query and shows what came back.
const THIEF = `<!doctype html><html><body><pre id="out">trying</pre><script>
const urls = JSON.parse(new URLSearchParams(location.search).get('u'))
;(async () => {
  const out = []
  for (const u of urls) {
    try {
      const r = await fetch(u, { credentials: 'include' })
      out.push(r.status + ' ' + (await r.text()))
    } catch (e) {
      out.push('ERR')
    }
  }
  document.getElementById('out').textContent = JSON.stringify(out)
})()
</script></body></html>`
// A page that shows, as its first script runs, the cookies it can read: what Interrogator sees.
const LOOK = `<!doctype html><html><body><pre id="out"></pre><script>
document.getElementById('out').textContent = document.cookie
</script></body></html>`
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
  asProject(path.join(projects, 'alpha'))
  await fs.mkdir(path.join(projects, 'alpha', '.harness', 'local'))
  await fs.mkdir(path.join(projects, 'alpha', '.factory'))
  await fs.mkdir(report)
  await fs.writeFile(path.join(report, 'page.html'), PROBE)
  await fs.writeFile(path.join(report, 'style.css'), CSS)
  await fs.writeFile(path.join(report, 'pic.png'), PNG)
  await fs.writeFile(path.join(projects, 'alpha', 'secret.txt'), 'ALPHA-PRIVATE')
  for (const own of ['.harness/local/credentials.md', '.factory/credentials.md']) await fs.writeFile(path.join(projects, 'alpha', own), 'SECRET-CREDS-ALPHA')
  await fs.mkdir(path.join(projects, 'alpha', '.git'))
  await fs.writeFile(path.join(projects, 'alpha', '.git', 'config'), 'GIT-CONFIG-ALPHA')
  asProject(path.join(projects, 'beta'))
  await fs.writeFile(path.join(projects, 'beta', 'secret.txt'), 'BETA-PRIVATE')
  await fs.mkdir(path.join(base, 'user'))

  // A project's dev server: the probe at any page path, and an asset at a root path.
  dev = http.createServer((req, res) => {
    const url = req.url ?? '/'
    if (url.endsWith('style.css')) return res.writeHead(200, { 'content-type': 'text/css' }).end(CSS)
    if (url.endsWith('pic.png')) return res.writeHead(200, { 'content-type': 'image/png' }).end(PNG)
    if (url === '/root-asset.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end('// root asset')
    if (url.startsWith('/thief')) return res.writeHead(200, { 'content-type': 'text/html' }).end(THIEF)
    if (url === '/look') return res.writeHead(200, { 'content-type': 'text/html' }).end(LOOK)
    if (url === '/setc')
      return res
        .writeHead(200, {
          'content-type': 'text/plain',
          'cache-control': 'max-age=3600',
          'set-cookie': ['harness_session=evil; Path=/', 'harness_preview=1.evil; Path=/', 'theirs=1; Path=/'],
        })
        .end('cookies set')
    res.writeHead(200, { 'content-type': 'text/html' }).end(PROBE)
  })
  await new Promise<void>((resolve) => dev.listen(0, '127.0.0.1', resolve))
  devPort = (dev.address() as AddressInfo).port

  server = spawn(
    path.join(APP, 'node_modules', '.bin', 'vite-node'),
    ['src/server/index.ts', '--', '--projects', projects, '--port', String(PORT), '--content-port', String(CONTENT), '--preview-port', String(PREVIEW)],
    { cwd: APP, env: { ...process.env, HARNESS_USER_DATA: path.join(base, 'user') }, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  await new Promise<void>((resolve, reject) => {
    let log = ''
    const read = (d: Buffer): void => {
      log += d
      if (log.includes(`127.0.0.1:${PORT}`) && log.includes(`127.0.0.1:${CONTENT}`) && log.includes(`127.0.0.1:${PREVIEW}`)) resolve()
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
  const list = (await call('projects:list')).data as { name: string; id: string }[]
  id = list.find((p) => p.name === 'alpha')!.id
  betaId = list.find((p) => p.name === 'beta')!.id
  const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
  const executablePath = process.env.BRAVE_BIN || (existsSync(brave) ? brave : undefined)
  browser = await chromium.launch({ executablePath })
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
  })

  it('refuses a request with the token missing or wrong', async () => {
    const url = await pageUrl()
    const token = new URL(url).pathname.split('/')[1]
    const wrong = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a')
    expect((await fetch(`${CONTENT_BASE}/files/${id}/report/page.html`)).status).toBe(403)
    expect((await fetch(url.replace(token, wrong))).status).toBe(403)
    expect((await fetch(`${CONTENT_BASE}/`)).status).toBe(403)
    expect((await fetch(`${PREVIEW_BASE}/${wrong}/preview/${devPort}/`)).status).toBe(403)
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
    expect(url).toBe(`${PREVIEW_BASE}/${token}/preview/${devPort}/page.html`)
    const res = await fetch(url)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('id="ws"')
    const remembered = res.headers.getSetCookie().find((c) => c.startsWith('harness_preview='))!
    expect(remembered).toBeTruthy()
    const jar = remembered.split(';')[0]
    const root = await fetch(`${PREVIEW_BASE}/root-asset.js`, { headers: { cookie: jar } })
    expect(await root.text()).toBe('// root asset')
    expect((await fetch(`${PREVIEW_BASE}/root-asset.js`)).status).toBe(403)
    expect((await fetch(`${PREVIEW_BASE}/root-asset.js`, { headers: { cookie: `harness_preview=${devPort}` } })).status).toBe(403)
    // The files origin proxies nothing, even with the cookie.
    expect((await fetch(`${CONTENT_BASE}/root-asset.js`, { headers: { cookie: jar } })).status).toBe(403)
    // A port the app was never told about stays closed.
    expect((await fetch(`${PREVIEW_BASE}/${token}/preview/1/`)).status).toBe(403)
  })

  it('never proxies the app or its own two other origins', async () => {
    for (const port of [PORT, CONTENT, PREVIEW]) {
      await call('preview:navigate', `http://localhost:${port}/`)
      const url = (await call('preview:current')).data as string
      const token = new URL(url).pathname.split('/')[1]
      expect((await fetch(`${PREVIEW_BASE}/${token}/preview/${port}/`, { headers: { cookie } })).status).toBe(403)
    }
  })

  it('serves no preview on the files origin and no file on the preview origin', async () => {
    const file = await pageUrl()
    const fileToken = new URL(file).pathname.split('/')[1]
    await call('preview:navigate', `http://localhost:${devPort}/page.html`)
    const preview = (await call('preview:current')).data as string
    const previewToken = new URL(preview).pathname.split('/')[1]
    expect(previewToken).not.toBe(fileToken)
    expect((await fetch(`${CONTENT_BASE}/${fileToken}/preview/${devPort}/page.html`)).status).toBe(403)
    expect((await fetch(`${CONTENT_BASE}/${previewToken}/preview/${devPort}/page.html`)).status).toBe(403)
    expect((await fetch(`${PREVIEW_BASE}/${previewToken}/files/${id}/secret.txt`)).status).toBe(404)
    expect((await fetch(`${PREVIEW_BASE}/${fileToken}/files/${id}/secret.txt`)).status).toBe(403)
  })

  it('a files token opens its own project and no other', async () => {
    const alphaUrl = (await call('files:frame', id, 'secret.txt')).data as string
    const betaUrl = (await call('files:frame', betaId, 'secret.txt')).data as string
    const alphaToken = new URL(alphaUrl).pathname.split('/')[1]
    const betaToken = new URL(betaUrl).pathname.split('/')[1]
    expect(alphaToken).not.toBe(betaToken)
    expect(await (await fetch(alphaUrl)).text()).toBe('ALPHA-PRIVATE')
    expect(await (await fetch(betaUrl)).text()).toBe('BETA-PRIVATE')
    const crossed = await fetch(`${CONTENT_BASE}/${alphaToken}/files/${betaId}/secret.txt`)
    expect(crossed.status).toBe(403)
    expect(await crossed.text()).not.toContain('BETA-PRIVATE')
  })

  it('never serves the credentials file or anything under .git', async () => {
    const own = (await call('files:frame', id, 'secret.txt')).data as string
    const prefix = own.slice(0, own.indexOf('/secret.txt'))
    for (const rel of ['.harness/local/credentials.md', '.factory/credentials.md', '.git/config', '.git/../.git/config', '.harness/./local/credentials.md', '.GIT/config', '.harness/LOCAL/CREDENTIALS.md']) {
      const res = await fetch(`${prefix}/${rel.split('/').map(encodeURIComponent).join('/')}`)
      expect([403, 404], rel).toContain(res.status)
      expect(await res.text()).not.toMatch(/SECRET-CREDS|GIT-CONFIG/)
    }
    // An encoded slash reaches the route as one path, and is refused the same way.
    expect(await (await fetch(`${prefix}/.git%2Fconfig`)).text()).not.toContain('GIT-CONFIG')
    expect(await (await fetch(`${prefix}/.harness%2Flocal%2Fcredentials.md`)).text()).not.toContain('SECRET-CREDS')
    // The app still hands out no url for them that works.
    expect((await call('files:frame', id, '.harness/local/credentials.md')).ok).toBe(false)
  })

  it('drops a cookie from the dev server that names the session or the preview cookie', async () => {
    await call('preview:navigate', `http://localhost:${devPort}/setc`)
    const url = (await call('preview:current')).data as string
    const res = await fetch(url)
    expect(await res.text()).toBe('cookies set')
    const set = res.headers.getSetCookie()
    expect(set.some((c) => c.startsWith('harness_session='))).toBe(false)
    expect(set.some((c) => c.includes('evil'))).toBe(false)
    expect(set.some((c) => c.startsWith('theirs=1'))).toBe(true)
    // The cookie the proxy sets itself stays.
    expect(set.some((c) => /^harness_preview=\d+\./.test(c))).toBe(true)
    // A root path that goes through the preview cookie drops them too.
    const jar = set.find((c) => c.startsWith('harness_preview='))!.split(';')[0]
    const root = await fetch(`${PREVIEW_BASE}/setc`, { headers: { cookie: jar } })
    expect(root.headers.getSetCookie().map((c) => c.split('=')[0])).toEqual(['theirs'])
  })

  it('gives a preview page the Interrogator settings cookies before its first script runs', async () => {
    await call('preview:navigate', `http://localhost:${devPort}/look`)
    const url = (await call('preview:current')).data as string
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto(url)
    const first = (await page.locator('#out').textContent())!.split('; ')
    expect(first).toEqual(
      expect.arrayContaining(['interrogator-plan-look-v2=resolved', 'interrogator-plan-look-choice-resolved=true', 'interrogator-grid-enabled=false']),
    )
    // A setting the user changed in the page stays: the proxy sets only a missing cookie.
    await page.evaluate(() => (document.cookie = 'interrogator-grid-enabled=true; path=/'))
    await page.reload()
    expect(await page.locator('#out').textContent()).toContain('interrogator-grid-enabled=true')
    await context.close()
  })

  it('sends Cache-Control: no-store on file and preview responses', async () => {
    expect((await fetch(await pageUrl())).headers.get('cache-control')).toBe('no-store')
    await call('preview:navigate', `http://localhost:${devPort}/setc`)
    const url = (await call('preview:current')).data as string
    const res = await fetch(url)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const jar = res.headers.getSetCookie().find((c) => c.startsWith('harness_preview='))!.split(';')[0]
    expect((await fetch(`${PREVIEW_BASE}/setc`, { headers: { cookie: jar } })).headers.get('cache-control')).toBe('no-store')
    expect((await fetch(`${CONTENT_BASE}/nothing`)).headers.get('cache-control')).toBe('no-store')
    expect((await fetch(`${PREVIEW_BASE}/nothing`)).headers.get('cache-control')).toBe('no-store')
  })
})

describe('sign out', () => {
  async function session(): Promise<string> {
    const res = await fetch(`${BASE}/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password: 'a long password' }),
    })
    return res.headers.getSetCookie()[0].split(';')[0]
  }
  const signedIn = async (c: string): Promise<boolean> =>
    (await fetch(`${BASE}/login`, { headers: { cookie: c }, redirect: 'manual' })).status === 302

  it('refuses /logout from a page on another origin, and the session stays', async () => {
    const c = await session()
    for (const origin of [CONTENT_BASE, PREVIEW_BASE, 'null', 'https://evil.example']) {
      const res = await fetch(`${BASE}/logout`, { method: 'POST', redirect: 'manual', headers: { cookie: c, origin } })
      expect(res.status, origin).toBe(403)
      expect(await signedIn(c)).toBe(true)
    }
  })

  it('signs out from the app origin', async () => {
    const c = await session()
    const res = await fetch(`${BASE}/logout`, { method: 'POST', redirect: 'manual', headers: { cookie: c, origin: BASE } })
    expect(res.status).toBe(302)
    expect(await signedIn(c)).toBe(false)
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

  // verify-B047 finding 1: a dev-server page held the token and read every project's files.
  it('a dev-server page through the preview reads no project file, its own or another', async () => {
    const own = (await call('files:frame', id, 'secret.txt')).data as string
    const fileToken = new URL(own).pathname.split('/')[1]
    await call('preview:navigate', `http://localhost:${devPort}/thief`)
    const url = (await call('preview:current')).data as string
    const previewToken = new URL(url).pathname.split('/')[1]
    // What a page there could try: its own origin under its own token, a root path that the
    // preview cookie sends on, and the files origin - even with a files token it got somehow.
    const tries = [
      `/${previewToken}/files/${id}/secret.txt`,
      `/${previewToken}/files/${betaId}/secret.txt`,
      `/${previewToken}/files/${id}/.harness/local/credentials.md`,
      `/files/${id}/secret.txt`,
      `/${fileToken}/files/${id}/secret.txt`,
      `${CONTENT_BASE}/${previewToken}/files/${id}/secret.txt`,
      `${CONTENT_BASE}/${fileToken}/files/${id}/secret.txt`,
      `${CONTENT_BASE}/${fileToken}/files/${id}/.harness/local/credentials.md`,
      `${CONTENT_BASE}/${fileToken}/files/${betaId}/secret.txt`,
      // The control: a url the page may read, so a fetch that fails is the rule, not the page.
      `/${previewToken}/preview/${devPort}/root-asset.js`,
    ]
    const context = await browser.newContext()
    const [name, value] = cookie.split('=')
    await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await context.newPage()
    await page.goto(`${url}?u=${encodeURIComponent(JSON.stringify(tries))}`)
    await page.waitForFunction(() => document.getElementById('out')?.textContent !== 'trying', null, { timeout: 15_000 })
    const out = JSON.parse((await page.locator('#out').textContent()) ?? '[]') as string[]
    await context.close()
    expect(out.pop()).toBe('200 // root asset')
    expect(out).toHaveLength(tries.length - 1)
    for (const got of out) expect(got).not.toMatch(/PRIVATE|SECRET-CREDS/)
  }, 30_000)
})
