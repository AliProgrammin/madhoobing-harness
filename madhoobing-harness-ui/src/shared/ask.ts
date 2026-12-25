// A question to the user, in the two places where an agent leaves one: the status line of a slice
// (lean harness), and the screen of an agent that waits in a terminal. Pure: the core reads the
// file and the screen, and the page shows the question with its answers.

// The format of a slice question has one source: the interrogator skill of the lean harness.
export { kindOf, questionParts, splitQuestion } from '../../resources/lean/.harness/skills/interrogator/questions.mjs'

/** One answer that the user can pick. */
export interface Choice {
  label: string
  /** What the choice means. Empty when the label says it all. */
  detail: string
}

/** A question that a slice holds. */
export interface SliceAsk {
  /** The slice: its file name with no `.md`. */
  item: string
  title: string
  /** The question as the slice has it. An answer must name the same text. */
  question: string
  /** The sentence that asks. */
  head: string
  /** The facts around it. */
  text: string
  choices: Choice[]
  /** What happens with no answer. Empty when the slice does not say it. */
  fallback: string
  /** The outcome of the slice, so that the user knows what the question is about. */
  about: string
  /** The choice that the agent recommends. Empty with none. */
  recommended: string
  /** The plan that the question belongs to, and the status line above it. Empty with no plan. */
  plan: string
  topic: string
  /** The plan has no open choice: the user approves all of it. */
  whole?: boolean
}

/** What the user sent from the question page of a project. review.mjs already put each answer in its slice. */
export interface SentQuestions {
  projectId: string
  /** `approved`: the user accepted the plan with every recommendation on the page. */
  decision?: string
  /** What the agent does now, from the last question of the plan: start, show it again, or ask more. */
  todo?: string
  answered: SentQuestion[]
  later: SentQuestion[]
  /** The question of the slice changed while the page was open, so this answer is not in the slice. */
  changed: SentQuestion[]
  open: SentQuestion[]
  /** The comments on the page and on the parts of each mock. Empty with none. */
  comments: string
}

interface SentQuestion {
  slice: string
  title: string
  question: string
  answer?: string
  note?: string
}

/** A question on the screen of an agent that waits in a terminal. */
export interface TerminalAsk {
  question: string
  /** The other text of the prompt, for example the command that asks for permission. */
  detail: string
  choices: string[]
  /** The choice that the marker of the terminal is on. */
  at: number
  /** One choice can go from Needs you: Enter takes the marked one. False for a list with check
   *  boxes, where the user opens the terminal. */
  sendable: boolean
}

const RULE = /^[\s─━═╌┄▔▁_\-╭╮╰╯┌┐└┘├┤]*$/
const MARK = /^[❯›▶➤>]\s+/
const HINT = /\b(enter|return)\b.*\b(to|confirm|select|submit)\b|\besc\b.*\b(cancel|exit|interrupt|reject)\b/i
const CHOICE = /^(?:\d{1,2}[.)]\s+)?(.+)$/

/** The question and the choices on the screen of a waiting agent. Claude Code, Codex and the like
 *  draw them the same way: the question, one line for each choice with a marker on the current
 *  one, and a line that names the keys. Null when the screen has no such list. */
export function askFromScreen(text: string): TerminalAsk | null {
  // The frame around a prompt is no text.
  const lines = text.split('\n').map((l) => l.replace(/^\s*[│┃|]\s?/, '').replace(/\s*[│┃|]\s*$/, '').trimEnd())
  const trimmed = lines.map((l) => l.trim())
  let mark = -1
  for (let i = trimmed.length - 1; i >= 0; i--) if (MARK.test(trimmed[i])) { mark = i; break }
  if (mark < 0) return null
  const hint = trimmed.findIndex((l, i) => i > mark && HINT.test(l))
  const numbered = /^\d{1,2}[.)]\s/.test(trimmed[mark].replace(MARK, ''))
  // The prompt of an agent that waits for a message has the same marker, but no list.
  if (hint < 0 && !numbered) return null
  const indent = (l: string): number => l.length - l.trimStart().length
  const column = indent(lines[mark]) + (/^[❯›▶➤>]\s+/.exec(trimmed[mark])?.[0].length ?? 2)
  const isChoice = (i: number): boolean => {
    if (i === mark) return true
    const l = trimmed[i]
    if (!l || RULE.test(l)) return false
    if (numbered) return /^\d{1,2}[.)]\s/.test(l) && Math.abs(indent(lines[i]) - column) <= 1
    return indent(lines[i]) === column
  }
  // Up from the marker: the choices before it, with their descriptions between them.
  let first = mark
  for (let i = mark - 1, gap = 0; i >= 0 && gap < 3; i--) {
    if (isChoice(i)) { first = i; gap = 0 }
    else if (!numbered) break
    else gap++
  }
  const end = hint < 0 ? trimmed.length : hint
  const rows: number[] = []
  for (let i = first; i < end; i++) if (isChoice(i)) rows.push(i)
  const labels = rows.map((i) => CHOICE.exec(trimmed[i].replace(MARK, ''))![1].trim())
  if (labels.length < 2) return null
  // The text above the choices, up to a drawn line: the question is the last part that asks. The
  // rest says what it is about, for example the command.
  const parts: string[][] = [[]]
  for (let i = first - 1; i >= Math.max(0, first - 24); i--) {
    const l = trimmed[i]
    if (!l) parts.unshift([])
    else if (RULE.test(l)) {
      if (parts.some((p) => p.length)) break
    } else parts[0].unshift(l)
  }
  const texts = parts.filter((p) => p.length).map((p) => p.join(' ').replace(/\s+/g, ' ').trim())
  const asks = texts.map((t) => t.includes('?')).lastIndexOf(true)
  const [question] = texts.splice(asks < 0 ? texts.length - 1 : asks, 1)
  if (!question) return null
  const box = /^(?:\[[ xX✓✔]?\]|[☐☑☒◯◉○●])\s*/
  const sendable = !labels.some((l) => box.test(l))
  return { question, detail: texts.join('\n'), choices: labels.map((l) => l.replace(box, '')), at: rows.indexOf(mark), sendable }
}

