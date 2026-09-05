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
