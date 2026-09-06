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
  /** The newest file in the group: what orders the groups. */
  mtime: number
}

/** Files by group, newest file first in each group and newest group first. */
export function groupArtifacts(items: Artifact[]): Group[] {
  const by = new Map<string, Artifact[]>()
  for (const a of items) {
    const id = groupOf(a.path)
    const list = by.get(id)
    if (list) list.push(a)
    else by.set(id, [a])
  }
  return [...by]
    .map(([id, list]) => {
      list.sort((a, b) => b.mtime - a.mtime)
      return { id, items: list, mtime: list[0].mtime }
    })
    .sort((a, b) => b.mtime - a.mtime)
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
