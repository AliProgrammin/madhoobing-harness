// The parts of `ws` this server uses. The package ships no types of its own.
declare module 'ws' {
  import type { EventEmitter } from 'node:events'
  import type { IncomingMessage, Server } from 'node:http'

  export class WebSocket extends EventEmitter {
    readonly OPEN: number
    readyState: number
    send(data: string): void
    close(): void
    on(event: 'message', fn: (data: Buffer | ArrayBuffer | Buffer[]) => void): this
    on(event: 'close' | 'error', fn: (...args: any[]) => void): this
  }

  export class WebSocketServer extends EventEmitter {
    constructor(options: { server: Server; path?: string })
    clients: Set<WebSocket>
    on(event: 'connection', fn: (socket: WebSocket, request: IncomingMessage) => void): this
    close(): void
  }
}
