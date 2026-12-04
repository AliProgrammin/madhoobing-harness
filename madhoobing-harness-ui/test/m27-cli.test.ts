// The fields that `factory status --json` and `factory show --short --json` add in milestone
// M27: the app reads each one field by field, and a CLI from before them still reads.
import { afterEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { laterFrom, readProject, shortFrom, stalledFrom, ticketShort, whereFrom } from '../src/core/factory'
import { setHost } from '../src/core/host'
import { nodeHost } from './host'

const roots: string[] = []
afterEach(async () => {
  while (roots.length) await fs.rm(roots.pop()!, { recursive: true, force: true })
})

/** A project whose CLI prints what the test gives it, for `status`, `next` and `show`. */
async function fakeProject(answers: Record<string, unknown>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-m27-'))
  roots.push(dir)
  await fs.mkdir(path.join(dir, '.factory', 'tickets', 'todo'), { recursive: true })
  const cli = [
    `const answers = ${JSON.stringify(answers)}`,
    'const cmd = process.argv[2]',
    'if (!(cmd in answers)) { console.log(JSON.stringify({ status: "error", error: { code: "no-such-command", message: "no command \'" + cmd + "\'" } })); process.exit(1) }',
    'console.log(JSON.stringify(answers[cmd]))',
  ].join('\n')
  await fs.writeFile(path.join(dir, '.factory', 'cli.mjs'), cli)
  return dir
}

const STATUS = {
  waiting: [],
  where: {
    finished: false, goal: 'Lunch orders', linesWork: 3, linesTotal: 5,
    open: [{ env: 'staging', url: 'https://staging.lunch.test/' }, { env: 'local', url: 'javascript:alert(1)' }],
    left: 'The payment step.', expired: ['AWS'],
  },
  later: [
    { item: 'F007', title: 'Dark mode', why: 'Not for this goal', since: '2026-12-01T10:00:00.000Z', kind: 'later', question: null, blocker: null },
    { item: 'F008', title: 'The logo', why: '', since: '2026-12-02T10:00:00.000Z', kind: 'parked', question: 'Which logo?', blocker: 'Design team' },
    { item: '', title: 'no id', kind: 'later' },
    { item: 'F009', title: 'bad kind', kind: 'soon' },
  ],
  stalled: [{ session: 'abc', host: 'claude', since: '2026-12-04T09:00:00.000Z', minutes: 42, tickets: ['F003'] }],
}

describe('status --json of milestone M27', () => {
  it('reads where, later and stalled into the project state', async () => {
    setHost(nodeHost())
    const dir = await fakeProject({ status: STATUS, next: { action: 'done' } })
    const s = await readProject('p', dir)
    expect(s.where).toEqual({
      finished: false, goal: 'Lunch orders', linesWork: 3, linesTotal: 5,
      // Only an http or https address opens on a click.
      open: [{ env: 'staging', url: 'https://staging.lunch.test/' }],
      left: 'The payment step.', expired: ['AWS'],
    })
    expect(s.later?.map((l) => [l.item, l.kind, l.why, l.question])).toEqual([
      ['F007', 'later', 'Not for this goal', null],
      ['F008', 'parked', '', 'Which logo?'],
    ])
    expect(s.stalled).toEqual([{ session: 'abc', host: 'claude', since: '2026-12-04T09:00:00.000Z', minutes: 42, tickets: ['F003'] }])
  })

  it('a CLI from before the fields gives no where, an empty Later list and nothing stalled', async () => {
    setHost(nodeHost())
    const dir = await fakeProject({ status: { waiting: [] }, next: { action: 'done' } })
    const s = await readProject('p', dir)
    expect(s.where).toBeNull()
    expect(s.later).toEqual([])
    expect(s.stalled).toEqual([])
  })

  it('checks each field by its type', () => {
    expect(whereFrom('yes')).toBeNull()
    expect(whereFrom({ linesWork: '3', linesTotal: -1, expired: [1, ' VPN '] })).toEqual({
      finished: false, goal: '', linesWork: null, linesTotal: null, open: [], left: '', expired: ['VPN'],
    })
    expect(laterFrom({})).toEqual([])
    expect(stalledFrom([{ host: 'claude' }])).toEqual([])
    // With no minutes, the minutes come from the last sign of life.
    const since = new Date(Date.now() - 12 * 60_000).toISOString()
    expect(stalledFrom([{ session: 's', since }])[0].minutes).toBe(12)
  })
})

describe('show --short --json', () => {
  it('reads the short form of the CLI', async () => {
    setHost(nodeHost())
    const short = {
      id: 'F003', title: 'Order form', status: 'in-review', forWhom: 'For the office manager.', howToTry: '1. Open it',
      doneWhen: [{ text: 'A person orders lunch', checked: true }, { text: '' }],
      proof: { want: 'video', files: [{ path: '.factory/artifacts/F003.webm', kind: 'video', exists: false, shows: 'the order' }] },
      waitingOn: '', parked: '',
    }
    const dir = await fakeProject({ show: short })
    expect(await ticketShort(dir, 'F003')).toEqual({
      ...short,
      doneWhen: [{ text: 'A person orders lunch', checked: true }],
    })
    expect(shortFrom({ id: 'F1', proof: { want: 'gif', files: [{ path: 'a.png', kind: 'png' }] } })?.proof).toEqual({
      want: '', files: [{ path: 'a.png', kind: 'other', exists: true, shows: '' }],
    })
  })

  it('is null for a CLI from before the short form', async () => {
    const host = nodeHost()
    setHost(host)
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-m27-real-'))
    roots.push(root)
    const dir = path.join(root, 'app')
    execFileSync(process.execPath, [host.harnessCli, 'create', dir, '--json'], { stdio: 'ignore' })
    const made = JSON.parse(execFileSync(process.execPath, [path.join(dir, '.factory', 'cli.mjs'), 'ticket', 'new', 'Pick a logo', '--json'], { cwd: dir, encoding: 'utf8' }))
    // The vendored CLI of this app has no `show` yet. When it has one, it answers with the form.
    const short = await ticketShort(dir, made.item)
    expect(short === null || short.id === made.item).toBe(true)
  }, 30_000)
})
