// The Codex chat against real turns of the Codex app server (fixtures/codex-turns.json, recorded
// with codex-cli 0.177.3): the items become chat lines, the requests become cards, and the
// answers of the cards are the answers that the real app server took.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  ASYNC_SKIPPED,
  applyAgentDelta,
  applyItem,
  applyOutputDelta,
  asyncAnswer,
  asyncCard,
  asyncQuestions,
  changeDiffs,
  commandCard,
  commandText,
  decisionOf,
  fileCard,
  userInputCard,
  userInputResponse,
} from '../src/core/codex-items'
import { CODEX_PROTOCOL_VERSION } from '../src/core/codex-protocol/version'
import { diffRows } from '../src/renderer/src/workspace/diffrows'
import { replySummary, stopTools, workSummary, type ChatItem, type ToolItem } from '../src/shared/chat'

const fixture = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'fixtures/codex-turns.json'), 'utf8'))
type Msg = { method?: string; id?: number; params?: any; result?: any }
const wire = (name: string): { dir: string; msg: Msg }[] => fixture.turns[name].wire

/** The chat after the notifications of a recorded turn, up to a message. */
function play(name: string, until?: (m: Msg) => boolean): ChatItem[] {
  let items: ChatItem[] = []
  for (const { dir, msg } of wire(name)) {
    if (dir !== 'in') continue
    if (until?.(msg)) break
    if (msg.method === 'item/started' || msg.method === 'item/completed') items = applyItem(items, msg.params.item, msg.method === 'item/completed')
    else if (msg.method === 'item/agentMessage/delta') items = applyAgentDelta(items, msg.params.itemId, msg.params.delta)
    else if (msg.method === 'item/commandExecution/outputDelta') items = applyOutputDelta(items, msg.params.itemId, msg.params.delta)
  }
  return items
}
const tools = (items: ChatItem[]): ToolItem[] => items.filter((i): i is ToolItem => i.kind === 'tool')
const request = (name: string, method: string, n = 0): Msg => wire(name).filter((m) => m.dir === 'in' && m.msg.method === method && m.msg.id !== undefined)[n].msg
/** What the real client answered to a request of the server. */
const answered = (name: string, id: number): unknown => wire(name).find((m) => m.dir === 'out' && m.msg.id === id && 'result' in m.msg)!.msg.result

describe('the pinned protocol', () => {
  it('is the protocol of the Codex that recorded the turns', () => {
    expect(CODEX_PROTOCOL_VERSION).toBe('0.177.3')
    expect(fixture.codex).toBe(CODEX_PROTOCOL_VERSION)
  })
})

