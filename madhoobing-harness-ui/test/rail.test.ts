// The list of projects and chats: folds, news, the five last chats, the order, and the keys that the
// page of the chat passes on.
import { describe, expect, it } from 'vitest'
import { appKey, chatsShown, foldRail, mostUrgent, moveId, newsAfter, railFrom, type PassedKey } from '../src/shared/rail'

const none = railFrom(null)
const chat = (id: string, dot: string) => ({ id, dot })

describe('the list of projects', () => {
  it('keeps a saved list, and takes the default for what is not valid', () => {
    expect(railFrom({ folded: ['a', 3], width: 9000, news: 'x' })).toEqual({ folded: ['a'], width: 480, working: [], news: [] })
    expect(none).toEqual({ folded: [], width: null, working: [], news: [] })
  })

  it('folds one project, and all of them', () => {
    const one = foldRail(none, ['a'], true)
    expect(foldRail(one, ['a', 'b'], true).folded).toEqual(['a', 'b'])
    expect(foldRail(one, ['a', 'b'], false).folded).toEqual([])
  })

  it('gives news to a chat that ended while it was not on the screen, until it opens or works again', () => {
    let rail = newsAfter(none, [chat('a', 'working'), chat('b', 'working'), chat('old', 'ready')], 'b')
    expect(rail.news).toEqual([])
    rail = newsAfter(rail, [chat('a', 'ready'), chat('b', 'ready'), chat('old', 'ready')], 'b')
    expect(rail.news).toEqual(['a'])
    // Nothing changed: the same object, so nothing is saved or drawn again.
    expect(newsAfter(rail, [chat('a', 'ready'), chat('b', 'ready'), chat('old', 'ready')], 'b')).toBe(rail)
    expect(newsAfter(rail, [chat('a', 'ready')], 'a').news).toEqual([])
    expect(newsAfter(rail, [chat('a', 'working')], null)).toMatchObject({ news: [], working: ['a'] })
    // The app closed while the chat worked, and the answer is there at the next start.
    expect(newsAfter(railFrom({ working: ['z'] }), [chat('z', 'ready')], null).news).toEqual(['z'])
  })

  it('shows on a folded project what needs the user the most', () => {
    expect(mostUrgent(['ready', 'new', 'working', 'waiting'])).toBe('waiting')
    expect(mostUrgent(['ready', 'new'])).toBe('new')
    expect(mostUrgent(['ready'])).toBeNull()
  })

  it('shows the five last chats and each one that needs a look, in the same order', () => {
    const chats = ['9', '1', '8', '2', '7', '6', '5'].map((n) => ({ id: n, updatedAt: `2026-12-0${n}` }))
    expect(chatsShown(chats, () => false).map((c) => c.id)).toEqual(['9', '8', '7', '6', '5'])
    expect(chatsShown(chats, (c) => c.id === '1').map((c) => c.id)).toEqual(['9', '1', '8', '7', '6', '5'])
  })

  it('moves a project before or after another one', () => {
    expect(moveId(['a', 'b', 'c'], 'c', 'a', 'before')).toEqual(['c', 'a', 'b'])
    expect(moveId(['a', 'b', 'c'], 'a', 'b', 'after')).toEqual(['b', 'a', 'c'])
    expect(moveId(['a', 'b'], 'x', 'a', 'after')).toEqual(['a', 'b'])
  })

  it('takes only the keys of the app from the chat, and leaves the keys of a text box', () => {
    const key = (key: string, code: string, mods: Partial<PassedKey> = {}): PassedKey => ({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods })
    const cmd = { metaKey: true }
    for (const k of [key('2', 'Digit2', cmd), key('k', 'KeyK', cmd), key('.', 'Period', cmd), key('Tab', 'Tab', { ctrlKey: true }), key('Tab', 'Tab', { ctrlKey: true, shiftKey: true }), key('`', 'Backquote', { ctrlKey: true })])
      expect(appKey(k, true), k.key).toBe(true)
    for (const k of [key('2', 'Digit2'), key('a', 'KeyA', cmd), key('c', 'KeyC', cmd), key('v', 'KeyV', cmd), key('z', 'KeyZ', { ...cmd, shiftKey: true }), key('k', 'KeyK', { ctrlKey: true }), key('Tab', 'Tab')])
      expect(appKey(k, true), k.key).toBe(false)
    expect(appKey(key('2', 'Digit2', { ctrlKey: true }), false)).toBe(true)
  })
})
