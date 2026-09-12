import { afterEach, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import chokidar from 'chokidar'
import { watch, unwatchAll } from '../src/core/watch'
import { setHost } from '../src/core/host'

let root = ''
afterEach(async () => { unwatchAll(); vi.restoreAllMocks(); if (root) await fs.rm(root, { recursive: true, force: true }) })
it('polls board paths only and receives a handoff created after startup', async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-watch-'))
  for (const dir of ['tickets/todo', 'artifacts/render/cache', 'state/scratch/deep'])
    await fs.mkdir(path.join(root, '.factory', dir), { recursive: true })
  const send = vi.fn()
  const openUrl = vi.fn()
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
  await fs.writeFile(path.join(root, '.factory/state/browser.url'), 'http://localhost:4321/plan')
  await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith('http://localhost:4321/plan'), { timeout: 2500 })
  expect(send).toHaveBeenCalledWith('project:openUrl', { projectId: 'probe', url: 'http://localhost:4321/plan' })
})
