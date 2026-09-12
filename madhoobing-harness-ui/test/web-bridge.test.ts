// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

class Socket {
  static instances: Socket[] = []
  readyState = 0
  onopen?: () => void
  onclose?: () => void
  onerror?: () => void
  onmessage?: (event: { data: string }) => void
  sent: string[] = []
  constructor() { Socket.instances.push(this) }
  send(data: string) { this.sent.push(data) }
  open() { this.readyState = 1; this.onopen?.() }
  close() { this.readyState = 3; this.onclose?.() }
}
beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  Socket.instances = []
  vi.stubGlobal('WebSocket', Socket)
  vi.stubGlobal('localStorage', { getItem: () => null })
  await import('../src/renderer/src/web/bridge')
})
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals() })
it('settles calls waiting on a failed first connection', async () => {
  const result = window.harness.projects.list()
  Socket.instances[0].close()
  await expect(result).resolves.toMatchObject({ ok: false })
})
it('bounds a connection that never opens or closes', async () => {
  const result = window.harness.projects.list()
  await vi.advanceTimersByTimeAsync(10_000)
  await expect(result).resolves.toMatchObject({ ok: false })
})
it('bounds unanswered requests and ignores late replies', async () => {
  Socket.instances[0].open()
  const result = window.harness.projects.list()
  await vi.advanceTimersByTimeAsync(120_000)
  await expect(result).resolves.toMatchObject({ ok: false })
  const request = JSON.parse(Socket.instances[0].sent[0])
  Socket.instances[0].onmessage?.({ data: JSON.stringify({ id: request.id, ok: true, data: [] }) })
  await expect(result).resolves.toMatchObject({ ok: false })
})
it('announces recovery after a failed initial connection', async () => {
  const restored = vi.fn()
  window.harness.on('connection:restored', restored)
  Socket.instances[0].close()
  await vi.advanceTimersByTimeAsync(1000)
  Socket.instances[1].open()
  expect(restored).toHaveBeenCalledTimes(1)
})
it('fails an interrupted mutation, notifies recovery, and never replays it', async () => {
  const restored = vi.fn()
  window.harness.on('connection:restored' as any, restored)
  Socket.instances[0].open()
  const result = window.harness.ticket.move('one', 'B001', 'done')
  await Promise.resolve()
  expect(Socket.instances[0].sent).toHaveLength(1)
  Socket.instances[0].close()
  await expect(result).resolves.toMatchObject({ ok: false })
  await vi.advanceTimersByTimeAsync(1000)
  Socket.instances[1].open()
  expect(restored).toHaveBeenCalledTimes(1)
  expect(Socket.instances[1].sent).toHaveLength(0)
})
