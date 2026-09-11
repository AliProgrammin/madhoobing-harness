import { create } from 'zustand'
import type { Attention, Behind, LavishSession, Project, ProjectState } from '@shared/types'

export type Tab = 'board' | 'artifacts' | 'files' | 'browser'
export type View = 'lanes' | 'table' | 'board'

interface State {
  projects: Project[]
  states: Record<string, ProjectState>
  attention: Attention[]
  /** Projects whose harness is older than the app's, by id, with what each one lacks. */
  behind: Record<string, Behind>
  lavish: LavishSession[]
  openId: string | null
  tab: Tab
  /** A file the Files tab opens the moment it shows, then clears. */
  pendingFile: string | null
  view: View
  filter: string | null
  milestoneFilters: Record<string, string[]>
  openLane: string | null
  palette: boolean
  creating: boolean
  /** Anything drawn over the app. The embedded browser is a native view above the whole
   *  renderer, so a dialog is invisible until it gets out of the way. */
  modal: boolean
  toast: string | null
  loading: boolean
  herdrRunning: boolean
  herdrInstalled: boolean

  load: () => Promise<void>
  refresh: (id: string) => Promise<void>
  open: (id: string, tab?: Tab) => Promise<void>
  close: () => void
  set: <K extends keyof State>(key: K, value: State[K]) => void
  say: (message: string) => void
  pollPanes: () => Promise<void>
  pollLavish: () => Promise<void>
  openInBrowser: (url: string, projectId?: string) => Promise<void>
  openFile: (rel: string, projectId?: string) => Promise<void>
  move: (projectId: string, ticket: string, to: string) => Promise<void>
  addProject: () => Promise<void>
  scanProjects: () => Promise<void>
}

let toastTimer: ReturnType<typeof setTimeout> | null = null

export const useStore = create<State>((set, get) => ({
  projects: [],
  states: {},
  attention: [],
  behind: {},
  lavish: [],
  openId: null,
  tab: 'board',
  pendingFile: null,
  view: 'lanes',
  filter: null,
  milestoneFilters: {},
  openLane: null,
  palette: false,
  creating: false,
  modal: false,
  toast: null,
  loading: true,
  herdrRunning: false,
  herdrInstalled: false,

  set: (key, value) => set({ [key]: value } as never),

  say: (message) => {
    set({ toast: message })
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => set({ toast: null }), 2600)
  },

  load: async () => {
    const [projects, herdr] = await Promise.all([
      window.harness.projects.list(),
      window.harness.herdr.status(),
    ])
    const list = projects.ok ? projects.data : []
    set({
      projects: list,
      loading: false,
      herdrRunning: herdr.ok ? herdr.data.running : false,
      herdrInstalled: herdr.ok ? herdr.data.installed : false,
    })
    await Promise.all(list.map((p) => get().refresh(p.id)))
    const [attn, behind] = await Promise.all([
      window.harness.project.attention(),
      window.harness.projects.behind(),
    ])
    if (attn.ok) set({ attention: attn.data })
    if (behind.ok) set({ behind: behind.data })
  },

  // herdr changes without touching the filesystem, so the watcher never hears about it.
  // One pane.list answers for every project, which is cheap enough to ask on a timer.
  pollPanes: async () => {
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
  },

  pollLavish: async () => {
    const res = await window.harness.lavish.sessions()
    if (!res.ok) return
    if (JSON.stringify(get().lavish) !== JSON.stringify(res.data)) set({ lavish: res.data })
  },

  /** A Lavish page belongs in the app's own browser, not in whichever browser the agent
   *  happened to launch. Opening one lands you in the project it belongs to. */
  openInBrowser: async (url, projectId) => {
    const target = projectId ?? get().openId
    if (target && target !== get().openId) await get().open(target, 'browser')
    else set({ tab: 'browser' })
    await window.harness.preview.navigate(url)
  },

  /** A file named from outside the Files tab - the Edit action on the strip - opens there
   *  with that file selected, in the project it belongs to. */
  openFile: async (rel, projectId) => {
    const target = projectId ?? get().openId
    set({ pendingFile: rel })
    if (target && target !== get().openId) await get().open(target, 'files')
    else set({ tab: 'files' })
  },

  refresh: async (id) => {
    const res = await window.harness.project.state(id)
    if (res.ok) set((s) => ({ states: { ...s.states, [id]: res.data } }))
  },

  open: async (id, tab) => {
    set({ openId: id, tab: tab ?? 'board', palette: false })
    await get().refresh(id)
  },

  close: () => {
    void window.harness.preview.hide()
    set({ openId: null })
  },

  move: async (projectId, ticket, to) => {
    const res = await window.harness.ticket.move(projectId, ticket, to as never)
    if (!res.ok) return get().say(res.error)
    get().say(`${ticket} moved to ${to}`)
    await get().refresh(projectId)
    const attn = await window.harness.project.attention()
    if (attn.ok) set({ attention: attn.data })
  },

  addProject: async () => {
    const res = await window.harness.projects.add()
    if (!res.ok) return get().say(res.error)
    if (res.data) {
      get().say(`Added ${res.data.name}`)
      await get().load()
    }
  },

  scanProjects: async () => {
    const res = await window.harness.projects.scan()
    if (!res.ok) return get().say(res.error)
    get().say(res.data.length ? `Found ${res.data.length} projects` : 'No harness projects in that folder')
    await get().load()
  },
}))
