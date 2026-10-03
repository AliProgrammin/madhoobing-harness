// The Browser tab's page has its own zoom, in Chrome's steps, and the native view that shows
// it sits on a rect the renderer measures in CSS pixels while the window counts its own.
import { describe, expect, it } from 'vitest'
import { ZOOM_STEPS, stepZoom, toWindowRect, wheelStep, zoomKey } from '../src/shared/zoom'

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
