// The captain: which chats are its orders, what it hears of them, its board, and its command for the list of projects.
import { afterEach, describe, expect, it } from 'vitest'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { CAPTAIN, CAPTAIN_MEMORY, CAPTAIN_RULES, cardsOf, endOf, fromAgent, isOpen, newsOf, lastSaid, noteText, plainWords, quietFor, saidIn, senderOf, stillTrue, stoppedByUser, sumOf, typedByUser, untold } from '../src/shared/captain'
import { leftRunning, NOTE_ID, T3_PAGE_CSS, type ShellThread, type T3Thread } from '../src/shared/t3'
import type { Need } from '../src/shared/needs'
import { setHost } from '../src/core/host'
import { captain, prepare } from '../src/core/captain'
import * as registry from '../src/core/registry'
import { serveProjects, undo } from '../src/core/captain-projects'

const thread = (over: Partial<ShellThread> = {}): ShellThread => ({
  id: 'a', projectId: 'p', title: 'Opening hours', status: 'completed', pendingRuntimeRequest: null, updatedAt: '2026-12-25T10:00:09Z',
  latestUserMessageAt: '2026-12-25T10:00:00Z', latestUserAuthoredMessageAt: null, latestRunId: 'run:1', latestRunCompletedAt: '2026-12-25T10:00:09Z', ...over,
})
const list = (...all: ShellThread[]): Map<string, ShellThread> => new Map(all.map((t) => [t.id, t]))

