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
if (!arg('projects')) {
  console.error('usage: node out/server/index.mjs --projects <dir> [--port 8080] [--host 127.0.0.1]')
  process.exit(2)
}
await fs.mkdir(ROOT, { recursive: true })

/* ── the host ──────────────────────────────────────────────────────────── */
const sockets = new Set<WebSocket>()
function broadcast(event: string, payload?: unknown): void {
  const msg = JSON.stringify({ event, payload })
  for (const s of sockets) if (s.readyState === s.OPEN) s.send(msg)
}

/** Where the browser tab is meant to be. The page keeps a frame on it; F021 does the rest. */
let previewUrl = ''
function openInPreview(url: string): void {
  previewUrl = url
  broadcast('preview:open', url)
  broadcast('preview:url', url)
}

setHost({
  userData: process.env.HARNESS_USER_DATA || path.join(os.homedir(), '.harness-ui'),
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
    'projects:create': (_parent: string, name: string, kind: string, withSkills: string[] = []) =>
      core['projects:create'](ROOT, name, kind, withSkills),
    'projects:init': async (target: string, kind: string, withSkills: string[] = []) => {
      const made = GIT_URL.test(target) ? await clone(target) : insideRoot(target)
      if (!factoryApi.isProject(made)) return core['projects:init'](made, kind, withSkills)
      return { project: await registry.add(made), skipped: [], workspace: '' }
    },
    'project:reveal': () => undefined,
    'files:read': async (id: string, rel: string) => {
      const r = await files.read((await project(id)).path, rel)
      return { ...r, url: fileUrl(id, rel) }
    },
    'files:open': async (id: string, rel: string) => {
      files.inside((await project(id)).path, rel)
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
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
}

/** One file to the response, with byte ranges so a video seeks. */
async function sendFile(req: http.IncomingMessage, res: http.ServerResponse, full: string): Promise<void> {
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
  const type = TYPES[path.extname(full).toLowerCase()] ?? 'application/octet-stream'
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
    })
    createReadStream(full, { start, end }).pipe(res)
    return
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' })
  createReadStream(full).pipe(res)
}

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
    full = files.inside(p.path, rel)
  } catch {
    res.writeHead(403).end('That path is outside the project.')
    return
  }
  await sendFile(req, res, full)
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x')
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end()
    return
  }
  if (url.pathname.startsWith('/files/')) {
    void serveProjectFile(req, res, url.pathname.slice('/files/'.length))
    return
  }
  // The page and its assets. Anything not built is the page: the app owns its own routes.
  const rel = url.pathname === '/' ? 'web.html' : url.pathname.slice(1)
  const full = path.resolve(WEB, rel)
  if (!full.startsWith(WEB + path.sep)) {
    res.writeHead(403).end()
    return
  }
  void fs
    .stat(full)
    .then((st) => sendFile(req, res, st.isFile() ? full : path.join(WEB, 'web.html')))
    .catch(() => sendFile(req, res, path.join(WEB, 'web.html')))
})

/* ── the socket ────────────────────────────────────────────────────────── */
const wss = new WebSocketServer({ server, path: '/ws' })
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

server.listen(PORT, HOST, () => {
  console.log(`harness web: http://${HOST}:${PORT}  projects in ${ROOT}`)
})
