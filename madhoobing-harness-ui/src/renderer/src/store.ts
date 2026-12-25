import { create } from 'zustand'
import type { Project, ProjectState } from '@shared/types'
import type { ToolId } from '@shared/layout'
import { CAPTAIN } from '@shared/captain'

export type View = 'lanes' | 'board'

interface State {
  projects: Project[]
  states: Record<string, ProjectState>
  openId: string | null
  /** A file that Files opens the moment it shows, at a 1-based line when one is known,
   *  then clears. */
  pendingFile: { path: string; line?: number } | null
  /** A folder the file tree opens and puts the focus on the moment it shows, then clears. */
  pendingFolder: string | null
  /** A tool that the stage shows the moment it is set, then clears. */
  pendingTool: ToolId | null
  /** The question that the answer view shows: a slice, or the first one of the project. */
  asking: { projectId: string; item?: string; question?: string } | null
  /** The right-click menu of a project, or of one of its chats, at the pointer. */
  projectMenu: { id: string; chat?: string; x: number; y: number; from: HTMLElement } | null
  /** The project whose archived chats show. */
  archivedOf: string | null
  /** The project that the user is about to delete. */
  deleting: string | null
  /** The project of the first harness that the user is about to move. */
  moving: string | null
  /** A finished agent also shows a notification. */
  notifyFinished: boolean
  view: View
  /** Last known browser URL per project, so switching projects restores the bar cleanly. */
  browserUrls: Record<string, string>
  openLane: string | null
  palette: boolean
  creating: boolean
  /** Pages open in the default browser of the machine, not in the app's browser. */
  browserOutside: boolean
  /** How many dialogs and menus lie over the app (cover.ts). */
  covers: number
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
  /** Open a project, with one of its tools on the stage when the caller names one. */
  open: (id: string, tool?: ToolId) => Promise<void>
  close: () => void
  set: <K extends keyof State>(key: K, value: State[K]) => void
  say: (message: string, action?: ToastAction) => void
  /** A toast for a refusal or an error. */
  warn: (message: string, action?: ToastAction) => void
  pollPanes: () => Promise<void>
  setBrowserUrl: (projectId: string, url: string) => void
  openInBrowser: (url: string, projectId?: string) => Promise<void>
  openFile: (rel: string, projectId?: string, line?: number) => Promise<void>
  openInInterrogator: (rel: string, projectId?: string) => Promise<void>
  reviewInInterrogator: (projectId?: string) => Promise<void>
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
  openId: null,
  pendingFile: null,
  pendingFolder: null,
  pendingTool: null,
  asking: null,
  projectMenu: null,
  archivedOf: null,
  deleting: null,
  moving: null,
  notifyFinished: false,
  view: 'lanes',
  browserUrls: {},
  openLane: null,
  palette: false,
  creating: false,
  browserOutside: false,
  covers: 0,
  toast: null,
  toastWarn: false,
  toastAction: null,
  loading: true,
  herdrRunning: false,
  herdrInstalled: false,

  set: (key, value) => set((state) => ({ ...state, [key]: value })),

  say: (message, action) => toast(set, message, false, action),
  warn: (message, action) => toast(set, message, true, action),

  load: async () => {
    const version = ++loadVersion
    const [projects, herdr] = await Promise.all([window.harness.projects.list(), window.harness.herdr.status()])
    if (version !== loadVersion) return
    if (!projects.ok) {
      set({ loading: false })
      return get().warn(projects.error)
    }
    const list = projects.data
    set({
      projects: list,
      states: Object.fromEntries(Object.entries(get().states).filter(([id]) => list.some((p) => p.id === id))),
      loading: false,
      herdrRunning: herdr.ok ? herdr.data.running : false,
      herdrInstalled: herdr.ok ? herdr.data.installed : false,
    })
    await Promise.all(list.map((p) => get().refresh(p.id)))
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
        return changed ? { states } : {}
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
    else set({ pendingTool: 'browser' })
  },

  /** A file named from outside Files opens there, at its line when one is known, in the project
   *  it belongs to. */
  openFile: async (rel, projectId, line) => {
    const target = projectId ?? get().openId
    set({ pendingFile: { path: rel, line } })
    if (target && target !== get().openId) await get().open(target, 'files')
    else set({ pendingTool: 'files' })
  },

  /** Open a project file in Interrogator, in the browser that the user chose in the settings. */
  openInInterrogator: async (rel, projectId) => {
    const target = projectId ?? get().openId
    if (!target) return
    get().say(`Opening ${rel.split('/').pop() ?? rel} in Interrogator...`)
    const r = await window.harness.interrogator.annotate(target, rel)
    if (!r.ok) return get().warn(r.error)
    await get().openInBrowser(r.data.url, target)
  },

  /** Open the changes of a project in Interrogator, to comment on them. */
  reviewInInterrogator: async (projectId) => {
    const target = projectId ?? get().openId
    if (!target) return
    get().say('Opening the changes in Interrogator...')
    const r = await window.harness.interrogator.review(target)
    if (!r.ok) return get().warn(r.error)
    await get().openInBrowser(r.data.url, target)
  },

  refresh: async (id) => {
    if (id === CAPTAIN) return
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
          return { states: { ...s.states, [id]: res.data } }
        })
      } while (refreshAgain.has(id))
    })()
    refreshing.set(id, task)
    try { await task } finally { refreshing.delete(id); refreshAgain.delete(id) }
  },

  open: async (id, tool) => {
    set({ openId: id, pendingTool: tool ?? null, palette: false })
    await get().refresh(id)
  },

  close: () => {
    void window.harness.preview.hide()
    set({ openId: null })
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
