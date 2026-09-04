// The bridge, over one WebSocket. Installed on window.harness before the app renders, so
// the page's components never know they are in a browser rather than in Electron.
//
// The wire: a request is {id, channel, args} and its reply {id, ok, data|error}; a push
// from the server is {event, payload}. Every invoke channel is a request; every push
// channel is an event.
import { makeApi, type Call, type On, type PushChannel, type Res } from '@shared/api'

type Pending = { resolve: (r: Res<any>) => void }

const pending = new Map<number, Pending>()
const listeners = new Map<PushChannel, Set<(value: any) => void>>()
let socket: WebSocket | null = null
let opened: Promise<void> | null = null
let nextId = 1

function connect(): Promise<void> {
  if (opened) return opened
  opened = new Promise((resolve) => {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${scheme}://${location.host}/ws`)
    ws.onopen = () => {
      socket = ws
      resolve()
    }
    ws.onmessage = (e) => {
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
        p.resolve(msg.ok ? { ok: true, data: msg.data } : { ok: false, error: String(msg.error ?? 'Failed') })
      } else if (typeof msg.event === 'string') {
        for (const fn of listeners.get(msg.event as PushChannel) ?? []) fn(msg.payload)
      }
    }
    // A dropped socket fails what was in flight and reconnects for what comes next: the
    // server restarting must not leave the page dead until someone reloads it.
    ws.onclose = () => {
      socket = null
      opened = null
      for (const p of pending.values()) p.resolve({ ok: false, error: 'The server went away.' })
      pending.clear()
      setTimeout(() => void connect(), 1000)
    }
    ws.onerror = () => ws.close()
  })
  return opened
}

const call: Call = async (channel, ...args) => {
  await connect()
  if (!socket) return { ok: false, error: 'The server went away.' }
  const id = nextId++
  return new Promise((resolve) => {
    pending.set(id, { resolve })
    socket!.send(JSON.stringify({ id, channel, args }))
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
