// The questions of agents: on the status line of a slice, and on the screen of a terminal.
import { describe, expect, it } from 'vitest'
import { askFromScreen, planMessage, questionParts, sentMessage, splitQuestion, wantsText, type SentQuestions } from '../src/shared/ask'

describe('a question of a slice', () => {
  it('splits the question from what happens with no answer', () => {
    expect(splitQuestion('Which mail provider do I use? - default: I add none, and the ticket stays open')).toEqual({ question: 'Which mail provider do I use?', fallback: 'I add none, and the ticket stays open', recommended: '' })
    expect(splitQuestion('Which bank?')).toEqual({ question: 'Which bank?', fallback: '', recommended: '' })
    expect(splitQuestion('May I? A. Yes: 3 USD. B. No: no copy. - default: no copy. Recommended: A')).toEqual({ question: 'May I? A. Yes: 3 USD. B. No: no copy.', fallback: 'no copy.', recommended: 'A' })
    expect(questionParts('May I? A. Yes: 3 USD. B. No: no copy.').choices).toEqual([{ label: 'A. Yes', detail: '3 USD' }, { label: 'B. No', detail: 'no copy' }])
  })

  it('offers only the answers that fit', () => {
    const labels = (q: string): string[] => questionParts(q).choices.map((c) => c.label)
    expect(labels('Can an unverified merchant send campaigns?')).toEqual(['Yes', 'No'])
    expect(labels('Push main to the live site? The check passed.')).toEqual(['Yes', 'No'])
    expect(labels('Who owns the secret: does each merchant give one, or does one app hold it?')).toEqual([])
    expect(labels('In which currency, and who updates the prices?')).toEqual([])
    expect(labels('Which mail provider do I use, and which address?')).toEqual([])
    expect(labels('Open the app, sign in, and save one change')).toEqual(['Done, it works', 'It does not work'])
  })

  it('puts the sentence that asks first, and the facts after it', () => {
    expect(questionParts('The folder has 36 files of shop.app 2.0. May I move it? You decided this in November.')).toMatchObject({
      title: 'May I move it?', text: 'The folder has 36 files of shop.app 2.0. You decided this in November.', choices: [{ label: 'Yes' }, { label: 'No' }],
    })
  })

  it('makes a button of each choice that the question names', () => {
    const q = 'What can a shop do before it confirms its address? A. Everything except send a campaign (recommended): a wrong address gets no warning. B. Everything, with a reminder. C. Nothing until it confirms.'
    expect(questionParts(q)).toEqual({
      title: 'What can a shop do before it confirms its address?', text: '',
      choices: [
        { label: 'A. Everything except send a campaign (recommended)', detail: 'a wrong address gets no warning' },
        { label: 'B. Everything, with a reminder', detail: '' },
        { label: 'C. Nothing until it confirms', detail: '' },
      ],
    })
    // One letter alone is no list.
    expect(questionParts('Does plan A. Smith wrote still hold?').choices).toHaveLength(2)
  })
})

describe('what the agent reads after the user sent the question page', () => {
  const sent: SentQuestions = { projectId: 'p', answered: [], later: [], changed: [], open: [], comments: '' }
  const q = { slice: '.harness/slices/a.md', title: 'A', question: 'Which bank?' }

  it('gives all answers and the comments in one message', () => {
    const text = sentMessage({
      ...sent, answered: [{ ...q, answer: 'NBB', note: 'Ask Sara' }], later: [{ ...q, question: 'Which city?' }], changed: [{ ...q, question: 'Is it red?', answer: 'Yes' }],
      comments: '## 1. Feedback on: "map"\n> Bigger',
    })!
    for (const part of ['- Which bank?\n  Answer: NBB\n  Note: Ask Sara\n  Slice: .harness/slices/a.md', 'For later. Do not ask these again now:\n- Which city?', 'is not in the slice', '- Is it red?', '> Bigger'])
      expect(text).toContain(part)
  })

  it('tells an agent if the plan is approved, and to change it after a comment', () => {
    expect(sentMessage({ ...sent, decision: 'approved', answered: [{ ...q, answer: 'NBB' }] })).toContain('Do each plan to its end.')
    const text = sentMessage({ ...sent, decision: 'annotated', open: [q], comments: '> Wait', todo: 'Do not start, and do not ask in the chat.' })!
    expect(text).toContain('What you do now: Do not start, and do not ask in the chat.')
    // The last question of a plan can be the only answer.
    expect(sentMessage({ ...sent, decision: 'annotated', open: [q], todo: 'Bring one more round.' })).toContain('Bring one more round.')
    expect(text).toContain('Still open:\n- Which bank?')
    expect(text).toContain('Do not stop for one new question.')
    expect(planMessage()).toContain('Make one plan of this project')
  })

  it('starts no agent when the user answered nothing', () => {
    expect(sentMessage({ ...sent, later: [q] })).toBeNull()
    expect(sentMessage({ ...sent, open: [q] })).toBeNull()
  })
})

