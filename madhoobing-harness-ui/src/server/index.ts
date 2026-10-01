// The web host: a Node server, with no Electron in the process, that serves the same page
// the desktop app shows and answers its calls over one WebSocket. Projects are the folders
// inside `--projects <dir>` that hold a `.factory/tickets/todo`; there is no folder dialog.
//
// The wire: a request is {id, channel, args} and its reply {id, ok, data|error}; a push
// from here is {event, payload}. Every channel in the core table is a request; the
// desktop-only channels get their web answers below.
import http from 'node:http'
import { createReadStream, promises as fs } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer, type WebSocket } from 'ws'
import { setHost } from '../core/host.js'
import { handlers, type Handler } from '../core/handlers.js'
import * as registry from '../core/registry.js'
import * as files from '../core/files.js'
import * as factoryApi from '../core/factory.js'
import * as terminal from '../core/terminal.js'
import { unwatchAll } from '../core/watch.js'
import { AuthStore, RateLimit, Sessions } from './auth.js'
import { loginPage, setupPage } from './pages.js'

const run = promisify(execFile)
const dir = path.dirname(fileURLToPath(import.meta.url))

/* ── arguments ─────────────────────────────────────────────────────────── */
function arg(name: string, fallback = ''): string {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}
const ROOT = path.resolve(arg('projects'))
const PORT = Number(arg('port', '8080'))
const HOST = arg('host', '127.0.0.1')
const SECURE_COOKIES = process.argv.includes('--secure-cookies')
// Behind a proxy that appends the visitor's address to x-forwarded-for (CloudFront does), the
// last entry is the honest one. Anywhere else the header is the visitor's own claim.
const TRUST_PROXY = process.argv.includes('--trust-proxy')
const USER_DATA = process.env.HARNESS_USER_DATA || path.join(os.homedir(), '.harness-ui')
if (!arg('projects')) {
  console.error('usage: node out/server/index.mjs --projects <dir> [--port 8080] [--host 127.0.0.1] [--secure-cookies] [--trust-proxy]')
  process.exit(2)
}
await fs.mkdir(ROOT, { recursive: true })
await fs.mkdir(USER_DATA, { recursive: true, mode: 0o700 })

/* ── the host ──────────────────────────────────────────────────────────── */
const sockets = new Set<WebSocket>()
function broadcast(event: string, payload?: unknown): void {
  const msg = JSON.stringify({ event, payload })
  for (const s of sockets) if (s.readyState === s.OPEN) s.send(msg)
}

/** Where the browser tab is meant to be: the page keeps a frame on it. A project's own
 *  dev server lives on the VM, so `http://localhost:<port>/x` is rewritten to
 *  `/preview/<port>/x` on this origin and proxied, which is how a phone reaches it.
 *  `told` is every port the app was told about this way - by a handoff from a project in
 *  the folder, or by the signed-in user in the address bar - and the only ports the proxy
 *  serves. A port that appears only in a request url is refused. */
let previewUrl = ''
const told = new Set<number>()
const LOCAL_URL = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::(\d+))?(\/.*)?$/i
function openInPreview(url: string): void {
  const local = LOCAL_URL.exec(url)
  if (local) {
    const port = Number(local[1] ?? 80)
    told.add(port)
    url = `/preview/${port}${local[2] || '/'}`
  }
  previewUrl = url
  broadcast('preview:open', url)
  broadcast('preview:url', url)
}

setHost({
  userData: USER_DATA,
  harnessCli: path.resolve(dir, '../../resources/harness/bin/factory.mjs'),
  node: process.execPath,
  nodeEnv: process.env,
  send: broadcast,
  openUrl: openInPreview,
})

/* ── the web answers to the desktop-only channels ──────────────────────── */
function insideRoot(target: string): string {
  const resolved = path.resolve(ROOT, target)
  if (path.dirname(resolved) !== ROOT) throw new Error(`Projects live in ${ROOT}, one folder each.`)
  return resolved
}

const GIT_URL = /^(https?:\/\/|ssh:\/\/|git@|file:\/\/)/

