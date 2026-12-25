// The bridge, over one WebSocket. Installed on window.harness before the app renders, so
// the page's components never know they are in a browser rather than in Electron.
//
// The wire: a request is {id, channel, args} and its reply {id, ok, data|error}; a push
// from the server is {event, payload}. Every invoke channel is a request; every push
// channel is an event.
import { makeApi, type Call, type On, type PushChannel, type Res } from '../../../shared/api'

type Pending = { resolve: (r: Res<any>) => void; timer: ReturnType<typeof setTimeout> }

const pending = new Map<number, Pending>()
const listeners = new Map<PushChannel, Set<(value: any) => void>>()
let socket: WebSocket | null = null
let opened: Promise<boolean> | null = null
let nextId = 1
let disconnected = false
let retry: ReturnType<typeof setTimeout> | null = null
const uncertain = 'The connection ended before a reply. The action may have completed. Check its result before you retry.'

function connect(): Promise<boolean> {
  if (opened) return opened
  if (retry) clearTimeout(retry)
  opened = new Promise((resolve) => {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${scheme}://${location.host}/ws`)
    socket = ws
    let closed = false
    const fail = (): void => {
      if (closed) return
      closed = true
      clearTimeout(deadline)
      resolve(false)
      socket = null
      opened = null
      disconnected = true
      for (const p of pending.values()) {
        clearTimeout(p.timer)
        p.resolve({ ok: false, error: uncertain })
      }
      pending.clear()
      retry = setTimeout(() => void connect(), 1000)
    }
    const deadline = setTimeout(() => { fail(); ws.close() }, 10_000)
    ws.onopen = () => {
      if (closed) return
      clearTimeout(deadline)
      resolve(true)
      if (disconnected) {
        disconnected = false
        for (const fn of listeners.get('connection:restored') ?? []) fn(undefined)
      }
    }
    ws.onmessage = (e) => {
      if (closed) return
      let msg: any
      try {
        msg = JSON.parse(String(e.data))
      } catch {
        return
      }
      if (typeof msg.id === 'number') {
        const p = pending.get(msg.id)
        if (!p) return
        pending.delete(msg.id)
        clearTimeout(p.timer)
        p.resolve(msg.ok ? { ok: true, data: msg.data } : { ok: false, error: String(msg.error ?? 'Failed') })
      } else if (typeof msg.event === 'string') {
        for (const fn of listeners.get(msg.event as PushChannel) ?? []) fn(msg.payload)
      }
    }
    // A dropped socket fails what was in flight and reconnects for what comes next: the
    // server restarting must not leave the page dead until someone reloads it.
    ws.onclose = fail
    ws.onerror = () => { fail(); ws.close() }
  })
  return opened
}

const call: Call = async (channel, ...args) => {
  if (!(await connect()) || !socket || socket.readyState !== 1)
    return { ok: false, error: 'Could not connect to the server. No request was sent.' }
  const id = nextId++
  return new Promise((resolve) => {
    // Project creation installs dependencies and needs a longer, still bounded wait.
    const timeout = channel === 'projects:create' ? 600_000 : 120_000
    const timer = setTimeout(() => {
      pending.delete(id)
      resolve({ ok: false, error: 'The server did not reply in time. The action may have completed. Check its result before you retry.' })
    }, timeout)
    pending.set(id, { resolve, timer })
    try { socket!.send(JSON.stringify({ id, channel, args })) }
    catch {
      clearTimeout(timer)
      pending.delete(id)
      resolve({ ok: false, error: uncertain })
    }
  })
}

const on: On = (channel, fn) => {
  let set = listeners.get(channel)
  if (!set) listeners.set(channel, (set = new Set()))
  set.add(fn)
  return () => {
    set!.delete(fn)
  }
}

const base = makeApi(call, on, 'web')

/** What the desktop asks the OS for, the browser answers itself: the theme is this
 *  browser's own preference, and "open elsewhere" is a new tab on the same file. */
const THEME = 'harness.theme'
const stored = localStorage.getItem(THEME)
if (stored === 'light' || stored === 'dark') document.documentElement.dataset.theme = stored

const api = {
  ...base,
  files: {
    ...base.files,
    open: async (id: string, rel: string) => {
      const r = await base.files.open(id, rel)
      if (r.ok && r.data) window.open(r.data, '_blank', 'noopener')
      return r
    },
  },
  theme: {
    set: async (mode: 'light' | 'dark' | 'system'): Promise<Res<boolean>> => {
      if (mode === 'system') localStorage.removeItem(THEME)
      else localStorage.setItem(THEME, mode)
      const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
      return { ok: true, data: dark }
    },
  },
}

window.harness = api
void connect()
