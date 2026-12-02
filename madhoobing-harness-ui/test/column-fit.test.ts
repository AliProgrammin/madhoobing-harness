// How the projects column, the board side and the terminal dock share the window, and the list
// "Decided without you": which decisions show, their order, and their words.
import { describe, expect, it } from 'vitest'
import {
  BOARD_MIN,
  DOCK,
  RAIL,
  decidedAge,
  decidedRows,
  dockForOpenColumn,
  fitLayout,
  reverseWords,
} from '../src/renderer/src/column'
import { decidedList } from '../src/core/factory'
import type { Decided, Project, ProjectState } from '../src/shared/types'

describe('the width of the window', () => {
  const fit = (windowWidth: number, over: Partial<Parameters<typeof fitLayout>[0]> = {}) =>
    fitLayout({ windowWidth, columnWidth: 240, columnFolded: false, dockWidth: 560, ...over })

  it('keeps each saved width while the window has the room', () => {
    const f = fit(1440)
    expect(f).toMatchObject({ phone: false, folded: false, squeezed: false, column: 240, dock: 560 })
    expect(1440 - f.column - f.dock).toBeGreaterThanOrEqual(BOARD_MIN)
  })

  it('folds the column to its rail first, and keeps the choice of the user', () => {
    // The owner's wide terminal at 1280: the open column does not fit.
    const f = fit(1280, { dockWidth: 1100 })
    expect(f.folded).toBe(true)
    expect(f.squeezed).toBe(true)
    expect(f.column).toBe(RAIL)
    // Then the dock gets narrower, so the board side keeps its minimum.
    expect(f.dock).toBe(1280 - RAIL - BOARD_MIN)
  })

  it('gives the board side its minimum at each desktop width, down to the narrowest dock', () => {
    for (const w of [1080, 1200, 1280, 1440, 1728, 2560]) {
      for (const dockWidth of [360, 560, 800, 1100]) {
        for (const columnWidth of [200, 240, 420]) {
          const f = fit(w, { dockWidth, columnWidth })
          expect(w - f.column - f.dock, `${w} ${dockWidth} ${columnWidth}`).toBeGreaterThanOrEqual(BOARD_MIN)
          expect(f.dock).toBeGreaterThanOrEqual(DOCK.min)
        }
      }
    }
  })

  it('opens a squeezed column again when the window gets wider', () => {
    expect(fit(1280, { dockWidth: 700 }).folded).toBe(true)
    expect(fit(1440, { dockWidth: 700 })).toMatchObject({ folded: false, column: 240, dock: 700 })
  })

  it('keeps a fold that the user chose, and the start fold under 1360 px', () => {
    expect(fit(1600, { columnFolded: true })).toMatchObject({ folded: true, squeezed: false, column: RAIL })
    expect(fit(1300, { columnFolded: null })).toMatchObject({ folded: true, squeezed: false })
  })

  it('stops a drag where the board side keeps its minimum', () => {
    const open = fit(1440, { dockWidth: 700 })
    expect(open.dockMax).toBe(1440 - 240 - BOARD_MIN)
    expect(open.columnMax).toBe(1440 - 700 - BOARD_MIN)
    // A drag to the maximum gives a layout that still fits with the column open.
    expect(fit(1440, { dockWidth: open.dockMax }).squeezed).toBe(false)
    expect(fit(1440, { dockWidth: 700, columnWidth: open.columnMax }).squeezed).toBe(false)
    // The limits of each part stay.
    expect(fit(3000).dockMax).toBe(DOCK.max)
    expect(fit(3000).columnMax).toBe(420)
  })

  it('counts a folded side as a thin rail', () => {
    // The dock folded: the column fits beside the board side.
    expect(fit(1280, { dockWidth: 1100, side: 'dock' }).squeezed).toBe(false)
    // The board side folded: the dock takes the rest.
    expect(fit(1080, { dockWidth: 1100, side: 'board' }).squeezed).toBe(false)
  })

  it('takes no width for the column on a phone', () => {
    expect(fit(390)).toMatchObject({ phone: true, folded: true, column: 0 })
    expect(fit(719).phone).toBe(true)
    expect(fit(720).phone).toBe(false)
    // With no project the column shows its empty state.
    expect(fit(390, { hasProjects: false })).toMatchObject({ phone: true, folded: false })
    expect(fit(1280, { hasProjects: false, columnFolded: null, dockWidth: 1100 })).toMatchObject({ folded: false, squeezed: false })
  })

  it('gives the open column the room from the dock, or says that no room exists', () => {
    expect(dockForOpenColumn(1280, 240, 1100)).toBe(1280 - 240 - BOARD_MIN)
    expect(dockForOpenColumn(1440, 240, 500)).toBe(500)
    expect(dockForOpenColumn(900, 240, 1100)).toBeNull()
  })
})

