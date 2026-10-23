// How the artifacts list is grouped. Pure, so a test can hold it without a window.
import type { Artifact } from '@shared/types'

export const OTHER = 'Other'

/** The ticket or milestone a file belongs to, read from its path: `verify-F061.md` is F061
 *  and `M7-proof.png` is M7. A file with no id belongs to `Other`. */
export function groupOf(file: string): string {
  return /\b([BCFM]\d{3}|M\d+)\b/.exec(file)?.[1] ?? OTHER
}

export interface Group {
  id: string
  items: Artifact[]
  /** The newest file in the group. */
  mtime: number
}

/** The orders the list can take. */
export const SORTS = {
  new: ['Newest first', (a: Artifact, b: Artifact) => b.mtime - a.mtime],
  old: ['Oldest first', (a: Artifact, b: Artifact) => a.mtime - b.mtime],
  az: ['Name A-Z', (a: Artifact, b: Artifact) => a.name.localeCompare(b.name, undefined, { numeric: true })],
  za: ['Name Z-A', (a: Artifact, b: Artifact) => b.name.localeCompare(a.name, undefined, { numeric: true })],
  big: ['Largest first', (a: Artifact, b: Artifact) => b.size - a.size],
  small: ['Smallest first', (a: Artifact, b: Artifact) => a.size - b.size],
} as const
export type Sort = keyof typeof SORTS

const DAY = 86_400_000
/** How old a file is, against `now`. Today starts at local midnight. */
export const AGES = {
  all: ['Any time', () => true],
  today: ['Today', (a: Artifact, now: number) => a.mtime >= new Date(now).setHours(0, 0, 0, 0)],
  week: ['7 days', (a: Artifact, now: number) => a.mtime >= now - 7 * DAY],
  month: ['30 days', (a: Artifact, now: number) => a.mtime >= now - 30 * DAY],
  older: ['Older', (a: Artifact, now: number) => a.mtime < now - 30 * DAY],
} as const
export type Age = keyof typeof AGES

/** The files in the chosen order. A tie keeps the newest first. */
export function sortArtifacts(items: Artifact[], sort: Sort = 'new'): Artifact[] {
  const by = SORTS[sort][1]
  return [...items].sort((a, b) => by(a, b) || b.mtime - a.mtime)
}

/** Files by group, in the chosen order inside each group. The groups follow their first file,
 *  so newest first puts the group with the newest file on top. */
export function groupArtifacts(items: Artifact[], sort: Sort = 'new'): Group[] {
  const cmp = SORTS[sort][1]
  const by = new Map<string, Artifact[]>()
  for (const a of items) {
    const id = groupOf(a.path)
    const list = by.get(id)
    if (list) list.push(a)
    else by.set(id, [a])
  }
  return [...by]
    .map(([id, list]) => {
      list.sort((a, b) => cmp(a, b) || b.mtime - a.mtime)
      return { id, items: list, mtime: Math.max(...list.map((a) => a.mtime)) }
    })
    .sort((a, b) => cmp(a.items[0], b.items[0]) || b.mtime - a.mtime)
}

/** One row of the grouped list: a group's heading, or a file under an open group. */
export type Row = { group: Group } | { item: Artifact }

/** The groups as the rows the list draws, closed groups as their heading alone. */
export function rowsOf(groups: Group[], closed: Set<string>): Row[] {
  const rows: Row[] = []
  for (const group of groups) {
    rows.push({ group })
    if (!closed.has(group.id)) for (const item of group.items) rows.push({ item })
  }
  return rows
}

/** True when a fresh walk found the same files, unchanged: nothing to redraw. */
export function sameArtifacts(a: Artifact[], b: Artifact[]): boolean {
  return a.length === b.length && a.every((x, i) => x.path === b[i].path && x.mtime === b[i].mtime && x.size === b[i].size)
}
