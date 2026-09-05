import { describe, expect, it } from 'vitest'
import { groupArtifacts, groupOf } from '../src/renderer/src/artifacts'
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
