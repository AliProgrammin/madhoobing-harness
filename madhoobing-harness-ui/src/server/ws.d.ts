// The parts of `ws` this server uses. The package ships no types of its own.
declare module 'ws' {
  import type { EventEmitter } from 'node:events'
  import type { IncomingMessage } from 'node:http'
  import type { Duplex } from 'node:stream'

  export class WebSocket extends EventEmitter {
    /** A client socket (core/t3-rpc.ts, F175). */
    constructor(address: string)
    static readonly OPEN: number
    readonly OPEN: number
    readyState: number
    send(data: string): void
    close(): void
    on(event: 'message', fn: (data: Buffer | ArrayBuffer | Buffer[]) => void): this
    on(event: 'close', fn: (code: number) => void): this
    on(event: 'error', fn: (...args: any[]) => void): this
    once(event: 'open', fn: () => void): this
    once(event: 'error', fn: (error: Error) => void): this
    once(event: 'unexpected-response', fn: (request: unknown, response: IncomingMessage) => void): this
  }
  export default WebSocket

  export class WebSocketServer extends EventEmitter {
    constructor(options: { noServer: true })
    clients: Set<WebSocket>
    handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer, done: (ws: WebSocket) => void): void
    on(event: 'connection', fn: (socket: WebSocket, request: IncomingMessage) => void): this
    close(): void
  }
}