/** `git clone` into the projects folder, named after the repository. */
async function clone(url: string): Promise<string> {
  const name = url.replace(/\/+$/, '').split(/[/:]/).pop()!.replace(/\.git$/, '')
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) throw new Error('That URL has no repository name.')
  const dest = insideRoot(name)
  await fs.access(dest).then(
    () => Promise.reject(new Error(`${name} already exists in the projects folder.`)),
    () => undefined,
  )
  try {
    await run('git', ['clone', '--quiet', url, dest], { cwd: ROOT, timeout: 180_000 })
  } catch (err: any) {
    throw new Error(String(err?.stderr || err?.message || err).trim().split('\n').pop() || 'git clone failed')
  }
  return dest
}

async function project(id: string) {
  const p = await registry.get(id)
  if (!p) throw new Error('Unknown project')
  return p
}

function fileUrl(id: string, rel: string): string {
  return `/files/${id}/${rel.split(path.sep).map(encodeURIComponent).join('/')}`
}

/** `files.inside` refuses a path that resolves outside the project; this also refuses one
 *  that links outside it. The file must exist, which is true of anything served. */
async function realInside(root: string, rel: string): Promise<string> {
  const full = files.inside(root, rel)
  const [realRoot, realFull] = await Promise.all([fs.realpath(root), fs.realpath(full)])
  const between = path.relative(realRoot, realFull)
  if (between.startsWith('..') || path.isAbsolute(between)) throw new Error('That path is outside the project.')
  return realFull
}

function webHandlers(core: Record<string, Handler>): Record<string, Handler> {
  return {
    // The list is the folder: every project in it, whether the app or an agent made it.
    'projects:list': () => registry.scan(ROOT),
    'projects:add': async () => {
      const before = new Set((await registry.list()).map((p) => p.id))
      return (await registry.scan(ROOT)).find((p) => !before.has(p.id)) ?? null
    },
    'projects:scan': () => registry.scan(ROOT),
    'projects:pickFolder': () => ROOT,
    // A name is one folder in the projects folder: any `/`, `\` or `..` in it is refused.
    'projects:create': (_parent: string, name: string, kind: string, withSkills: string[] = []) => {
      if (/[\\/]|^\.\.?$/.test(name)) throw new Error('A project name is one folder name, with no / or \\.')
      insideRoot(name)
      return core['projects:create'](ROOT, name, kind, withSkills)
    },
    'projects:init': async (target: string, kind: string, withSkills: string[] = []) => {
      const made = GIT_URL.test(target) ? await clone(target) : insideRoot(target)
      if (!factoryApi.isProject(made)) return core['projects:init'](made, kind, withSkills)
      return { project: await registry.add(made), skipped: [], workspace: '' }
    },
    'project:reveal': () => undefined,
    'files:read': async (id: string, rel: string) => {
      const root = (await project(id)).path
      await realInside(root, rel)
      const r = await files.read(root, rel)
      return { ...r, url: fileUrl(id, rel) }
    },
    'files:open': async (id: string, rel: string) => {
      await realInside((await project(id)).path, rel)
      return fileUrl(id, rel)
    },
    'files:frame': async (id: string, rel: string) => {
      await realInside((await project(id)).path, rel)
      return fileUrl(id, rel)
    },
    // No nativeImage here: the browser is handed the file and scales it itself.
    'files:thumb': async (id: string, rel: string) => {
      await realInside((await project(id)).path, rel)
      return fileUrl(id, rel)
    },
    'preview:show': (_bounds: unknown, url: string) => {
      if (url && url !== previewUrl) openInPreview(url)
      return true
    },
    'preview:hide': () => true,
    'preview:navigate': (url: string) => {
      openInPreview(url)
      return true
    },
    'preview:reload': () => true,
    'preview:back': () => true,
    'preview:console': () => [],
    'preview:current': () => previewUrl,
    'preview:clear': () => true,
    'preview:devtools': () => true,
    'theme:set': (mode: string) => mode === 'dark',
  }
}

const table: Record<string, Handler> = { ...handlers(), ...webHandlers(handlers()) }

/* ── http: the page and the files ──────────────────────────────────────── */
const WEB = path.resolve(dir, '../web')

