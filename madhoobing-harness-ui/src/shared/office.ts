// The Office view: a deck, a sheet or a document in an editor inside Files. The editor is a program of
// its own (core/office.ts); its page and the app talk with the messages here.

/** The files that open in the editor. */
export const OFFICE = /\.(pptx|xlsx|docx)$/i
/** The videos that the editor can cut and join. */
export const CUTS = /\.(mp4|webm|mov|m4v)$/i

/** The page of one file, and the command with which an agent changes a part of it. */
export interface OfficePage {
  url: string
  tool: string
}

/** What the user asks about a part: `label` is for a person ("Chart on slide 2"), `where` has the ids and
 *  the content that the agent needs. */
export interface OfficeAsk {
  file: string
  label: string
  where: string
  text: string
}

export type OfficeMessage =
  | { type: 'ready' | 'focus' }
  | { type: 'key'; key: string; code: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }
  | ({ type: 'ask' } & OfficeAsk)

/** A message of the page, or null for any other one. */
export function officeMessage(data: unknown): OfficeMessage | null {
  const m = data as (OfficeMessage & { source?: unknown }) | null
  if (!m || typeof m !== 'object' || m.source !== 'office') return null
  if (m.type === 'ask') return [m.file, m.label, m.where, m.text].every((v) => typeof v === 'string') && m.text.trim() ? m : null
  if (m.type === 'key') return typeof m.key === 'string' && typeof m.code === 'string' ? m : null
  return m.type === 'ready' || m.type === 'focus' ? m : null
}

/** The message to the chat. A person reads the first line in the chat, and the agent needs the rest. */
export function askMessage(a: OfficeAsk, tool: string): string {
  return [
    `${a.label} in ${a.file.split(/[\\/]/).pop()}: ${a.text.trim()}`,
    '',
    `File: ${a.file}`,
    `Part: ${a.where}`,
    `The file is open beside this chat, so each saved change shows at once and can be undone. One small change: no slice, no plan, no commit.`,
    `Tool: ${tool} help`,
  ].join('\n')
}
