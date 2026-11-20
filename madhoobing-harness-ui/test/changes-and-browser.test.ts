// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DEFAULT_PREVIEW_PROJECT,
  MAX_PREVIEW_VIEWS,
  PreviewManager,
  parseShowArgs,
} from '../src/shared/preview'
import { readChanges } from '../src/core/factory'
import {
  ChangesPanel,
  extractUrl,
  formatShortDate,
  markAllChangesSeen,
  seenChangeIds,
} from '../src/renderer/src/components/ChangesPanel'
import { useStore } from '../src/renderer/src/store'
import type { ChangeEntry } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let tmpRoot = ''
const container = document.createElement('div')
document.body.append(container)
let reactRoot: ReturnType<typeof createRoot> | null = null

afterEach(async () => {
  if (reactRoot) {
    act(() => reactRoot!.unmount())
    reactRoot = null
  }
  localStorage.clear()
  vi.restoreAllMocks()
  if (tmpRoot) {
    await fs.rm(tmpRoot, { recursive: true, force: true })
    tmpRoot = ''
  }
})

describe('F113 per-project browser state (PreviewManager)', () => {
  it('isolates views, URLs, and console logs per project and preserves backward-compatible defaults', () => {
    const mgr = new PreviewManager<{ id: string }>()
    expect(mgr.active).toBe(DEFAULT_PREVIEW_PROJECT)
    expect(mgr.resolve()).toBe(DEFAULT_PREVIEW_PROJECT)

    mgr.setUrl(undefined, 'http://localhost:3000/')
    expect(mgr.getUrl()).toBe('http://localhost:3000/')

    mgr.setActive('proj-a')
    mgr.setUrl('proj-a', 'http://localhost:4100/plan')
    mgr.setView('proj-a', { id: 'view-a' })
    mgr.pushLog('proj-a', { level: 'error', text: 'boom A', source: 'a.js', line: 10 })

    mgr.setActive('proj-b')
    mgr.setUrl('proj-b', 'http://localhost:5200/app')
    mgr.setView('proj-b', { id: 'view-b' })
    mgr.pushLog('proj-b', { level: 'warn', text: 'warn B', source: 'b.js', line: 3 })

    // Switching projects keeps each project's own URL, view, and console output intact.
    expect(mgr.getUrl('proj-a')).toBe('http://localhost:4100/plan')
    expect(mgr.getUrl('proj-b')).toBe('http://localhost:5200/app')
    expect(mgr.getView('proj-a')).toEqual({ id: 'view-a' })
    expect(mgr.getView('proj-b')).toEqual({ id: 'view-b' })
    expect(mgr.getLogs('proj-a')).toHaveLength(1)
    expect(mgr.getLogs('proj-a')[0].text).toBe('boom A')
    expect(mgr.getLogs('proj-b')).toHaveLength(1)
    expect(mgr.getLogs('proj-b')[0].text).toBe('warn B')

    // Omitting projectId resolves to the active project ('proj-b').
    expect(mgr.getUrl()).toBe('http://localhost:5200/app')
    expect(mgr.getLogs()[0].text).toBe('warn B')

    // Clearing proj-b logs leaves proj-a logs untouched.
    mgr.clearLogs('proj-b')
    expect(mgr.getLogs('proj-b')).toHaveLength(0)
    expect(mgr.getLogs('proj-a')).toHaveLength(1)
  })

  it('evicts the least-recently-used hidden view above MAX_PREVIEW_VIEWS while remembering its URL', () => {
    expect(MAX_PREVIEW_VIEWS).toBe(6)
    const mgr = new PreviewManager<{ name: string }>(MAX_PREVIEW_VIEWS)
    for (let i = 1; i <= 6; i++) {
      const id = `p${i}`
      mgr.setActive(id)
      mgr.setUrl(id, `http://localhost:300${i}/`)
      const evicted = mgr.setView(id, { name: `v${i}` })
      expect(evicted).toEqual([])
    }
    expect(mgr.viewCount()).toBe(6)

    // Touch p1 so p2 becomes the least-recently-used hidden view.
    mgr.touch('p1')
    mgr.setActive('p6')

    // Adding a 7th project evicts p2 (not active p6, not recently touched p1).
    mgr.setUrl('p7', 'http://localhost:3007/')
    const evicted = mgr.setView('p7', { name: 'v7' })
    expect(evicted).toEqual([{ id: 'p2', view: { name: 'v2' } }])
    expect(mgr.viewCount()).toBe(6)
    expect(mgr.getView('p2')).toBeUndefined()
    expect(mgr.getView('p1')).toEqual({ name: 'v1' })
    expect(mgr.getView('p6')).toEqual({ name: 'v6' })
    expect(mgr.getView('p7')).toEqual({ name: 'v7' })
    // The evicted project's URL is still remembered so switching back reloads seamlessly.
    expect(mgr.getUrl('p2')).toBe('http://localhost:3002/')
  })

  it('parses legacy and per-project preview:show arguments cleanly', () => {
    expect(parseShowArgs('')).toEqual({ url: '', projectId: undefined })
    expect(parseShowArgs('http://localhost:3000/app')).toEqual({
      url: 'http://localhost:3000/app',
      projectId: undefined,
    })
    expect(parseShowArgs('/token/preview/3000/')).toEqual({
      url: '/token/preview/3000/',
      projectId: undefined,
    })
    expect(parseShowArgs('proj-abc123')).toEqual({ url: '', projectId: 'proj-abc123' })
    expect(parseShowArgs('http://localhost:3000/', 'proj-abc123')).toEqual({
      url: 'http://localhost:3000/',
      projectId: 'proj-abc123',
    })
  })
})

