// The question page, through the core and a project CLI. The CLI here is a small stub that
// answers with the `questions` of `factory status --json`, and writes each call it gets to a
// log, so the test reads what the app asked the CLI to do.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { questionsFrom, readProject, sendPlanReview, writeQuestions } from '../src/core/factory'
import { setHost } from '../src/core/host'
import { nodeHost } from './host'

const STUB = `import fs from 'node:fs'
const args = process.argv.slice(2)
fs.appendFileSync('.factory/calls.log', JSON.stringify(args) + '\\n')
const status = JSON.parse(fs.readFileSync('.factory/status.json', 'utf8'))
if (args[0] === 'status') console.log(JSON.stringify(status))
else if (args[0] === 'next') console.log(JSON.stringify({ action: 'idle', item: null }))
else if (args[0] === 'questions' && args[1] === '--apply') {
  if (status.refuse) { console.log(JSON.stringify({ error: { message: status.refuse } })); process.exit(1) }
  console.log(JSON.stringify({ applied: 2 }))
} else if (args[0] === 'questions') {
  fs.writeFileSync('.factory/plans/questions.md', '# Questions\\n')
  console.log(JSON.stringify({ page: '.factory/plans/questions.md', open: 2 }))
} else { console.log(JSON.stringify({ error: { message: 'unknown command' } })); process.exit(1) }
`

const questions = { open: 2, page: '.factory/plans/questions.md', ready: true, readyAt: '2026-12-04T10:00:00.000Z', topics: ['The logo', 'The host'] }
let dir = ''

async function status(value: unknown): Promise<void> {
  await fs.writeFile(path.join(dir, '.factory', 'status.json'), JSON.stringify(value))
}
async function calls(): Promise<string[][]> {
  const text = await fs.readFile(path.join(dir, '.factory', 'calls.log'), 'utf8').catch(() => '')
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}
const answers = { decision: 'annotated' as const, choices: { q1: 'Keep the old logo' }, comments: [], feedback: 'Q1. Keep the old logo' }

beforeEach(async () => {
  setHost(nodeHost())
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-questions-'))
  for (const sub of ['tickets/todo', 'plans', 'state']) await fs.mkdir(path.join(dir, '.factory', sub), { recursive: true })
  await fs.writeFile(path.join(dir, '.factory', 'cli.mjs'), STUB)
  await fs.writeFile(path.join(dir, '.factory', 'plans', 'questions.md'), '# Questions\n')
  await fs.writeFile(path.join(dir, '.factory', 'plans', 'other.md'), '# Other plan\n')
  await status({ waiting: [{ item: 'Q1', on: 'Which logo?' }], questions })
})
afterEach(async () => { if (dir) await fs.rm(dir, { recursive: true, force: true }) })

it('reads the questions of factory status --json', async () => {
  const s = await readProject('p', dir)
  expect(s.questions).toEqual(questions)
  expect(s.waiting?.map((w) => w.item)).toEqual(['Q1'])
})

it('a CLI with no questions key is a CLI from before the question page', async () => {
  await status({ waiting: [{ item: 'Q1', on: 'Which logo?' }] })
  expect((await readProject('p', dir)).questions).toBeNull()
  expect(questionsFrom(undefined)).toBeNull()
  expect(questionsFrom({ open: '3', ready: 'yes', topics: ['a', 7, ''] })).toEqual({ open: 3, page: null, ready: false, readyAt: null, topics: ['a'] })
})

it('writes the question page fresh with factory questions, and returns its path', async () => {
  await fs.rm(path.join(dir, '.factory', 'plans', 'questions.md'))
  expect(await writeQuestions(dir)).toBe('.factory/plans/questions.md')
  expect(await fs.readFile(path.join(dir, '.factory', 'plans', 'questions.md'), 'utf8')).toBe('# Questions\n')
  expect((await calls()).at(-1)).toEqual(['questions', '--json'])
})

it('a send of the question page saves the answers, then runs factory questions --apply with the review file', async () => {
  const result = await sendPlanReview(dir, '.factory/plans/questions.md', answers)
  expect(result.applied).toBe(true)
  expect(result.applyError).toBeUndefined()
  const saved = JSON.parse(await fs.readFile(path.join(dir, '.factory', 'plans', 'questions.review.json'), 'utf8'))
  expect(saved.choices).toEqual({ q1: 'Keep the old logo' })
  expect((await calls()).at(-1)).toEqual(['questions', '--apply', '.factory/plans/questions.review.json', '--json'])
})

it('a send of a different plan runs no apply', async () => {
  const result = await sendPlanReview(dir, '.factory/plans/other.md', answers)
  expect(result.applied).toBeUndefined()
  expect((await calls()).some((c) => c[0] === 'questions')).toBe(false)
})

it('a CLI from before the question page runs no apply', async () => {
  await status({ waiting: [] })
  await sendPlanReview(dir, '.factory/plans/questions.md', answers)
  expect((await calls()).some((c) => c[0] === 'questions')).toBe(false)
})

it('when the CLI refuses the answers, they stay saved and the refusal comes back', async () => {
  await status({ waiting: [], questions, refuse: 'Q9 is not an open question.' })
  const result = await sendPlanReview(dir, '.factory/plans/questions.md', answers)
  expect(result).toMatchObject({ applied: false, applyError: 'Q9 is not an open question.' })
  await expect(fs.stat(path.join(dir, '.factory', 'plans', 'questions.review.json'))).resolves.toBeTruthy()
})
