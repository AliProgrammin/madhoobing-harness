// The list of projects and chats: what is folded, how wide it is, which chats show, and which chat
// has an answer that the user did not see. One choice for all projects, saved by the page. Pure, so
// the tests use the same rules.

/** Needs you among the folded parts. The others are project ids. */
export const NEEDS = 'needs'
/** How many chats of a project show before "Show N more". */
export const CHATS_SHOWN = 5
const NARROW = 190
const WIDE = 480

export interface Rail {
  folded: string[]
  /** The width in pixels, or null for the width of the window size. */
  width: number | null
  /** The chats that worked at the last look. */
  working: string[]
  /** The chats with an answer that the user did not open yet. */
  news: string[]
}

export const railWidth = (px: number): number => Math.round(Math.min(WIDE, Math.max(NARROW, px)))

const texts = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])

/** The saved list, checked. What is not valid takes its default: all open. */
export function railFrom(raw: unknown): Rail {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    folded: texts(r.folded),
    width: typeof r.width === 'number' && Number.isFinite(r.width) ? railWidth(r.width) : null,
    working: texts(r.working),
    news: texts(r.news),
  }
}

export function foldRail(rail: Rail, ids: string[], on: boolean): Rail {
  const rest = rail.folded.filter((x) => !ids.includes(x))
  return { ...rail, folded: on ? [...rest, ...ids] : rest }
}

/** The list after a look at the chats. A chat that worked and ended, and that is not on the screen,
 *  has news. The news goes when the chat shows, works again or leaves. */
export function newsAfter(rail: Rail, chats: { id: string; dot: string }[], onScreen: string | null): Rail {
  const working = chats.filter((c) => c.dot === 'working' || c.dot === 'waiting').map((c) => c.id)
  const ended = chats.filter((c) => c.dot === 'ready')
  const news = ended.filter((c) => c.id !== onScreen && (rail.news.includes(c.id) || rail.working.includes(c.id))).map((c) => c.id)
  const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x) => b.includes(x))
  return same(working, rail.working) && same(news, rail.news) ? rail : { ...rail, working, news }
}

/** The dot of a folded project: the state of its chats that needs the user the most. */
export const mostUrgent = (dots: string[]): string | null => ['waiting', 'failed', 'working', 'new'].find((s) => dots.includes(s)) ?? null

/** The chats that show: the last changed ones, and each chat that needs a look. The order stays. */
export function chatsShown<T extends { id: string; updatedAt: string }>(chats: T[], keep: (c: T) => boolean): T[] {
  const last = [...chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, CHATS_SHOWN)
  return chats.filter((c) => last.includes(c) || keep(c))
}

/** Put an id before or after another one. */
export function moveId(ids: string[], id: string, target: string, side: 'before' | 'after'): string[] {
  if (id === target || !ids.includes(id) || !ids.includes(target)) return ids
  const rest = ids.filter((x) => x !== id)
  rest.splice(rest.indexOf(target) + (side === 'after' ? 1 : 0), 0, id)
  return rest
}

/** A key as the page of the chat passes it on. */
export interface PassedKey {
  key: string
  code: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
}

/** True for a key of the app that has no use in the text box of the chat: another project (Cmd+1 to
 *  Cmd+9), search (Cmd+K), the next chat (Ctrl+Tab), and the chat and the terminal (Cmd+., Ctrl+`). */
export function appKey(k: PassedKey, mac: boolean): boolean {
  if (k.altKey) return false
  if (k.ctrlKey && !k.metaKey && (k.key === 'Tab' || k.code === 'Backquote')) return true
  const mod = mac ? k.metaKey && !k.ctrlKey : k.ctrlKey && !k.metaKey
  return mod && !k.shiftKey && (/^Digit[1-9]$/.test(k.code) || k.key.toLowerCase() === 'k' || k.key === '.')
}
