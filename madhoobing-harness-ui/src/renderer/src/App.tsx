import { useEffect, useState } from 'react'
import { useStore } from './store'
import { Icon, Mark } from './icons'
import { Workspace } from './components/Workspace'
import { Palette } from './components/Palette'
import { NewProject } from './components/NewProject'
import { Skills } from './components/Skills'
import { MAC, NoProjects, ProjectsColumn, currentRows, openNext, openRow, toggleColumn } from './components/ProjectsColumn'
import { rowsOf, shortcutOf, summaryOf } from './column'
import { unseen } from './ready'
import type { HarnessApi } from '../../preload/index'

declare global {
  interface Window {
    harness: HarnessApi
  }
}

/** On a phone the projects column takes no width: this button shows it over the page. It
 *  carries the number of projects that need the user, as the rail does. Hidden on a wide window. */
function PhoneColumnButton(): React.JSX.Element {
  const drawer = useStore((s) => s.drawer)
  const { projects, states, attention, behind } = useStore()
  const need = summaryOf(rowsOf({ projects, states, attention: unseen(attention), behind })).count
  const label = need ? `Projects: ${need} ${need === 1 ? 'needs' : 'need'} you` : 'Projects'
  return (
    <button
      className="iconbtn tb-col"
      aria-expanded={drawer}
      aria-label={label}
      title={label}
      onClick={() => toggleColumn()}
    >
      <Icon name="side" size={15} />
      {need > 0 && <span className="tb-col-n">{need}</span>}
    </button>
  )
}

function theme(): 'dark' | 'light' {
  return (document.documentElement.dataset.theme as 'dark' | 'light') || 'dark'
}