/** A choice that opens a text field: the user types that answer in the terminal. */
export const wantsText = (choice: string): boolean => /^(type (something|your)|other\b|chat about|no, and tell|tell .* what)/i.test(choice)

const CHECK = 'Read each slice first. Check that its question still fits the current code and the current state. If the facts changed so that an answer means something else, change nothing there: set that slice to "needs you" with the corrected question.'

/** What the agent reads after the user answered the question of a slice. */
export function answerMessage(a: { question: string; answer: string; page: string }): string {
  return `The user answered a question of this project in the Harness app.

Question: ${a.question}
Answer: ${a.answer}
Slice: ${a.page}

${CHECK} Else continue the slice with this answer.`
}

const ONE_PAGE = 'Do not stop for one new question. Take each choice that can be undone yourself. Bring the decisions that only the user can make as one plan or one full round, as .harness/skills/interrogator/SKILL.md shows.'

/** What the agent reads when the user wants a plan in place of one question alone. */
export function planMessage(): string {
  return `The user does not want single questions. Make one plan of this project from the decisions that wait.

1. Read .harness/skills/interrogator/SKILL.md, "Bring a plan or a full round, never one question".
2. Read every slice with "needs you", and the slices that depend on it. Look up the facts, and check that each question still fits the current state.
3. Take each choice that can be undone yourself, and write it in the plan.
4. Put the plan and all decisions that only the user can make in one slice. Set the other slices that wait for it to "later", and name the plan there.

If the direction itself is open, write a full round of questions in place of the plan. Do not start the work, and do not open a page: the Harness app shows the plan to the user.`
}

/** What the agent reads when the user adds an old folder and wants its notes in order. */
export const adoptMessage = (): string =>
  'Put my old notes in order. Read .harness/skills/adopt/SKILL.md and follow it. Move nothing before I say yes on the page.'

/** What the agent reads after the user sent the question page. Null when it holds nothing to work on. */
export function sentMessage(s: SentQuestions): string | null {
  const { comments } = s
  const approved = s.decision === 'approved'
  if (!s.answered.length && !s.changed.length && !comments && !s.todo) return null
  const list = (title: string, items: SentQuestion[]): string =>
    items.length ? `${title}\n${items.map((q) => `- ${q.question}${q.answer ? `\n  Answer: ${q.answer}` : ''}${q.note ? `\n  Note: ${q.note}` : ''}\n  Slice: ${q.slice}`).join('\n')}` : ''
  return [
    approved
      ? 'The user approved the page of this project in the Harness app, with every recommendation on it. The answers are in the slices. Do each plan to its end.'
      : 'The user sent the page of this project in the Harness app. The answers are in the slices.',
    list('Answered:', s.answered),
    list('Answered, but the question of the slice changed while the page was open, so the answer is not in the slice. Compare them:', s.changed),
    list('For later. Do not ask these again now:', s.later),
    list('Still open:', s.open),
    comments && `Comments of the user on the page and its mocks. Handle each one:\n${comments}`,
    s.todo && `What you do now: ${s.todo} The Harness app shows a slice with "needs you" to the user, so you open no page.`,
    `${CHECK} If a plan that started covers more slices, copy its "**Plan**" line to each of them before you change code.`,
    ONE_PAGE,
  ].filter(Boolean).join('\n\n')
}