/** One file to the response, with byte ranges so a video seeks. */
async function sendFile(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  full: string,
  extra: http.OutgoingHttpHeaders = {},
): Promise<void> {
  let stat: import('node:fs').Stats
  try {
    stat = await fs.stat(full)
  } catch {
    res.writeHead(404).end('Not found')
    return
  }
  if (!stat.isFile()) {
    res.writeHead(404).end('Not found')
    return
  }
  const type = files.MIME[path.extname(full).toLowerCase()] ?? 'application/octet-stream'
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
  if (range && stat.size > 0) {
    const start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1
    if (start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }).end()
      return
    }
    res.writeHead(206, {
      'Content-Type': type,
      'Content-Length': end - start + 1,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      ...extra,
    })
    createReadStream(full, { start, end }).pipe(res)
    return
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', ...extra })
  createReadStream(full).pipe(res)
}

/** A project page or SVG runs its own scripts in a sandbox with no origin, so it is never
 *  this app: it cannot carry the session into a request or open /ws. A PDF stays out of the
 *  sandbox, where the browser's viewer refuses to run. */
const SANDBOXED = /\.(html?|svg)$/i

/** `/files/<project id>/<path inside the project>`. A path is input, never a permission:
 *  anything that resolves outside the project is refused. */
async function serveProjectFile(req: http.IncomingMessage, res: http.ServerResponse, rest: string): Promise<void> {
  const slash = rest.indexOf('/')
  const id = slash > -1 ? rest.slice(0, slash) : rest
  const rel = slash > -1 ? decodeURIComponent(rest.slice(slash + 1)) : ''
  const p = await registry.get(id)
  if (!p || !rel) {
    res.writeHead(404).end('Not found')
    return
  }
  let full: string
  try {
    full = await realInside(p.path, rel)
  } catch (err: any) {
    if (err?.code === 'ENOENT') res.writeHead(404).end('Not found')
    else res.writeHead(403).end('That path is outside the project.')
    return
  }
  await sendFile(req, res, full, {
    'X-Content-Type-Options': 'nosniff',
    ...(SANDBOXED.test(full) ? { 'Content-Security-Policy': 'sandbox allow-scripts' } : {}),
  })
}

/* ── the proxy to a project's own port ─────────────────────────────────── */
// A page under /preview/<port>/ asks for its assets by root path (/_next/x, /static/x),
// which no prefix can catch. So every response from /preview/<port>/ sets a cookie naming
// the port, and a request outside the app's own routes goes to the port the cookie names,
// while that port is still one the app was told about. The app's own routes win: a built
// file, /files, /ws, and the page at / - except when a frame asks for /, which is the
// project's home. One port at a time per browser, which is one Browser tab.
const PREVIEW_COOKIE = 'harness_preview'
const PREVIEW_PATH = /^\/preview\/(\d+)(?=[/?]|$)(.*)$/

/** The request as the dev server should see it: from localhost, with none of this
 *  server's cookies, which are the session and the port. */
function upstreamHeaders(req: http.IncomingMessage, port: number): http.OutgoingHttpHeaders {
  const headers: http.OutgoingHttpHeaders = { ...req.headers, host: `localhost:${port}` }
  if (headers.origin) headers.origin = `http://localhost:${port}`
  const kept = (req.headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c && !c.startsWith(`${SESSION_COOKIE}=`) && !c.startsWith(`${PREVIEW_COOKIE}=`))
  if (kept.length) headers.cookie = kept.join('; ')
  else delete headers.cookie
  return headers
}

/** A redirect to the dev server's own root, or to localhost, stays under the prefix. */
function rewriteLocation(location: string, port: number): string {
  const local = LOCAL_URL.exec(location)
  if (local) return `/preview/${Number(local[1] ?? 80)}${local[2] || '/'}`
  if (location.startsWith('/') && !location.startsWith('//')) return `/preview/${port}${location}`
  return location
}

function proxy(req: http.IncomingMessage, res: http.ServerResponse, port: number, target: string, remember: boolean): void {
  const up = http.request({ host: '127.0.0.1', port, method: req.method, path: target, headers: upstreamHeaders(req, port) }, (r) => {
    const headers: http.OutgoingHttpHeaders = { ...r.headers }
    if (typeof headers.location === 'string') headers.location = rewriteLocation(headers.location, port)
    if (remember) {
      const secure = overHttps(req) ? '; Secure' : ''
      const set = r.headers['set-cookie'] ?? []
      headers['set-cookie'] = [...set, `${PREVIEW_COOKIE}=${port}; Path=/; HttpOnly; SameSite=Lax${secure}`]
    }
    res.writeHead(r.statusCode ?? 502, headers)
    r.pipe(res)
  })
  up.on('error', () => {
    if (res.headersSent) res.end()
    else res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(`Nothing answers on port ${port}.`)
  })
  req.pipe(up)
}

