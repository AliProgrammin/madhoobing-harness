// F175: a small client of the T3 Code server API. The web UI of T3 Code speaks Effect RPC over
// one WebSocket at `/ws`, with JSON messages: the client sends `Request`, the server answers with
// `Chunk` (stream values, each one acknowledged with `Ack`) and `Exit` (the result), and a `Ping`
// gets a `Pong`. A bearer token from `t3 auth session issue` buys a short WebSocket ticket.
//
// This is not a public stable API of T3 Code. Harness pins the version (shared/t3.ts), and
// test/t3-contract.test.ts runs this client against the pinned binary.
import WebSocket from 'ws'
import { T3_PROTOCOL } from '../shared/t3.js'

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  onChunk?: (values: unknown[]) => void
}

/** The text of an Effect failure: the first `message` in its cause, else the cause as JSON. */
export function failureText(exit: unknown): string {
  const seen = JSON.stringify(exit ?? null)
  const m = /"message":"((?:[^"\\]|\\.)*)"/.exec(seen)
  if (m) {
    try {
      return JSON.parse(`"${m[1]}"`)
    } catch {
      return m[1]
    }
  }
  return seen.slice(0, 300)
}

export class T3Socket {
  private ws: WebSocket | null = null
  private seq = 0
  private pending = new Map<string, Pending>()
  private closers: ((why: string) => void)[] = []

  constructor(
    private origin: string,
    private token: string,
  ) {}

  /** Get a WebSocket ticket with the token and open the socket. */
  async open(): Promise<void> {
    const res = await fetch(`${this.origin}/api/auth/websocket-ticket`, { method: 'POST', headers: { authorization: `Bearer ${this.token}` } })
    if (!res.ok) throw new Error(`T3 Code refused the WebSocket ticket (HTTP ${res.status}).`)
    const { ticket } = (await res.json()) as { ticket?: string }
    if (!ticket) throw new Error('T3 Code gave no WebSocket ticket.')
    const url = `${this.origin.replace(/^http/, 'ws')}/ws?orchestrationProtocol=${T3_PROTOCOL}&wsTicket=${encodeURIComponent(ticket)}`
    const ws = new WebSocket(url)
    this.ws = ws
    ws.on('message', (raw) => this.receive(String(raw)))
    ws.on('close', (code) => this.closed(`The T3 Code socket closed (${code}).`))
    ws.on('error', () => undefined)
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve())
      ws.once('unexpected-response', (_req, res) => reject(new Error(`T3 Code refused the socket (HTTP ${res.statusCode}).`)))
      ws.once('error', (e) => reject(e))
    })
  }

  private receive(raw: string): void {
    let m: any
    try {
      m = JSON.parse(raw)
    } catch {
      return
    }
    if (m?._tag === 'Ping') return this.send({ _tag: 'Pong' })
    const p = this.pending.get(String(m?.requestId))
    if (!p) return
    if (m._tag === 'Chunk') {
      this.send({ _tag: 'Ack', requestId: m.requestId })
      p.onChunk?.(Array.isArray(m.values) ? m.values : [])
    } else if (m._tag === 'Exit') {
      this.pending.delete(String(m.requestId))
      if (m.exit?._tag === 'Success') p.resolve(m.exit.value)
      else p.reject(new Error(failureText(m.exit)))
    }
  }

  private send(message: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message))
  }

  private closed(why: string): void {
    const pending = [...this.pending.values()]
    this.pending.clear()
    for (const p of pending) p.reject(new Error(why))
    const closers = this.closers
    this.closers = []
    for (const fn of closers) fn(why)
  }

  /** One call: the value of its result. */
  call<T = unknown>(tag: string, payload: unknown = {}, timeoutMs = 30_000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (this.ws?.readyState !== WebSocket.OPEN) return reject(new Error('The T3 Code socket is not open.'))
      const id = String(++this.seq)
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`T3 Code did not answer ${tag} in ${Math.round(timeoutMs / 1000)} s.`))
      }, timeoutMs)
      this.pending.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v as T)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      })
      this.send({ _tag: 'Request', id, tag, payload, headers: [] })
    })
  }

  /** A stream: each value goes to `onValue`. The promise ends when the stream ends. */
  stream(tag: string, payload: unknown, onValue: (value: unknown) => void): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (this.ws?.readyState !== WebSocket.OPEN) return reject(new Error('The T3 Code socket is not open.'))
      const id = String(++this.seq)
      this.pending.set(id, { resolve, reject, onChunk: (values) => values.forEach(onValue) })
      this.send({ _tag: 'Request', id, tag, payload, headers: [] })
    })
  }

  /** Called once when the socket closes. */
  onClose(fn: (why: string) => void): void {
    this.closers.push(fn)
  }

  close(): void {
    const ws = this.ws
    this.ws = null
    try {
      ws?.close()
    } catch {
      /* it is closed */
    }
    this.closed('Harness closed the T3 Code socket.')
  }
}
