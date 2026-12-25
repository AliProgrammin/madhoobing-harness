// The changed files as a tree of folders, for the Folder view of Changes. A folder that holds
// only one folder joins it in one row ("src/renderer/src"), as VS Code does.

/** A folder with more files than this starts closed, so one big folder does not hide the rest. */
export const BIG = 30

export type FolderRow<T> = { t: 'dir'; path: string; name: string; depth: number; n: number; open: boolean } | { t: 'file'; f: T; depth: number }

interface Dir<T> {
  path: string
  dirs: Map<string, Dir<T>>
  files: T[]
  n: number
}

/** The rows on screen, folders first. `turned` holds the folders that the user opened or closed.
 *  With `all`, each folder is open. */
export function folderRows<T extends { path: string }>(files: T[], turned: Set<string>, all = false): FolderRow<T>[] {
  const root: Dir<T> = { path: '', dirs: new Map(), files: [], n: 0 }
  for (const f of files) {
    let at = root
    for (const part of f.path.split('/').slice(0, -1)) {
      let next = at.dirs.get(part)
      if (!next) at.dirs.set(part, (next = { path: at.path ? `${at.path}/${part}` : part, dirs: new Map(), files: [], n: 0 }))
      next.n++
      at = next
    }
    at.files.push(f)
  }
  const out: FolderRow<T>[] = []
  const walk = (dir: Dir<T>, depth: number): void => {
    for (let d of [...dir.dirs.values()].sort((a, b) => a.path.localeCompare(b.path))) {
      const from = dir.path ? dir.path.length + 1 : 0
      while (d.dirs.size === 1 && !d.files.length) d = [...d.dirs.values()][0]
      const open = all || (turned.has(d.path) ? d.n > BIG : d.n <= BIG)
      out.push({ t: 'dir', path: d.path, name: d.path.slice(from), depth, n: d.n, open })
      if (open) walk(d, depth + 1)
    }
    for (const f of [...dir.files].sort((a, b) => a.path.localeCompare(b.path))) out.push({ t: 'file', f, depth })
  }
  walk(root, 0)
  return out
}