describe('F110 readChanges and ChangesPanel', () => {
  async function writeChanges(content: string): Promise<string> {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-changes-'))
    await fs.mkdir(path.join(tmpRoot, '.factory'), { recursive: true })
    await fs.writeFile(path.join(tmpRoot, '.factory', 'changes.json'), content)
    return tmpRoot
  }

  it('reads .factory/changes.json newest first and normalizes statuses', async () => {
    const dir = await writeChanges(
      JSON.stringify({
        version: 1,
        entries: [
          {
            id: 'C1',
            title: 'Older change',
            behavior: 'Users can filter by milestone.',
            where: 'Board tab',
            status: 'built',
            date: '2026-11-18T09:00:00Z',
            reported: true,
          },
          {
            id: 'C2',
            title: 'Live deployment',
            behavior: 'Checkout works end to end.',
            where: 'https://staging.example.com/checkout',
            status: 'live',
            date: '2026-11-20T14:30:00Z',
            reported: false,
            session: 's-42',
          },
          {
            id: 'C3',
            title: 'Blocked item',
            behavior: 'Waiting on API key.',
            where: 'Settings',
            status: 'blocked',
            date: '2026-11-19T12:00:00Z',
            reported: false,
          },
          {
            id: 'C4',
            title: 'Unknown status falls back to built',
            behavior: 'Fallback check.',
            where: '',
            status: 'weird',
            date: '2026-11-17T08:00:00Z',
            reported: false,
          },
        ],
      }),
    )

    const entries = await readChanges(dir)
    expect(entries.map((e) => e.id)).toEqual(['C2', 'C3', 'C1', 'C4'])
    expect(entries[0]).toEqual({
      id: 'C2',
      title: 'Live deployment',
      behavior: 'Checkout works end to end.',
      where: 'https://staging.example.com/checkout',
      status: 'live',
      date: '2026-11-20T14:30:00Z',
      reported: false,
      session: 's-42',
    })
    expect(entries[3].status).toBe('built')
  })

  it('returns an empty list when changes.json is absent, malformed, or wrong shape', async () => {
    expect(await readChanges(await writeChanges('{not valid json'))).toEqual([])
    expect(await readChanges(await writeChanges(JSON.stringify({ version: 1, entries: 'nope' })))).toEqual([])
    await fs.rm(path.join(tmpRoot, '.factory', 'changes.json'))
    expect(await readChanges(tmpRoot)).toEqual([])
  })

  it('extracts http/https URLs safely and formats short dates', () => {
    expect(extractUrl('Try at https://app.example.com/login.')).toBe('https://app.example.com/login')
    expect(extractUrl('http://localhost:5173/demo')).toBe('http://localhost:5173/demo')
    expect(extractUrl('javascript:alert(1)')).toBeNull()
    expect(extractUrl('Board tab -> Milestones')).toBeNull()

    const now = Date.parse('2026-11-20T15:00:00Z')
    expect(formatShortDate('2026-11-20T14:55:00Z', now)).toBe('5m ago')
    expect(formatShortDate('2026-11-20T12:00:00Z', now)).toBe('3h ago')
    expect(formatShortDate('2026-11-10', now)).toBe('Nov 10')
  })

  it('renders status pills, clickable URL links, plain labels, and Mark all seen', () => {
    const openInBrowser = vi.fn(async () => {})
    useStore.setState({ openInBrowser } as any)
    const onMarkAllSeen = vi.fn()
    const onClose = vi.fn()
    const entries: ChangeEntry[] = [
      {
        id: 'C1',
        title: 'Live login flow',
        behavior: 'Users sign in with email and password.',
        where: 'https://app.example.com/login',
        status: 'live',
        date: '2026-11-20T14:00:00Z',
        reported: false,
      },
      {
        id: 'C2',
        title: 'Blocked billing',
        behavior: 'Needs Stripe test key.',
        where: 'Billing settings',
        status: 'blocked',
        date: '2026-11-19',
        reported: false,
      },
    ]

    reactRoot = createRoot(container)
    act(() => {
      reactRoot!.render(
        React.createElement(ChangesPanel, {
          changes: entries,
          projectId: 'proj-1',
          seenIds: seenChangeIds('proj-1'),
          onMarkAllSeen,
          onClose,
        }),
      )
    })

    const pills = [...container.querySelectorAll('.change-pill')].map((el) => ({
      text: el.textContent,
      cls: el.className,
    }))
    expect(pills).toEqual([
      { text: 'Live', cls: 'change-pill is-live' },
      { text: 'Blocked', cls: 'change-pill is-blocked' },
    ])

    const link = container.querySelector<HTMLButtonElement>('.change-link')
    expect(link).not.toBeNull()
    act(() => link!.click())
    expect(openInBrowser).toHaveBeenCalledWith('https://app.example.com/login', 'proj-1')

    expect(container.querySelector('.change-where')?.textContent).toBe('Billing settings')

    const markBtn = [...container.querySelectorAll('button')].find((b) => b.textContent?.includes('Mark all seen'))
    expect(markBtn).toBeDefined()
    act(() => markBtn!.click())
    expect(onMarkAllSeen).toHaveBeenCalledTimes(1)

    const persisted = markAllChangesSeen('proj-1', ['C1', 'C2'])
    expect(persisted.has('C1')).toBe(true)
    expect(seenChangeIds('proj-1').has('C2')).toBe(true)
  })
})
