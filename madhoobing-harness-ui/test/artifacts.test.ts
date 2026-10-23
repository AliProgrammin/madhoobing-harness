import { describe, expect, it } from 'vitest'
import { AGES, groupArtifacts, groupOf, rowsOf, sameArtifacts, sortArtifacts } from '../src/renderer/src/artifacts'
import type { Artifact } from '../src/shared/types'

const art = (path: string, mtime: number): Artifact => ({
  name: path.split('/').pop()!, path, ext: '.png', size: 1, mtime, kind: 'image',
})

describe('groupOf', () => {
  it('reads a ticket or milestone id out of the name', () => {
    expect(groupOf('.factory/artifacts/verify-F061.md')).toBe('F061')
    expect(groupOf('.factory/artifacts/F004-opencode-live.txt')).toBe('F004')
    expect(groupOf('.factory/artifacts/B012-board.png')).toBe('B012')
    expect(groupOf('.factory/artifacts/C004-browser-logs/console.txt')).toBe('C004')
    expect(groupOf('.factory/artifacts/M7-proof-1.png')).toBe('M7')
    expect(groupOf('.factory/artifacts/m3-proof.png')).toBe('Other')
    expect(groupOf('.factory/artifacts/shot-2026-09-02.png')).toBe('Other')
    expect(groupOf('.factory/artifacts/1F004.png')).toBe('Other')
  })
})

describe('groupArtifacts', () => {
  it('puts the newest group first and the newest file first inside it', () => {
    const groups = groupArtifacts([
      art('a/F001-old.png', 10),
      art('a/plain.png', 50),
      art('a/F002-new.png', 40),
      art('a/F001-newer.png', 30),
    ])
    expect(groups.map((g) => g.id)).toEqual(['Other', 'F002', 'F001'])
    expect(groups[2].items.map((a) => a.name)).toEqual(['F001-newer.png', 'F001-old.png'])
    expect(groups[2].mtime).toBe(30)
  })
})

describe('rowsOf', () => {
  it('draws a heading per group and the files of the open ones', () => {
    const groups = groupArtifacts([art('a/F001-a.png', 1), art('a/F001-b.png', 2), art('a/F002-c.png', 3)])
    const rows = rowsOf(groups, new Set(['F001']))
    expect(rows.map((r) => ('group' in r ? r.group.id : r.item.name))).toEqual(['F002', 'F002-c.png', 'F001'])
  })
})

describe('sameArtifacts', () => {
  it('is true for the same files with the same mtimes and sizes, and false otherwise', () => {
    const a = [art('a/x.png', 1), art('a/y.png', 2)]
    expect(sameArtifacts(a, [art('a/x.png', 1), art('a/y.png', 2)])).toBe(true)
    expect(sameArtifacts(a, [art('a/x.png', 1), art('a/y.png', 3)])).toBe(false)
    expect(sameArtifacts(a, [art('a/x.png', 1)])).toBe(false)
    expect(sameArtifacts(a, [art('a/x.png', 1), { ...art('a/y.png', 2), size: 9 }])).toBe(false)
  })
})

describe('F056 sort and age', () => {
  const sized = (path: string, mtime: number, size: number): Artifact => ({ ...art(path, mtime), size })
  const files = [sized('a/b-mid.png', 20, 5), sized('a/a-old.png', 10, 9), sized('a/c-new.png', 30, 1)]
  const names = (list: Artifact[]): string[] => list.map((a) => a.name)

  it('orders by date, name and size, each way', () => {
    expect(names(sortArtifacts(files, 'new'))).toEqual(['c-new.png', 'b-mid.png', 'a-old.png'])
    expect(names(sortArtifacts(files, 'old'))).toEqual(['a-old.png', 'b-mid.png', 'c-new.png'])
    expect(names(sortArtifacts(files, 'az'))).toEqual(['a-old.png', 'b-mid.png', 'c-new.png'])
    expect(names(sortArtifacts(files, 'za'))).toEqual(['c-new.png', 'b-mid.png', 'a-old.png'])
    expect(names(sortArtifacts(files, 'big'))).toEqual(['a-old.png', 'b-mid.png', 'c-new.png'])
    expect(names(sortArtifacts(files, 'small'))).toEqual(['c-new.png', 'b-mid.png', 'a-old.png'])
  })

  it('reads numbers in names as numbers', () => {
    expect(names(sortArtifacts([art('a/shot-10.png', 1), art('a/shot-9.png', 1)], 'az'))).toEqual(['shot-9.png', 'shot-10.png'])
  })

  it('puts the group with the oldest file first when sorted oldest first', () => {
    const groups = groupArtifacts([art('a/F001-x.png', 50), art('a/F001-y.png', 5), art('a/F002-z.png', 20)], 'old')
    expect(groups.map((g) => g.id)).toEqual(['F001', 'F002'])
    expect(names(groups[0].items)).toEqual(['F001-y.png', 'F001-x.png'])
    expect(groups[0].mtime).toBe(50)
  })

  it('keeps a file by its age against now', () => {
    const now = new Date(2026, 9, 23, 18, 0).getTime()
    const day = 86_400_000
    const at = (ms: number): Artifact => art('a/x.png', ms)
    const morning = new Date(2026, 9, 23, 1, 0).getTime()
    const lastNight = new Date(2026, 9, 22, 23, 0).getTime()
    expect(AGES.today[1](at(morning), now)).toBe(true)
    expect(AGES.today[1](at(lastNight), now)).toBe(false)
    expect(AGES.week[1](at(now - 6 * day), now)).toBe(true)
    expect(AGES.week[1](at(now - 8 * day), now)).toBe(false)
    expect(AGES.month[1](at(now - 29 * day), now)).toBe(true)
    expect(AGES.older[1](at(now - 29 * day), now)).toBe(false)
    expect(AGES.older[1](at(now - 31 * day), now)).toBe(true)
    expect(AGES.all[1]()).toBe(true)
  })
})
