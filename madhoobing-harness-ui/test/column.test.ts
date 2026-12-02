// The projects column: the groups and their order, the words of a row, the age, the width,
// the fold, the next project that needs the user, and the keys.
import { describe, expect, it } from 'vitest'
import { attentionOf } from '../src/shared/attention'
import {
  answersOf,
  clampWidth,
  groupsOf,
  hostName,
  initials,
  isFolded,
  nextNeed,
  rowsOf,
  shortAge,
  shortcutOf,
  startProject,
  summaryOf,
} from '../src/renderer/src/column'
import type { Pane, Project, ProjectState } from '../src/shared/types'

const NOW = Date.parse('2026-12-02T14:42:00.000Z')
const ago = (min: number): string => new Date(NOW - min * 60_000).toISOString()

const project = (name: string): Project => ({ id: name, name, path: `/p/${name}`, kind: 'develop', color: '#888', addedAt: 0 })
const pane = (state: Pane['state'], agent: string | null = 'claude', message: string | null = null): Pane => ({ id: `${state}-${agent}`, title: agent ?? 'shell', state, agent, message })
const state = (id: string, over: Partial<ProjectState> = {}): ProjectState => ({
  id,
  board: { todo: 0, prog: 0, review: 0, done: 0 },
  tickets: [],
  milestones: [],
  next: null,
  panes: [],
  agent: 'unknown',
  handy: { notes: [], source: '.factory/verify.md', hasCredentials: false },
  error: null,
  ...over,
})

/** 7 projects in the order of the list, as in the mock. */
function world() {
  const projects = ['agentic-infra', 'igrafx-trial', 'orlan-claude', 'atlas-platform', 'docker-manged-agent', 'cg-dev', 'beyonway-surf'].map(project)
  const states: Record<string, ProjectState> = {
    'agentic-infra': state('agentic-infra', {
      waiting: [{ item: 'F042', on: 'Deploy the gateway change to the live server? - default: No', since: ago(9) }],
      panes: [pane('working', 'codex')],
    }),
    'igrafx-trial': state('igrafx-trial', { review: { url: '', title: 'Import the trial maps', plan: '.factory/plans/import.md', startedAt: ago(2) } }),
    'orlan-claude': state('orlan-claude', {
      gates: true,
      tickets: [{ id: 'O-7', title: 'Resolve a comment', status: 'in-review', milestone: null, blockedBy: [], path: '', body: '' }],
      panes: [pane('working')],
    }),
    'atlas-platform': state('atlas-platform', { panes: [pane('working'), pane('working', 'pi')] }),
    'docker-manged-agent': state('docker-manged-agent', { panes: [pane('working', 'opencode')] }),
    'cg-dev': state('cg-dev'),
    'beyonway-surf': state('beyonway-surf', { error: 'no CLI' }),
  }
  const attention = attentionOf(projects, states)
  return { projects, states, attention, behind: { 'docker-manged-agent': { have: 72, latest: 74, since: [], missing: [], message: 'behind', notNow: false } } }
}

