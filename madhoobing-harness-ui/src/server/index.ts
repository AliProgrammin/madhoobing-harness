// The web host: a Node server, with no Electron in the process, that serves the same page
// the desktop app shows and answers its calls over one WebSocket. Projects are the folders
// inside `--projects <dir>` that have the harness; there is no folder dialog.
//
// The wire: a request is {id, channel, args} and its reply {id, ok, data|error}; a push
// from here is {event, payload}. Every channel in the core table is a request; the
// desktop-only channels get their web answers below.
import http from 'node:http'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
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
import { isLean } from '../core/lean.js'
import * as terminal from '../core/terminal.js'
import { unwatchAll } from '../core/watch.js'
import { stepZoom, withFrameZoom, type ZoomMove } from '../shared/zoom.js'
import { INTERROGATOR_COOKIES } from '../shared/interrogator.js'
import * as interrogator from '../core/interrogator.js'
import { PreviewManager, parseShowArgs } from '../shared/preview.js'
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
// Project files come from a second port and dev-server pages from a third: two more origins,
// so a page there is never this app, and a dev-server page is never the files. Behind a proxy
// that gives each port its own public url, name the urls.
const CONTENT_PORT = Number(arg('content-port', String(PORT + 1)))
const CONTENT_ORIGIN = arg('content-origin').replace(/\/+$/, '')
const PREVIEW_PORT = Number(arg('preview-port', String(PORT + 2)))
const PREVIEW_ORIGIN = arg('preview-origin').replace(/\/+$/, '')
const SECURE_COOKIES = process.argv.includes('--secure-cookies')
// Behind a proxy that appends the visitor's address to x-forwarded-for (CloudFront does), the
// last entry is the honest one. Anywhere else the header is the visitor's own claim.
const TRUST_PROXY = process.argv.includes('--trust-proxy')
const USER_DATA = process.env.HARNESS_USER_DATA || path.join(os.homedir(), '.harness-ui')
if (!arg('projects')) {
  console.error(
    'usage: node out/server/index.mjs --projects <dir> [--port 8080] [--host 127.0.0.1] [--content-port <port + 1>] [--content-origin <url>] [--preview-port <port + 2>] [--preview-origin <url>] [--secure-cookies] [--trust-proxy]',
  )
  process.exit(2)
}
await fs.mkdir(ROOT, { recursive: true })
await fs.mkdir(USER_DATA, { recursive: true, mode: 0o700 })

/* ── the addresses of the files and the previews ───────────────────────── */
// Neither origin asks for a login: the path carries a token, known only to signed-in pages.
// Files are `/<token>/files/<project>/...`, and the token opens that one project: an HMAC of
// the project id under a secret made new at each start. Previews are
// `/<token>/preview/<port>/...`, under a token of their own, made new at each start.
const SECRET = randomBytes(32)
const PREVIEW_TOKEN = randomBytes(32).toString('base64url')
const PREVIEW_PREFIX = `/${PREVIEW_TOKEN}`

function filesToken(id: string): string {
  return createHmac('sha256', SECRET).update(id).digest('base64url')
}

