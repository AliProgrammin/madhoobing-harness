// The watch of the .harness folder: a change that a screen shows refreshes the project, and a page that
// an agent hands over opens when its server answers.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { setHost } from '../src/core/host'
import { unwatchAll, watch } from '../src/core/watch'
import { nodeHost } from './host'

let root = ''
const send = vi.fn()
const openUrl = vi.fn(() => true)
const put = async (rel: string, text: string): Promise<void> => fs.writeFile(path.join(root, '.harness', rel), text)
const changed = (): Promise<void> => vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'probe'), { timeout: 3000 })
/** The system tells about a write a moment later. Wait until the last one is through. */
const quiet = async (): Promise<void> => {
  await new Promise((r) => setTimeout(r, 500))
  send.mockClear()
}

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'harness-watch-')))
  for (const dir of ['slices', 'local', 'state/reviews/one', 'state/activity']) await fs.mkdir(path.join(root, '.harness', dir), { recursive: true })
  send.mockReset()
  openUrl.mockReset().mockReturnValue(true)
  setHost({ ...nodeHost(), send, openUrl })
  watch('probe', root)
  await quiet()
})
afterEach(async () => {
  unwatchAll()
  await fs.rm(root, { recursive: true, force: true })
})

it('refreshes the project for a slice, a login, the check command and a review page', async () => {
  for (const rel of ['slices/pay.md', 'local/credentials.md', 'config.json', 'state/reviews/one/request.json']) {
    await put(rel, 'x\n')
    await changed()
    await quiet()
  }
  await fs.rm(path.join(root, '.harness/slices/pay.md'))
  await changed()
})

it('stays quiet for the files that no screen shows', async () => {
  await put('state/activity/log.jsonl', '{}\n')
  await fs.mkdir(path.join(root, '.harness/skills/x'), { recursive: true })
  await put('skills/x/SKILL.md', 'x\n')
  await new Promise((r) => setTimeout(r, 700))
  expect(send).not.toHaveBeenCalledWith('project:changed', 'probe')
})

it('sends one refresh for many writes at once', async () => {
  await Promise.all(Array.from({ length: 30 }, (_, i) => put(`slices/s-${i}.md`, 'x\n')))
  await changed()
  await new Promise((r) => setTimeout(r, 600))
  expect(send.mock.calls.filter(([c]) => c === 'project:changed').length).toBeLessThanOrEqual(3)
})

it('opens a page that an agent hands over when its port answers, and clears the address', async () => {
  const server = http.createServer((_q, r) => r.end('plan'))
  const port = await new Promise<number>((resolve) => {
    const probe = http.createServer().listen(0, '127.0.0.1', () => {
      const p = (probe.address() as { port: number }).port
      probe.close(() => resolve(p))
    })
  })
  const url = `http://localhost:${port}/plan`
  await put('state/browser.url', `${url}\n`)
  await new Promise((r) => setTimeout(r, 1000))
  expect(openUrl).not.toHaveBeenCalled()
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith(url, 'probe'), { timeout: 3000 })
  expect(send).toHaveBeenCalledWith('project:openUrl', { projectId: 'probe', url, outside: false })
  await expect(fs.stat(path.join(root, '.harness/state/browser.url'))).rejects.toThrow()
  server.close()
}, 15_000)

it('tells the page when the host sent it to the default browser, and opens no other kind of address', async () => {
  openUrl.mockReturnValue(false)
  await put('state/browser.url', 'javascript:alert(1)')
  await quiet()
  expect(openUrl).not.toHaveBeenCalled()
  const url = 'file:///tmp/page.html'
  await put('state/browser.url', url)
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:openUrl', { projectId: 'probe', url, outside: true }), { timeout: 3000 })
})
