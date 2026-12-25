// The work of a project as the screens show it. Each slice file is one item, and the first word of its
// status line is its lane.

export type Lane = 'backlog' | 'todo' | 'building' | 'done'

/** The lanes of the board, in its order. */
export const LANES: { lane: Lane; label: string }[] = [
  { lane: 'backlog', label: 'Later' },
  { lane: 'todo', label: 'To do' },
  { lane: 'building', label: 'In progress' },
  { lane: 'done', label: 'Done' },
]

export interface WorkItem {
  /** The file name of the slice with no `.md`. */
  id: string
  title: string
  lane: Lane
  /** The absolute path of the Markdown file. */
  path: string
  body: string
  /** The question that the item waits on. Empty when it does not wait for the user. */
  waitingOn: string
  /** The user left its question for later. */
  asksLater: boolean
  /** When a slice that waits for the user last changed, as an ISO time. Empty for the others. */
  changedAt: string
}

const byId = (a: WorkItem, b: WorkItem): number => a.id.localeCompare(b.id)

/** The groups of the list: what waits for the user, then the work of now, then the rest. */
export function workGroups(items: WorkItem[]): { label: string; items: WorkItem[] }[] {
  const ordered = [...items].sort(byId)
  return ['Waits for you', 'In progress', 'To do', 'Later', 'Done']
    .map((label) => ({ label, items: ordered.filter((i) => workState(i) === label) }))
    .filter((g) => g.items.length)
}

/** The columns of the board. What waits for the user has the first one, when something waits. */
export function workBoard(items: WorkItem[]): { label: string; items: WorkItem[] }[] {
  const ordered = [...items].sort(byId)
  return ['Waits for you', ...LANES.map((l) => l.label)]
    .map((label) => ({ label, items: ordered.filter((i) => workState(i) === label) }))
    .filter((c, i) => i > 0 || c.items.length)
}

/** The state of an item in words. */
export function workState(item: WorkItem): string {
  if (item.waitingOn) return 'Waits for you'
  return LANES.find((l) => l.lane === item.lane)!.label
}
