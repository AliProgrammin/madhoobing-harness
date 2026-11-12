import { describe, expect, it } from 'vitest'
import { diffLines, kindOf, lines, mapToOld, revertIn } from '../src/renderer/src/editor/diff'

const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('the editor line diff', () => {
  it('finds a pure add, a pure delete and a change', () => {
    const a = ['a', 'b', 'c', 'd']
    expect(diffLines(a, ['a', 'x', 'b', 'c', 'd'])).toEqual([{ a0: 1, a1: 1, b0: 1, b1: 2 }])
    expect(diffLines(a, ['a', 'c', 'd'])).toEqual([{ a0: 1, a1: 2, b0: 1, b1: 1 }])
    const h = diffLines(a, ['a', 'B', 'c', 'D'])
    expect(h).toEqual([{ a0: 1, a1: 2, b0: 1, b1: 2 }, { a0: 3, a1: 4, b0: 3, b1: 4 }])
    expect(h.map(kindOf)).toEqual(['mod', 'mod'])
    expect(diffLines(a, a)).toEqual([])
    // git counts: a new one-line file is +1, a deleted one -1, a lost final break is a change.
    expect(diffLines(lines(null), lines('x\n'))).toEqual([{ a0: 0, a1: 0, b0: 0, b1: 1 }])
    expect(diffLines(lines('x\n'), lines(null))).toEqual([{ a0: 0, a1: 1, b0: 0, b1: 0 }])
    expect(diffLines(lines('a\nb\n'), lines('a\nb'))).toEqual([{ a0: 1, a1: 2, b0: 1, b1: 2 }])
    expect(lines('')).toEqual([])
  })

  it('reverting every hunk gives back the old text, and one hunk leaves the others', () => {
    const r = rand(42)
    for (let t = 0; t < 200; t++) {
      const a = Array.from({ length: 40 }, () => String(Math.floor(r() * 8)))
      const b = a.filter(() => r() > 0.15).map((x) => (r() < 0.1 ? x + '!' : x))
      if (r() < 0.5) b.splice(Math.floor(r() * b.length), 0, 'new', 'lines')
      const hs = diffLines(a, b)
      expect(revertIn(a, b, hs)).toEqual(a)
      // every unchanged line maps to an equal line
      for (let i = 0; i < b.length; i++) {
        const o = mapToOld(hs, i)
        if (o >= 0) expect(a[o]).toBe(b[i])
      }
      if (hs.length > 1) {
        const once = revertIn(a, b, [hs[0]])
        expect(diffLines(a, once).length).toBe(hs.length - 1)
      }
    }
  })

  it('stays minimal on a long file with a few edits', () => {
    const a = Array.from({ length: 20000 }, (_, i) => `line ${i}`)
    const b = [...a]
    b[100] = 'changed'
    b.splice(5000, 3)
    b.splice(15000, 0, 'added')
    expect(diffLines(a, b).length).toBe(3)
  })
})