describe('the orders of the captain', () => {
  it('knows a message of an agent from a message of the user', () => {
    expect(fromAgent(thread())).toBe(true)
    expect(fromAgent(thread({ latestUserAuthoredMessageAt: '2026-12-25T10:00:00Z' }))).toBe(false)
    expect(fromAgent(thread({ latestUserMessageAt: null }))).toBe(false)
    const said = (createdBy: string, senderThreadId?: string) => ({ role: 'user', createdBy, senderThreadId })
    expect(senderOf([said('user'), { role: 'assistant' }, said('agent', 'boss')])).toBe('boss')
    // The user wrote last, so the chat is not on an order now.
    expect(senderOf([said('agent', 'boss'), said('user')])).toBeNull()
    expect(senderOf(undefined)).toBeNull()
  })

  it('sees the end of a run one time, and each later end again', () => {
    const orders = { a: { by: 'boss', told: '' } }
    expect(untold(orders, list(thread({ status: 'running' })))).toEqual([])
    expect(untold(orders, list(thread())).map((t) => t.id)).toEqual(['a'])
    const told = { a: { by: 'boss', told: endOf(thread())! } }
    expect(untold(told, list(thread()))).toEqual([])
    expect(untold(told, list(thread({ latestRunId: 'run:2' }))).length).toBe(1)
    // While the captain works, the note would show as a waiting message of the user. So it waits for the end of the turn.
    const boss = (status: string) => list(thread(), thread({ id: 'boss', status }))
    expect(untold(orders, boss('running'))).toEqual([])
    expect(untold(orders, boss('completed')).map((t) => t.id)).toEqual(['a'])
    // A chat that left the list has no end to tell.
    expect(untold(orders, list())).toEqual([])
  })

  it('does not take the end of an older run for the end of the new message', () => {
    expect(endOf(thread({ latestUserMessageAt: '2026-12-25T10:05:00Z' }))).toBeNull()
    expect(endOf(thread({ pendingRuntimeRequest: { id: 'q', kind: 'user-input' } }))).toBeNull()
    // The app closed while the agent worked: that is an end too.
    expect(endOf(thread({ status: 'interrupted', latestRunCompletedAt: null }))).toBe('run:1 interrupted')
  })

  it('hears a question that waits, and a page that an agent holds open inside its turn', () => {
    const asks = thread({ status: 'running', pendingRuntimeRequest: { id: 'q', kind: 'user-input' } })
    expect(newsOf(asks)).toBe('asks q')
    expect(untold({ a: { by: 'boss', told: 'asks q' } }, list(asks))).toEqual([])
    const works = thread({ status: 'running' })
    expect(newsOf(works)).toBeNull()
    expect(newsOf(works, new Map([['a', 'Plan of bakery']]))).toBe('page Plan of bakery')
    // An order with a question is not finished, so the next start of the app follows it again.
    expect([{ by: 'b', told: '' }, { by: 'b', told: 'asks q' }, { by: 'b', told: 'run:1 completed' }].map(isOpen)).toEqual([true, true, false])
  })

  it('is silent only about what the user did in that chat themselves', () => {
    expect(stoppedByUser(thread({ status: 'interrupted', latestRunStopRequested: true }))).toBe(true)
    // The app closed while the agent worked: nobody pressed Stop.
    expect(stoppedByUser(thread({ status: 'interrupted' }))).toBe(false)
    const said = (createdBy: string, id: string) => [{ role: 'user', createdBy, id }, { role: 'assistant' }]
    expect(typedByUser(said('user', 'm1'))).toBe(true)
    expect(typedByUser(said('agent', 'm1'))).toBe(false)
    // The answers of a review page go in the chat as a message of the user, and the app sent them.
    expect(typedByUser(said('user', 'm1'), 'm1')).toBe(false)
  })

  it('says in one note what happened, with the last words, and what still works', () => {
    const text = noteText(
      [{ title: 'Opening [hours]', project: 'bakery', link: 't3-thread://v2/e/a', what: 'ended its turn.', words: 'Open from 7 to 18.' }, { title: 'Trees', project: 'garden', link: 't3-thread://v2/e/b', what: 'asks the user: "Which tree?"' }],
      [{ title: 'Oven', project: 'bakery', link: 't3-thread://v2/e/c' }],
    )
    expect(text.split('\n')).toEqual([
      'The Harness app writes this, not the user. The user does not see it.',
      '- [Opening hours](t3-thread://v2/e/a) in bakery ended its turn. Its last words: "Open from 7 to 18."',
      '- [Trees](t3-thread://v2/e/b) in garden asks the user: "Which tree?"',
      '',
      'Still at work: [Oven](t3-thread://v2/e/c) in bakery.',
    ])
    expect(noteText([], [])).toContain('No other chat works now.')
    expect(noteText([], [], [{ title: 'Slow', project: 'mill', link: 'x' }])).toContain('The user stopped these, so leave them: [Slow](x) in mill.')
    // The page of the chat hides the note by the start of its id.
    expect(T3_PAGE_CSS).toContain(`[data-message-id^="${NOTE_ID}"]{display:none`)
  })

  it('takes the last words with no marks, code or tables, and cuts at a word', () => {
    expect(plainWords('## Done\n\nThe **page** shows [the hours](https://x.y/z).\n\n```js\nlet a\n```\n| a | b |\n- `7` to 18', 200)).toBe('Done The page shows the hours. “let a” … 7 to 18')
    expect(plainWords('It printed:\n\n```\nfast-done\n```\n\nThen it ended.', 200)).toBe('It printed: “fast-done” Then it ended.')
    expect(plainWords('```\na\nb\nc\nd\n```', 200)).toBe('“a b c …”')
    expect(plainWords('one two three four', 12)).toBe('one two…')
    const messages = [{ role: 'user', text: 'go' }, { role: 'assistant', text: 'I look.', updatedAt: '1' }, { role: 'assistant', text: '```\nx\n```', updatedAt: '2' }, { role: 'assistant', text: 'Done.', createdAt: '3' }]
    expect(saidIn(messages, 99)).toEqual([{ text: 'I look.', at: '1' }, { text: '“x”', at: '2' }, { text: 'Done.', at: '3' }])
    expect(saidIn(undefined, 9)).toEqual([])
    // A new order in the same chat: the answer to the first one is not what the agent says now.
    expect(lastSaid(messages, 99)?.text).toBe('Done.')
    expect(lastSaid([...messages, { role: 'user', text: 'One more' }], 99)).toBeUndefined()
    const words = { text: 'Done.', at: '2026-12-25T10:00:09Z' }
    expect(stillTrue(words, thread())).toBe(words)
    expect(stillTrue(words, thread({ latestUserMessageAt: '2026-12-25T10:05:00Z' }))).toBeUndefined()
  })
})

