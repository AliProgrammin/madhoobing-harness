// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { BoardPanel } from '../src/renderer/src/components/BoardPanel'
import { FilesPanel } from '../src/renderer/src/components/FilesPanel'
import { useStore } from '../src/renderer/src/store'
import type { Project, ProjectState } from '../src/shared/types'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const project: Project = { id: 'one', name: 'One', path: '/one', kind: 'develop', color: '#6B5CFF', addedAt: 0 }
const state: ProjectState = {
  id: 'one', tickets: [{ id: 'F001', title: 'F001', milestone: null, status: 'in-review', path: '', body: '', blockedBy: [] }],
  milestones: [], board: { todo: 0, prog: 0, review: 1, done: 0 }, next: null, panes: [], agent: 'idle', handy: { notes: [], source: '.factory/verify.md', hasCredentials: false },
}

// A markdown file is written by an agent, or copied from anywhere. Shown in the app, it must
// not run there or frame a project page.
const text = '# Report\n\n<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n<iframe src="/files/one/x.html"></iframe>\n\n<form action="/logout"><button>Go</button></form>'

it('shows evidence markdown through the sanitizer', async () => {
  vi.stubGlobal('harness', {
    ticket: {
      evidence: async () => ({ ok: true, data: [{ date: '2026-10-01', path: 'report.md', note: 'the report', local: false }] }),
      short: async () => ({ ok: true, data: null }),
    },
    files: { read: async () => ({ ok: true, data: { url: '/files/one/report.md', kind: 'text', ext: '.md', text } }) },
  })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  useStore.setState({ states: { one: state }, milestoneFilters: {} })
  act(() => root.render(<BoardPanel project={project} />))
  await act(async () => container.querySelector<HTMLElement>('.card')!.click())
  await act(async () => container.querySelector<HTMLButtonElement>('.evidence-path')!.click())
  const doc = [...container.querySelectorAll('.doc')].at(-1)!
  expect(doc.querySelector('h1')?.textContent).toBe('Report')
  expect(doc.innerHTML).not.toMatch(/<script|onerror|<iframe|<form/)
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

it('previews a markdown file through the sanitizer', async () => {
  vi.stubGlobal('harness', {
    files: {
      tree: async () => ({ ok: true, data: [] }),
      read: async () => ({ ok: true, data: { url: '/files/one/notes.md', kind: 'text', ext: '.md', text } }),
      stamps: async () => ({ ok: true, data: {} }),
    },
    git: { changes: async () => ({ ok: true, data: { repository: false, branch: '', head: null, files: [], commits: [] } }) },
    checks: { commands: async () => ({ ok: true, data: [] }), state: async () => ({ ok: true, data: null }) },
  })
  // jsdom has no layout: no ResizeObserver and no scrollIntoView, which the tab strip uses.
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  Element.prototype.scrollIntoView ??= () => {}
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  useStore.setState({ pendingFile: { path: 'notes.md' } })
  await act(async () => root.render(<FilesPanel project={project} />))
  // The file opens after its read: let the promises settle.
  await act(async () => new Promise((r) => setTimeout(r, 30)))
  const doc = container.querySelector('.md-page .doc')!
  expect(doc.querySelector('h1')?.textContent).toBe('Report')
  expect(doc.innerHTML).not.toMatch(/<script|onerror|<iframe|<form/)
  act(() => root.unmount())
  vi.unstubAllGlobals()
})
