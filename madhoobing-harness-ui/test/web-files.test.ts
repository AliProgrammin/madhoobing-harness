// A file in a project is written by an agent, or attached by anyone who files an Orbit
// ticket. Served by the web host, it must not act as the app: it runs in a sandbox with no
// origin of its own, so it cannot reach the socket that drives terminals, and a project
// name cannot point outside the projects folder.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import WebSocket from 'ws'
import { FRAME_ZOOM_SCRIPT } from '../src/shared/zoom'

const APP = path.resolve(import.meta.dirname, '..')
const PORT = 8900 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORT}`
let base = ''
let server: ChildProcess
let cookie = ''
let id = ''

function socket(origin: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie, origin } })
    ws.once('open', () => resolve(ws))
    ws.once('unexpected-response', (_req, res) => reject(new Error(String(res.statusCode))))
    ws.once('error', reject)
  })
}

let next = 1
function call(ws: WebSocket, channel: string, ...args: unknown[]): Promise<any> {
  const n = next++
  return new Promise((resolve) => {
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw))
      if (msg.id === n) resolve(msg)
    })
    ws.send(JSON.stringify({ id: n, channel, args }))
  })
}

beforeAll(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'hw-files-'))
  const projects = path.join(base, 'projects')
  const alpha = path.join(projects, 'alpha')
  await fs.mkdir(path.join(alpha, '.factory', 'tickets', 'todo'), { recursive: true })
  await fs.writeFile(path.join(alpha, 'page.html'), '<h1>A page</h1>')
  await fs.writeFile(path.join(alpha, 'pic.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
  await fs.mkdir(path.join(base, 'user'))
  server = spawn(
    path.join(APP, 'node_modules', '.bin', 'vite-node'),
    ['src/server/index.ts', '--', '--projects', projects, '--port', String(PORT)],
    { cwd: APP, env: { ...process.env, HARNESS_USER_DATA: path.join(base, 'user') }, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  await new Promise<void>((resolve, reject) => {
    let log = ''
    const read = (d: Buffer): void => {
      log += d
      if (log.includes(`127.0.0.1:${PORT}`)) resolve()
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
  const ws = await socket(BASE)
  id = (await call(ws, 'projects:list')).data.find((p: { name: string }) => p.name === 'alpha').id
  ws.close()
}, 60_000)

afterAll(async () => {
  server?.kill('SIGTERM')
  await fs.rm(base, { recursive: true, force: true })
})

describe('the web host and project files', () => {
  it('serves html and svg in a sandbox with no origin of their own', async () => {
    const ws = await socket(BASE)
    for (const name of ['page.html', 'pic.svg']) {
      const res = await fetch((await call(ws, 'files:frame', id, name)).data)
      expect(res.status).toBe(200)
      const csp = res.headers.get('content-security-policy') ?? ''
      expect(csp).toMatch(/(^|;)\s*sandbox allow-scripts\s*(;|$)/)
      expect(csp).not.toContain('allow-same-origin')
    }
    ws.close()
  })

  it('gives a framed page the zoom script, and the plain file without it', async () => {
    const ws = await socket(BASE)
    const framed = (await call(ws, 'files:frame', id, 'page.html')).data as string
    const res = await fetch(framed)
    expect(res.headers.get('content-security-policy')).toMatch(/sandbox allow-scripts/)
    expect(await res.text()).toBe(`${FRAME_ZOOM_SCRIPT}<h1>A page</h1>`)
    expect(await (await fetch(framed.replace('?frame', ''))).text()).toBe('<h1>A page</h1>')
    // An svg is not a page: it stays as it is.
    const svg = (await call(ws, 'files:frame', id, 'pic.svg')).data as string
    expect(await (await fetch(svg)).text()).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>')
    ws.close()
  })

  it('refuses the socket to a page in that sandbox, even with the session cookie', async () => {
    // A sandboxed page has an opaque origin, which the browser sends as "null".
    await expect(socket('null')).rejects.toThrow('403')
    await expect(socket('http://evil.example')).rejects.toThrow('403')
    const ws = await socket(BASE)
    ws.close()
  })

  it('refuses a project name that leaves the projects folder', async () => {
    const ws = await socket(BASE)
    for (const name of ['../escape', 'a/b', '..', 'x/../y', 'a\\b', '.']) {
      const r = await call(ws, 'projects:create', '', name, 'develop', [])
      expect(r.ok).toBe(false)
    }
    ws.close()
    expect(existsSync(path.join(base, 'escape'))).toBe(false)
    expect(existsSync(path.join(base, 'projects', 'a'))).toBe(false)
  })
})