describe('the board of the captain', () => {
  const now = new Date('2026-12-25T15:00:00')
  const order = (id: string, over: Partial<T3Thread> = {}): T3Thread => ({ id, projectId: id, title: id, status: 'running', agent: 'Claude', updatedAt: new Date('2026-12-25T14:00:00').toISOString(), wait: null, captain: true, ...over })
  const need = (projectId: string, over: Partial<Need> = {}): Need => ({ id: `${projectId}:q`, projectId, project: projectId, kind: 'questions', head: 'Which hours?', why: '', choices: [], ...over })
  const old = new Date('2026-12-22T14:00:00').toISOString()

  it('has what needs the user first, then what works, then what ended today', () => {
    const all = [order('done', { status: 'completed' }), order('works'), order('mill'), order('failed', { status: 'failed' }), order('asks'), order('mine', { captain: undefined }), order('gone', { projectId: null })]
    const cards = cardsOf(all, [need('mill'), need('asks', { chat: 't3:asks', kind: 'agent-question' })], now)
    expect(cards.map((c) => [c.t.id, c.state])).toEqual([['mill', 'needs'], ['asks', 'needs'], ['works', 'works'], ['done', 'done'], ['failed', 'stopped']])
    expect(sumOf(cards)).toBe('2 need you, 1 at work')
    expect(sumOf(cardsOf([order('works')], [], now))).toBe('1 at work')
    expect(sumOf([])).toBe('')
  })

  it('keeps an old order only while it needs the user, and gives a plan to the chat that made it', () => {
    const first = order('a1', { projectId: 'mill', status: 'completed', updatedAt: old })
    const last = order('a2', { projectId: 'mill', status: 'completed', updatedAt: new Date('2026-12-22T15:00:00').toISOString() })
    expect(cardsOf([first, last], [], now)).toEqual([])
    expect(cardsOf([first, last], [need('mill')], now).map((c) => c.t.id)).toEqual(['a2'])
    expect(cardsOf([order('b', { projectId: 'mill', status: 'completed', updatedAt: '2026-12-01T10:00:00Z' })], [need('mill')], now)).toEqual([])
  })

  it('shows a command that still runs after the turn of its agent, and does not call it done', () => {
    const t = (tasks: object[]) => leftRunning({ pendingBackgroundTasks: tasks } as ShellThread)
    expect(t([{ taskId: 'x', kind: 'command', command: 'sleep 500' }])).toBe('sleep 500')
    expect(t([{ taskId: 'pull-request-watch:1', kind: 'monitor' }])).toBeNull()
    expect(leftRunning({} as ShellThread)).toBeNull()
    const cards = cardsOf([order('a', { status: 'completed' }), order('b', { status: 'completed', left: 'sleep 500' })], [], now)
    expect(cards.map((c) => [c.t.id, c.state])).toEqual([['b', 'left'], ['a', 'done']])
  })

  it('says for how long an agent did no step', () => {
    expect(quietFor({ stepAt: '2026-12-25T10:00:00Z' }, Date.parse('2026-12-25T10:04:00Z'))).toBeNull()
    expect(quietFor({ stepAt: '2026-12-25T10:00:00Z' }, Date.parse('2026-12-25T10:09:30Z'))).toBe(9)
    expect(quietFor({})).toBeNull()
  })
})