function same(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** `/<token>/files/<id>/...` whose token is that project's. */
const FILES_PATH = /^\/([^/?#]+)\/files\/([^/?#]+)\//
function filesPathOk(pathname: string): boolean {
  const m = FILES_PATH.exec(pathname)
  return !!m && same(m[1], filesToken(m[2]))
}

/** The files and the preview origins as the browser behind this request reaches them: the
 *  named urls, or the same host on their ports. */
type Bases = { files: string; preview: string }
function originOn(req: http.IncomingMessage, port: number, named: string): string {
  if (named) return named
  const u = new URL(`${overHttps(req) ? 'https' : 'http'}://${req.headers.host || `${HOST}:${PORT}`}`)
  u.port = String(port)
  return u.origin
}
function basesOf(req: http.IncomingMessage): Bases {
  return { files: originOn(req, CONTENT_PORT, CONTENT_ORIGIN), preview: originOn(req, PREVIEW_PORT, PREVIEW_ORIGIN) }
}

/** A path on the files or the preview origin, made a full url for one browser. */
function absolute(bases: Bases, url: string): string {
  if (url.startsWith(PREVIEW_PREFIX + '/')) return bases.preview + url
  if (filesPathOk(url)) return bases.files + url
  return url
}

/* ── the host ──────────────────────────────────────────────────────────── */
// Each socket keeps the files and preview origins its browser reaches.
const sockets = new Map<WebSocket, Bases>()
function localize(bases: Bases, payload: unknown): unknown {
  if (typeof payload === 'string') return absolute(bases, payload)
  if (payload && typeof payload === 'object' && 'url' in payload && typeof (payload as { url?: unknown }).url === 'string') {
    return { ...(payload as Record<string, unknown>), url: absolute(bases, (payload as { url: string }).url) }
  }
  return payload
}

function broadcast(event: string, payload?: unknown): void {
  for (const [s, bases] of sockets) {
    const value = localize(bases, payload)
    if (s.readyState === s.OPEN) s.send(JSON.stringify({ event, payload: value }))
  }
}

/** Where the browser tab is meant to be, per project: the page keeps a frame on it. A project's own
 *  dev server lives on the VM, so `http://localhost:<port>/x` is rewritten to
 *  `/<token>/preview/<port>/x` on the preview origin and proxied, which is how a phone
 *  reaches it. `told` is every port the app was told about this way - by a handoff from a
 *  project in the folder, or by the signed-in user in the address bar - and the only ports
 *  the proxy serves. A port that appears only in a request url is refused, and so are this
 *  server's own three ports. */
const previews = new PreviewManager<null>()
const told = new Set<number>()
/** The zoom of the page in the Browser tab. The page scales its frame by it; the browser's
 *  own zoom still covers the whole app. */
let previewZoom = 1
const LOCAL_URL = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::(\d+))?(\/.*)?$/i

/** A url as the preview keeps it: a files or preview url handed back keeps its path, whatever
 *  origin the browser reached it on, and a local port becomes a path on the preview origin. */
function contentPath(url: string): string {
  try {
    const u = new URL(url)
    if (u.pathname.startsWith(PREVIEW_PREFIX + '/') || filesPathOk(u.pathname)) return u.pathname + u.search + u.hash
  } catch {
    // Not a full url: it stays as it is.
  }
  const local = LOCAL_URL.exec(url)
  if (!local) return url
  const port = Number(local[1] ?? 80)
  if (port !== PORT && port !== CONTENT_PORT && port !== PREVIEW_PORT) told.add(port)
  return `${PREVIEW_PREFIX}/preview/${port}${local[2] || '/'}`
}

function openInPreview(url: string, projectId?: string): boolean {
  const id = previews.resolve(projectId)
  const stored = contentPath(url)
  previews.setUrl(id, stored)
  if (projectId) previews.setActive(id)
  broadcast('preview:open', { projectId: id, url: stored })
  broadcast('preview:url', { projectId: id, url: stored })
  return true
}

setHost({
  userData: USER_DATA,
  harness: path.resolve(dir, '../../resources/lean'),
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

function fileUrl(base: string, id: string, rel: string): string {
  return `${base}/${filesToken(id)}/files/${id}/${rel.split(path.sep).map(encodeURIComponent).join('/')}`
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

/** A file the files origin may serve: inside the project, and never the user's own logins or
 *  git's internals, with their remotes and hooks. */
async function servable(root: string, rel: string): Promise<string> {
  const full = await realInside(root, rel)
  const parts = path.relative(await fs.realpath(root), full).toLowerCase().split(path.sep)
  if (parts.includes('.git') || (parts[0] === '.harness' && parts[1] === 'local') || (parts[0] === '.factory' && parts[1] === 'credentials.md'))
    throw new Error('That file is not served.')
  return full
}

function noChat(): never {
  throw new Error('The chat is not available in the browser. Open the desktop app.')
}

const noDelete = (): never => {
  throw new Error('Use the desktop app for this. It has a Trash.')
}

/** `bases` are the files and preview origins of the browser that calls. */
function webHandlers(core: Record<string, Handler>, bases: Bases): Record<string, Handler> {
  const base = bases.files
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
    'projects:create': (_parent: string, name: string) => {
      if (/[\\/]|^\.\.?$/.test(name)) throw new Error('A project name is one folder name, with no / or \\.')
      insideRoot(name)
      return core['projects:create'](ROOT, name)
    },
    'projects:plan': (target: string) => core['projects:plan'](insideRoot(target)),
    'projects:init': async (target: string) => {
      const made = GIT_URL.test(target) ? await clone(target) : insideRoot(target)
      return isLean(made) ? registry.add(made) : core['projects:init'](made)
    },
    'projects:deletePlan': noDelete,
    'projects:delete': noDelete,
    'projects:uninstallPlan': noDelete,
    'projects:uninstall': noDelete,
    'project:reveal': () => undefined,
    // A browser has no Finder: the page hides the action, and a stray call says why.
    'files:reveal': () => {
      throw new Error('Reveal in Finder works in the desktop app.')
    },
    'files:trash': () => {
      throw new Error('Move to Trash works in the desktop app.')
    },
    'files:read': async (id: string, rel: string, asText = false) => {
      const root = (await project(id)).path
      await realInside(root, rel)
      const r = await files.read(root, rel, asText)
      return { ...r, url: fileUrl(base, id, rel) }
    },
    'files:open': async (id: string, rel: string) => {
      await servable((await project(id)).path, rel)
      return fileUrl(base, id, rel)
    },
    // `?frame` asks for the script that hands a page's zoom gestures to the viewer in Files.
    'files:frame': async (id: string, rel: string) => {
      await servable((await project(id)).path, rel)
      return `${fileUrl(base, id, rel)}?frame`
    },
    // The browser hands each key to the page first, so the page stops the zoom keys itself.
    'files:zoomKeys': () => false,
    'preview:show': (_bounds: unknown, urlOrProjectId = '', projectId?: string) => {
      const parsed = parseShowArgs(urlOrProjectId, projectId)
      const id = previews.setActive(parsed.projectId)
      if (parsed.url && contentPath(parsed.url) !== previews.getUrl(id)) openInPreview(parsed.url, id)
      return true
    },
    'preview:hide': () => true,
    // The web has one browser, the one the page is in: a page always goes to the panel.
    'browser:open': (url: string, projectId?: string) => openInPreview(url, projectId),
    'preview:navigate': (url: string, projectId?: string) => {
      openInPreview(url, projectId)
      return true
    },
    'preview:reload': () => true,
    'preview:back': () => true,
    'preview:console': () => [],
    'preview:current': (projectId?: string) => absolute(bases, previews.getUrl(projectId)),
    'preview:clear': () => true,
    'preview:zoom': (move?: ZoomMove) => {
      if (!move) return previewZoom
      previewZoom = stepZoom(previewZoom, move)
      broadcast('preview:zoom', previewZoom)
      return previewZoom
    },
    'preview:devtools': () => true,
    // A web server shows no notification of the operating system: the page hides the setting.
    'notify:viewing': () => false,
    'notify:pending': () => null,
    'notify:finished': () => false,
    'notify:setFinished': () => false,
    // The Claude chats run in the desktop app only.
    'chat:list': () => [],
    'chat:memory': () => ({ drafts: {}, current: {}, layouts: {} }),
    'chat:create': noChat,
    'chat:setDraft': noChat,
    'chat:setLayout': noChat,
    'chat:setCurrent': noChat,
    'chat:viewing': () => false,
    'chat:send': noChat,
    'chat:answer': noChat,
    'chat:cancel': noChat,
    'chatterm:open': noChat,
    'chatterm:write': noChat,
    'chatterm:resize': noChat,
    't3:start': noChat,
    't3:snapshot': noChat,
    't3:create': noChat,
    't3:ensure': noChat,
    't3:setCurrent': noChat,
    't3:viewing': () => false,
    't3:answer': noChat,
    't3:tell': noChat,
    't3:page': noChat,
    't3:said': noChat,
    't3:stop': noChat,
    't3:rename': noChat,
    't3:archive': noChat,
    't3:archived': noChat,
    't3:addFolder': noChat,
    't3:removeFolder': noChat,
  }
}

const core = handlers()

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

/** A project page or SVG runs its own scripts in a sandbox with no origin. The files
 *  origin already keeps it from the app, and its token opens its own project alone; the
 *  sandbox also keeps it from reading that project's other files. Its images, CSS and
 *  scripts still load: the token in the path needs no cookie. A PDF stays out of the
 *  sandbox, where the browser's viewer refuses to run. */
const SANDBOXED = /\.(html?|svg)$/i

/** `/files/<project id>/<path inside the project>` after the token. The token must be that
 *  project's. A path is input, never a permission: anything that resolves outside the
 *  project is refused, and so is a file `servable` keeps back. */
async function serveProjectFile(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  token: string,
  rest: string,
  frame = false,
): Promise<void> {
  const slash = rest.indexOf('/')
  const id = slash > -1 ? rest.slice(0, slash) : rest
  if (!same(token, filesToken(id))) {
    res.writeHead(403).end('Forbidden')
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end()
    return
  }
  const rel = slash > -1 ? decodeURIComponent(rest.slice(slash + 1)) : ''
  const p = await registry.get(id)
  if (!p || !rel) {
    res.writeHead(404).end('Not found')
    return
  }
  let full: string
  try {
    full = await servable(p.path, rel)
  } catch (err: any) {
    if (err?.code === 'ENOENT') res.writeHead(404).end('Not found')
    else res.writeHead(403).end('That path is not served.')
    return
  }
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...(SANDBOXED.test(full) ? { 'Content-Security-Policy': 'sandbox allow-scripts' } : {}),
  }
  // A page in the Artifacts view gets the script that hands its zoom gestures to the viewer.
  if (frame && /\.html?$/i.test(full)) {
    const body = Buffer.from(withFrameZoom(await fs.readFile(full, 'utf8')))
    res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length })
    res.end(req.method === 'HEAD' ? undefined : body)
    return
  }
  await sendFile(req, res, full, headers)
}

/* ── the proxy to a project's own port ─────────────────────────────────── */
// A page under /<token>/preview/<port>/ asks for its assets by root path (/_next/x,
// /static/x), which no prefix can catch. So every response from the preview sets a cookie
// on the preview origin that names the port and carries the token, and a request outside
// the token goes to the port the cookie names, while that port is still one the app was
// told about. One port at a time per browser, which is one Browser tab.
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
  if (local) return `${PREVIEW_PREFIX}/preview/${Number(local[1] ?? 80)}${local[2] || '/'}`
  if (location.startsWith('/') && !location.startsWith('//')) return `${PREVIEW_PREFIX}/preview/${port}${location}`
  return location
}

