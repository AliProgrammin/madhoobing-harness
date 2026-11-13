import { afterEach, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readReady } from '../src/core/factory'
import { attentionOf } from '../src/shared/attention'
import { markSeen, unseen } from '../src/renderer/src/ready'
import type { Project, ProjectState, ReadyFeature } from '../src/shared/types'

let root = ''
afterEach(async () => { vi.unstubAllGlobals(); if (root) await fs.rm(root, { recursive: true, force: true }) })

async function withReady(content: string): Promise<string> {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-ready-'))
  await fs.mkdir(path.join(root, '.factory', 'state'), { recursive: true })
  await fs.writeFile(path.join(root, '.factory', 'state', 'ready.json'), content)
  return root
}

it('reads dated entries newest first and keeps only an http or https url', async () => {
  const dir = await withReady(JSON.stringify([
    { feature: 'Old (F001)', getTo: 'open it', url: 'https://a.example.com/x', at: '2026-11-12T10:00:00.000Z' },
    { feature: 'New (F002)', getTo: 'run it', url: null, at: '2026-11-13T18:00:00.000Z' },
    { feature: 'Bad url (F003)', getTo: 'see it', url: 'javascript:alert(1)', at: '2026-11-11T00:00:00.000Z' },
  ]))
  expect(await readReady(dir)).toEqual([
    { feature: 'New (F002)', getTo: 'run it', url: null, at: '2026-11-13T18:00:00.000Z' },
    { feature: 'Old (F001)', getTo: 'open it', url: 'https://a.example.com/x', at: '2026-11-12T10:00:00.000Z' },
    { feature: 'Bad url (F003)', getTo: 'see it', url: null, at: '2026-11-11T00:00:00.000Z' },
  ])
})

it('shows nothing for a null date, bad JSON or a missing file', async () => {
  expect(await readReady(await withReady(JSON.stringify([{ feature: 'X', getTo: 'y', url: null, at: null }])))).toEqual([])
  expect(await readReady(await withReady('[{"feature":'))).toEqual([])
  expect(await readReady(await withReady('{"feature":"X"}'))).toEqual([])
  await fs.rm(path.join(root, '.factory', 'state', 'ready.json'))
  expect(await readReady(root)).toEqual([])
})

it('makes one row per entry, hides the seen ones and shows at most five per project', () => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
  const ready: ReadyFeature[] = [6, 5, 4, 3, 2, 1].map((d) => ({ feature: `F${d}`, getTo: 'go', url: null, at: `2026-11-0${d}T00:00:00.000Z` }))
  const project = { id: 'p', name: 'Lunch' } as Project
  const rows = attentionOf([project], { p: { agent: 'idle', panes: [], tickets: [], ready } as unknown as ProjectState })
  expect(rows.map((r) => r.title)).toEqual(ready.map((r) => `Ready to try: ${r.feature}`))
  expect(rows.every((r) => r.kind === 'ready')).toBe(true)
  expect(unseen(rows).map((r) => r.title)).toEqual(['F6', 'F5', 'F4', 'F3', 'F2'].map((f) => `Ready to try: ${f}`))
  markSeen('p', rows[0].seenKey!)
  expect(unseen(rows).map((r) => r.title)).toEqual(['F5', 'F4', 'F3', 'F2', 'F1'].map((f) => `Ready to try: ${f}`))
  expect(saved.has('readySeen:p')).toBe(true)
})