describe('the folder of the captain', () => {
  const made: string[] = []
  afterEach(() => made.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

  it('has rules of the app and a memory of its own, and it is no project of the list', async () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'captain-'))
    made.push(userData)
    setHost({ userData, harness: '', node: process.execPath, nodeEnv: {}, send: () => undefined, openUrl: () => false })
    expect(captain()).toBeNull()
    const { path: dir } = prepare()
    const read = (rel: string): string => fs.readFileSync(path.join(dir, rel), 'utf8')
    expect(read('AGENTS.md')).toBe(CAPTAIN_RULES)
    expect(read('docs/MEMORY.md')).toBe(CAPTAIN_MEMORY)
    fs.writeFileSync(path.join(dir, 'docs/MEMORY.md'), 'The bakery is the shop.\n')
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'old rules')
    prepare()
    expect(read('AGENTS.md')).toBe(CAPTAIN_RULES)
    expect(read('docs/MEMORY.md')).toBe('The bakery is the shop.\n')
    expect(JSON.parse(read('.claude/settings.json')).permissions.deny).toEqual(expect.arrayContaining(['mcp__t3-code__t3_pending_request', 'mcp__t3-code__t3_project_delete']))
    // The guard lets it write its memory and ask the graph, and nothing else.
    const asks = (tool_name: string, tool_input: object): number | null => spawnSync(process.execPath, [path.join(dir, '.claude/guard.mjs')], { input: JSON.stringify({ tool_name, tool_input, cwd: dir }) }).status
    expect(asks('Write', { file_path: path.join(fs.realpathSync(dir), 'docs/MEMORY.md') })).toBe(0)
    expect(asks('Edit', { file_path: 'docs/MEMORY.md' })).toBe(asks('Bash', { command: 'graphify query "who met the bakery?" --graph /g/graph.json' }))
    expect(asks('Write', { file_path: path.join(dir, 'water.txt') })).toBe(2)
    expect(asks('Bash', { command: 'sleep 45 && echo watered > water.txt' })).toBe(2)
    expect(asks('Bash', { command: 'graphify query "x"; rm -r ../bakery' })).toBe(2)
    expect(asks('Bash', { command: './projects move bakery first' })).toBe(0)
    // A second line is a second command.
    expect(asks('Bash', { command: './projects list\nrm -r ../bakery' })).toBe(2)
    expect(asks('Bash', { command: './projects delete bakery' })).toBe(2)
    expect(await registry.list()).toEqual([])
    expect((await registry.get(CAPTAIN))?.path).toBe(dir)
  })

  it('changes the list of projects with its command, and each change goes back', async () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'captain-'))
    made.push(userData)
    const sent: { text: string; undo: boolean }[] = []
    setHost({ userData, harness: '', node: process.execPath, nodeEnv: {}, send: (channel, value) => channel === 'projects:changed' && sent.push(value as never), openUrl: () => false })
    const { path: dir } = prepare()
    const folder = (name: string): string => {
      const at = path.join(userData, name)
      fs.mkdirSync(path.join(at, '.harness'), { recursive: true })
      fs.writeFileSync(path.join(at, '.harness/setup.mjs'), '')
      return at
    }
    for (const name of ['bakery', 'garden', 'mill']) await registry.add(folder(name))
    serveProjects((id) => `t3-${id}`)
    const projects = (...args: string[]) => new Promise<{ code: number; text: string }>((done) => {
      const run = spawn(path.join(dir, 'projects'), args)
      let text = ''
      run.stdout.on('data', (d) => (text += d))
      run.once('close', (code) => done({ code: code ?? 1, text: text.trim() }))
    })
    const names = async (): Promise<string> => (await registry.list()).map((p) => p.name).join(' ')
    const first = (await registry.list())[0]
    expect((await projects('list')).text.split('\n')[0]).toBe(`bakery  projectId=t3-${first.id}  ${first.path}`)
    expect(await projects('move', 'mill', 'first')).toEqual({ code: 0, text: 'mill has a new place in the list.' })
    expect(await names()).toBe('mill bakery garden')
    await projects('undo')
    expect(await names()).toBe('bakery garden mill')
    await projects('move', 'bakery', 'after', 'garden')
    expect(await names()).toBe('garden bakery mill')
    expect((await projects('remove', 'Bakery')).text).toBe('bakery is off the list. Its folder and its chats stay.')
    expect(await names()).toBe('garden mill')
    expect(fs.existsSync(first.path)).toBe(true)
    // The Undo of the page is the same one.
    expect(sent.at(-1)).toEqual({ text: 'bakery is off the list. Its folder and its chats stay.', undo: true })
    await undo()
    expect(await names()).toBe('garden bakery mill')
    expect((await projects('add', folder('oven'))).code).toBe(0)
    expect(await names()).toBe('garden bakery mill oven')
    // A wrong name changes nothing and names the projects.
    expect(await projects('remove', 'boat')).toEqual({ code: 1, text: 'No project of the list has the name "boat". The list has: garden, bakery, mill, oven.' })
    fs.mkdirSync(path.join(userData, 'plain'))
    expect((await projects('add', path.join(userData, 'plain'))).code).toBe(1)
    expect(fs.readdirSync(path.join(dir, '.asks'))).toEqual([])
  }, 30_000)
})