export function App(): React.JSX.Element {
  const { openId, projects, loading, toast, toastWarn, toastAction, palette, creating, browserOutside, notifyFinished } = useStore()
  const [skills, setSkills] = useState(false)
  const load = useStore((s) => s.load)
  const refresh = useStore((s) => s.refresh)
  const set = useStore((s) => s.set)

  useEffect(() => {
    if (window.matchMedia('(prefers-color-scheme: light)').matches)
      document.documentElement.dataset.theme = 'light'
    document.documentElement.dataset.platform = window.harness.platform
    const loaded = load()
    void window.harness.browser.outside().then((r) => r.ok && set('browserOutside', r.data))
    void window.harness.terminal.sidebar().then((r) => r.ok && set('herdrSidebarHidden', r.data))
    if (window.harness.platform === 'web') return
    void window.harness.notify.finished().then((r) => r.ok && set('notifyFinished', r.data))
    // A notification that the user clicked while the app had no window made this window.
    void loaded
      .then(() => window.harness.notify.pending())
      .then((r) => { if (r.ok && r.data) void useStore.getState().openWait(r.data) })
  }, [load, set])

  // The main process shows no notification for the project on the screen: tell it which.
  useEffect(() => {
    if (window.harness.platform !== 'web') void window.harness.notify.viewing(openId)
  }, [openId])
  // A click on a notification opens the view that asked.
  useEffect(() => window.harness.on('notify:open', (target) => void useStore.getState().openWait(target)), [])

  // The agent and the CLI both write .factory while this window is open. The watcher
  // is what keeps the board true without anyone reaching for refresh.
  useEffect(() => window.harness.on('project:changed', (id) => void refresh(id)), [refresh])
  useEffect(() => window.harness.on('connection:restored', () => void load()), [load])

  // An agent handed us a page to show. Open the project it belongs to and put the browser
  // in front, so the user lands on the thing rather than on a notification about it.
  useEffect(
    () =>
      window.harness.on('project:openUrl', ({ projectId, url, outside }: { projectId: string; url: string; outside?: boolean }) => {
        const { openId: current, open, set: setState, say } = useStore.getState()
        const short = url.replace(/^https?:\/\//, '').slice(0, 46)
        if (outside) return say(`Opened ${short} in your default browser`)
        if (projectId && projectId !== current) void open(projectId, 'browser')
        else setState('tab', 'browser')
        say(`Opened ${short}`)
      }),
    [],
  )

  useEffect(
    () =>
      window.harness.on('preview:open', (payload?: string | { projectId?: string; url?: string }) => {
        const pid = typeof payload === 'object' && payload ? payload.projectId : undefined
        const u = typeof payload === 'string' ? payload : payload?.url
        const s = useStore.getState()
        if (pid && pid !== 'default' && u) s.setBrowserUrl(pid, u)
        if (s.openId && (!pid || pid === 'default' || pid === s.openId)) s.set('tab', 'browser')
      }),
    [],
  )

  // The board comes from disk and the agents come from herdr. Only one of those announces
  // itself, so the other gets asked.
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

  // Each key of the app has Cmd (Ctrl on other systems): a plain key always goes to the
  // terminal. xterm sends nothing for a Cmd key, so these reach the window from the terminal too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        set('palette', !useStore.getState().palette)
        return
      }
      if (e.key === 'Escape') {
        if (useStore.getState().palette) set('palette', false)
        return
      }
      const cut = shortcutOf(e, MAC)
      if (!cut || !useStore.getState().projects.length) return
      e.preventDefault()
      if (cut.kind === 'next') return openNext()
      if (cut.kind === 'fold') return toggleColumn()
      const row = currentRows().find((r) => r.key === cut.key)
      if (row) openRow(row)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [set])

  const project = projects.find((p) => p.id === openId)

  return (
    <div id="app">
      <header className="topbar">
        {projects.length > 0 && <PhoneColumnButton />}
        <span className="mark">
          <Mark size={24} />
          <span className="mark-name">Harness</span>
        </span>
        {project && (
          <>
            <span className="dim3">
              <Icon name="chev" size={13} />
            </span>
            <button className="btn btn-ghost" onClick={() => set('palette', true)} style={{ gap: 7 }}>
              <span className="swatch" style={{ background: project.color }} />
              <span className="tb-name">{project.name}</span>
              <span className="dim3" style={{ marginLeft: 2 }}>
                <Icon name="chev" size={12} />
              </span>
            </button>
          </>
        )}
        <div className="spacer" />
        <button className="searchbtn" onClick={() => set('palette', true)}>
          <Icon name="search" size={13} />
          <span style={{ flex: 1, textAlign: 'left' }}>Search or jump to…</span>
          <span className="kbd">⌘K</span>
        </button>
        <div className="tb-sep" />
        <button
          className="iconbtn"
          title="Switch theme"
          aria-label="Switch theme"
          onClick={() => {
            const next = theme() === 'dark' ? 'light' : 'dark'
            document.documentElement.dataset.theme = next
            void window.harness.theme.set(next)
          }}
        >
          <Icon name={theme() === 'dark' ? 'sun' : 'moon'} size={15} />
        </button>
        {window.harness.platform !== 'web' && (
          <button
            className="iconbtn"
            role="switch"
            aria-checked={browserOutside}
            aria-label="Open pages in the default browser"
            title={
              browserOutside
                ? 'Pages open in your default browser. Click to use the Harness browser.'
                : 'Pages open in the Harness browser. Click to use your default browser.'
            }
            onClick={() =>
              void window.harness.browser.setOutside(!browserOutside).then((r) => {
                if (!r.ok) return useStore.getState().warn(r.error)
                set('browserOutside', r.data)
                useStore.getState().say(r.data ? 'Pages now open in your default browser' : 'Pages now open in the Harness browser')
              })
            }
          >
            <Icon name={browserOutside ? 'external' : 'globe'} size={15} />
          </button>
        )}
        {window.harness.platform !== 'web' && (
          <button
            className="iconbtn"
            role="switch"
            aria-checked={notifyFinished}
            aria-label="Notify me when an agent finishes"
            title={
              notifyFinished
                ? 'You get a notification when an agent waits on you, and when an agent finishes. Click to keep only the waits.'
                : 'You get a notification when an agent waits on you. Click to get one when an agent finishes too.'
            }
            onClick={() =>
              void window.harness.notify.setFinished(!notifyFinished).then((r) => {
                if (!r.ok) return useStore.getState().warn(r.error)
                set('notifyFinished', r.data)
                useStore.getState().say(r.data ? 'A finished agent now sends a notification' : 'Only a wait on you sends a notification')
              })
            }
          >
            <Icon name={notifyFinished ? 'bellon' : 'bell'} size={15} />
          </button>
        )}
        <button
          className="iconbtn"
          title="Which skills new projects start with"
          aria-label="Skills"
          onClick={() => setSkills(true)}
        >
          <Icon name="bolt" size={15} />
        </button>
        {window.harness.platform === 'web' && (
          <form method="post" action="/logout" style={{ display: 'contents' }}>
            <button className="iconbtn" type="submit" title="Sign out" aria-label="Sign out">
              <Icon name="out" size={15} />
            </button>
          </form>
        )}
      </header>

      {loading ? (
        <div className="page">
          <div className="empty" style={{ marginTop: 80 }}>
            <div className="empty-glyph">
              <Icon name="pulse" size={20} />
            </div>
            <h3>Reading your projects</h3>
          </div>
        </div>
      ) : (
        <div className="ws">
          <ProjectsColumn />
          {project ? <Workspace project={project} /> : projects.length ? <div className="pj" /> : <NoProjects />}
        </div>
      )}

      {palette && <Palette />}
      {creating && <NewProject />}
      {skills && <Skills onClose={() => setSkills(false)} />}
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