/** A cookie the dev server sets, unless it names this server's own: the session or the port.
 *  Cookies ignore ports, so one of those would reach the app and sign the user out. */
function theirCookie(setCookie: string): boolean {
  const name = setCookie.slice(0, setCookie.indexOf('=')).trim()
  return name !== SESSION_COOKIE && name !== PREVIEW_COOKIE
}

function proxy(req: http.IncomingMessage, res: http.ServerResponse, port: number, target: string, remember: boolean): void {
  const up = http.request({ host: '127.0.0.1', port, method: req.method, path: target, headers: upstreamHeaders(req, port) }, (r) => {
    // The urls hold the token: no response is kept in a cache.
    const headers: http.OutgoingHttpHeaders = { ...r.headers, 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' }
    if (typeof headers.location === 'string') headers.location = rewriteLocation(headers.location, port)
    const set = (r.headers['set-cookie'] ?? []).filter(theirCookie)
    if (remember) {
      // Over https the preview origin is another site, framed by the app: only a partitioned
      // SameSite=None cookie reaches it there.
      const site = overHttps(req) ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax'
      set.push(`${PREVIEW_COOKIE}=${port}.${PREVIEW_TOKEN}; Path=/; HttpOnly; ${site}`)
      // The desktop app sets these in its preview session. Here the page itself is the place:
      // a cookie set on the page's response is there before the page's script reads it. A
      // cookie the browser already sends stays as the user left it.
      const has = cookies(req)
      for (const [name, value] of INTERROGATOR_COOKIES)
        if (!(name in has)) set.push(`${name}=${value}; Path=/; Max-Age=31536000; ${site}`)
    }
    if (set.length) headers['set-cookie'] = set
    else delete headers['set-cookie']
    res.writeHead(r.statusCode ?? 502, headers)
    r.pipe(res)
  })
  up.on('error', () => {
    if (res.headersSent) res.end()
    else res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(`Nothing answers on port ${port}.`)
  })
  req.pipe(up)
}

/** A page the Browser tab's frame went to by itself - a link, a redirect. The frame is
 *  another origin, so the app cannot read where it is; the app asks `preview:current`. */
function followed(req: http.IncomingMessage, url: string): void {
  if (req.method === 'GET' && req.headers['sec-fetch-dest'] === 'iframe' && req.headers['sec-fetch-mode'] === 'navigate')
    previews.setUrl(previews.active, url)
}

/** `/preview/<port>/<path>` after the token: the port must be one the app was told about. */
function servePreview(req: http.IncomingMessage, res: http.ServerResponse, rest: string): void {
  const m = PREVIEW_PATH.exec(rest)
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
  if (!m[2].startsWith('/')) return redirect(res, `${PREVIEW_PREFIX}/preview/${port}/${m[2]}`)
  followed(req, `${PREVIEW_PREFIX}${rest}`)
  proxy(req, res, port, m[2], true)
}

/** The port a request outside the token belongs to: the one the cookie names, with the
 *  token, while the app was told about it. */
function framedPort(req: http.IncomingMessage): number {
  const [port, token] = (cookies(req)[PREVIEW_COOKIE] ?? '').split('.')
  return same(token ?? '', PREVIEW_TOKEN) && told.has(Number(port)) ? Number(port) : 0
}

/** The upgrade to a project port, answered by hand so the status the dev server gives
 *  reaches the browser, and 502 when nothing listens. */
function proxyUpgrade(req: http.IncomingMessage, socket: import('node:stream').Duplex, head: Buffer, port: number, target: string): void {
  const up = http.request({ host: '127.0.0.1', port, method: 'GET', path: target, headers: upstreamHeaders(req, port) })
  up.on('upgrade', (r, upSocket, upHead) => {
    const lines = [`HTTP/1.1 ${r.statusCode} ${r.statusMessage}`]
    for (let i = 0; i < r.rawHeaders.length; i += 2) {
      const [name, value] = [r.rawHeaders[i], r.rawHeaders[i + 1]]
      if (name.toLowerCase() !== 'set-cookie' || theirCookie(value)) lines.push(`${name}: ${value}`)
    }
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
    // The files and preview origins share this host, so the browser sends them the session
    // cookie too: a page there could sign the user out. The browser names the page's origin.
    if (req.headers.origin && !sameOrigin(req.headers.origin, req.headers.host)) return res.writeHead(403).end('Forbidden'), true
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
    // Without a session: a page is sent to sign in, or to set up while there is nothing to
    // sign in with.
    redirect(res, (await auth.hasPassword()) ? '/login' : '/setup')
    return
  }
  const full = path.resolve(WEB, url.pathname.slice(1))
  if (full !== WEB && !full.startsWith(WEB + path.sep)) {
    res.writeHead(403).end()
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end()
    return
  }
  const built = url.pathname !== '/' && (await fs.stat(full).then((st) => st.isFile(), () => false))
  if (built) return sendFile(req, res, full)
  // The page. Anything not built is the page: the app owns its own routes. Only this origin
  // may frame it, and its project images and videos come from the files origin alone.
  const media = basesOf(req).files
  await sendFile(req, res, path.join(WEB, 'web.html'), {
    'Content-Security-Policy': `frame-ancestors 'self'; img-src 'self' data: ${media}; media-src 'self' ${media}`,
  })
}

/* ── the files origin and the preview origin ───────────────────────────── */
// Project files on one port, dev-server pages on another, so a dev-server page cannot read
// project files. No login cookie: a request names the token, or, for a preview, carries the
// preview cookie that holds it. Nothing here opens the app's /ws. The urls hold the token:
// no response is kept in a cache.
function tokenOf(raw: string): string {
  return raw.slice(1).split(/[/?]/)[0]
}

async function serveFiles(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  const raw = req.url ?? '/'
  const token = tokenOf(raw)
  const url = new URL(raw.slice(1 + token.length) || '/', 'http://x')
  const pathname = url.pathname
  if (!token || !pathname.startsWith('/files/')) {
    res.writeHead(403).end('Forbidden')
    return
  }
  await serveProjectFile(req, res, token, pathname.slice('/files/'.length), url.searchParams.has('frame'))
}

async function servePreviewOrigin(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  const raw = req.url ?? '/'
  const token = tokenOf(raw)
  if (!same(token, PREVIEW_TOKEN)) {
    const port = framedPort(req)
    if (port) {
      followed(req, `${PREVIEW_PREFIX}/preview/${port}${raw}`)
      return proxy(req, res, port, raw, false)
    }
    res.writeHead(403).end('Forbidden')
    return
  }
  const rest = raw.slice(1 + token.length)
  if (rest.startsWith('/preview/')) return servePreview(req, res, rest)
  res.writeHead(404).end('Not found')
}

function failed(res: http.ServerResponse): (err: any) => void {
  return (err) => {
    console.error('harness web:', err?.message || err)
    if (!res.headersSent) res.writeHead(500).end('Something went wrong.')
    else res.end()
  }
}
const server = http.createServer((req, res) => void serve(req, res).catch(failed(res)))
const filesServer = http.createServer((req, res) => void serveFiles(req, res).catch(failed(res)))
const previewServer = http.createServer((req, res) => void servePreviewOrigin(req, res).catch(failed(res)))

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
function refuse(socket: import('node:stream').Duplex, status: string): void {
  socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
  socket.destroy()
}
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://x')
  if (!signedIn(req)) return refuse(socket, '401 Unauthorized')
  // A page on another origin - the files and preview origins too - can carry the cookie into an
  // upgrade; the browser names that origin, and it must be this one.
  if (req.headers.origin && !sameOrigin(req.headers.origin, req.headers.host)) return refuse(socket, '403 Forbidden')
  if (url.pathname === '/ws') return wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
  refuse(socket, '404 Not Found')
})
// The files origin has no socket.
filesServer.on('upgrade', (_req, socket) => refuse(socket, '403 Forbidden'))
// A dev server's own socket - hot reload - on the preview origin, through the same rules as
// its pages.
previewServer.on('upgrade', (req, socket, head) => {
  const raw = req.url ?? '/'
  const token = tokenOf(raw)
  if (same(token, PREVIEW_TOKEN)) {
    const m = PREVIEW_PATH.exec(raw.slice(1 + token.length))
    if (!m || !told.has(Number(m[1]))) return refuse(socket, '404 Not Found')
    return proxyUpgrade(req, socket, head, Number(m[1]), m[2] || '/')
  }
  const port = framedPort(req)
  if (!port) return refuse(socket, '403 Forbidden')
  proxyUpgrade(req, socket, head, port, raw)
})
wss.on('connection', (socket, req: http.IncomingMessage) => {
  const bases = basesOf(req)
  const table: Record<string, Handler> = { ...core, ...webHandlers(core, bases) }
  sockets.set(socket, bases)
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
  filesServer.close()
  previewServer.close()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

const token = await auth.ensureSetupToken()
server.listen(PORT, HOST, () => {
  console.log(`harness web: http://${HOST}:${PORT}  projects in ${ROOT}`)
  if (token) console.log(`harness web: no password yet. Open /setup with the token in ${auth.tokenFile}`)
})
filesServer.listen(CONTENT_PORT, HOST, () => {
  const pub = CONTENT_ORIGIN ? `, public at ${CONTENT_ORIGIN}` : ''
  console.log(`harness web: project files on http://${HOST}:${CONTENT_PORT}${pub}`)
})
previewServer.listen(PREVIEW_PORT, HOST, () => {
  const pub = PREVIEW_ORIGIN ? `, public at ${PREVIEW_ORIGIN}` : ''
  console.log(`harness web: previews on http://${HOST}:${PREVIEW_PORT}${pub}`)
})
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    interrogator.stopAll()
    process.exit(0)
  })
}
