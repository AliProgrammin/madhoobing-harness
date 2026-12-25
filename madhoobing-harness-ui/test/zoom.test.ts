// The Browser tab's page has its own zoom, in Chrome's steps, and the native view that shows
// it sits on a rect the renderer measures in CSS pixels while the window counts its own.
import { describe, expect, it } from 'vitest'
import { FRAME_ZOOM_SCRIPT, ZOOM_STEPS, anchorScroll, spotShift, stepZoom, toWindowRect, wheelStep, withFrameZoom, zoomKey } from '../src/shared/zoom'

describe('stepZoom', () => {
  it('walks Chrome steps up and down from 100%', () => {
    expect(stepZoom(1, 'in')).toBe(1.1)
    expect(stepZoom(1.1, 'in')).toBe(1.25)
    expect(stepZoom(1, 'out')).toBe(0.9)
    expect(stepZoom(0.9, 'out')).toBe(0.8)
  })

  it('resets to 100%', () => {
    expect(stepZoom(2.5, 'reset')).toBe(1)
  })

  it('stops at both ends', () => {
    expect(stepZoom(ZOOM_STEPS[ZOOM_STEPS.length - 1], 'in')).toBe(5)
    expect(stepZoom(ZOOM_STEPS[0], 'out')).toBe(0.25)
  })

  it('goes to the next step from a factor between steps', () => {
    expect(stepZoom(1.05, 'in')).toBe(1.1)
    expect(stepZoom(1.05, 'out')).toBe(1)
  })
})

describe('zoomKey', () => {
  it('reads the zoom keys with or without shift', () => {
    expect(zoomKey('=')).toBe('in')
    expect(zoomKey('+')).toBe('in')
    expect(zoomKey('-')).toBe('out')
    expect(zoomKey('_')).toBe('out')
    expect(zoomKey('0')).toBe('reset')
  })

  it('ignores every other key', () => {
    expect(zoomKey('a')).toBeNull()
    expect(zoomKey('1')).toBeNull()
  })
})

describe('wheelStep', () => {
  it('takes one step for one mouse notch, in the wheel direction', () => {
    expect(wheelStep(0, -100)).toEqual({ pending: 0, step: 'in' })
    expect(wheelStep(0, 100)).toEqual({ pending: 0, step: 'out' })
  })

  it('never takes more than one step for one event', () => {
    expect(wheelStep(0, -1000).step).toBe('in')
  })

  it('adds up a pinch until the fingers moved one step', () => {
    // Chromium hands a pinch to the page as wheel deltas where scale = exp(-deltaY / 100).
    let pending = 0
    const steps: string[] = []
    for (const scale of [1.02, 1.02, 1.02, 1.02, 1.02, 1.02]) {
      const r = wheelStep(pending, -100 * Math.log(scale))
      pending = r.pending
      if (r.step) steps.push(r.step)
    }
    // 1.02^6 is about 1.126: past one 10% step, short of two.
    expect(steps).toEqual(['in'])
  })

  it('lets a pinch back cancel a pinch out', () => {
    const half = wheelStep(0, 5)
    expect(half.step).toBeNull()
    expect(wheelStep(half.pending, -5)).toEqual({ pending: 0, step: null })
  })
})

describe('toWindowRect', () => {
  const rect = { x: 240.5, y: 101, width: 900.25, height: 600 }

  it('keeps CSS pixels at 100%', () => {
    expect(toWindowRect(rect, 1)).toEqual({ x: 241, y: 101, width: 900, height: 600 })
  })

  for (const zoom of [0.8, 1.1, 1.25]) {
    it(`covers the same edges at ${Math.round(zoom * 100)}%`, () => {
      const r = toWindowRect(rect, zoom)
      expect(Math.abs(r.x - rect.x * zoom)).toBeLessThanOrEqual(0.5)
      expect(Math.abs(r.y - rect.y * zoom)).toBeLessThanOrEqual(0.5)
      expect(Math.abs(r.x + r.width - (rect.x + rect.width) * zoom)).toBeLessThanOrEqual(0.5)
      expect(Math.abs(r.y + r.height - (rect.y + rect.height) * zoom)).toBeLessThanOrEqual(0.5)
    })
  }
})

describe('anchorScroll', () => {
  it('keeps the point under the pointer still as the content scales', () => {
    // The point is 100px into the box at scroll 50: 150px into the content. At twice the
    // size it is 300px in, so the scroll is 200 to keep it 100px into the box.
    expect(anchorScroll(50, 100, 1, 2)).toBe(200)
    expect(anchorScroll(200, 100, 2, 1)).toBe(50)
  })

  it('never scrolls before the start', () => {
    expect(anchorScroll(0, 100, 2, 1)).toBe(0)
  })
})

describe('spotShift', () => {
  it('scrolls the same spot of an element back under the pointer', () => {
    // The pointer was a quarter across and half down an element. After the zoom the element
    // is at 100,300 and 400 by 80: that spot is at 200,340, so scroll 100 right and 40 down.
    expect(spotShift({ x: 100, y: 300, width: 400, height: 80 }, 0.25, 0.5, { x: 100, y: 300 })).toEqual({ x: 100, y: 40 })
  })

  it('does not scroll when the spot is still under the pointer', () => {
    expect(spotShift({ x: 0, y: 0, width: 200, height: 100 }, 0.5, 0.5, { x: 100, y: 50 })).toEqual({ x: 0, y: 0 })
  })
})

describe('withFrameZoom', () => {
  it('puts the script first in the head', () => {
    const html = '<!doctype html><html lang="en"><head><title>A</title></head><body>B</body></html>'
    expect(withFrameZoom(html)).toBe(`<!doctype html><html lang="en"><head>${FRAME_ZOOM_SCRIPT}<title>A</title></head><body>B</body></html>`)
  })

  it('does not take a header for the head', () => {
    const out = withFrameZoom('<html><body><header>A</header></body></html>')
    expect(out.startsWith(`<html>${FRAME_ZOOM_SCRIPT}`)).toBe(true)
  })

  it('keeps the doctype first in a page with no head or html tag', () => {
    expect(withFrameZoom('<!DOCTYPE html><h1>A</h1>')).toBe(`<!DOCTYPE html>${FRAME_ZOOM_SCRIPT}<h1>A</h1>`)
    expect(withFrameZoom('<h1>A</h1>')).toBe(`${FRAME_ZOOM_SCRIPT}<h1>A</h1>`)
  })
})
