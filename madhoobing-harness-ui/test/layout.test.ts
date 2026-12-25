// F173: the chat and one stage. Tabs, the pin and the swap of a third pin, the Terminal, Back
// after the stage moved, the sizes, and a saved layout that is checked
// field by field, also one of the six panels from before (F157).
import { describe, expect, it } from 'vitest'
import {
  defaultLayout,
  goBack,
  layoutFrom,
  onStage,
  pinTab,
  resize,
  setTerminal,
  showTool,
  size,
  stageTools,
  unpin,
} from '../src/shared/layout'

describe('the stage', () => {
  it('starts with the chat and Work, the Terminal closed and no pin (D272)', () => {
    const l = defaultLayout()
    expect(stageTools(l)).toEqual(['work'])
    expect(onStage(l, 'terminal')).toBe(false)
    for (const t of ['files', 'changes', 'browser'] as const) expect(onStage(l, t)).toBe(false)
    expect(size(l, 'chat')).toBe(0.4)
  })

  it('shows one tool at a time on a tab click, and a click clears the line of an automatic move', () => {
    let l = showTool(defaultLayout(), 'files')
    expect(stageTools(l)).toEqual(['files'])
    expect(l.prev).toBe('work')
    l = showTool(l, 'changes', 'Claude edited invoice.ts, so the stage shows the change.')
    expect(l.back).toEqual({ tool: 'files', why: 'Claude edited invoice.ts, so the stage shows the change.' })
    l = showTool(l, 'browser')
    expect(l.back).toBeNull()
    expect(stageTools(l)).toEqual(['browser'])
  })

  it('goes back to the tool before after the stage moved by itself, also after two moves', () => {
    let l = showTool(defaultLayout(), 'changes', 'Claude edited a.ts, so the stage shows the change.')
    l = showTool(l, 'browser', 'You clicked Try it, so the stage shows the app and the steps.')
    // The way back is to the tool the user had, not to the tool of the first move.
    expect(l.back?.tool).toBe('work')
    l = goBack(l)
    expect(stageTools(l)).toEqual(['work'])
    expect(l.back).toBeNull()
    expect(goBack(l)).toBe(l)
  })

  it('pins the tool on the stage and shows the tab before beside it', () => {
    let l = showTool(showTool(defaultLayout(), 'changes'), 'browser')
    l = pinTab(l)
    expect(l.pin).toBe('browser')
    expect(l.tab).toBe('changes')
    expect(stageTools(l)).toEqual(['browser', 'changes'])
    // A pin with no tab before shows Work, or Changes when Work is pinned.
    expect(pinTab(defaultLayout())).toMatchObject({ pin: 'work', tab: 'changes' })
    expect(pinTab(showTool(defaultLayout(), 'files'))).toMatchObject({ pin: 'files', tab: 'work' })
  })

  it('never shows more than the chat and two tools: a third pin swaps out the old one', () => {
    let l = pinTab(showTool(defaultLayout(), 'changes'))
    expect(stageTools(l)).toEqual(['changes', 'work'])
    l = showTool(l, 'browser')
    expect(stageTools(l)).toEqual(['changes', 'browser'])
    l = pinTab(l)
    expect(l.pin).toBe('browser')
    expect(l.tab).toBe('changes')
    expect(stageTools(l)).toHaveLength(2)
    // A tab click on the pinned tool changes nothing; the pinned tool is not a tab.
    expect(stageTools(showTool(l, 'browser'))).toEqual(['browser', 'changes'])
    l = unpin(l)
    expect(l.pin).toBeNull()
    expect(stageTools(l)).toEqual(['browser'])
  })

  it('opens and closes the Terminal', () => {
    let l = setTerminal(defaultLayout(), true)
    expect(l.terminal).toBe('open')
    expect(onStage(l, 'terminal')).toBe(true)
    l = setTerminal(l, false)
    expect(l.terminal).toBe('closed')
  })

  it('keeps each size in its range', () => {
    expect(resize(defaultLayout(), 'chat', 0.05).sizes.chat).toBe(0.22)
    expect(resize(defaultLayout(), 'split', 0.95).sizes.split).toBe(0.8)
    expect(size(resize(defaultLayout(), 'terminal', 0.3), 'terminal')).toBe(0.3)
  })
})

describe('the saved stage', () => {
  it('keeps the tab, the pin, an open Terminal and the sizes, and drops what is for this run only', () => {
    const l = {
      ...pinTab(showTool(setTerminal(defaultLayout(), true), 'changes')),
      sizes: { chat: 0.35, split: 0.6 },
      back: { tool: 'work' as const, why: 'x' },
    }
    const saved = layoutFrom(JSON.parse(JSON.stringify(l)))
    expect(saved).toEqual({ ...l, back: null })
  })

  it('closes a Terminal that an earlier version opened by itself', () => {
    expect(layoutFrom({ tab: 'work', terminal: 'auto' }).terminal).toBe('closed')
  })

  it('takes the default for what is not valid', () => {
    expect(layoutFrom(null)).toEqual(defaultLayout())
    expect(layoutFrom({ tab: 'chat', pin: 'terminal', sizes: { chat: 9, split: 'x' } })).toEqual(defaultLayout())
    // The pinned tool is never also the tab.
    expect(layoutFrom({ tab: 'changes', pin: 'changes' })).toMatchObject({ pin: 'changes', tab: 'work' })
  })

  it('opens a saved Diff as Changes', () => {
    expect(layoutFrom({ tab: 'diff', prev: 'work', pin: 'files' })).toMatchObject({ tab: 'changes', prev: 'work', pin: 'files' })
    expect(layoutFrom({ tab: 'work', prev: 'diff', pin: 'diff' })).toMatchObject({ tab: 'work', prev: 'changes', pin: 'changes' })
  })

  it('moves a saved layout of the six panels (F157, F172) to the stage', () => {
    const old = (state: Record<string, string>, max: string | null = null) => ({
      columns: [['chat', 'terminal'], ['files', 'diff'], ['browser', 'work']],
      state: { chat: 'open', terminal: 'closed', files: 'closed', diff: 'closed', browser: 'closed', work: 'open', ...state },
      max,
      sizes: { col0: 1.2, chat: 1.5 },
    })
    // Chat and Work (F172): the stage shows Work.
    expect(layoutFrom(old({}))).toEqual(defaultLayout())
    // All six open (Show all): Work, and the open Terminal stays open.
    expect(layoutFrom(old({ terminal: 'open', files: 'open', diff: 'open', browser: 'open' }))).toEqual({ ...defaultLayout(), terminal: 'open' })
    // Work closed, Diff open: the stage shows Changes. A folded Terminal is closed.
    expect(layoutFrom(old({ work: 'closed', diff: 'open', terminal: 'folded' }))).toEqual({ ...defaultLayout(), tab: 'changes' })
    // The tool that filled the workspace shows.
    expect(layoutFrom(old({ files: 'open', browser: 'open' }, 'browser')).tab).toBe('browser')
    // A full Chat keeps the first open tool.
    expect(layoutFrom(old({}, 'chat')).tab).toBe('work')
  })
})