/** `/preview/<port>/<path>`: the port must be one the app was told about. */
function servePreview(req: http.IncomingMessage, res: http.ServerResponse): void {
  const m = PREVIEW_PATH.exec(req.url ?? '')
  if (!m) {
    res.writeHead(404).end('Not found')
    return
  }
  const port = Number(m[1])
  if (!told.has(port)) {
    res.writeHead(403, { 'Cache-Control': 'no-store' }).end('That port is not a project\'s.')
    return
  }
  // Without the slash, a relative link in the page would resolve above the prefix.
  if (!m[2].startsWith('/')) return redirect(res, `/preview/${port}/${m[2]}`)
  proxy(req, res, port, m[2], true)
}

/** The port a request outside /preview/ belongs to: the one the cookie names, while the
 *  app was told about it. */
function framedPort(req: http.IncomingMessage): number {
  const port = Number(cookies(req)[PREVIEW_COOKIE])
  return told.has(port) ? port : 0
}

/** The upgrade to a project port, answered by hand so the status the dev server gives
 *  reaches the browser, and 502 when nothing listens. */
function proxyUpgrade(req: http.IncomingMessage, socket: import('node:stream').Duplex, head: Buffer, port: number, target: string): void {
  const up = http.request({ host: '127.0.0.1', port, method: 'GET', path: target, headers: upstreamHeaders(req, port) })
  up.on('upgrade', (r, upSocket, upHead) => {
    const lines = [`HTTP/1.1 ${r.statusCode} ${r.statusMessage}`]
    for (let i = 0; i < r.rawHeaders.length; i += 2) lines.push(`${r.rawHeaders[i]}: ${r.rawHeaders[i + 1]}`)
    socket.write(lines.join('\r\n') + '\r\n\r\n')
    if (upHead.length) socket.write(upHead)
    if (head.length) upSocket.write(head)
    socket.pipe(upSocket).pipe(socket)
    socket.on('error', () => upSocket.destroy())
    upSocket.on('error', () => socket.destroy())
  })
  up.on('response', (r) => {
    socket.write(`HTTP/1.1 ${r.statusCode} ${r.statusMessage}\r\nConnection: close\r\n\r\n`)
    socket.destroy()
  })
  up.on('error', () => {
    socket.write('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n')
    socket.destroy()
  })
  up.end()
}

/* ── who may come in ───────────────────────────────────────────────────── */
// One password, set once with a token only the machine's owner can read. A session is a
// cookie that names an entry in memory: a restart signs everyone out.
const SESSION_COOKIE = 'harness_session'
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000
const MINUTE = 60 * 1000
const auth = new AuthStore(USER_DATA)
const sessions = new Sessions(SESSION_TTL)
const limiter = new RateLimit(5, 10 * MINUTE, 10 * MINUTE)
const PASSWORD_MIN = 8
const FORM_MAX = 16 * 1024

function cookies(req: http.IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const eq = part.indexOf('=')
    if (eq > -1) out[part.slice(0, eq).trim()] = part.slice(eq + 1).trim()
  }
  return out
}

function signedIn(req: http.IncomingMessage): boolean {
  return sessions.has(cookies(req)[SESSION_COOKIE])
}

/** Behind CloudFront the connection is plain http; the proxy's header says what the
 *  visitor used. */
function overHttps(req: http.IncomingMessage): boolean {
  return SECURE_COOKIES || 'encrypted' in req.socket || String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https'
}

/** The address a failed login counts against. A proxy appends the address it saw to
 *  x-forwarded-for, so the last entry is the one the visitor could not write. */
function address(req: http.IncomingMessage): string {
  if (!TRUST_PROXY) return req.socket.remoteAddress || 'unknown'
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return forwarded[forwarded.length - 1] || req.socket.remoteAddress || 'unknown'
}

