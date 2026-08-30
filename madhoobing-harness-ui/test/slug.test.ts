// "Igrafx-trial" greyed the Create button out with no reason a person could act on, so it
// read as a broken app. The name is fixed as it is typed instead of being refused.
import { describe, expect, it } from 'vitest'
import { toSlug } from '../src/shared/slug'

describe('toSlug', () => {
  it('lowercases what a person naturally types', () => {
    expect(toSlug('Igrafx-trial')).toBe('igrafx-trial')
  })

  it('turns spaces and underscores into dashes', () => {
    expect(toSlug('Q3 Launch')).toBe('q3-launch')
    expect(toSlug('my_new_thing')).toBe('my-new-thing')
  })

  it('drops what a folder name cannot carry', () => {
    expect(toSlug('café/build!')).toBe('cafbuild')
    expect(toSlug('a  --  b')).toBe('a-b')
  })

  it('never starts with a dash', () => {
    expect(toSlug('-lead')).toBe('lead')
    expect(toSlug('   spaced')).toBe('spaced')
  })

  it('leaves a name that was already right alone', () => {
    expect(toSlug('q3-launch')).toBe('q3-launch')
  })

  it('gives back nothing only when there was nothing usable', () => {
    expect(toSlug('!!!')).toBe('')
    expect(toSlug('')).toBe('')
  })
})
