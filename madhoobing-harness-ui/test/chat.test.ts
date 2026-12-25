// The question card against a recorded Claude question turn, and against the pinned Claude
// ACP adapter's own code: the adapter builds the form, the card shows it, and the adapter
// reads the card's answer back into Claude's question tool.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { applyUpdate, cardFromElicitation, permissionCard, replySummary, responseFromReply, type ChatItem } from '../src/shared/chat'

const turn = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'fixtures/acp-question-turn.json'), 'utf8'))
const ADAPTER = path.resolve(import.meta.dirname, '../node_modules/@agentclientprotocol/claude-agent-acp/dist/elicitation.js')
const adapter = (await import(pathToFileURL(ADAPTER).href)) as {
  askUserQuestionsToCreateRequest: (q: unknown[], sessionId: string, toolCallId?: string) => unknown
  applyAskElicitationResponse: (r: unknown, input: Record<string, unknown>, q: unknown[]) => { action: string; updatedInput?: any }
}

describe('a recorded Claude question', () => {
  const card = cardFromElicitation(turn.request)

  it('shows Claude’s own choices, their text and an Other box', () => {
    expect(card).toEqual({
      message: 'Which accent color do you want to use?',
      supported: true,
      questions: [
        {
          key: 'question_0',
          header: 'Accent',
          text: '',
          multi: false,
          otherKey: 'question_0_custom',
          options: [
            { value: 'Blue', label: 'Blue', description: 'Use blue as the accent color.' },
            { value: 'Green', label: 'Green', description: 'Use green as the accent color.' },
          ],
        },
      ],
    })
  })

  it('sends back the answer the adapter got in the live turn', () => {
    const reply = { picks: { question_0: ['Blue'] }, other: { question_0_custom: '  a dark blue ' } }
    expect(responseFromReply(card, reply)).toEqual(turn.response)
    expect(replySummary(card, reply)).toBe('Blue - a dark blue')
  })

  it('reaches Claude’s question tool as the pick with the note', () => {
    const questions = [{ question: 'Which accent color do you want to use?', header: 'Accent', multiSelect: false, options: [
      { label: 'Blue', description: 'Use blue as the accent color.' },
      { label: 'Green', description: 'Use green as the accent color.' },
    ] }]
    const reply = { picks: { question_0: ['Blue'] }, other: { question_0_custom: 'a dark blue' } }
    const out = adapter.applyAskElicitationResponse(responseFromReply(card, reply), { questions }, questions)
    expect(out.action).toBe('answered')
    expect(out.updatedInput.answers).toEqual({ 'Which accent color do you want to use?': 'Blue' })
    expect(out.updatedInput.annotations).toEqual({ 'Which accent color do you want to use?': { notes: 'a dark blue' } })
  })

  it('Skip declines, and Claude hears that the user skipped', () => {
    expect(responseFromReply(card, null)).toEqual({ action: 'decline' })
    const out = adapter.applyAskElicitationResponse({ action: 'decline' }, { questions: [] }, [])
    expect(out).toEqual({ action: 'answered', updatedInput: { questions: [], answers: {} } })
  })

  it('drops a value that is not one of the choices', () => {
    expect(responseFromReply(card, { picks: { question_0: ['Purple'] }, other: {} })).toEqual({ action: 'accept', content: {} })
  })

  it('replays the turn as tool lines and one text', () => {
    const items = turn.updates.reduce((acc: ChatItem[], u: unknown) => applyUpdate(acc, u), [] as ChatItem[])
    expect(items).toMatchObject([
      { kind: 'tool', id: 'toolu_01QKHEHaF14meWKMNwCHoV44', title: 'Which accent color do you want to use?', status: 'completed', name: 'AskUserQuestion', tool: 'other' },
      {
        kind: 'tool',
        id: 'toolu_017eCu5DWv8dbiBoNA9ovNzV',
        title: 'Write color.txt',
        status: 'completed',
        name: 'Write',
        tool: 'edit',
        input: '{\n  "file_path": "/project/color.txt"\n}',
        diffs: [{ path: '/project/color.txt', oldText: null, newText: 'Dark blue\n', line: null }],
        output: expect.stringMatching(/^File created successfully at: \/project\/color\.txt/),
      },
      { kind: 'agent', id: 'msg_011Ci26t8zW23JcDswm6M53E', text: 'You picked Blue and added a note that it should be a dark blue, so I wrote "Dark blue" to `color.txt`.' },
    ])
    expect(items).toHaveLength(3)
  })
})

describe('a form the adapter builds', () => {
  const questions = [
    { question: 'Which checks run?', header: 'Checks', multiSelect: true, options: [
      { label: 'Unit', description: 'Fast tests' }, { label: 'Browser', description: 'Real clicks' }, { label: 'Types', description: '' },
    ] },
    { question: 'Where?', header: 'Place', multiSelect: false, options: [{ label: 'Here', description: 'This Mac' }, { label: 'Cloud', description: 'A runner' }] },
  ]
  const request = adapter.askUserQuestionsToCreateRequest(questions, 's1', 't1')
  const card = cardFromElicitation(request)

  it('shows a multi-select question with its own text', () => {
    expect(card.message).toBe('Please answer the following questions.')
    expect(card.questions.map((q) => [q.key, q.multi, q.text, q.otherKey, q.options.map((o) => o.label)])).toEqual([
      ['question_0', true, 'Which checks run?', 'question_0_custom', ['Unit', 'Browser', 'Types']],
      ['question_1', false, 'Where?', 'question_1_custom', ['Here', 'Cloud']],
    ])
  })

  it('gives the tool every pick and the typed answer', () => {
    const reply = { picks: { question_0: ['Unit', 'Types'], question_1: [] }, other: { question_0_custom: 'Lint, strict', question_1_custom: 'On staging' } }
    const out = adapter.applyAskElicitationResponse(responseFromReply(card, reply), { questions }, questions)
    expect(out.updatedInput.answers).toEqual({ 'Which checks run?': 'Unit, Types, "Lint, strict"', 'Where?': 'On staging' })
  })
})

describe('other forms', () => {
  it('a field the card cannot show offers Skip only', () => {
    const card = cardFromElicitation({ mode: 'form', message: 'How many?', requestedSchema: { type: 'object', properties: { n: { type: 'integer' } } } })
    expect(card.supported).toBe(false)
    expect(responseFromReply(card, { picks: {}, other: {} })).toEqual({ action: 'decline' })
  })

  it('a plain text field is its own answer box', () => {
    const card = cardFromElicitation({ mode: 'form', message: 'Name?', requestedSchema: { type: 'object', properties: { name: { type: 'string', title: 'Name' } } } })
    expect(card.questions[0]).toMatchObject({ key: 'name', options: [], otherKey: 'name' })
    expect(responseFromReply(card, { picks: {}, other: { name: 'Ledger' } })).toEqual({ action: 'accept', content: { name: 'Ledger' } })
  })

  it('a permission shows its options', () => {
    expect(
      permissionCard({ sessionId: 's', toolCall: { toolCallId: 't', title: 'Write color.txt' }, options: [
        { optionId: 'allow', name: 'Allow', kind: 'allow_once' }, { optionId: 'reject', name: 'Reject', kind: 'reject_once' },
      ] }),
    ).toEqual({
      title: 'Write color.txt',
      options: [{ id: 'allow', name: 'Allow', kind: 'allow_once' }, { id: 'reject', name: 'Reject', kind: 'reject_once' }],
      tool: { kind: 'tool', id: 't', title: 'Write color.txt', status: 'pending' },
    })
  })
})
