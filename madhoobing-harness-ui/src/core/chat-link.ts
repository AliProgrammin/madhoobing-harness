// The link between a chat and its agent. One chat (core/acp.ts) holds one link while its agent
// runs: the Claude ACP adapter (acp.ts) or the Codex app server (codex.ts). The chat owns the
// lines, the cards, the saves and the notifications; the link starts the agent process, runs
// the turns, and maps what the agent sends to chat lines and cards. So the page shows one chat
// model for each agent.
import type { ChatItem, PermissionCard, QuestionCard } from '../shared/chat.js'

/** What a card that waits gets when the user stops the agent. */
export const STOPPED = Symbol('stopped')

/** How a turn ended. `end_turn`: the agent answered. `cancelled`: the user stopped it. Any other
 *  text is the reason in the agent's words, such as `max_tokens`. */
export type TurnEnd = 'end_turn' | 'cancelled' | (string & {})

/** A card that a link shows. The chat gives it its id. */
export type AskInput = { kind: 'question'; card: QuestionCard } | { kind: 'permission'; card: PermissionCard }

/** What the chat gives its link. */
export interface LinkHost {
  /** The folder that the agent works in. */
  readonly cwd: string
  /** The lines of the chat now. */
  items(): ChatItem[]
  /** Replace the lines of the chat. The same array changes nothing. */
  setItems(items: ChatItem[]): void
  /** Add a line that tells the user something. */
  say(text: string): void
  /** Show a card and wait for the answer of the user: a question reply (null is Skip), the id
   *  of a permission option (null is Cancel), or STOPPED. A signal that aborts closes the card
   *  with null. */
  ask(ask: AskInput, signal?: AbortSignal): Promise<unknown>
  /** Add a line with the answer of the user, under the card. */
  answered(text: string): void
  /** Start a new turn with this text while no turn runs, as when the user sends it. The chat
   *  shows no new line for it. The answer is false when the chat cannot start the turn. */
  continueWith(text: string): boolean
  /** The agent process stopped while it was not asked to stop. */
  died(reason: string): void
}

export interface Link {
  /** Start the agent, and continue the session `resumeId` when it is given. The answer is the
   *  id of the session that runs. When the old session cannot continue, the link says so and
   *  starts a new one. A failure throws an error with the reason in words. */
  start(resumeId: string | null): Promise<string>
  /** Run one turn with a message of the user. */
  prompt(text: string): Promise<TurnEnd>
  /** Stop the turn that runs. The turn then ends with `cancelled`. */
  cancel(): Promise<void>
  /** Stop the agent process. */
  stop(): void
}

/** The start of a session may take some seconds. After this, the chat says it failed. */
export const START_TIMEOUT = 90_000

/** The line of an agent's error output that says what went wrong: the last error line, else the
 *  last line. */
export function lastError(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const error = lines.filter((l) => /\b\w*Error\b/.test(l) && !l.startsWith('at ')).pop()
  return (error ?? lines.pop() ?? '').slice(0, 400)
}

/** A reason in words, with one full stop at its end. */
export function sentence(err: unknown): string {
  const text = String((err as { message?: unknown })?.message ?? err).replace(/\s+/g, ' ').trim().slice(0, 300)
  return /[.!?]$/.test(text) ? text : `${text}.`
}
