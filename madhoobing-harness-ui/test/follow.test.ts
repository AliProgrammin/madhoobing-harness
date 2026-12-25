// F173: what the agent did in a Harness chat, and the chip that names the tool that shows it.
import { describe, expect, it } from 'vitest'
import type { ChatItem, ToolItem } from '../src/shared/chat'
import { NO_HINT, hintAfter, stageEvents } from '../src/shared/follow'

const edit = (status: string): ToolItem => ({
  kind: 'tool', id: 'e1', title: 'Edit invoice.ts', status, tool: 'edit', name: 'Edit',
  diffs: [{ path: '/ledger/billing/invoice.ts', oldText: 'a\n', newText: 'b\n', line: 3 }],
})
const run = (status: string, id = 'r1'): ToolItem => ({ kind: 'tool', id, title: 'Terminal', status, tool: 'execute', name: 'Bash', command: 'npm test -- invoice' })
const user: ChatItem = { kind: 'user', text: 'Go' }

describe('the events of a chat', () => {
  it('names an edit when it ends, and a command when it starts', () => {
    expect(stageEvents([user], [user, edit('in_progress')])).toEqual([])
    expect(stageEvents([user, edit('in_progress')], [user, edit('completed')])).toEqual([{ kind: 'edit', files: ['/ledger/billing/invoice.ts'] }])
    expect(stageEvents([user], [user, run('pending')])).toEqual([{ kind: 'run-start', id: 'r1' }])
    expect(stageEvents([user, run('in_progress')], [user, run('completed')])).toEqual([])
  })

  it('gives no event for what was already there, so a chat that loads moves nothing', () => {
    const items = [user, edit('completed'), run('completed')]
    expect(stageEvents(items, items)).toEqual([])
  })
})

describe('the chip of a chat', () => {
  it('names each edited file once, and the last command', () => {
    let hint = stageEvents([user, edit('in_progress')], [user, edit('completed'), run('in_progress')]).reduce(hintAfter, NO_HINT)
    expect(hint).toEqual({ files: ['/ledger/billing/invoice.ts'], run: 'r1' })
    hint = hintAfter(hintAfter(hint, { kind: 'edit', files: ['/a.ts', '/ledger/billing/invoice.ts'] }), { kind: 'run-start', id: 'r2' })
    expect(hint).toEqual({ files: ['/ledger/billing/invoice.ts', '/a.ts'], run: 'r2' })
  })
})
