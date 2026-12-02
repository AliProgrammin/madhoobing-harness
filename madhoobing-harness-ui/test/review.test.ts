import { afterEach, expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readReview } from '../src/core/factory'

let root = ''
afterEach(async () => { if (root) await fs.rm(root, { recursive: true, force: true }) })

async function withReview(content: string): Promise<string> {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-review-'))
  await fs.mkdir(path.join(root, '.factory', 'state'), { recursive: true })
  await fs.writeFile(path.join(root, '.factory', 'state', 'review.json'), content)
  return root
}

const file = (over: Record<string, unknown>): string =>
  JSON.stringify({ url: 'http://localhost:4391', title: 'The plan', pages: ['/tmp/plan.md'], pid: process.pid, ...over })

it('shows a review whose process lives and whose page is local', async () => {
  expect(await readReview(await withReview(file({})))).toEqual({ url: 'http://localhost:4391/', title: 'The plan' })
  expect(await readReview(await withReview(file({ url: 'http://127.0.0.1:4391/x' })))).toEqual({ url: 'http://127.0.0.1:4391/x', title: 'The plan' })
})

it('carries the time the review opened, and drops a time that is not a date', async () => {
  const at = '2026-12-02T09:00:00.000Z'
  expect(await readReview(await withReview(file({ startedAt: at })))).toEqual({ url: 'http://localhost:4391/', title: 'The plan', startedAt: at })
  expect(await readReview(await withReview(file({ startedAt: 'soon' })))).toEqual({ url: 'http://localhost:4391/', title: 'The plan' })
})

it('shows no review for a dead pid, bad JSON, a missing file or a page that is not local', async () => {
  const child = spawn(process.execPath, ['-e', ''])
  await new Promise((resolve) => child.once('exit', resolve))
  expect(await readReview(await withReview(file({ pid: child.pid })))).toBeNull()
  expect(await readReview(await withReview('{"url":'))).toBeNull()
  expect(await readReview(await withReview(file({ url: 'https://example.com' })))).toBeNull()
  expect(await readReview(await withReview(file({ url: 'https://localhost:4391' })))).toBeNull()
  expect(await readReview(await withReview(file({ pid: 'x' })))).toBeNull()
  await fs.rm(path.join(root, '.factory', 'state', 'review.json'))
  expect(await readReview(root)).toBeNull()
})