describe('a recorded question turn (request_user_input, the turn waits)', () => {
  it('shows the question with its options and an Other box, and answers as the real client did', () => {
    const ask = request('blocking', 'item/tool/requestUserInput')
    const card = userInputCard(ask.params)
    expect(card.questions).toEqual([
      {
        key: 'fruit',
        header: 'Fruit',
        text: 'Which fruit should I add?',
        multi: false,
        options: [
          { value: 'Kiwi', label: 'Kiwi', description: expect.any(String) },
          { value: 'Mango', label: 'Mango', description: expect.any(String) },
        ],
        otherKey: 'fruit:other',
      },
    ])
    const reply = { picks: { fruit: ['Mango'] }, other: { 'fruit:other': 'a ripe one' } }
    expect(userInputResponse(card, reply)).toEqual(answered('blocking', ask.id!))
    expect(replySummary(card, reply)).toBe('Mango - a ripe one')
    // Skip gives no answers: Codex goes on with its best judgment. A pick that the card does
    // not offer does not pass.
    expect(userInputResponse(card, null)).toEqual({ answers: {} })
    expect(userInputResponse(card, { picks: { fruit: ['Papaya'] }, other: {} })).toEqual({ answers: {} })
  })

  it('takes a question with no options as free text, and hides a secret', () => {
    const card = userInputCard({ threadId: 't', turnId: 'u', itemId: 'i', isBlocking: true, autoResolutionMs: null, questions: [{ id: 'name', header: 'Name', question: 'Your name?', isOther: false, isSecret: true, options: null }] })
    expect(card.questions[0]).toMatchObject({ options: [], otherKey: 'name:other', secret: true })
    const reply = { picks: {}, other: { 'name:other': 'Ada' } }
    expect(userInputResponse(card, reply)).toEqual({ answers: { name: { answers: ['Ada'] } } })
    expect(replySummary(card, reply)).toBe('(secret, not shown)')
  })

  it('shows the file change with its diff on its card, and the decision reaches Codex', () => {
    const ask = request('blocking', 'item/fileChange/requestApproval')
    const items = play('blocking', (m) => m === ask)
    const tool = tools(items).find((t) => t.id === ask.params.itemId)
    const card = fileCard(ask.params, tool)
    expect(card.title).toBe('Edit fruit.txt?')
    expect(card.options.map((o) => o.name)).toEqual(['Allow', 'Allow for this chat', 'Decline', 'Decline and stop'])
    expect(card.tool?.diffs).toEqual([{ path: '/project/fruit.txt', oldText: 'pears\n', newText: 'pears\nMango\n', line: 2 }])
    expect({ decision: decisionOf(card, 'accept') }).toEqual(answered('blocking', ask.id!))
    // The diff shows the one added line, with the line around it.
    const d = card.tool!.diffs![0]
    expect(diffRows(d.oldText, d.newText, d.line!, 2)).toEqual([
      { type: 'ctx', n: 2, text: 'pears' },
      { type: 'add', n: 3, text: 'Mango' },
    ])
  })

  it('offers the decisions that Codex lists for a command, and Decline, with no lasting rule', () => {
    const allow = request('blocking', 'item/commandExecution/requestApproval', 0)
    const items = play('blocking', (m) => m === allow)
    const card = commandCard(allow.params, tools(items).find((t) => t.id === allow.params.itemId))
    // Codex lists accept, an exec policy rule and cancel. The rule changes the settings of
    // Codex, so the card leaves it out; Decline is always there.
    expect(allow.params.availableDecisions).toHaveLength(3)
    expect(card.title).toBe('Run wc -l fruit.txt?')
    expect(card.options.map((o) => [o.id, o.name])).toEqual([['accept', 'Allow'], ['decline', 'Decline'], ['cancel', 'Decline and stop']])
    expect(card.tool?.command).toBe('wc -l fruit.txt')
    expect({ decision: decisionOf(card, 'accept') }).toEqual(answered('blocking', allow.id!))
    const refuse = request('blocking', 'item/commandExecution/requestApproval', 1)
    expect({ decision: decisionOf(commandCard(refuse.params), 'decline') }).toEqual(answered('blocking', refuse.id!))
    expect(decisionOf(card, null)).toBe('cancel')
  })

  it('shows the work of the turn as tool lines', () => {
    const items = play('blocking')
    expect(items.filter((i) => i.kind === 'agent').map((i) => (i as { text: string }).text)).toEqual([
      'I’ll ask which fruit to add first.',
      'Mango selected.',
      'Added Mango to:\n\n/project/fruit.txt\n\n`wc -l fruit.txt` output: 3\n\n`touch extra.txt` was declined.',
    ])
    const [edit, count, touch] = tools(items)
    expect(edit).toMatchObject({ title: 'Edit fruit.txt', name: 'apply_patch', tool: 'edit', status: 'completed' })
    expect(count).toMatchObject({ title: 'wc -l fruit.txt', name: 'Shell', tool: 'execute', status: 'completed', command: 'wc -l fruit.txt', term: { text: '       3 fruit.txt\n', exit: 0, ended: true } })
    expect(touch).toMatchObject({ title: 'touch extra.txt', status: 'refused', command: 'touch extra.txt' })
    expect(touch.term).toBeUndefined()
    expect(workSummary(tools(items))).toBe('Edited 1 file · Ran 2 commands · 1 not allowed')
  })
})