describe('the groups of the column', () => {
  it('puts each project in one group, in the order need, review, work, idle', () => {
    const groups = groupsOf(rowsOf(world()))
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.project.name)])).toEqual([
      ['Need you', ['agentic-infra', 'igrafx-trial']],
      ['Ready for your review', ['orlan-claude']],
      ['Agents work', ['atlas-platform', 'docker-manged-agent']],
      ['Idle', ['cg-dev', 'beyonway-surf']],
    ])
  })

  it('orders the projects that need the user by the oldest wait first', () => {
    const w = world()
    w.states['igrafx-trial'] = state('igrafx-trial', { review: { url: '', title: 'Plan', plan: '.factory/plans/p.md', startedAt: ago(30) } })
    const need = groupsOf(rowsOf({ ...w, attention: attentionOf(w.projects, w.states) }))[0]
    expect(need.rows.map((r) => r.project.name)).toEqual(['igrafx-trial', 'agentic-infra'])
  })

  it('puts a wait with no start time after the waits with one', () => {
    const w = world()
    w.states['cg-dev'] = state('cg-dev', { waiting: [{ item: 'Q3', on: 'Which logo?' }] })
    const need = groupsOf(rowsOf({ ...w, attention: attentionOf(w.projects, w.states) }))[0]
    expect(need.rows.map((r) => r.project.name)).toEqual(['agentic-infra', 'igrafx-trial', 'cg-dev'])
  })

  it('shows a group only when it has a project', () => {
    const projects = [project('a')]
    const rows = rowsOf({ projects, states: { a: state('a') }, attention: [], behind: {} })
    expect(groupsOf(rows).map((g) => g.group)).toEqual(['idle'])
  })

  it('keeps the key of a project when its group changes', () => {
    const rows = rowsOf(world())
    expect(rows.find((r) => r.project.name === 'atlas-platform')?.key).toBe(4)
    expect(rows.find((r) => r.project.name === 'agentic-infra')?.key).toBe(1)
  })

  it('gives a key only to the first 9 projects', () => {
    const projects = Array.from({ length: 11 }, (_, i) => project(`p${i}`))
    const rows = rowsOf({ projects, states: {}, attention: [], behind: {} })
    expect(rows.map((r) => r.key)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, null, null])
  })
})

describe('the words of a row', () => {
  const rows = rowsOf(world())
  const row = (name: string) => rows.find((r) => r.project.name === name)!

  it('says what the agent asks, without the default', () => {
    expect(row('agentic-infra')).toMatchObject({ lead: 'An agent asks:', text: 'Deploy the gateway change to the live server?' })
    expect(row('agentic-infra').wait).toEqual({ id: 'agentic-infra:wait:F042', projectId: 'agentic-infra', kind: 'question' })
  })

  it('names the tool of a blocked agent and the message of its terminal', () => {
    const p = project('x')
    const s = state('x', { agent: 'blocked', panes: [pane('blocked', 'claude', '✳ Deploy the gateway?')] })
    const r = rowsOf({ projects: [p], states: { x: s }, attention: attentionOf([p], { x: s }), behind: {} })[0]
    expect(r).toMatchObject({ group: 'need', lead: 'Claude Code asks:', text: 'Deploy the gateway?' })
  })

  it('says where the question is when the terminal has no message', () => {
    const p = project('x')
    const s = state('x', { agent: 'blocked', panes: [pane('blocked', 'codex')] })
    const r = rowsOf({ projects: [p], states: { x: s }, attention: attentionOf([p], { x: s }), behind: {} })[0]
    expect(r).toMatchObject({ lead: 'Codex asks:', text: 'the question is in its terminal' })
  })

  it('gives a plan the plan path for its button', () => {
    expect(row('igrafx-trial')).toMatchObject({ lead: 'A plan waits for your review:', text: 'Import the trial maps', plan: '.factory/plans/import.md' })
  })

  it('counts the other waits of the same project', () => {
    const p = project('x')
    const s = state('x', { waiting: [{ item: 'Q1', on: 'First?', since: ago(5) }, { item: 'Q2', on: 'Second?', since: ago(1) }] })
    const r = rowsOf({ projects: [p], states: { x: s }, attention: attentionOf([p], { x: s }), behind: {} })[0]
    expect(r.text).toBe('First? (and 1 other wait)')
  })

  it('says how many tickets wait for a review, and how many agents work', () => {
    expect(row('orlan-claude').text).toBe('1 ticket waits for your review')
    expect(row('atlas-platform').text).toBe('2 agents work')
    expect(row('docker-manged-agent').text).toBe('1 agent works - OpenCode')
  })

  it('says a feature is ready to try, and keeps it to open its page', () => {
    const p = project('x')
    const s = state('x', { ready: [{ feature: 'Export', getTo: 'open it', url: 'https://x.example.com', at: ago(3) }] })
    const r = rowsOf({ projects: [p], states: { x: s }, attention: attentionOf([p], { x: s }), behind: {} })[0]
    expect(r).toMatchObject({ group: 'review', text: 'Ready to try: Export' })
    expect(r.ready?.url).toBe('https://x.example.com')
  })

  it('keeps an idle row quiet, and says when the board cannot be read', () => {
    expect(row('cg-dev').text).toBe('')
    expect(row('beyonway-surf').text).toBe('The board cannot be read')
  })

  it('carries the harness that is behind', () => {
    expect(row('docker-manged-agent').behind?.latest).toBe(74)
    expect(row('cg-dev').behind).toBeNull()
  })

  it('names the tools of herdr', () => {
    expect(['claude', 'codex', 'opencode', 'pi', 'aider', null].map(hostName)).toEqual(['Claude Code', 'Codex', 'OpenCode', 'pi', 'Aider', 'An agent'])
  })
})

