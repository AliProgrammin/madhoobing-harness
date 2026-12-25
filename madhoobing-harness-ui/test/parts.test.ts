// The projects, the chat and the stage: fold, move, and the saved choice.
import { describe, expect, it } from 'vitest'
import { defaultParts, foldPart, isFolded, movePart, partsFrom, stepPart } from '../src/shared/parts'

describe('the parts of the workspace', () => {
  it('folds each part, and opens the other one when the chat and the stage would both fold', () => {
    let p = foldPart(foldPart(defaultParts(), 'rail', true), 'chat', true)
    expect(p.folded).toEqual(['rail', 'chat'])
    p = foldPart(p, 'stage', true)
    expect(isFolded(p, 'chat')).toBe(false)
    expect(p.folded).toEqual(['rail', 'stage'])
    expect(foldPart(p, 'stage', false).folded).toEqual(['rail'])
  })

  it('moves a part before or after another one, and one place with the arrow keys', () => {
    const p = defaultParts()
    expect(movePart(p, 'stage', 'rail', 'before').order).toEqual(['stage', 'rail', 'chat'])
    expect(movePart(p, 'rail', 'stage', 'after').order).toEqual(['chat', 'stage', 'rail'])
    expect(movePart(p, 'rail', 'chat', 'after').order).toEqual(['chat', 'rail', 'stage'])
    expect(movePart(p, 'chat', 'chat', 'after')).toBe(p)
    expect(stepPart(p, 'chat', 1).order).toEqual(['rail', 'stage', 'chat'])
    expect(stepPart(p, 'rail', -1)).toBe(p)
  })

  it('keeps a saved choice, and takes the default for what is not valid', () => {
    const p = { order: ['stage', 'chat', 'rail'], folded: ['rail'], chatTab: 'terminal' }
    expect(partsFrom(JSON.parse(JSON.stringify(p)))).toEqual(p)
    expect(partsFrom(null)).toEqual(defaultParts())
    expect(partsFrom({ order: ['chat', 'chat', 'rail'], folded: 'x', chatTab: 'y' })).toEqual(defaultParts())
    expect(partsFrom({ folded: ['chat', 'stage'] }).folded).toEqual(['stage'])
  })
})