describe('a recorded async question turn (request_user_input_async, the answer comes as a message)', () => {
  const item = wire('async').find((m) => m.msg.method === 'item/completed' && m.msg.params.item.delivery === 'async')!.msg.params.item

  it('shows the question as a card, not as text', () => {
    expect(asyncQuestions(item)).toEqual([{ title: 'Which fruit do you like?', options: ['apple', 'pear'] }])
    expect(applyItem([], item, true)).toEqual([])
    const card = asyncCard(asyncQuestions(item)!)
    expect(card.questions[0]).toMatchObject({ text: 'Which fruit do you like?', options: [{ label: 'apple' }, { label: 'pear' }], otherKey: 'q0:other' })
  })

  it('writes the answer as the user would, and says so when the user skips', () => {
    const card = asyncCard(asyncQuestions(item)!)
    expect(asyncAnswer(card, { picks: { q0: ['pear'] }, other: {} })).toBe('My answer to your question:\n\nWhich fruit do you like?\npear')
    expect(asyncAnswer(card, { picks: {}, other: { 'q0:other': 'a green pear' } })).toBe('My answer to your question:\n\nWhich fruit do you like?\na green pear')
    expect(asyncAnswer(card, null)).toBeNull()
    expect(ASYNC_SKIPPED).toMatch(/skip/)
  })

  it('shows the command that the user declined', () => {
    const [cmd] = tools(play('async'))
    expect(cmd).toMatchObject({ status: 'refused', command: 'printf pear > fruit.txt\nls -l fruit.txt', title: 'printf pear > fruit.txt…' })
  })
})

describe('a recorded turn that the user stopped', () => {
  it('streams the output of the command, and the line stops with the turn', () => {
    const items = play('stopped')
    const [cmd] = tools(items)
    expect(cmd.status).toBe('in_progress')
    expect(cmd.term?.text).toMatch(/^tick 2\ntick 3\n[\s\S]*tick 8\n$/)
    const [after] = tools(stopTools(items))
    expect(after).toMatchObject({ status: 'stopped', term: { ended: true } })
  })
})

describe('commands and diffs', () => {
  it('shows the command that the user wrote, not the shell call around it', () => {
    expect(commandText("/bin/zsh -lc 'wc -c color.txt'")).toBe('wc -c color.txt')
    expect(commandText(`/bin/zsh -lc "printf 'Blue' > color.txt"`)).toBe("printf 'Blue' > color.txt")
    expect(commandText("/bin/bash -c 'echo it'\\''s'")).toBe("echo it's")
    expect(commandText('ls -la')).toBe('ls -la')
  })

  it('makes one part for each hunk of a changed file, and a whole part for a new or deleted file', () => {
    const update = { path: '/p/a.txt', kind: { type: 'update' as const, move_path: null }, diff: '@@ -1,3 +1,3 @@\n one\n-two\n+TWO\n three\n@@ -10 +10,2 @@\n ten\n+eleven\n\\ No newline at end of file\n' }
    expect(changeDiffs(update)).toEqual([
      { path: '/p/a.txt', oldText: 'one\ntwo\nthree\n', newText: 'one\nTWO\nthree\n', line: 1 },
      { path: '/p/a.txt', oldText: 'ten\n', newText: 'ten\neleven', line: 10 },
    ])
    expect(changeDiffs({ path: '/p/new.txt', kind: { type: 'add' }, diff: 'hello\n' })).toEqual([{ path: '/p/new.txt', oldText: null, newText: 'hello\n', line: 1 }])
    expect(changeDiffs({ path: '/p/old.txt', kind: { type: 'delete' }, diff: 'bye\n' })).toEqual([{ path: '/p/old.txt', oldText: 'bye\n', newText: '', line: 1 }])
    expect(changeDiffs({ path: '/p/a.txt', kind: { type: 'update', move_path: '/p/b.txt' }, diff: '@@ -1 +1 @@\n-a\n+b\n' })[0].path).toBe('/p/b.txt')
  })
})
