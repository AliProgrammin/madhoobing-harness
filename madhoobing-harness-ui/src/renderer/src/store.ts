import { create } from 'zustand'
import type { Attention, Behind, Layout, Project, ProjectState, WaitTarget } from '@shared/types'
import { attentionOf } from '../../shared/attention'
import { DOCK, clampDock, rowsOf, startProject } from './column'
import { unseen } from './ready'
import { storedFold, storeFold, type Fold } from './fold'

/** herdr draws a status bar and its own chrome, so a narrow dock wraps it. Remembered per
 *  machine, because how wide you want the terminal is a preference, not a default. */
function storedDockWidth(): number {
  try {
    const saved = Number(localStorage.getItem('dockWidth'))
    return saved >= DOCK.min && saved <= DOCK.max ? saved : DOCK.default
  } catch {
    return DOCK.default
  }
}

export type Tab = 'board' | 'review' | 'artifacts' | 'files' | 'browser'

interface State {
  projects: Project[]
  states: Record<string, ProjectState>
  attention: Attention[]
  /** Projects whose harness is older than the app's, by id, with what each one lacks. */
  behind: Record<string, Behind>
  openId: string | null
  tab: Tab
  /** A file the Files tab opens the moment it shows, at a 1-based line when one is known,
   *  then clears. */
  pendingFile: { path: string; line?: number } | null
  /** A plan relPath the Review tab opens the moment it shows, then clears. */
  pendingPlan: string | null
  /** The id of the wait whose question shows on top of the project, or null. */
  asked: string | null
  /** A project that must show its board side and its terminal once, then clears. */
  reveal: string | null
  /** A finished agent and a ready feature also show a notification. */
  notifyFinished: boolean
  /** The width and the fold of the projects column, and the last project open. */
  layout: Layout
  /** The saved width of the terminal dock. A narrow window shows less (column.ts, fitLayout). */
  dockWidth: number
  /** Which side of each project the user folded, by project id (fold.ts). */
  folds: Record<string, Fold>
  /** On a phone the projects column shows over the page while this is true. */
  drawer: boolean
  /** The app's terminals start with the sidebar of herdr hidden. */
  herdrSidebarHidden: boolean
  /** Goes up by one when the terminal must attach again, for example after a change of the
   *  sidebar setting. An attach is a new client: the agents in the session keep running. */
  terminalEpoch: number
  milestoneFilters: Record<string, string[]>
  /** Last known browser URL per project, so switching projects restores the bar cleanly. */
  browserUrls: Record<string, string>
  palette: boolean
  creating: boolean
  /** Pages open in the default browser of the machine, not in the app's browser. */
  browserOutside: boolean
  /** Anything drawn over the app. The embedded browser is a native view above the whole
   *  renderer, so a dialog is invisible until it gets out of the way. */
  modal: boolean
  toast: string | null
  /** The toast reports a refusal or an error: it shows a warning mark, not a check mark. */
  toastWarn: boolean
  /** A button on the toast, such as the Undo of a revert. */
  toastAction: ToastAction | null
  loading: boolean
  herdrRunning: boolean
  herdrInstalled: boolean

  load: () => Promise<void>
  refresh: (id: string) => Promise<void>
  open: (id: string, tab?: Tab) => Promise<void>
  /** Change the layout on the screen and in preferences.json. */
  setLayout: (change: Partial<Layout>) => void
  /** Change the saved width of the dock, on the screen and in localStorage. */
  setDockWidth: (width: number) => void
  /** Fold a side of a project, or open it again. Kept per project in localStorage. */
  setFold: (projectId: string, fold: Fold) => void
  /** The fold of a project: the one set in this run, else the stored one. */
  foldOf: (projectId: string) => Fold
  /** Change the sidebar setting, then attach the terminal again so that it shows. */
  setHerdrSidebar: (hide: boolean) => Promise<void>
  set: <K extends keyof State>(key: K, value: State[K]) => void
  say: (message: string, action?: ToastAction) => void
  /** A toast for a refusal or an error. */
  warn: (message: string, action?: ToastAction) => void
  pollPanes: () => Promise<void>
  setBrowserUrl: (projectId: string, url: string) => void
  openInBrowser: (url: string, projectId?: string) => Promise<void>
  openFile: (rel: string, projectId?: string, line?: number) => Promise<void>
  openReview: (projectId?: string, relPath?: string) => Promise<void>
  openWait: (target: WaitTarget) => Promise<void>
  openInPlannotator: (rel: string, projectId?: string) => Promise<void>
  reviewInPlannotator: (projectId?: string) => Promise<void>
  move: (projectId: string, ticket: string, to: string) => Promise<void>
  addProject: () => Promise<void>
  scanProjects: () => Promise<void>
}