describe('the summary', () => {
  it('counts the projects that need the user and the agents that work', () => {
    expect(summaryOf(rowsOf(world()))).toEqual({ count: 2, strong: '2 projects', rest: 'need you', sub: '5 agents work in 7 projects' })
  })

  it('is calm when nothing needs the user', () => {
    const rows = rowsOf({ projects: [project('a')], states: { a: state('a', { panes: [pane('working')] }) }, attention: [], behind: {} })
    expect(summaryOf(rows)).toEqual({ count: 0, strong: '', rest: 'Nothing needs you', sub: '1 agent works. No agent waits for you.' })
    expect(summaryOf(rowsOf({ projects: [project('a')], states: {}, attention: [], behind: {} })).sub).toBe('No agent works now.')
  })
})

describe('next that needs you', () => {
  const rows = rowsOf(world())

  it('starts at the oldest wait when the open project does not need the user', () => {
    expect(nextNeed(rows, 'cg-dev')?.project.name).toBe('agentic-infra')
    expect(nextNeed(rows, null)?.project.name).toBe('agentic-infra')
  })

  it('goes to the next wait after the open project, and back to the first', () => {
    expect(nextNeed(rows, 'agentic-infra')?.project.name).toBe('igrafx-trial')
    expect(nextNeed(rows, 'igrafx-trial')?.project.name).toBe('agentic-infra')
  })

  it('is null when nothing needs the user', () => {
    expect(nextNeed(rowsOf({ projects: [project('a')], states: {}, attention: [], behind: {} }), 'a')).toBeNull()
  })
})

describe('the start project', () => {
  const rows = rowsOf(world())
  it('is the last project, else the oldest wait, else the first', () => {
    expect(startProject(rows, 'cg-dev')).toBe('cg-dev')
    expect(startProject(rows, 'gone')).toBe('agentic-infra')
    expect(startProject(rowsOf({ projects: [project('a'), project('b')], states: {}, attention: [], behind: {} }), null)).toBe('a')
    expect(startProject([], null)).toBeNull()
  })
})

describe('the age of a wait', () => {
  it('is short', () => {
    expect(shortAge(ago(0.5), NOW)).toBe('now')
    expect(shortAge(ago(9), NOW)).toBe('9 min')
    expect(shortAge(ago(59), NOW)).toBe('59 min')
    expect(shortAge(ago(60 * 3 + 5), NOW)).toBe('3 h')
    expect(shortAge(ago(60 * 24), NOW)).toBe('1 day')
    expect(shortAge(ago(60 * 24 * 5), NOW)).toBe('5 days')
  })

  it('is empty when the start is not known, and never below zero', () => {
    expect(shortAge(undefined, NOW)).toBe('')
    expect(shortAge('not a time', NOW)).toBe('')
    expect(shortAge(new Date(NOW + 60_000).toISOString(), NOW)).toBe('now')
  })
})

