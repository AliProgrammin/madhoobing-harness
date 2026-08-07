import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { AgentState, Project } from '@shared/types'

const DOT: Record<AgentState, string> = {
  working: 'dot-work',
  blocked: 'dot-wait',
  idle: 'dot-idle',
  done: 'dot-work',
  unknown: 'dot-idle',
}
const LABEL: Record<AgentState, string> = {
  working: 'Working',
  blocked: 'Blocked',
  idle: 'Idle',
  done: 'Done',
  unknown: 'No agent',
}

/** herdr owns these processes. We read them, and switching projects here focuses a
 *  workspace rather than starting or stopping anything. */
export function Dock({ project }: { project: Project }): React.JSX.Element {
  const { states, herdrRunning, say, refresh } = useStore()
  const state = states[project.id]
  const panes = state?.panes ?? []
  const [active, setActive] = useState(0)
  const [text, setText] = useState('')
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const body = useRef<HTMLDivElement>(null)

  const pane = panes[Math.min(active, panes.length - 1)]

  useEffect(() => {
    if (!pane) return
    let live = true
    const pull = async (): Promise<void> => {
      const r = await window.harness.herdr.pane(pane.id)
      if (live && r.ok) setText(r.data)
    }
    void pull()
    const timer = setInterval(pull, 1200)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [pane?.id])

  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight
  }, [text])

  return (
    <aside className="dock">
      <div className="dock-head">
        <span className="dock-label">herdr</span>
        {panes.map((p, i) => (
          <button key={p.id} className="ptab" aria-selected={i === active} onClick={() => setActive(i)}>
            <span className={`dot ${DOT[p.state]}`} />
            {p.title.slice(0, 14)}
          </button>
        ))}
        <div className="spacer" />
        <button
          className="iconbtn"
          style={{ width: 22, height: 22 }}
          title="New pane in this project"
          onClick={async () => {
            const r = await window.harness.herdr.newPane(project.id)
            say(r.ok ? 'New pane opened' : r.error)
            await refresh(project.id)
          }}
        >
          <Icon name="plus" size={12} />
        </button>
      </div>

      <div className="term scroll" ref={body}>
        {!herdrRunning ? (
          <div className="empty" style={{ padding: '34px 16px' }}>
            <div className="empty-glyph">
              <Icon name="term" size={20} />
            </div>
            <h3>herdr is not running</h3>
            <p>
              Agents live in herdr so they survive this window closing. Start it in a terminal and
              this dock fills in.
            </p>
            <code style={{ font: '12px var(--f-mono)', color: 'var(--accent)' }}>herdr</code>
          </div>
        ) : !panes.length ? (
          <div className="empty" style={{ padding: '34px 16px' }}>
            <div className="empty-glyph">
              <Icon name="term" size={20} />
            </div>
            <h3>No workspace for {project.name}</h3>
            <p>One herdr workspace per project keeps each project&apos;s agents to itself.</p>
            <button
              className="btn btn-sm btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                const made = await window.harness.herdr.newPane(project.id)
                if (made.ok && made.data) await window.harness.herdr.startAgent(made.data, 'claude')
                setBusy(false)
                say(made.ok ? `claude started in ${project.name}` : made.error)
                await refresh(project.id)
              }}
            >
              {busy ? 'Starting…' : 'Start an agent here'}
            </button>
          </div>
        ) : (
          text || 'Reading the pane…'
        )}
      </div>

      {pane && (
        <form
          className="dock-say"
          onSubmit={async (e) => {
            e.preventDefault()
            const said = prompt.trim()
            if (!said) return
            setPrompt('')
            const res = await window.harness.herdr.send(pane.id, said)
            if (!res.ok) say(res.error)
          }}
        >
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Say something to ${pane.title}…`}
            spellCheck={false}
          />
          <button className="btn btn-sm btn-primary" type="submit" disabled={!prompt.trim()}>
            <Icon name="send" size={12} />
          </button>
        </form>
      )}

      <div className="dock-foot">
        {pane && <span className={`dot ${DOT[pane.state]}`} />}
        <span>{pane ? LABEL[pane.state] : herdrRunning ? 'No panes' : 'herdr offline'}</span>
        <span className="spacer" />
        <span>{project.name}</span>
      </div>
    </aside>
  )
}
