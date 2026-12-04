import { afterEach, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import chokidar from 'chokidar'
import http from 'node:http'
import { watch, unwatchAll } from '../src/core/watch'
import { setHost } from '../src/core/host'

let root = ''
afterEach(async () => { unwatchAll(); vi.restoreAllMocks(); if (root) await fs.rm(root, { recursive: true, force: true }) })
it('polls board paths only and receives a handoff created after startup', async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-watch-'))
  for (const dir of ['tickets/todo', 'artifacts/render/cache', 'state/scratch/deep'])
    await fs.mkdir(path.join(root, '.factory', dir), { recursive: true })
  const send = vi.fn()
  const openUrl = vi.fn(() => true)
  setHost({ userData: root, harnessCli: '', node: process.execPath, nodeEnv: {}, send, openUrl })
  const spy = vi.spyOn(chokidar, 'watch')
  watch('probe', root)
  const watcher = spy.mock.results[0].value
  await new Promise<void>((resolve) => watcher.once('ready', resolve))
  expect(spy.mock.calls[0][1]?.usePolling).toBe(true)
  expect(Object.keys(watcher.getWatched()).some((dir) => dir.includes('artifacts') || dir.includes('scratch'))).toBe(false)
  await fs.writeFile(path.join(root, '.factory/tickets/todo/B001.md'), '# A ticket')
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 2500 })
  send.mockClear()
  // verify.md feeds the Try it yourself panel, so an edit to it refreshes the project.
  await fs.writeFile(path.join(root, '.factory/verify.md'), '# Verify\n')
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 2500 })
  send.mockClear()
  // A plan review that opens or ends is a chip on the card, so it refreshes the project.
  await fs.writeFile(path.join(root, '.factory/state/review.json'), '{}')
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 2500 })
  send.mockClear()
  await fs.rm(path.join(root, '.factory/state/review.json'))
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 2500 })
  send.mockClear()
  // A feature that becomes ready to try is a chip on the card too.
  await fs.writeFile(path.join(root, '.factory/state/ready.json'), '[]')
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 2500 })
  send.mockClear()
  // Each state file of the questions changes the count or the ready state of the question page.
  for (const file of ['questions.json', 'questions-ready.json']) {
    await fs.writeFile(path.join(root, '.factory/state', file), '{}')
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 2500 })
    send.mockClear()
  }
  // A different state file changes nothing that the app shows.
  await fs.writeFile(path.join(root, '.factory/state/heartbeat.json'), '{}')
  await new Promise((r) => setTimeout(r, 1200))
  expect(send).not.toHaveBeenCalledWith('project:changed', 'probe')
  // changes.json feeds the What Changed strip, so writing it refreshes the project live.
  await fs.writeFile(path.join(root, '.factory/changes.json'), JSON.stringify({ version: 1, entries: [] }))
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 2500 })
  send.mockClear()
  // The address is handed over before its server listens, as the plan-review skill does: the
  // page opens only once the port takes a connection.
  const server = http.createServer((_q, r) => r.end('plan'))
  const port = await new Promise<number>((resolve) => {
    const probe = http.createServer().listen(0, '127.0.0.1', () => {
      const p = (probe.address() as { port: number }).port
      probe.close(() => resolve(p))
    })
  })
  const url = `http://localhost:${port}/plan`
  await fs.writeFile(path.join(root, '.factory/state/browser.url'), url)
  await new Promise((r) => setTimeout(r, 1500))
  expect(openUrl).not.toHaveBeenCalled()
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith(url, 'probe'), { timeout: 2500 })
  expect(send).toHaveBeenCalledWith('project:openUrl', { projectId: 'probe', url, outside: false })
  server.close()
}, 20_000)

it('tells the page when the host sent a handed-over page to the default browser', async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-watch-'))
  await fs.mkdir(path.join(root, '.factory/state'), { recursive: true })
  const send = vi.fn()
  // The host answers false: the page did not go to the panel of the app.
  const openUrl = vi.fn(() => false)
  setHost({ userData: root, harnessCli: '', node: process.execPath, nodeEnv: {}, send, openUrl })
  const spy = vi.spyOn(chokidar, 'watch')
  watch('probe', root)
  await new Promise<void>((resolve) => spy.mock.results[0].value.once('ready', resolve))
  const url = 'file:///tmp/page.html'
  await fs.writeFile(path.join(root, '.factory/state/browser.url'), url)
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:openUrl', { projectId: 'probe', url, outside: true }), { timeout: 2500 })
  expect(openUrl).toHaveBeenCalledWith(url, 'probe')
}, 10_000)

it('tracks tickets/done and tickets/cancelled by directory mtime without polling their files', async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-watch-'))
  for (const dir of ['tickets/todo', 'tickets/done', 'tickets/cancelled'])
    await fs.mkdir(path.join(root, '.factory', dir), { recursive: true })
  await fs.writeFile(path.join(root, '.factory/tickets/done/F001.md'), '# Done')
  await fs.writeFile(path.join(root, '.factory/tickets/cancelled/F002.md'), '# Cancelled')
  const send = vi.fn()
  setHost({ userData: root, harnessCli: '', node: process.execPath, nodeEnv: {}, send, openUrl: vi.fn(() => true) })
  const spy = vi.spyOn(chokidar, 'watch')
  watch('probe', root)
  const watcher = spy.mock.results[0].value
  await new Promise<void>((resolve) => watcher.once('ready', resolve))
  const watched = Object.keys(watcher.getWatched())
  expect(watched.some((dir) => dir.includes(`${path.sep}done`) || dir.includes(`${path.sep}cancelled`))).toBe(false)
  await fs.writeFile(path.join(root, '.factory/tickets/done/F003.md'), '# Newly done')
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 3000 })
  send.mockClear()
  await fs.rm(path.join(root, '.factory/tickets/done/F003.md'))
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 3000 })
}, 10_000)
