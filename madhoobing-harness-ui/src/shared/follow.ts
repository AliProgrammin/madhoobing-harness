// F173: what the agent did between two pictures of a Harness chat: an edit that ended and a
// command that started. The stage does not move by itself. A chip in the chat names the tool
// that shows it (Changes, the Terminal). Pure, so the tests replay it.
import { toolRunning, type ChatItem, type ToolItem } from './chat'

export type StageEvent = { kind: 'edit'; files: string[] } | { kind: 'run-start'; id: string }

/** What the chip of a chat suggests: the files that the agent edited since the user last
 *  looked at Changes, and the command it runs or ran last. */
export interface Hint {
  files: string[]
  run: string | null
}

export const NO_HINT: Hint = { files: [], run: null }

const isCommand = (t: ToolItem): boolean => t.tool === 'execute' || !!t.term

/** The events between two lists of items of one chat. An item that was already there in the
 *  same state gives none, so a chat that loads from disk names nothing. */
export function stageEvents(before: ChatItem[], after: ChatItem[]): StageEvent[] {
  const was = new Map<string, ToolItem>()
  for (const i of before) if (i.kind === 'tool') was.set(i.id, i)
  const events: StageEvent[] = []
  const edited: string[] = []
  for (const item of after) {
    if (item.kind !== 'tool') continue
    const old = was.get(item.id)
    if (item.diffs?.length && item.status === 'completed' && old?.status !== 'completed')
      for (const d of item.diffs) if (!edited.includes(d.path)) edited.push(d.path)
    if (isCommand(item) && toolRunning(item) && (!old || !toolRunning(old))) events.push({ kind: 'run-start', id: item.id })
  }
  if (edited.length) events.unshift({ kind: 'edit', files: edited })
  return events
}

/** The chip after one event. */
export function hintAfter(hint: Hint, event: StageEvent): Hint {
  return event.kind === 'edit' ? { ...hint, files: [...new Set([...hint.files, ...event.files])] } : { ...hint, run: event.id }
}
