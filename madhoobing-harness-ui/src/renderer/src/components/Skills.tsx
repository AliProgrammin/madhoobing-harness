import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'

interface Skill {
  name: string
  optional: boolean
  default: boolean
  installed: boolean
  summary: string
}

/** Skills, in the two places they mean something.
 *
 *  Without a project this is a preference: which optional skills a new project starts with.
 *  With one it is the project's own state, and every change shells `factory skills`, which
 *  rewrites that project's agreement - so ticking a box here really does change what its
 *  agents read.
 */
export function Skills({
  projectId,
  onClose,
}: {
  projectId?: string
  onClose: () => void
}): React.JSX.Element {
  const { say, load } = useStore()
  const [skills, setSkills] = useState<Skill[]>([])
  const [defaults, setDefaults] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState('')

  const refresh = async (): Promise<void> => {
    if (projectId) {
      const r = await window.harness.skills.of(projectId)
      if (r.ok) setSkills(r.data)
      else setFailed(r.error)
      return
    }
    const [all, chosen] = await Promise.all([
      window.harness.projects.skills(),
      window.harness.skills.defaults(),
    ])
    if (all.ok) setSkills(all.data.map((s) => ({ ...s, installed: false })))
    if (chosen.ok) setDefaults(chosen.data)
  }

  useEffect(() => {
    void refresh()
  }, [projectId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, busy])

  const toggle = async (s: Skill, on: boolean): Promise<void> => {
    if (!projectId) {
      const next = on ? [...defaults, s.name] : defaults.filter((n) => n !== s.name)
      setDefaults(next)
      await window.harness.skills.setDefaults(next)
      return
    }
    setBusy(s.name)
    const r = await window.harness.skills.set(projectId, s.name, on)
    setBusy('')
    if (!r.ok) return say(r.error)
    say(`${on ? 'Added' : 'Removed'} ${s.name} - ${r.data} rewritten`)
    await refresh()
    await load()
  }

  // A skill the agreement leans on is not a choice, so it is shown as the fixture it is.
  // A default-on skill (review-gates) starts on in every new project, so without a project
  // it is not a checkbox: the off switch lives inside each project.
  const optional = skills.filter((s) => s.optional && (projectId || !s.default))
  const fixed = skills.filter((s) => !s.optional)
  const preset = projectId ? [] : skills.filter((s) => s.optional && s.default)

  return (
    <div className="veil" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="palette" style={{ width: 'min(640px, 92vw)' }} role="dialog" aria-label="Skills">
        <div className="pal-input" style={{ gap: 10 }}>
          <Icon name="bolt" size={15} />
          <b style={{ flex: 1, fontSize: 14.5 }}>{projectId ? 'Skills in this project' : 'Skills for new projects'}</b>
          <span className="kbd">esc</span>
        </div>

        <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="dim3" style={{ fontSize: 12 }}>
            {projectId
              ? 'Each change rewrites this project’s agreement, so its agents read the same list.'
              : 'What a project starts with. Every project can still be changed afterwards.'}
          </div>

          {failed && (
            <div className="dim3" style={{ fontSize: 12, color: 'var(--fail)' }}>{failed}</div>
          )}

          {optional.length > 0 && (
            <div className="picks">
              {optional.map((s) => {
                const on = projectId ? s.installed : defaults.includes(s.name)
                return (
                  <label key={s.name} className="pick">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={busy === s.name}
                      onChange={(e) => void toggle(s, e.target.checked)}
                    />
                    <span>
                      <b>{s.name}</b>
                      <small>{busy === s.name ? 'Rewriting the agreement…' : s.summary || 'no summary'}</small>
                    </span>
                  </label>
                )
              })}
            </div>
          )}

          {preset.length > 0 && (
            <div>
              <div className="stat-k" style={{ marginBottom: 7 }}>On to start - turn off inside a project</div>
              <div className="picks">
                {preset.map((s) => (
                  <div key={s.name} className="pick" style={{ opacity: 0.62, cursor: 'default' }}>
                    <Icon name="bolt" size={12} />
                    <span>
                      <b>{s.name}</b>
                      <small>{s.summary || 'on in every new project'}</small>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {fixed.length > 0 && (
            <div>
              <div className="stat-k" style={{ marginBottom: 7 }}>Always on ({fixed.length})</div>
              <div className="picks">
                {fixed.map((s) => (
                  <div key={s.name} className="pick" style={{ opacity: 0.62, cursor: 'default' }}>
                    <Icon name="lock" size={12} />
                    <span>
                      <b>{s.name}</b>
                      <small>{s.summary || 'part of the working agreement'}</small>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
