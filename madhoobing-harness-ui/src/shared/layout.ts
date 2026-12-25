// The new workspace as one chat and one stage (F173, D273). The chat is on the left. The stage
// on the right shows one tool at a time (Work, Files, Changes, Browser) with tabs on top. A pin
// keeps one tool on the left of the stage and splits it in two: never more than the chat and
// two tools. The Terminal opens from the bottom of the stage. Each chat keeps its own layout.
// Pure, so the page, the saved file of the main process and the tests share one set of rules.

export const TOOLS = ['work', 'files', 'changes', 'browser'] as const
export type ToolId = (typeof TOOLS)[number]
/** What can have the focus: the chat, a tool of the stage, or the Terminal. */
export type PanelId = 'chat' | ToolId | 'terminal'

export interface Layout {
  /** The tool on the stage, in the tab pane. Never the pinned tool. */
  tab: ToolId
  /** The tab before the current one. A first pin shows it beside the pinned tool. */
  prev: ToolId | null
  /** The pinned tool, or null when the stage shows one tool. */
  pin: ToolId | null
  terminal: 'closed' | 'open'
  /** The share of the width that the chat takes, of the stage width that the pinned tool
   *  takes, and of the stage height that the Terminal takes, as the user dragged them. */
  sizes: { chat?: number; split?: number; terminal?: number }
  // For this run of the app only: a saved layout never has it.
  /** The stage moved for a click in the chat: the line that says why, and the tool that Back
   *  (Esc) shows again. */
  back: { tool: ToolId; why: string } | null
}

export const PANEL_LABEL: Record<PanelId, string> = {
  chat: 'Chat',
  work: 'Work',
  files: 'Files',
  changes: 'Changes',
  browser: 'Browser',
  terminal: 'Terminal',
}

export const DEFAULT_SIZES = { chat: 0.4, split: 0.5, terminal: 0.42 }
const SIZE_RANGE = { chat: [0.22, 0.7], split: [0.2, 0.8], terminal: [0.15, 0.8] } as const

const isTool = (v: unknown): v is ToolId => typeof v === 'string' && (TOOLS as readonly string[]).includes(v)
/** A tool of a saved layout. Changes had the name Diff before 0.8. */
const saved = (v: unknown): unknown => (v === 'diff' ? 'changes' : v)

/** A new chat shows the chat and Work (D272). The other tools open on a tab click, or when an
 *  action needs them. */
export function defaultLayout(): Layout {
  return { tab: 'work', prev: null, pin: null, terminal: 'closed', sizes: {}, back: null }
}

export function size(layout: Layout, key: keyof typeof DEFAULT_SIZES): number {
  return layout.sizes[key] ?? DEFAULT_SIZES[key]
}

/** A layout from a saved file or a call, checked field by field. What is not valid takes its
 *  default. A saved layout of the six panels (F157) becomes a stage: the tool that filled the
 *  workspace, else the first open tool in the order of the tabs, shows on the stage; an open
 *  Terminal stays open. */
export function layoutFrom(raw: unknown): Layout {
  const base = defaultLayout()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base
  const r = raw as Record<string, unknown>
  if (r.state && typeof r.state === 'object' && !('tab' in r)) {
    const state = r.state as Record<string, unknown>
    const max = saved(r.max)
    const tab = isTool(max) ? max : TOOLS.find((t) => state[t === 'changes' ? 'diff' : t] === 'open') ?? base.tab
    return { ...base, tab, terminal: state.terminal === 'open' ? 'open' : 'closed' }
  }
  const was = { tab: saved(r.tab), pin: saved(r.pin), prev: saved(r.prev) }
  const pin = isTool(was.pin) ? was.pin : null
  let tab = isTool(was.tab) ? was.tab : base.tab
  if (tab === pin) tab = TOOLS.find((t) => t !== pin)!
  const prev = isTool(was.prev) && was.prev !== tab ? was.prev : null
  const sizes: Layout['sizes'] = {}
  const raws = r.sizes && typeof r.sizes === 'object' ? (r.sizes as Record<string, unknown>) : {}
  for (const key of Object.keys(SIZE_RANGE) as (keyof typeof SIZE_RANGE)[]) {
    const v = raws[key]
    if (typeof v === 'number' && Number.isFinite(v) && v >= SIZE_RANGE[key][0] && v <= SIZE_RANGE[key][1]) sizes[key] = v
  }
  return { ...base, tab, prev, pin, terminal: r.terminal === 'open' ? 'open' : 'closed', sizes }
}

/** Show a tool on the stage. A pinned tool already shows. With `why`, the stage moved for a
 *  click in the chat: a line says why, and Back shows the tool before. */
export function showTool(layout: Layout, id: ToolId, why?: string): Layout {
  if (id === layout.pin || id === layout.tab) return layout
  return {
    ...layout,
    tab: id,
    prev: layout.tab,
    back: why ? { tool: layout.back?.tool ?? layout.tab, why } : null,
  }
}

/** Back after the stage moved: the tool before shows again. */
export function goBack(layout: Layout): Layout {
  if (!layout.back) return layout
  const tool = layout.back.tool === layout.pin ? layout.tab : layout.back.tool
  return { ...layout, tab: tool, prev: layout.tab === tool ? layout.prev : layout.tab, back: null }
}

/** The pin of the tab pane. With no pin, the tool on the stage moves to the left and the tab
 *  before it shows beside it. With a pin, the tool on the stage takes the place of the pinned
 *  one, which goes back to the tabs: never more than the chat and two tools. */
export function pinTab(layout: Layout): Layout {
  if (layout.pin) return { ...layout, pin: layout.tab, tab: layout.pin, prev: layout.pin, back: null }
  const pin = layout.tab
  const tab = layout.prev && layout.prev !== pin ? layout.prev : pin === 'work' ? 'changes' : 'work'
  return { ...layout, pin, tab, prev: pin, back: null }
}

/** Unpin: the stage shows the pinned tool alone. */
export function unpin(layout: Layout): Layout {
  if (!layout.pin) return layout
  return { ...layout, tab: layout.pin, prev: layout.tab, pin: null, back: null }
}

/** Open or close the Terminal. */
export function setTerminal(layout: Layout, open: boolean): Layout {
  return { ...layout, terminal: open ? 'open' : 'closed' }
}

export function resize(layout: Layout, key: keyof typeof DEFAULT_SIZES, value: number): Layout {
  const [min, max] = SIZE_RANGE[key]
  return { ...layout, sizes: { ...layout.sizes, [key]: Math.min(max, Math.max(min, value)) } }
}

/** The tools that show on the stage: the pinned one first. */
export function stageTools(layout: Layout): ToolId[] {
  return layout.pin ? [layout.pin, layout.tab] : [layout.tab]
}

/** True when a tool or the Terminal is open on the stage. */
export function onStage(layout: Layout, id: Exclude<PanelId, 'chat'>): boolean {
  if (id === 'terminal') return layout.terminal !== 'closed'
  return id === layout.tab || id === layout.pin
}

/** The tool that a key Alt+1 to Alt+4 shows, in the order of the tabs. */
export const TOOL_KEYS: ToolId[] = [...TOOLS]