const NOW = Date.parse('2026-12-02T14:42:00.000Z')
const ago = (min: number): string => new Date(NOW - min * 60_000).toISOString()
const project = (name: string): Project => ({ id: name, name, path: `/p/${name}`, kind: 'develop', color: '#888', addedAt: 0 })
const decision = (n: number, minutesAgo: number, over: Partial<Decided> = {}): Decided => ({
  item: `Q${n}`,
  n,
  ticket: null,
  question: `Question ${n}?`,
  context: null,
  default: `default ${n}`,
  undo: `Undo ${n}.`,
  decidedAt: ago(minutesAgo),
  minutes: 30,
  seen: false,
  reversed: null,
  ...over,
})
const withDecided = (id: string, decided: Decided[]): ProjectState =>
  ({ id, board: { todo: 0, prog: 0, review: 0, done: 0 }, tickets: [], milestones: [], next: null, panes: [], agent: 'unknown', handy: { notes: [], source: '.factory/verify.md', hasCredentials: false }, error: null, decided }) as ProjectState

describe('decided without you', () => {
  const projects = [project('alpha'), project('beta'), project('gamma')]

  it('shows only the decisions that are not seen and not reversed, over all projects', () => {
    const states = {
      alpha: withDecided('alpha', [decision(1, 50), decision(2, 40, { seen: true })]),
      beta: withDecided('beta', [decision(1, 10, { reversed: { at: ago(5), said: 'no' } }), decision(2, 20)]),
    }
    const rows = decidedRows(projects, states)
    expect(rows.map((r) => r.key)).toEqual(['beta:2', 'alpha:1'])
    expect(rows[0].project.name).toBe('beta')
  })

  it('puts the newest first, and keeps the order of the list for the same time', () => {
    const states = {
      alpha: withDecided('alpha', [decision(1, 30)]),
      beta: withDecided('beta', [decision(4, 5)]),
      gamma: withDecided('gamma', [decision(1, 30)]),
    }
    expect(decidedRows(projects, states).map((r) => r.key)).toEqual(['beta:4', 'alpha:1', 'gamma:1'])
  })

  it('is empty when no project has a decision, or a harness older than version 77', () => {
    expect(decidedRows(projects, {})).toEqual([])
    expect(decidedRows(projects, { alpha: withDecided('alpha', []) })).toEqual([])
  })

  it('gives the words that the user can say to the agent, with the question and the undo text', () => {
    expect(reverseWords(decision(3, 1, { question: 'Rename the column tenant_ref?', undo: 'Rename the column to tenant_id.' }))).toBe(
      'Reverse the choice on "Rename the column tenant_ref" (Q3): Rename the column to tenant_id.',
    )
  })

  it('says how long ago the agent decided', () => {
    expect(decidedAge(decision(1, 40), NOW)).toBe('40 min ago')
    expect(decidedAge(decision(1, 0), NOW)).toBe('just now')
    expect(decidedAge(decision(1, 60 * 26), NOW)).toBe('1 day ago')
  })

  it('reads the decided list of factory status, and leaves out an entry with a wrong shape', () => {
    const raw = [
      { item: 'Q2', n: 2, ticket: null, session: 's', question: 'Which blue?', context: 'The sign-in page', default: 'brand blue', undo: 'Change the token back', asked: ago(70), decidedAt: ago(40), minutes: 30, seen: false, seenAt: null, reversed: null },
      { item: 'Q3', n: 3, question: 'No default', undo: 'x', decidedAt: ago(1) },
      { n: 'four', question: 'q', default: 'd', undo: 'u', decidedAt: ago(1) },
    ]
    expect(decidedList(raw)).toEqual([
      { item: 'Q2', n: 2, ticket: null, question: 'Which blue?', context: 'The sign-in page', default: 'brand blue', undo: 'Change the token back', decidedAt: ago(40), minutes: 30, seen: false, reversed: null },
    ])
    expect(decidedList(undefined)).toEqual([])
    expect(decidedList({})).toEqual([])
  })
})
