// The rows of a colored diff, as in the Diff panel of the mock: each change with one line
// around it, the removed lines red with their old line number, the added lines green with
// their new line number. The chat shows the diff of one edit with it, and the Diff panel the
// diff of one file against HEAD. One line diff (editor/diff.ts) feeds both, and the editor.
import { diffLines, lines } from '../editor/diff'
import { shown } from '@shared/lines'

export interface DiffRow {
  /** `gap`: lines with no change are left out here. */
  type: 'add' | 'del' | 'ctx' | 'gap'
  /** The line number: old for a removed line, new for the others. Null for a gap. */
  n: number | null
  text: string
}

/** Past this many rows a diff stops, with a row that says how many it left out. */
export const MAX_ROWS = 4000

/** A diff with the counts of the whole change. `plus` and `minus` count every changed line,
 *  also the lines that the row limit cuts. `cut` says that rows are left out. */
export interface DiffResult {
  rows: DiffRow[]
  plus: number
  minus: number
  cut: boolean
}

/** The rows of the change from `before` to `after`. `start` is the number of the first line
 *  of the part in its file (1 for a whole file). `context` lines with no change show around
 *  each change. Null `before` is a new file. */
export function diffResult(before: string | null, after: string | null, start = 1, context = 1): DiffResult {
  const a = lines(before)
  const b = lines(after)
  const hunks = diffLines(a, b)
  const plus = hunks.reduce((n, h) => n + h.b1 - h.b0, 0)
  const minus = hunks.reduce((n, h) => n + h.a1 - h.a0, 0)
  const rows: DiffRow[] = []
  let last = -1
  for (const h of hunks) {
    const from = Math.max(0, h.b0 - context)
    if (last >= 0 && from > last) rows.push({ type: 'gap', n: null, text: '' })
    for (let i = Math.max(from, last); i < h.b0; i++) rows.push({ type: 'ctx', n: i + start, text: shown(b[i]) })
    // A removed line has its number in the old text. A part of a file has the same first
    // line on both sides.
    for (let i = h.a0; i < h.a1; i++) rows.push({ type: 'del', n: i + start, text: shown(a[i]) })
    for (let i = h.b0; i < h.b1; i++) rows.push({ type: 'add', n: i + start, text: shown(b[i]) })
    const to = Math.min(b.length, h.b1 + context)
    for (let i = h.b1; i < to; i++) rows.push({ type: 'ctx', n: i + start, text: shown(b[i]) })
    last = to
    if (rows.length > MAX_ROWS) break
  }
  if (rows.length <= MAX_ROWS) return { rows, plus, minus, cut: false }
  const kept = rows.slice(0, MAX_ROWS)
  const k = counts(kept)
  const left = plus + minus - k.plus - k.minus
  return { rows: [...kept, { type: 'gap', n: null, text: `The change is cut here. ${left} more changed lines are not shown.` }], plus, minus, cut: true }
}

/** The rows of the change from `before` to `after` (see `diffResult`). */
export const diffRows = (before: string | null, after: string | null, start = 1, context = 1): DiffRow[] => diffResult(before, after, start, context).rows

/** How many lines a diff adds and removes. */
export function counts(rows: DiffRow[]): { plus: number; minus: number } {
  return { plus: rows.filter((r) => r.type === 'add').length, minus: rows.filter((r) => r.type === 'del').length }
}