describe('the width and the fold', () => {
  it('keeps the width between 200 and 420, and uses 240 with no width', () => {
    expect(clampWidth(100)).toBe(200)
    expect(clampWidth(600)).toBe(420)
    expect(clampWidth(301.6)).toBe(302)
    expect(clampWidth(null)).toBe(240)
    expect(clampWidth(Number.NaN)).toBe(240)
  })

  it('starts folded under 1360 px until the user chooses', () => {
    expect(isFolded(null, 1440)).toBe(false)
    expect(isFolded(null, 1359)).toBe(true)
    expect(isFolded(null, 1280)).toBe(true)
  })

  it('keeps the choice of the user at each desktop width', () => {
    expect(isFolded(false, 1280)).toBe(false)
    expect(isFolded(true, 1600)).toBe(true)
  })

  it('is always the rail in the phone layout', () => {
    expect(isFolded(false, 600)).toBe(true)
  })
})

describe('the numbers of the answers', () => {
  const stats = (over = {}) => ({ days: 7, questions: 4, answered: 2, blockedMinutes: 13, medianAnswerMinutes: 3, ...over })

  it('is null when no project has the data', () => {
    expect(answersOf([state('a'), state('b')])).toBeNull()
  })

  it('adds the minutes and the questions, and shows one median as it is', () => {
    expect(answersOf([state('a', { answers: stats() }), state('b')])).toEqual({ days: 7, blockedMinutes: 13, questions: 4, median: '3 min' })
  })

  it('shows the range of the medians of more than one project', () => {
    const r = answersOf([state('a', { answers: stats() }), state('b', { answers: stats({ medianAnswerMinutes: 6, blockedMinutes: 18, questions: 5 }) })])
    expect(r).toEqual({ days: 7, blockedMinutes: 31, questions: 9, median: '3-6 min' })
  })

  it('has no median when no question got an answer', () => {
    expect(answersOf([state('a', { answers: stats({ answered: 0, medianAnswerMinutes: null }) })])?.median).toBeNull()
  })
})

describe('initials', () => {
  it('takes the first letter of the first 2 parts of the name', () => {
    expect(initials('agentic-infra')).toBe('AI')
    expect(initials('docker_manged agent')).toBe('DM')
    expect(initials('orlan')).toBe('OR')
  })
})

describe('the keys', () => {
  const k = (key: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; code: string }> = {}) => ({
    key, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...mods,
  })

  it('opens a project with Cmd and a number', () => {
    expect(shortcutOf(k('3', { metaKey: true }), true)).toEqual({ kind: 'project', key: 3 })
    expect(shortcutOf(k('3', { ctrlKey: true }), false)).toEqual({ kind: 'project', key: 3 })
    expect(shortcutOf(k('&', { metaKey: true, code: 'Digit7' }), true)).toEqual({ kind: 'project', key: 7 })
  })

  it('goes to the next wait with Shift Cmd N, and folds with Ctrl Cmd S', () => {
    expect(shortcutOf(k('N', { metaKey: true, shiftKey: true }), true)).toEqual({ kind: 'next' })
    expect(shortcutOf(k('s', { metaKey: true, ctrlKey: true }), true)).toEqual({ kind: 'fold' })
    expect(shortcutOf(k('s', { ctrlKey: true, altKey: true }), false)).toEqual({ kind: 'fold' })
  })

  it('leaves each plain key, Ctrl key and Files key to the terminal and the panels', () => {
    for (const e of [
      k('1'), k('n'), k('['), k('Escape'),
      k('c', { ctrlKey: true }), k('b', { ctrlKey: true }), k('1', { ctrlKey: true }),
      k('b', { metaKey: true }), k('\\', { metaKey: true }), k('k', { metaKey: true }),
      k('s', { metaKey: true }), k('0', { metaKey: true }), k('1', { metaKey: true, altKey: true }),
    ])
      expect(shortcutOf(e, true), JSON.stringify(e)).toBeNull()
  })
})
