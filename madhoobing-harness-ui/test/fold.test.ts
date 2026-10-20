import { describe, expect, it, vi } from 'vitest'
import { storedFold, storeFold } from '../src/renderer/src/fold'

describe('fold', () => {
  it('remembers the folded side per project and forgets it on unfold', () => {
    const saved = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => saved.set(k, v),
      removeItem: (k: string) => saved.delete(k),
    })
    expect(storedFold('one')).toBeNull()
    storeFold('one', 'board')
    storeFold('two', 'dock')
    expect(storedFold('one')).toBe('board')
    expect(storedFold('two')).toBe('dock')
    storeFold('one', null)
    expect(storedFold('one')).toBeNull()
    expect(saved.has('fold:one')).toBe(false)
    saved.set('fold:two', 'sideways')
    expect(storedFold('two')).toBeNull()
    vi.unstubAllGlobals()
  })
})
