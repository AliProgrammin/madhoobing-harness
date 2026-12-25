// The work of Claude in the chat, against real turns of the pinned Claude ACP adapter
// (fixtures/acp-work-turn.json): an edit with its diff, permission requests with the agent's
// own options, a command with its live output, and a command that the user stopped. Also the
// saved file after a quit during a tool call, and the rows of a colored diff.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { applyUpdate, chatEntries, permissionCard, stopTools, workSummary, type ChatItem, type ToolItem } from '../src/shared/chat'
import { savedFrom } from '../src/core/chat-disk'
import { counts, diffRows } from '../src/renderer/src/workspace/diffrows'

const work = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'fixtures/acp-work-turn.json'), 'utf8'))
const play = (rec: { updates: unknown[] }, upTo = rec.updates.length): ChatItem[] =>
  rec.updates.slice(0, upTo).reduce((acc: ChatItem[], u) => applyUpdate(acc, u), [] as ChatItem[])
const tools = (items: ChatItem[]): ToolItem[] => items.filter((i): i is ToolItem => i.kind === 'tool')

describe('a recorded edit turn', () => {
  const items = play(work.edit)

  it('shows each tool call with its name, input and result', () => {
    const [read, edit, command] = tools(items)
    expect(read).toMatchObject({ title: 'Read fruit.txt', name: 'Read', tool: 'read', status: 'completed', output: '1\tapples\n2\tpears', input: '{\n  "file_path": "/project/fruit.txt"\n}' })
    expect(edit).toMatchObject({ title: 'Edit fruit.txt', name: 'Edit', tool: 'edit', status: 'completed' })
    expect(edit.input).toBe('{\n  "replace_all": false,\n  "file_path": "/project/fruit.txt"\n}')
    expect(edit.output).toMatch(/has been updated successfully/)
    expect(command).toMatchObject({ tool: 'execute', name: 'Bash', status: 'refused', command: 'for i in 1 2 3; do echo tick $i; sleep 1; done' })
  })

  it('keeps the final diff of the edit, with its first line', () => {
    expect(tools(items)[1].diffs).toEqual([{ path: '/project/fruit.txt', oldText: 'apples\npears', newText: 'apples\nplums', line: 1 }])
    expect(diffRows('apples\npears', 'apples\nplums', 1, 2)).toEqual([
      { type: 'ctx', n: 1, text: 'apples' },
      { type: 'del', n: 2, text: 'pears' },
      { type: 'add', n: 2, text: 'plums' },
    ])
  })

  it('sums up the run of tool calls as one work block', () => {
    const entries = chatEntries(items)
    expect(entries.map((e) => e.kind)).toEqual(['work', 'item'])
    expect(workSummary(tools(items))).toBe('Edited 1 file · Ran 1 command · Read 1 file · 1 not allowed')
  })

  it('shows each permission request with what the tool does and the agent’s own options', () => {
    const edit = permissionCard(work.edit.permissions[0].params)
    expect(edit.title).toBe('Edit fruit.txt')
    expect(edit.options).toEqual([
      { id: 'allow-once', name: 'Yes', kind: 'allow_once' },
      { id: 'allow-with-updates', name: 'Yes, allow all edits during this session', kind: 'allow_always' },
      { id: 'reject', name: 'No', kind: 'reject_once' },
    ])
    expect(edit.tool?.diffs).toEqual([{ path: '/project/fruit.txt', oldText: 'pears', newText: 'plums', line: null }])
    const command = permissionCard(work.edit.permissions[1].params)
    expect(command.options.map((o) => o.name)).toEqual(['Yes', 'No'])
    expect(command.tool).toMatchObject({ command: 'for i in 1 2 3; do echo tick $i; sleep 1; done', tool: 'execute' })
  })
})

describe('a recorded command turn', () => {
  it('shows the output while the command runs, and its exit at the end', () => {
    const running = tools(play(work.command, work.command.updates.findIndex((u: any) => u._meta?.terminal_output_delta) + 1))[0]
    expect(running).toMatchObject({ status: 'pending', term: { text: 'tick 1\ntick 2\ntick 3\ntick 4\n', exit: null, ended: false } })
    const done = tools(play(work.command))[0]
    expect(done).toMatchObject({ status: 'completed', term: { text: 'tick 1\ntick 2\ntick 3\ntick 4\ntick 5', exit: 0, ended: true } })
  })
})

describe('a recorded turn that the user stopped', () => {
  it('says that the command stopped, with the output it gave', () => {
    const tool = tools(play(work.stop))[0]
    expect(tool.status).toBe('stopped')
    // Without the note of Claude Code to the model.
    expect(tool.term?.text).toBe(Array.from({ length: 11 }, (_, i) => `wait ${i + 1}`).join('\n'))
    expect(workSummary([tool])).toBe('Ran 1 command · Stopped')
  })

  it('a tool line that runs at a quit says that it stopped, also after a restart', () => {
    const running = play(work.stop, work.stop.cancelAt)
    expect(tools(running)[0].status).toBe('pending')
    expect(tools(stopTools(running))[0]).toMatchObject({ status: 'stopped', term: { ended: true } })
    const saved = savedFrom({ path: '/p', chats: [{ chatId: 'c1', items: running }] }, '/p')
    expect(tools(saved.chats[0].items)[0]).toMatchObject({ status: 'stopped', command: tools(running)[0].command })
  })
})

describe('the rows of a colored diff', () => {
  it('shows one line around each change, a gap between changes, and the counts', () => {
    const before = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].join('\n') + '\n'
    const after = ['a', 'B', 'c', 'd', 'e', 'f', 'G', 'h'].join('\n') + '\n'
    const rows = diffRows(before, after, 1, 1)
    expect(rows.map((r) => `${r.type}${r.n ?? ''}:${r.text}`)).toEqual(['ctx1:a', 'del2:b', 'add2:B', 'ctx3:c', 'gap:', 'ctx6:f', 'del7:g', 'add7:G', 'add8:h'])
    expect(counts(rows)).toEqual({ plus: 3, minus: 2 })
  })

  it('shows a new file as added lines', () => {
    expect(diffRows(null, 'Dark blue\n')).toEqual([{ type: 'add', n: 1, text: 'Dark blue' }])
  })
})