describe('a question on a terminal screen', () => {
  // The text of a real pane: Claude Code with its question tool.
  const claude = `
❯ Ask me which payment provider the shop uses

────────────────────────────────────────
  Ask · Payment

  Which payment provider does the shop use?
  ❯ 1. Stripe
       Stripe payment provider
    2. Tap
       Tap payment provider
    3. Benefit
       Benefit payment provider
    4. Type something else

  ↑/↓ to navigate · enter to select · esc to cancel
`
  it('reads the question and the choices of Claude Code', () => {
    expect(askFromScreen(claude)).toEqual({ question: 'Which payment provider does the shop use?', detail: 'Ask · Payment', choices: ['Stripe', 'Tap', 'Benefit', 'Type something else'], at: 0, sendable: true })
    expect(wantsText('Type something else')).toBe(true)
    expect(wantsText('Tap')).toBe(false)
  })

  it('follows the marker, and reads a list with no numbers', () => {
    const moved = claude.replace('❯ 1. Stripe', '  1. Stripe').replace('  2. Tap', '❯ 2. Tap')
    expect(askFromScreen(moved)).toMatchObject({ choices: ['Stripe', 'Tap', 'Benefit', 'Type something else'], at: 1 })
    const trust = `
 Trust this folder?

 /tmp/shop

 ❯ No, exit
   Yes, I trust this folder

 enter to confirm · esc to cancel
`
    expect(askFromScreen(trust)).toMatchObject({ question: 'Trust this folder?', detail: '/tmp/shop', choices: ['No, exit', 'Yes, I trust this folder'], at: 0 })
  })

  it('reads a permission prompt in a frame', () => {
    const prompt = `
╭──────────────────────────────╮
│ Bash command                 │
│                              │
│   npm run migrate            │
│                              │
│ Do you want to proceed?      │
│ ❯ 1. Yes                     │
│   2. No, and tell Claude why │
╰──────────────────────────────╯
`
    expect(askFromScreen(prompt)).toEqual({ question: 'Do you want to proceed?', detail: 'Bash command\nnpm run migrate', choices: ['Yes', 'No, and tell Claude why'], at: 0, sendable: true })
  })

  it('reads the approval of Codex', () => {
    const codex = `
  Would you like to run the following command?

  $ npm test

› 1. Yes, proceed (y)
  2. No, and tell Codex what to do differently (esc)

  Press enter to confirm or esc to cancel
`
    expect(askFromScreen(codex)).toMatchObject({ question: 'Would you like to run the following command?', detail: '$ npm test', choices: ['Yes, proceed (y)', 'No, and tell Codex what to do differently (esc)'], at: 0 })
  })

  it('sends no choice of a list with check boxes', () => {
    const boxes = claude.replace('1. Stripe', '1. [ ] Stripe').replace('2. Tap', '2. [x] Tap').replace('3. Benefit', '3. [ ] Benefit')
    expect(askFromScreen(boxes)).toMatchObject({ choices: ['Stripe', 'Tap', 'Benefit', 'Type something else'], sendable: false })
  })

  it('finds no question on a prompt that waits for a message', () => {
    expect(askFromScreen('Done. The tests pass.\n\n────\n❯ \n────\n  ? for shortcuts')).toBeNull()
    expect(askFromScreen('❯ fix the bug\n\nWorking on it. esc to interrupt')).toBeNull()
    expect(askFromScreen('')).toBeNull()
  })
})
