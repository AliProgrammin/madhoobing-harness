// The right-click menu is decided here, without Electron: which items appear, which are
// enabled, and what a click does.
import { describe, expect, it } from 'vitest'
import { contextMenu, type MenuParams } from '../src/core/menu'

const params = (over: Partial<MenuParams> = {}): MenuParams => ({
  isEditable: false,
  selectionText: '',
  linkURL: '',
  editFlags: { canCut: false, canCopy: false, canPaste: false, canSelectAll: true },
  ...over,
})

const labels = (items: ReturnType<typeof contextMenu>) => items.map((i) => ('label' in i ? i.label : '-'))
const item = (items: ReturnType<typeof contextMenu>, label: string) =>
  items.find((i) => 'label' in i && i.label === label) as Extract<ReturnType<typeof contextMenu>[number], { label: string }>

describe('the right-click menu', () => {
  it('keeps one shape: Paste and Cut are listed and disabled outside a field, Copy disabled with nothing selected', () => {
    const items = contextMenu(params())
    expect(labels(items)).toEqual(['Copy', 'Paste', 'Cut', 'Select All'])
    expect(item(items, 'Copy').enabled).toBe(false)
    expect(item(items, 'Paste').enabled).toBe(false)
    expect(item(items, 'Cut').enabled).toBe(false)
    expect(item(items, 'Select All').enabled).toBe(true)
    const withText = contextMenu(params({ selectionText: 'hello', editFlags: { canCut: false, canCopy: true, canPaste: false, canSelectAll: true } }))
    expect(item(withText, 'Copy').enabled).toBe(true)
  })

  it('enables Paste and Cut inside a field when the host allows them', () => {
    const items = contextMenu(params({ isEditable: true, editFlags: { canCut: false, canCopy: false, canPaste: true, canSelectAll: true } }))
    expect(labels(items)).toEqual(['Copy', 'Paste', 'Cut', 'Select All'])
    expect(item(items, 'Paste').enabled).toBe(true)
    expect(item(items, 'Cut').enabled).toBe(false)
  })

  it('in the browser tab leads with Back, Forward and Reload, and greys out a history that is not there', () => {
    const items = contextMenu(params(), { canGoBack: false, canGoForward: true, onBack() {}, onForward() {}, onReload() {} })
    expect(labels(items)).toEqual(['Back', 'Forward', 'Reload', '-', 'Copy', 'Paste', 'Cut', 'Select All'])
    expect(item(items, 'Back').enabled).toBe(false)
    expect(item(items, 'Forward').enabled).toBe(true)
  })

  it('on a link offers Copy Link and Open Link in Browser Tab, and clicks carry the url', () => {
    const seen: string[] = []
    const items = contextMenu(params({ linkURL: 'https://example.test/a' }), {
      onReload() {},
      onCopyLink: (u) => seen.push('copy ' + u),
      onOpenLink: (u) => seen.push('open ' + u),
    })
    expect(labels(items).slice(-2)).toEqual(['Copy Link', 'Open Link in Browser Tab'])
    const copy = item(items, 'Copy Link')
    const open = item(items, 'Open Link in Browser Tab')
    if ('click' in copy) copy.click()
    if ('click' in open) open.click()
    expect(seen).toEqual(['copy https://example.test/a', 'open https://example.test/a'])
    expect(labels(contextMenu(params({ linkURL: 'https://example.test/a' })))).toEqual(['Copy', 'Paste', 'Cut', 'Select All'])
  })
})
