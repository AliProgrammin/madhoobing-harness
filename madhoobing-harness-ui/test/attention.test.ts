import { afterEach, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { readProject } from '../src/core/factory'
import { setHost } from '../src/core/host'
import { nodeHost } from './host'
import { attentionOf, questionLabel, questionsOf, waitsOnYou } from '../src/shared/attention'
import type { Project, ProjectState, Ticket } from '../src/shared/types'

const project = { id: 'p', name: 'Lunch' } as Project
const ticket = (id: string, status: Ticket['status']): Ticket => ({ id, title: `Ticket ${id}`, status, path: '', body: '', blockedBy: [], milestone: null })
const state = (extra: Partial<ProjectState>): ProjectState =>
  ({ agent: 'idle', panes: [], tickets: [ticket('B001', 'in-review'), ticket('B002', 'in-progress')], ...extra }) as unknown as ProjectState

it('with the review gates off, a ticket in review does not wait on you', () => {
  const s = state({ gates: false })
  expect(attentionOf([project], { p: s })).toEqual([])
  expect(waitsOnYou(project, s)).toBe(0)
})

it('with the review gates on, each ticket in review waits on you', () => {
  const s = state({ gates: true })
  const rows = attentionOf([project], { p: s })
  expect(rows.map((r) => [r.kind, r.ticket])).toEqual([['review', 'B001']])
  expect(waitsOnYou(project, s)).toBe(1)
})

const page = { open: 3, page: '.factory/plans/questions.md', ready: true, readyAt: '2026-12-04T10:00:00.000Z', topics: ['The logo', 'The price', 'The host'] }
const waits = [
  { item: 'B002', on: 'Which logo? - default: I keep the old one', tried: 'read the brief' },
  { item: 'Q3', on: 'Install the app?' },
]

it('the questions of a project are one row with a count, not one row for each question', () => {
  const s = state({ gates: false, waiting: waits, questions: page })
  expect(attentionOf([project], { p: s })).toEqual([
    { id: 'p:questions', projectId: 'p', kind: 'question', title: '3 questions', meta: 'Lunch', ticket: null,
      count: 3, old: false, ready: true, plan: '.factory/plans/questions.md', since: '2026-12-04T10:00:00.000Z' },
  ])
  // The count has its own label: it does not count as awaiting you.
  expect(waitsOnYou(project, s)).toBe(0)
  expect(questionLabel(questionsOf(state({ questions: { ...page, open: 1 } })))).toBe('1 question')
})

it('a project with no open question has no question row', () => {
  const s = state({ gates: false, waiting: waits, questions: { ...page, open: 0, ready: false, topics: [] } })
  expect(attentionOf([project], { p: s })).toEqual([])
})

it('a CLI from before the question page: its waits count as old questions, so the project keeps its signal', () => {
  const s = state({ gates: false, waiting: waits })
  const q = questionsOf(s)
  expect(q).toMatchObject({ count: 2, old: true, ready: false, page: null })
  expect(questionLabel(q)).toBe('2 old questions')
  expect(attentionOf([project], { p: s }).map((r) => [r.id, r.title, r.old])).toEqual([['p:questions', '2 old questions', true]])
})

it('an agent that waits in its terminal still awaits you', () => {
  const s = state({ gates: false, agent: 'blocked', panes: [{ id: '1', title: 'claude', state: 'blocked', agent: 'claude', message: 'Allow the push?' }] })
  expect(attentionOf([project], { p: s }).map((r) => [r.kind, r.title])).toEqual([['blocked', 'Allow the push?']])
  expect(waitsOnYou(project, s)).toBe(1)
})

it('a plan review and a ready feature do not count as awaiting you', () => {
  const s = state({ gates: false, review: { url: 'http://localhost:1/', title: 'Plan' }, ready: [{ feature: 'F', getTo: 'go', url: null, at: '2026-11-01' }] })
  expect(attentionOf([project], { p: s }).map((r) => r.kind)).toEqual(['plan', 'ready'])
  expect(waitsOnYou(project, s)).toBe(0)
})

let root = ''
afterEach(async () => { if (root) await fs.rm(root, { recursive: true, force: true }) })

it('reads the waits of the CLI and the gates from the skill folder', async () => {
  const host = nodeHost()
  setHost(host)
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-attention-'))
  const dir = path.join(root, 'app')
  execFileSync(process.execPath, [host.harnessCli, 'create', dir, '--json'], { stdio: 'ignore' })
  await fs.rm(path.join(dir, '.claude', 'skills', 'review-gates'), { recursive: true, force: true })
  const cli = path.join(dir, '.factory', 'cli.mjs')
  const made = JSON.parse(execFileSync(process.execPath, [cli, 'ticket', 'new', 'Pick a logo', '--json'], { cwd: dir, encoding: 'utf8' }))
  execFileSync(process.execPath, [cli, 'ticket', 'wait', made.item, 'Which logo? - default: the old one', '--needs', 'look', '--option', 'The old one - no work', '--option', 'A new one - a day of design', '--tried', 'the brief'], { cwd: dir, stdio: 'ignore' })
  const off = await readProject('p', dir)
  expect(off.gates).toBe(false)
  // The CLI keeps no time for a ticket wait: the start time is the last write of the ticket.
  expect(off.waiting).toEqual([{ item: made.item, on: 'Which logo? - default: the old one', tried: 'the brief', since: expect.any(String) }])
  expect(Math.abs(Date.now() - Date.parse(off.waiting![0].since!))).toBeLessThan(60_000)
  // A recorded question has its own time, in questions.json.
  execFileSync(process.execPath, [cli, 'ask', 'Install the app? - default: I wait', '--needs', 'direction', '--yes', 'I install the app'], { cwd: dir, stdio: 'ignore' })
  const asked = JSON.parse(await fs.readFile(path.join(dir, '.factory', 'state', 'questions.json'), 'utf8')).questions[0]
  const question = (await readProject('p', dir)).waiting!.find((w) => w.item === `Q${asked.n}`)
  expect(question?.since).toBe(asked.at)
  await fs.mkdir(path.join(dir, '.claude', 'skills', 'review-gates'), { recursive: true })
  expect((await readProject('p', dir)).gates).toBe(true)
}, 30_000)
