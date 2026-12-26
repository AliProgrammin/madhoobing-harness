import { useEffect } from 'react'
import { useStore } from './store'
import { Icon, Mark } from './icons'
import { ProjectIcon } from './marks'
import { Dashboard } from './components/Dashboard'
import { NewProject } from './components/NewProject'
import { AskView } from './components/AskView'
import { ProjectMenu } from './components/ProjectMenu'
import { MoveHarness } from './components/MoveHarness'
import { Settings } from './components/Settings'
import { Workspace } from './workspace/Workspace'
import { Search } from './workspace/Search'
import { openTarget, questionsSent, useChats } from './workspace/chats'
import { useT3 } from './workspace/t3'
import { watchNews } from './workspace/rail'
import { ArchivedChats } from './components/ArchivedChats'
import { useCaptain } from './workspace/Captain'
import { CAPTAIN } from '@shared/captain'
import type { HarnessApi } from '../../preload/index'

declare global {
  interface Window {
    harness: HarnessApi
  }
}

export function App(): React.JSX.Element {
  const { openId, projects, loading, toast, toastWarn, toastAction, palette, creating } = useStore()
  const load = useStore((s) => s.load)
  const refresh = useStore((s) => s.refresh)
  const close = useStore((s) => s.close)
  const set = useStore((s) => s.set)

  // The chats run in the main process and report each change: the Harness chats, and T3 Code.
  useEffect(() => window.harness.on('chat:changed', (view) => useChats.getState().apply(view)), [])
  useEffect(() => window.harness.on('t3:changed', (snap) => useT3.getState().apply(snap)), [])
  useEffect(watchNews, [])

  useEffect(() => {
    document.documentElement.dataset.platform = window.harness.platform
    const loaded = load()
    void window.harness.browser.outside().then((r) => r.ok && set('browserOutside', r.data))
    if (window.harness.platform === 'web') return
    void window.harness.notify.finished().then((r) => r.ok && set('notifyFinished', r.data))
    // A notification that the user clicked while the app had no window made this window.
    void loaded
      .then(() => window.harness.notify.pending())
      .then((r) => { if (r.ok && r.data) openTarget(r.data) })
  }, [load, set])

  // The main process shows no notification for the project on the screen: tell it which.
  useEffect(() => {
    if (window.harness.platform !== 'web') void window.harness.notify.viewing(openId)
  }, [openId])
  useEffect(() => window.harness.on('questions:sent', (sent) => void questionsSent(sent)), [])
  // A click on a notification opens the view that asked.
  useEffect(() => window.harness.on('notify:open', (target) => openTarget(target)), [])

  // The agents write the slices while this window is open. The watch keeps the screens true.
  useEffect(() => window.harness.on('project:changed', (id) => void refresh(id)), [refresh])
  useEffect(() => window.harness.on('connection:restored', () => void load()), [load])
  // The captain changed the list of projects.
  useEffect(
    () =>
      window.harness.on('projects:changed', ({ text, undo }: { text: string; undo: boolean }) => {
        const { say, warn } = useStore.getState()
        void load()
        say(text, undo ? { label: 'Undo', run: () => void window.harness.projects.undo().then((r) => !r.ok && warn(r.error)) } : undefined)
      }),
    [load],
  )

  // An agent handed us a page to show. Open the project it belongs to with the Browser in front, so
  // the user lands on the page and not on a message about it.
  useEffect(
    () =>
      window.harness.on('project:openUrl', ({ projectId, url, outside }: { projectId: string; url: string; outside?: boolean }) => {
        const { openId: current, open, set: setState, say } = useStore.getState()
        const short = url.replace(/^https?:\/\//, '').slice(0, 46)
        if (outside) return say(`Opened ${short} in your default browser`)
        if (projectId && projectId !== current) void open(projectId, 'browser')
        else setState('pendingTool', 'browser')
        say(`Opened ${short}`)
      }),
    [],
  )
  useEffect(
    () =>
      window.harness.on('preview:open', ({ projectId, url }: { projectId: string; url: string }) => {
        if (projectId && projectId !== 'default' && url) useStore.getState().setBrowserUrl(projectId, url)
      }),
    [],
  )

  // Herdr announces nothing, so the app asks for its panes while the window shows.
  useEffect(() => {
    const { pollPanes } = useStore.getState()
    const poll = (): void => {
      if (document.hidden) return
      void pollPanes()
    }
    poll()
    const timer = setInterval(poll, 2500)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        set('palette', !useStore.getState().palette)
      } else if (e.key === 'Escape') {
        if (useStore.getState().palette) set('palette', false)
        else if (useStore.getState().asking) set('asking', null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [set])

  const captain = useCaptain()
  const project = projects.find((p) => p.id === openId) ?? (openId === CAPTAIN ? captain : null)

  return (
    <div id="app">
      <header className="topbar">
        <button className="mark" onClick={close} aria-label="All projects" title="All projects">
          <Mark size={24} />
          <span className="mark-name">
            Harness{project ? '' : <span> · all projects</span>}
          </span>
        </button>
        {project && (
          <>
            <span className="dim3">
              <Icon name="chev" size={13} />
            </span>
            <button className="btn tb-project" title="Switch project" onClick={() => set('palette', true)}>
              <ProjectIcon id={project.id} size={16} />
              <span className="tb-name">{project.name}</span>
              <span className="dim3">
                <Icon name="down" size={12} />
              </span>
            </button>
          </>
        )}
        <div className="spacer" />
        <button className="searchbtn" title="Search (Cmd+K)" onClick={() => set('palette', true)}>
          <Icon name="search" size={13} />
          <span style={{ flex: 1, textAlign: 'left' }}>Search files, chats, work and projects</span>
          <span className="kbd">⌘K</span>
        </button>
        <Settings />
        <button className="btn btn-primary" title="Create a project, or add a folder" onClick={() => set('creating', true)}>
          <Icon name="plus" size={13} />
          <span className="btn-text">New project</span>
        </button>
      </header>

      {loading ? (
        <div className="empty" style={{ marginTop: 80 }}>
          <div className="empty-glyph">
            <Icon name="pulse" size={20} />
          </div>
          <h3>Reading your projects</h3>
        </div>
      ) : project ? (
        <Workspace project={project} />
      ) : (
        <Dashboard />
      )}

      {palette && <Search projectId={project && project.id !== CAPTAIN ? project.id : null} />}
      {creating && <NewProject />}
      <AskView />
      <ProjectMenu />
      <ArchivedChats />
      <MoveHarness />
      {toast && (
        <div className={`toast${toastWarn ? ' toast-warn' : ''}`} role={toastWarn ? 'alert' : 'status'}>
          <Icon name={toastWarn ? 'warn' : 'check'} size={13} />
          {toast}
          {toastAction && (
            <button
              className="btn btn-sm"
              onClick={() => {
                set('toast', null)
                set('toastAction', null)
                toastAction.run()
              }}
            >
              {toastAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