function sessionCookie(req: http.IncomingMessage, id: string, maxAge: number): string {
  const secure = overHttps(req) ? '; Secure' : ''
  return `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

async function readForm(req: http.IncomingMessage): Promise<URLSearchParams | null> {
  if (!String(req.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded')) return null
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > FORM_MAX) return null
    chunks.push(chunk)
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}

const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'",
}
function html(res: http.ServerResponse, status: number, body: string, extra: Record<string, string> = {}): void {
  res.writeHead(status, { ...PAGE_HEADERS, ...extra }).end(body)
}
function redirect(res: http.ServerResponse, to: string, extra: Record<string, string> = {}): void {
  res.writeHead(302, { Location: to, 'Cache-Control': 'no-store', ...extra }).end()
}
function minutes(ms: number): string {
  const m = Math.ceil(ms / MINUTE)
  return `${m} minute${m === 1 ? '' : 's'}`
}

/** The routes anyone may reach: setup while there is no password, then login and logout. */
async function serveAuth(req: http.IncomingMessage, res: http.ServerResponse, route: string): Promise<boolean> {
  const method = req.method ?? 'GET'
  const hasPassword = await auth.hasPassword()

  // The icon is public: the tab shows it on the sign-in page, before anyone has a session.
  if (route === '/favicon.png' && (method === 'GET' || method === 'HEAD')) {
    await sendFile(req, res, path.join(WEB, 'favicon.png'))
    return true
  }

  if (route === '/setup') {
    if (hasPassword) return redirect(res, '/login'), true
    if (method === 'GET' || method === 'HEAD') return html(res, 200, setupPage()), true
    if (method !== 'POST') return res.writeHead(405).end(), true
    const addr = address(req)
    const left = limiter.blocked(addr)
    if (left) return html(res, 429, setupPage(`Too many attempts. Try again in ${minutes(left)}.`)), true
    const form = await readForm(req)
    const token = form?.get('token')?.trim() ?? ''
    const password = form?.get('password') ?? ''
    if (!(await auth.checkSetupToken(token))) {
      limiter.failed(addr)
      console.log(`harness web: wrong setup token from ${addr}${limiter.blocked(addr) ? ', address locked' : ''}`)
      return html(res, 403, setupPage('That setup token is wrong.')), true
    }
    if (password.length < PASSWORD_MIN)
      return html(res, 400, setupPage(`The password needs at least ${PASSWORD_MIN} characters.`)), true
    await auth.setPassword(password)
    limiter.clear(addr)
    console.log('harness web: password set, setup token removed')
    return redirect(res, '/', { 'Set-Cookie': sessionCookie(req, sessions.create(), SESSION_TTL / 1000) }), true
  }

  if (route === '/login') {
    if (!hasPassword) return redirect(res, '/setup'), true
    if (signedIn(req)) return redirect(res, '/'), true
    if (method === 'GET' || method === 'HEAD') return html(res, 200, loginPage()), true
    if (method !== 'POST') return res.writeHead(405).end(), true
    const addr = address(req)
    const left = limiter.blocked(addr)
    if (left) return html(res, 429, loginPage(`Too many attempts. Try again in ${minutes(left)}.`)), true
    const form = await readForm(req)
    if (!(await auth.checkPassword(form?.get('password') ?? ''))) {
      limiter.failed(addr)
      const now = limiter.blocked(addr)
      console.log(`harness web: wrong password from ${addr}${now ? ', address locked' : ''}`)
      return html(res, 401, loginPage(now ? `Wrong password. Try again in ${minutes(now)}.` : 'Wrong password.')), true
    }
    limiter.clear(addr)
    return redirect(res, '/', { 'Set-Cookie': sessionCookie(req, sessions.create(), SESSION_TTL / 1000) }), true
  }

  if (route === '/logout') {
    if (method !== 'POST') return res.writeHead(405).end(), true
    sessions.delete(cookies(req)[SESSION_COOKIE])
    return redirect(res, '/login', { 'Set-Cookie': sessionCookie(req, '', 0) }), true
  }

  return false
}

/* ── the server ────────────────────────────────────────────────────────── */
async function serve(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://x')
  if (await serveAuth(req, res, url.pathname)) return
  if (!signedIn(req)) {
    // Without a session: a file is refused, a page is sent to sign in, or to set up
    // while there is nothing to sign in with.
    if (url.pathname.startsWith('/files/') || url.pathname.startsWith('/preview/')) {
      res.writeHead(401, { 'Cache-Control': 'no-store' }).end('Sign in first.')
      return
    }
    redirect(res, (await auth.hasPassword()) ? '/login' : '/setup')
    return
  }
  if (url.pathname.startsWith('/preview/')) return servePreview(req, res)
  const full = path.resolve(WEB, url.pathname.slice(1))
  if (full !== WEB && !full.startsWith(WEB + path.sep)) {
    res.writeHead(403).end()
    return
  }
  const built = url.pathname !== '/' && (await fs.stat(full).then((st) => st.isFile(), () => false))
  // The page at / stays the app unless a frame asks for it, which is the project's home.
  const own = built || url.pathname.startsWith('/files/') || (url.pathname === '/' && req.headers['sec-fetch-dest'] !== 'iframe')
  const port = own ? 0 : framedPort(req)
  if (port) return proxy(req, res, port, req.url ?? '/', false)
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end()
    return
  }
  if (url.pathname.startsWith('/files/')) {
    await serveProjectFile(req, res, url.pathname.slice('/files/'.length))
    return
  }
  // The page and its assets. Anything not built is the page: the app owns its own routes.
  await sendFile(req, res, built ? full : path.join(WEB, 'web.html'))
}

const server = http.createServer((req, res) => {
  serve(req, res).catch((err) => {
    console.error('harness web:', err?.message || err)
    if (!res.headersSent) res.writeHead(500).end('Something went wrong.')
    else res.end()
  })
})

function sameOrigin(origin: string, host: string | undefined): boolean {
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/* ── the socket ────────────────────────────────────────────────────────── */
// The upgrade is answered here, not by ws, so a socket without a session never opens.
const wss = new WebSocketServer({ noServer: true })
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://x')
  const refuse = (status: string): void => {
    socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
    socket.destroy()
  }
  if (!signedIn(req)) return refuse('401 Unauthorized')
  // A page on another origin can carry the cookie into an upgrade; the browser names that
  // origin, and it must be this one.
  if (req.headers.origin && !sameOrigin(req.headers.origin, req.headers.host)) return refuse('403 Forbidden')
  if (url.pathname === '/ws') return wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
  // A dev server's own socket - hot reload - through the same two rules as its pages.
  const m = PREVIEW_PATH.exec(req.url ?? '')
  if (m) {
    const port = Number(m[1])
    if (!told.has(port)) return refuse('403 Forbidden')
    return proxyUpgrade(req, socket, head, port, m[2] || '/')
  }
  const port = framedPort(req)
  if (!port) return refuse('404 Not Found')
  proxyUpgrade(req, socket, head, port, req.url ?? '/')
})
wss.on('connection', (socket) => {
  sockets.add(socket)
  socket.on('close', () => sockets.delete(socket))
  socket.on('error', () => sockets.delete(socket))
  socket.on('message', (raw) => {
    let msg: any
    try {
      msg = JSON.parse(String(raw))
    } catch {
      return
    }
    if (typeof msg?.id !== 'number' || typeof msg.channel !== 'string') return
    const args = Array.isArray(msg.args) ? msg.args : []
    const fn = table[msg.channel]
    const reply = (body: object): void => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ id: msg.id, ...body }))
    }
    if (!fn) return reply({ ok: false, error: `Unknown channel ${msg.channel}` })
    Promise.resolve()
      .then(() => fn(...args))
      .then(
        (data) => reply({ ok: true, data: data ?? null }),
        (err) => reply({ ok: false, error: err?.message || String(err) }),
      )
  })
})

function stop(): void {
  unwatchAll()
  // Detaching leaves every herdr session running, which is the point of herdr owning them.
  terminal.detachAll()
  wss.close()
  server.close()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

const token = await auth.ensureSetupToken()
server.listen(PORT, HOST, () => {
  console.log(`harness web: http://${HOST}:${PORT}  projects in ${ROOT}`)
  if (token) console.log(`harness web: no password yet. Open /setup with the token in ${auth.tokenFile}`)
})