export interface ToastAction {
  label: string
  run: () => void
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
let pollingPanes = false
let loadVersion = 0
const refreshing = new Map<string, Promise<void>>()
const refreshAgain = new Set<string>()

function toast(set: (s: Partial<State>) => void, message: string, warn: boolean, action?: ToastAction): void {
  set({ toast: message, toastWarn: warn, toastAction: action ?? null })
  if (toastTimer) clearTimeout(toastTimer)
  // A toast with a button stays long enough to reach the button.
  toastTimer = setTimeout(() => set({ toast: null, toastAction: null }), action ? 7000 : 2600)
}

export const useStore = create<State>((set, get) => ({
  projects: [],
  states: {},
  attention: [],
  behind: {},
  openId: null,
  tab: 'board',
  pendingFile: null,
  pendingPlan: null,
  asked: null,
  reveal: null,
  notifyFinished: false,
  layout: { columnWidth: null, columnFolded: null, lastProject: null },
  dockWidth: storedDockWidth(),
  folds: {},
  drawer: false,
  herdrSidebarHidden: true,
  terminalEpoch: 0,
  milestoneFilters: {},
  browserUrls: {},
  palette: false,
  creating: false,
  browserOutside: false,
  modal: false,
  toast: null,
  toastWarn: false,
  toastAction: null,
  loading: true,
  herdrRunning: false,
  herdrInstalled: false,

  set: (key, value) => set({ [key]: value } as never),

  say: (message, action) => toast(set, message, false, action),
  warn: (message, action) => toast(set, message, true, action),

  load: async () => {
    const version = ++loadVersion
    const [projects, herdr, layout] = await Promise.all([
      window.harness.projects.list(),
      window.harness.herdr.status(),
      window.harness.layout.get(),
    ])
    if (version !== loadVersion) return
    if (!projects.ok) {
      set({ loading: false })
      return get().warn(projects.error)
    }
    const list = projects.data
    const saved = layout.ok ? layout.data : get().layout
    // There is no screen without a project: the app opens on the last project. A project
    // that is gone (removed, or its folder moved) gives its place to another one below.
    const current = get().openId
    const keep = current && list.some((p) => p.id === current) ? current : null
    const last = saved.lastProject && list.some((p) => p.id === saved.lastProject) ? saved.lastProject : null
    set({
      projects: list,
      states: Object.fromEntries(Object.entries(get().states).filter(([id]) => list.some((p) => p.id === id))),
      attention: attentionOf(list, get().states),
      layout: saved,
      openId: keep ?? last,
      loading: false,
      herdrRunning: herdr.ok ? herdr.data.running : false,
      herdrInstalled: herdr.ok ? herdr.data.installed : false,
    })
    await Promise.all(list.map((p) => get().refresh(p.id)))
    if (version !== loadVersion) return
    // With no last project, the oldest wait decides, then the first project. A project that
    // opens for its wait shows the question, as a click on its row does.
    if (!get().openId && list.length) {
      const { projects: ps, states, attention, behind } = get()
      const rows = rowsOf({ projects: ps, states, attention: unseen(attention), behind })
      const id = startProject(rows, null)
      const wait = rows.find((r) => r.project.id === id)?.wait
      set({ openId: id, ...(wait && wait.kind !== 'plan' ? { asked: wait.id, reveal: id } : {}) })
    }
    const behind = await window.harness.projects.behind()
    if (behind.ok && version === loadVersion) set({ behind: behind.data })
  },

  setLayout: (change) => {
    set((s) => ({ layout: { ...s.layout, ...change } }))
    void window.harness.layout.set(change)
  },

  setDockWidth: (width) => {
    const next = clampDock(width)
    set({ dockWidth: next })
    try {
      localStorage.setItem('dockWidth', String(next))
    } catch {
      /* the width is a convenience: without storage it lasts for this run */
    }
  },

  setFold: (projectId, fold) => {
    storeFold(projectId, fold)
    set((s) => ({ folds: { ...s.folds, [projectId]: fold } }))
  },

  foldOf: (projectId) => (projectId in get().folds ? get().folds[projectId] : storedFold(projectId)),

  setHerdrSidebar: async (hide) => {
    const r = await window.harness.terminal.setSidebar(hide)
    if (!r.ok) return get().warn(r.error)
    set((s) => ({ herdrSidebarHidden: r.data, terminalEpoch: s.terminalEpoch + 1 }))
    get().say(r.data ? 'The terminal starts with the herdr sidebar hidden' : 'The terminal shows the herdr sidebar again')
  },

  // herdr changes without touching the filesystem, so the watcher never hears about it.
  // One pane.list answers for every project, which is cheap enough to ask on a timer.
  pollPanes: async () => {
    if (pollingPanes) return
    pollingPanes = true
    try {
      const res = await window.harness.herdr.panes()
      if (!res.ok) return
      const byProject = res.data
      set((s) => {
        const states = { ...s.states }
        let changed = false
        for (const [id, panes] of Object.entries(byProject)) {
          const before = states[id]
          if (!before) continue
          const agent =
            panes.some((p) => p.state === 'blocked') ? 'blocked'
            : panes.some((p) => p.state === 'working') ? 'working'
            : panes.length ? 'idle'
            : 'unknown'
          if (JSON.stringify(before.panes) === JSON.stringify(panes) && before.agent === agent) continue
          states[id] = { ...before, panes, agent }
          changed = true
        }
        return changed ? { states, attention: attentionOf(s.projects, states) } : {}
      })
    } finally { pollingPanes = false }
  },

  setBrowserUrl: (projectId, url) =>
    set((s) => (s.browserUrls[projectId] === url ? {} : { browserUrls: { ...s.browserUrls, [projectId]: url } })),

  /** A page belongs in the app's own browser, not in whichever browser the agent happened
   *  to launch. Opening one lands you in the project it belongs to. */
  openInBrowser: async (url, projectId) => {
    const target = projectId ?? get().openId ?? undefined
    const r = await window.harness.browser.open(url, target)
    if (!r.ok) return get().warn(r.error)
    if (!r.data) return get().say('Opened in your default browser')
    if (target && target !== get().openId) await get().open(target, 'browser')
    else set({ tab: 'browser' })
  },

  /** A file named from outside the Files tab - the strip, the Board, Artifacts, Source
   *  Control - opens there, at its line when one is known, in the project it belongs to. */
  openFile: async (rel, projectId, line) => {
    const target = projectId ?? get().openId
    set({ pendingFile: { path: rel, line } })
    if (target && target !== get().openId) await get().open(target, 'files')
    else set({ tab: 'files' })
  },

  /** Open the native Review tab directly on a plan (or the active waiting plan). */
  openReview: async (projectId, relPath) => {
    const target = projectId ?? get().openId
    if (relPath) set({ pendingPlan: relPath })
    if (target && target !== get().openId) await get().open(target, 'review')
    else set({ tab: 'review' })
  },

  /** Open the view that asked: the Review tab on the plan for a plan review; for each other
   *  wait, the project with its terminal and the question on top of its panel. */
  openWait: async (target) => {
    if (!get().projects.some((p) => p.id === target.projectId)) return
    set({ reveal: target.projectId, palette: false })
    if (target.kind === 'plan') return get().openReview(target.projectId, target.plan)
    set({ asked: target.kind === 'finished' || target.kind === 'ready' ? null : target.id })
    if (target.projectId !== get().openId) await get().open(target.projectId, 'board')
    else await get().refresh(target.projectId)
  },

  /** Open any project file in Interrogator Annotate, following the top-bar browser switch. */
  openInPlannotator: async (rel, projectId) => {
    const target = projectId ?? get().openId
    if (!target) return
    get().say(`Opening ${rel.split('/').pop() ?? rel} in Interrogator...`)
    const r = await window.harness.plannotator.annotate(target, rel)
    if (!r.ok) return get().warn(r.error)
    await get().openInBrowser(r.data.url, target)
  },

  /** Open Plannotator Review on the project's current before-and-after git diff. */
  reviewInPlannotator: async (projectId) => {
    const target = projectId ?? get().openId
    if (!target) return
    get().say('Opening diff review in Interrogator...')
    const r = await window.harness.plannotator.review(target)
    if (!r.ok) return get().warn(r.error)
    await get().openInBrowser(r.data.url, target)
  },

  refresh: async (id) => {
    if (refreshing.has(id)) {
      refreshAgain.add(id)
      return refreshing.get(id)
    }
    const task = (async () => {
      do {
        refreshAgain.delete(id)
        const res = await window.harness.project.state(id)
        if (res.ok) set((s) => {
          if (!s.projects.some((p) => p.id === id)) return {}
          const states = { ...s.states, [id]: res.data }
          return { states, attention: attentionOf(s.projects, states) }
        })
      } while (refreshAgain.has(id))
    })()
    refreshing.set(id, task)
    try { await task } finally { refreshing.delete(id); refreshAgain.delete(id) }
  },

  open: async (id, tab) => {
    set({ openId: id, tab: tab ?? 'board', palette: false })
    if (get().layout.lastProject !== id) get().setLayout({ lastProject: id })
    await get().refresh(id)
  },

  move: async (projectId, ticket, to) => {
    const res = await window.harness.ticket.move(projectId, ticket, to as never)
    if (!res.ok) return get().warn(res.error)
    get().say(`${ticket} moved to ${to}`)
    await get().refresh(projectId)
  },

  addProject: async () => {
    const res = await window.harness.projects.add()
    if (!res.ok) return get().warn(res.error)
    if (res.data) {
      get().say(`Added ${res.data.name}`)
      await get().load()
    }
  },

  scanProjects: async () => {
    const res = await window.harness.projects.scan()
    if (!res.ok) return get().warn(res.error)
    get().say(res.data.length ? `Found ${res.data.length} projects` : 'No harness projects in that folder')
    await get().load()
  },
}))
