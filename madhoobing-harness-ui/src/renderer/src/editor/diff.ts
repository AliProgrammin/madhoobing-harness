// A line diff for the Files editor: which lines of `a` (HEAD) became which lines of `b` (the
// file now). Myers' algorithm on line ids, after the common head and tail are cut off. One
// algorithm feeds the gutter marks, the diff tab and a revert, so they always agree.

/** Lines [a0,a1) of `a` became lines [b0,b1) of `b`. An empty side is a pure add or delete. */
export interface Range { a0: number; a1: number; b0: number; b1: number }
export type Kind = 'add' | 'del' | 'mod'

/** A missing file has no lines; an empty file has one empty line, as git counts it. */
export const lines = (text: string | null): string[] => (text === null ? [] : text.split('\n'))
export const kindOf = (h: Range): Kind => (h.a0 === h.a1 ? 'add' : h.b0 === h.b1 ? 'del' : 'mod')

/** Past this many edits the diff stops looking for the shortest script and shows the rest as
 *  one change: a whole-file rewrite reads better that way, and it bounds the work. */
const MAX_EDITS = 1500

export function diffLines(a: string[], b: string[]): Range[] {
  let s = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  let ea = a.length
  let eb = b.length
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
    ea--
    eb--
  }
  const n = ea - s
  const m = eb - s
  if (!n && !m) return []
  if (!n || !m) return [{ a0: s, a1: ea, b0: s, b1: eb }]

  const ids = new Map<string, number>()
  const id = (x: string): number => {
    let v = ids.get(x)
    if (v === undefined) ids.set(x, (v = ids.size))
    return v
  }
  const A = Int32Array.from({ length: n }, (_, i) => id(a[s + i]))
  const B = Int32Array.from({ length: m }, (_, i) => id(b[s + i]))

  const off = n + m + 1
  const v = new Int32Array(2 * off + 2)
  const trace: Int32Array[] = []
  let found = -1
  for (let d = 0; d <= Math.min(n + m, MAX_EDITS) && found < 0; d++) {
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1
      let y = x - k
      while (x < n && y < m && A[x] === B[y]) {
        x++
        y++
      }
      v[off + k] = x
      if (x >= n && y >= m) {
        found = d
        break
      }
    }
    trace.push(v.slice(off - d - 1, off + d + 2))
  }
  if (found < 0) return [{ a0: s, a1: ea, b0: s, b1: eb }]

  // Walk back from the end: each step is one deleted line of A or one inserted line of B.
  const delA = new Uint8Array(n)
  const insB = new Uint8Array(m)
  let x = n
  let y = m
  for (let d = found; d > 0; d--) {
    const prev = trace[d - 1]
    const at = (k: number): number => prev[k + d]
    const k = x - y
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1))
    const pk = down ? k + 1 : k - 1
    const px = at(pk)
    const py = px - pk
    if (down) insB[py] = 1
    else delA[px] = 1
    x = px
    y = py
  }

  const out: Range[] = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && !delA[i] && !insB[j]) {
      i++
      j++
      continue
    }
    const a0 = i
    const b0 = j
    while ((i < n && delA[i]) || (j < m && insB[j])) {
      while (i < n && delA[i]) i++
      while (j < m && insB[j]) j++
    }
    out.push({ a0: s + a0, a1: s + i, b0: s + b0, b1: s + j })
  }
  return out
}

/** Apply `hunks` of a diff from `a` to `b` in reverse: the text of `b` with each named hunk
 *  put back to its lines in `a`. */
export function revertIn(a: string[], b: string[], hunks: Range[]): string[] {
  const out = [...b]
  for (const h of [...hunks].sort((x, y) => y.b0 - x.b0)) out.splice(h.b0, h.b1 - h.b0, ...a.slice(h.a0, h.a1))
  return out
}

/** The line of `b` (0-based) that holds line `line` of `a`, or -1 when that line changed. */
export function mapToNew(hunks: Range[], line: number): number {
  let shift = 0
  for (const h of hunks) {
    if (line < h.a0) break
    if (line < h.a1) return -1
    shift += h.b1 - h.b0 - (h.a1 - h.a0)
  }
  return line + shift
}

/** The line of `a` that line `line` of `b` was, or -1 for a changed or added line. */
export function mapToOld(hunks: Range[], line: number): number {
  let shift = 0
  for (const h of hunks) {
    if (line < h.b0) break
    if (line < h.b1) return -1
    shift += h.a1 - h.a0 - (h.b1 - h.b0)
  }
  return line + shift
}
