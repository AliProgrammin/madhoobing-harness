import { describe, expect, it } from 'vitest'
import { wheelReport, wheelReports } from '../src/shared/terminal-wheel'

const swipe = (deltas: number[], cellPx = 17): number => {
  let pending = 0
  let sent = 0
  for (const d of deltas) {
    const r = wheelReports(pending, d, 0, cellPx, 40)
    pending = r.pending
    sent += r.reports
  }
  return sent
}

describe('wheelReports', () => {
  it('moves a mouse notch its full distance, not one report', () => {
    // 100 px at 17 px a line is 5.9 lines. One report goes now, and the rest carries to the next notch.
    expect(wheelReports(0, -100, 0, 17, 40).reports).toBe(-1)
    expect(swipe([-100, -100, -100, -100])).toBe(-7) // 23.5 lines, 7 reports = 21 lines
  })

  it('moves a trackpad swipe one line per line-height of pixels', () => {
    expect(swipe(Array(40).fill(6))).toBe(4) // 240 px = 14 lines = 4 reports of 3
    expect(swipe(Array(90).fill(6))).toBe(10) // 540 px = 31.8 lines
  })

  it('drops the owed part when the direction changes', () => {
    const r = wheelReports(0.9, -10, 0, 17, 40)
    expect(r.reports).toBe(0)
    expect(r.pending).toBeLessThan(0)
  })

  it('reads line and page delta modes', () => {
    expect(wheelReports(0, 3, 1, 17, 40).reports).toBe(1)
    expect(wheelReports(0, 1, 2, 17, 30).reports).toBe(10)
  })
})

describe('wheelReport', () => {
  it('writes SGR and X10 wheel reports', () => {
    expect(wheelReport(true, 5, 7, true)).toBe('\x1b[<64;5;7M')
    expect(wheelReport(false, 5, 7, true)).toBe('\x1b[<65;5;7M')
    expect(wheelReport(true, 1, 1, false)).toBe('\x1b[M`!!')
  })
})
