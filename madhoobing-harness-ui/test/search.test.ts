// Cmd K: one list of the projects, chats, slices, actions, folders and files.
import { describe, expect, it } from 'vitest'
import { foldersOf, score, search, type Searchable } from '../src/renderer/src/workspace/find'

const from: Searchable = {
  projects: [
    { id: 'p1', name: 'ledger' },
    { id: 'p2', name: 'beacon' },
  ],
  chats: [
    { key: 'p1:1', projectId: 'p1', title: 'Claude chat 1' },
    { key: 'p2:1', projectId: 'p2', title: 'Invoice ideas' },
  ],
  slices: [{ path: '/beacon/.harness/slices/pay.md', projectId: 'p2', title: 'Pay by card', state: 'To do' }],
  actions: [{ id: 'settings', label: 'Open settings' }],
  projectId: 'p1',
  files: ['billing/invoice.ts', 'billing/db.ts', '.harness/slices/save-invoice.md', 'README.md'],
  recent: ['billing/db.ts', 'README.md'],
}

describe('Cmd K', () => {
  it('derives each folder one time from the file paths', () => {
    expect(foldersOf(from.files).sort()).toEqual(['.harness', '.harness/slices', 'billing'])
  })

  it('ranks the same name, then a start, then a part of the name, then the path', () => {
    expect(score('invoice.ts', 'billing/invoice.ts', 'invoice.ts')).toBe(0)
    expect(score('invoice.ts', 'billing/invoice.ts', 'inv')).toBe(1)
    expect(score('invoice.ts', 'billing/invoice.ts', 'voice')).toBe(2)
    expect(score('invoice.ts', 'billing/invoice.ts', 'billing/')).toBe(3)
    expect(score('Claude chat 1', 'Claude chat 1 ledger', 'chat ledger')).toBe(4)
    expect(score('invoice.ts', 'billing/invoice.ts', 'nothing')).toBe(-1)
  })

  it('shows the recent files, then the projects, the chats and the actions when nothing is typed', () => {
    expect(search(from, '').slice(0, 2).map((h) => h.id)).toEqual(['billing/db.ts', 'README.md'])
    expect(search(from, '').map((h) => h.kind)).toEqual(['file', 'file', 'project', 'project', 'chat', 'chat', 'action'])
  })

  it('finds a project, a chat in another project, a file and a folder', () => {
    expect(search(from, 'bea')[0]).toMatchObject({ kind: 'project', id: 'p2' })
    expect(search(from, 'claude chat 1')[0]).toMatchObject({ kind: 'chat', id: 'p1:1', sub: 'Chat in ledger' })
    expect(search(from, 'invoice')[0]).toMatchObject({ kind: 'chat', label: 'Invoice ideas' })
    expect(search(from, 'invoice.')[0]).toMatchObject({ kind: 'file', id: 'billing/invoice.ts', sub: 'File in ledger · billing/invoice.ts' })
    expect(search(from, 'harness/slices')[0]).toMatchObject({ kind: 'folder', id: '.harness/slices' })
    expect(search(from, 'billing')[0]).toMatchObject({ kind: 'folder', id: 'billing' })
  })

  it('finds a slice of any project by its title, with its state, and an action by its words', () => {
    expect(search(from, 'card')[0]).toMatchObject({ kind: 'slice', id: '/beacon/.harness/slices/pay.md', projectId: 'p2', sub: 'Slice in beacon · To do' })
    expect(search(from, 'settings')[0]).toMatchObject({ kind: 'action', id: 'settings' })
  })

  it('gives a chat its agent, so the list can show the icon', () => {
    const chats = [{ key: 't3:7', projectId: 'p2', title: 'Fix the gauge', agent: 'Codex' }]
    expect(search({ ...from, chats }, 'gauge')[0]).toMatchObject({ kind: 'chat', id: 't3:7', agent: 'Codex', sub: 'Chat in beacon' })
  })

  it('looks only at the files of the open project, and keeps the list short', () => {
    expect(search({ ...from, projectId: null }, 'invoice.').length).toBe(0)
    const files = Array.from({ length: 200 }, (_, i) => `src/file-${i}.ts`)
    expect(search({ ...from, files }, 'file', 60)).toHaveLength(60)
  })
})
