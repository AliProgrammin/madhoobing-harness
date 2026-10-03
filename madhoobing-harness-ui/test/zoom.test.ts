// The Browser tab's page has its own zoom, in Chrome's steps, and the native view that shows
// it sits on a rect the renderer measures in CSS pixels while the window counts its own.
import { describe, expect, it } from 'vitest'
import { toWindowRect } from '../src/shared/zoom'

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
