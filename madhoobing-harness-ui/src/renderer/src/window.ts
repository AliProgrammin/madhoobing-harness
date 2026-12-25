// Windowing: only the rows in view are in the DOM. The rows keep their normal flow
// between two spacers, so a margin or a wrapped line lays out as it would in a plain
// list. Row heights come from the caller, so a list, a grid and a code view share this.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'

export interface Win {
  start: number
  end: number
  /** The spacers: what sits above the first row shown and below the last. */
  top: number
  bottom: number
  /** The container's content width, for a grid whose columns follow it. */
  width: number
}

/** First index whose value is above `x`. */
function above(t: Float64Array, x: number): number {
  let lo = 0
  let hi = t.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (t[mid] > x) hi = mid
    else lo = mid + 1
  }
  return lo
}

/** `count` and `heightOf` take the content width, and must be memoised by the caller. */
export function useWindow(
  count: (width: number) => number,
  heightOf: (i: number, width: number) => number,
  overscan = 8,
): { ref: RefObject<HTMLDivElement | null>; win: Win } {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [range, setRange] = useState({ start: 0, end: 0 })

  // Where each row starts, by prefix sum: a few thousand rows is a moment's work.
  const tops = useMemo(() => {
    const n = count(width)
    const t = new Float64Array(n + 1)
    for (let i = 0; i < n; i++) t[i + 1] = t[i] + heightOf(i, width)
    return t
  }, [count, heightOf, width])

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const n = tops.length - 1
    const start = Math.max(0, above(tops, el.scrollTop) - 1 - overscan)
    const end = Math.min(n, above(tops, el.scrollTop + el.clientHeight) + overscan)
    setRange((r) => (r.start === start && r.end === end ? r : { start, end }))
  }, [tops, overscan])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const cs = getComputedStyle(el)
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth - pad)
      measure()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure])

  useLayoutEffect(measure, [measure])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener('scroll', measure, { passive: true })
    return () => el.removeEventListener('scroll', measure)
  }, [measure])

  const n = tops.length - 1
  const end = Math.min(range.end, n)
  const start = Math.min(range.start, end)
  return { ref, win: { start, end, top: tops[start], bottom: tops[n] - tops[end], width } }
}
