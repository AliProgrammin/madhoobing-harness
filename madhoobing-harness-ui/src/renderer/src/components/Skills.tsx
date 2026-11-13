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
  const { say, warn, load } = useStore()
  const [skills, setSkills] = useState<Skill[]>([])
  const [defaults, setDefaults] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState('')
  // What this project still says about a tool no installed skill sanctions, and the prompt
  // that fixes it. Read when the panel opens, not only after a toggle: a project that
  // drifted before anyone touched a box - or that still names a skill the harness has
  // since retired - never gets a toggle to hang the report off.
  const [drift, setDrift] = useState<{ skill: string; files: string[]; prompt: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const refresh = async (): Promise<void> => {
    if (projectId) {
      const [r, d] = await Promise.all([
        window.harness.skills.of(projectId),
        window.harness.skills.drift(projectId),
      ])
      if (r.ok) setSkills(r.data)
      else setFailed(r.error)
      if (d.ok && d.data.length) {
        setCopied(false)
        setDrift({ skill: d.data[0].skill, files: d.data[0].lingering, prompt: d.data[0].reconcile })
      }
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
    if (!r.ok) return warn(r.error)
    say(`${on ? 'Added' : 'Removed'} ${s.name} - ${r.data.agreement} rewritten`)
    // Removing a skill takes its words out of the agreement and out of nothing else. A
    // README step or a script header that still names its tool is what an agent reads when
    // it looks for how to do something, so it keeps using a skill this project turned off.
    if (r.data.reconcile && r.data.lingering?.length) {
      setCopied(false)
      setDrift({ skill: s.name, files: r.data.lingering, prompt: r.data.reconcile })
    }
    await refresh()
    await load()
  }

  const copyPrompt = async (): Promise<void> => {
    if (!drift) return
    try {
      await navigator.clipboard.writeText(drift.prompt)
      setCopied(true)
    } catch {
      warn('Could not reach the clipboard - select the prompt and copy it.')
    }
  }

  // A skill the agreement leans on is not a choice, so it is shown as the fixture it is.
  // A default-on skill starts on in every new project, so without a project it is not a
  // checkbox: the off switch lives inside each project. Nothing ships default-on today -
  // the review gates were the last, and they now start off - so this group is usually empty.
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
              : 'What a new project starts with. This does not reach a project you already have - open that project and use its own skills list.'}
          </div>

          {failed && (
            <div className="dim3" style={{ fontSize: 12, color: 'var(--fail)' }}>{failed}</div>
          )}

          {drift && (
            <div
              style={{
                border: '1px solid var(--warn, #8a6d1f)',
                borderRadius: 8,
                padding: '11px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 9,
              }}
            >
              <b style={{ fontSize: 12.5 }}>
                {drift.files.length} file{drift.files.length === 1 ? '' : 's'} still tell an agent to use {drift.skill}
              </b>
              <div className="dim3" style={{ fontSize: 11.5, lineHeight: 1.5 }}>
                The agreement no longer mentions it. These are the project&apos;s own words, so the
                harness will not rewrite them:
                <br />
                {drift.files.map((f) => (
                  <code key={f} style={{ marginRight: 8 }}>{f}</code>
                ))}
              </div>
              <textarea
                readOnly
                value={drift.prompt}
                onFocus={(e) => e.currentTarget.select()}
                style={{
                  width: '100%',
                  minHeight: 96,
                  resize: 'vertical',
                  fontFamily: 'inherit',
                  fontSize: 11,
                  lineHeight: 1.5,
                  background: 'transparent',
                  color: 'inherit',
                  border: '1px solid var(--line, #333)',
                  borderRadius: 6,
                  padding: 8,
                }}
              />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button type="button" onClick={() => void copyPrompt()}>
                  {copied ? 'Copied' : 'Copy the prompt'}
                </button>
                <button type="button" onClick={() => setDrift(null)}>Dismiss</button>
                <span className="dim3" style={{ fontSize: 11 }}>
                  Paste it into an agent in this project.
                </span>
              </div>
            </div>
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
