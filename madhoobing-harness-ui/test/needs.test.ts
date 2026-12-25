// Needs you across projects: each kind of wait, from the data the app already reads.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { needsYou } from '../src/shared/needs'
import { cardFromElicitation, type ChatView } from '../src/shared/chat'
import type { SliceAsk } from '../src/shared/ask'
import type { Project, ProjectState } from '../src/shared/types'

const turn = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'fixtures/acp-question-turn.json'), 'utf8'))
const project = (id: string): Project => ({ id, name: id[0].toUpperCase() + id.slice(1), path: `/${id}`, addedAt: 0 })
const [ledger, beacon, atlas] = ['ledger', 'beacon', 'atlas'].map(project)
const state = (id: string, extra: Partial<ProjectState> = {}): ProjectState => ({
  id, old: false, work: [], questions: { asks: [], readyAt: null }, review: null, handy: { notes: [], hasCredentials: false }, panes: [], agent: 'idle', error: null, ...extra,
})
const ask = (question: string, extra: Partial<SliceAsk> = {}): SliceAsk => ({ item: 'a', title: 'Pay by card', question, head: question, text: '', choices: [], fallback: '', about: '', recommended: '', plan: '', topic: '', ...extra })
const chat = (projectId: string, ask: ChatView['ask']): ChatView => ({ key: `${projectId}:c1`, projectId, chatId: 'c1', title: 'Claude chat 1', cwd: `/${projectId}`, status: 'working', error: null, items: [], ask })

describe('Needs you', () => {
  it('lists agent questions first, then plan reviews and question pages, and one question alone last', () => {
    const states = {
      ledger: state('ledger', { questions: { asks: [ask('Which bank?', { fallback: 'No bank.' })], readyAt: null } }),
      beacon: state('beacon', {
        review: { url: 'http://127.0.0.1:4390', title: 'Launch email plan' },
        questions: { asks: [ask('Which list gets the test email?'), ask('Which day?')], readyAt: null },
      }),
      atlas: state('atlas'),
    }
    const needs = needsYou([ledger, beacon, atlas], states, [chat('ledger', { id: 'a1', kind: 'question', card: cardFromElicitation(turn.request) })])
    expect(needs.map((n) => [n.project, n.kind])).toEqual([['Ledger', 'agent-question'], ['Beacon', 'plan'], ['Beacon', 'questions'], ['Ledger', 'single']])
    const [question, plan, page, single] = needs
    expect(question).toMatchObject({ head: 'Which accent color do you want to use?', choices: ['Blue', 'Green'], chat: 'ledger:c1' })
    expect(question.why).toMatch(/waits in Claude chat 1 until you answer/)
    expect(plan).toMatchObject({ head: 'Launch email plan' })
    expect(plan.why).toMatch(/approval or your notes/)
    expect(page).toMatchObject({ label: '2 questions', head: 'Which list gets the test email?', why: 'Then: Which day?' })
    expect(single).toMatchObject({ head: 'Which bank?', why: 'With no answer: No bank.' })
  })

  it('shows a permission request with its options and an agent that waits in its terminal', () => {
    const states = { ledger: state('ledger', { agent: 'blocked', panes: [{ id: 'p1', title: 'claude', state: 'blocked', agent: 'claude', message: 'Run the migration?' }] }) }
    const needs = needsYou([ledger], states, [chat('ledger', { id: 'a2', kind: 'permission', card: { title: 'Write color.txt', options: [{ id: 'allow', name: 'Allow', kind: 'allow_once' }, { id: 'reject', name: 'Reject', kind: 'reject_once' }] } })])
    expect(needs.map((n) => n.kind)).toEqual(['agent-permission', 'terminal'])
    expect(needs[0]).toMatchObject({ head: 'Write color.txt', choices: ['Allow', 'Reject'] })
    expect(needs[1]).toMatchObject({ head: 'Run the migration?', why: 'Claude waits in its terminal until you answer.' })
  })

  it('shows the question on the screen of a terminal, with the choices that can go from the list', () => {
    const onScreen = { question: 'Run the migration?', detail: 'npm run migrate', choices: ['Yes', 'No, and tell Claude why'], at: 0, sendable: true }
    const pane = { title: 'claude', state: 'blocked' as const, agent: 'claude', message: 'Shop' }
    const states = { ledger: state('ledger', { agent: 'blocked', panes: [{ ...pane, id: 'p1', ask: onScreen }, { ...pane, id: 'p2', ask: { ...onScreen, sendable: false } }] }) }
    expect(needsYou([ledger], states, [])).toMatchObject([
      { head: 'Run the migration?', why: 'npm run migrate', label: 'Claude asks in the terminal', pane: { id: 'p1', send: ['Yes'] } },
      { pane: { id: 'p2', send: [] } },
    ])
  })

  it('lists nothing when nothing waits', () => {
    expect(needsYou([ledger], { ledger: state('ledger') }, [chat('ledger', null)])).toEqual([])
  })
})
