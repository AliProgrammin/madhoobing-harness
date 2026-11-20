import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { KIND_COLORS } from '@shared/types'
import { toSlug } from '@shared/slug'

/** The kinds the harness ships vocabulary for. A project declares its own in
 *  `.factory/memory.md`, so this list grows by shipping a harness, not by branching here. */
const KINDS: [string, string, string][] = [
  ['develop', 'Develop', 'software, with a board and checks'],
  ['market', 'Market', 'all marketing activities'],
  ['finance', 'Finance', 'models, forecasts and reporting'],
  ['people', 'People', 'hiring, onboarding and process'],
]

const SLUG = /^[a-z0-9][a-z0-9-]*$/

type Mode = 'new' | 'existing'

/** In the browser there is no folder dialog: every project lives in the server's one
 *  projects folder, and "existing" means a repository cloned into it from a URL. */
const GIT_URL = /^(https?:\/\/|ssh:\/\/|git@|file:\/\/)\S+$/

export function NewProject(): React.JSX.Element {
  const { set, load, open, say, warn } = useStore()
  const WEB = window.harness.platform === 'web'
  const [mode, setMode] = useState<Mode>('new')
  const [parent, setParent] = useState<string | null>(null)
  const [existing, setExisting] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState('develop')
  // Optional skills come from the harness itself, so one added there needs no change here.
  // Each is off until ticked: a skill a project has not got must not be in its agreement.
  // A default-on skill (review-gates) is not offered - every new project starts with it,
  // and the switch to turn it off lives in the project's own Skills dialog.
  const [skills, setSkills] = useState<{ name: string; optional: boolean; default: boolean; summary: string }[]>([])
  const [wanted, setWanted] = useState<string[]>([])
  const [catalogReady, setCatalogReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation()
        set('creating', false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [set, busy])

  const short = (p: string): string => p.replace(/^\/Users\/[^/]+/, '~')
  useEffect(() => {
    const template = kind === 'market' ? 'marketing' : 'basic'
    setCatalogReady(false)
    setSkills([])
    setWanted([])
    let current = true
    void Promise.all([window.harness.projects.skills(template), window.harness.skills.defaults()]).then(([catalog, defaults]) => {
      if (!current) return
      const available = catalog.ok ? catalog.data.filter((s) => s.optional && !s.default) : []
      setSkills(available)
      if (defaults.ok && catalog.ok) {
        const names = new Set(catalog.data.map((s) => s.name))
        setWanted(defaults.data.filter((name) => names.has(name)))
      }
      setCatalogReady(true)
    })
    return () => {
      current = false
    }
  }, [kind])

  useEffect(() => {
    // The web host answers with its one folder; nothing is asked of the user.
    if (WEB) void window.harness.projects.pickFolder('').then((r) => r.ok && r.data && setParent(r.data))
  }, [])

  const valid =
    mode === 'new' ? !!parent && SLUG.test(name) : WEB ? GIT_URL.test(existing ?? '') : !!existing

  const pick = async (): Promise<void> => {
    const res = await window.harness.projects.pickFolder(
      mode === 'new' ? 'Where should the project live?' : 'Which project should get the harness?',
    )
    if (!res.ok || !res.data) return
    if (mode === 'new') setParent(res.data)
    else setExisting(res.data)
    setError(null)
  }

  const submit = async (): Promise<void> => {
    if (!valid || busy) return
    setBusy(true)
    setError(null)

    // Taking over a repository that already exists: init writes alongside its files and
    // leaves anything already there alone, so this is safe to run on real work.
    if (mode === 'existing') {
      setStep(WEB ? 'Cloning, then adding the harness if it has none…' : 'Adding the harness, leaving your files alone…')
      const res = await window.harness.projects.init(existing!, kind, wanted)
      setBusy(false)
      setStep('')
      if (!res.ok) return setError(res.error)
      set('creating', false)
      say(
        res.data.skipped.length
          ? `Harness added. ${res.data.skipped.length} file${res.data.skipped.length === 1 ? '' : 's'} already there, left alone`
          : `Harness added - ask the agent for the ${kind === 'market' ? 'marketing-setup' : 'adopt'} skill next`,
      )
      await load()
      return void open(res.data.project.id)
    }

    setStep('Scaffolding, installing and setting up git…')
    const res = await window.harness.projects.create(parent!, name, kind, wanted)
    setBusy(false)
    setStep('')
    if (!res.ok) return setError(res.error)
    const failed = res.data.steps.filter((s) => !s.ok)
    set('creating', false)
    if (failed.length) warn(`Created ${name}, but ${failed.map((f) => f.step).join(' and ')} failed`)
    else say(`Created ${name} — ready to work in`)
    await load()
    await open(res.data.project.id)
  }

  return (
    <div className="veil" onClick={(e) => e.target === e.currentTarget && !busy && set('creating', false)}>
      <div className="palette" style={{ width: 'min(580px, 92vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }} role="dialog" aria-label="New project">
        <div className="pal-input" style={{ gap: 10, flex: 'none' }}>
          <Icon name="plus" size={15} />
          <b style={{ flex: 1, fontSize: 14.5 }}>Add a project</b>
          <span className="kbd">esc</span>
        </div>

        <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', minHeight: 0 }}>
          <div className="seg">
            <button
              style={{ flex: 1, justifyContent: 'center' }}
              aria-pressed={mode === 'new'}
              onClick={() => setMode('new')}
            >
              Start something new
            </button>
            <button
              style={{ flex: 1, justifyContent: 'center' }}
              aria-pressed={mode === 'existing'}
              onClick={() => setMode('existing')}
            >
              {WEB ? 'Clone a repository' : 'Take over an existing one'}
            </button>
          </div>

          {WEB && mode === 'existing' ? (
          <div>
            <div className="stat-k" style={{ marginBottom: 7 }}>Git URL</div>
            <input
              autoFocus
              value={existing ?? ''}
              placeholder="https://github.com/you/repo.git"
              spellCheck={false}
              onChange={(e) => setExisting(e.target.value.trim())}
              onKeyDown={(e) => e.key === 'Enter' && void submit()}
              style={{
                width: '100%',
                height: 32,
                borderRadius: 'var(--r-md)',
                border: '1px solid var(--line)',
                background: 'var(--bg)',
                padding: '0 11px',
                font: '13px var(--f-mono)',
                outline: 'none',
              }}
            />
          </div>
          ) : WEB ? null : (
          <div>
            <div className="stat-k" style={{ marginBottom: 7 }}>
              {mode === 'new' ? 'Where it lives' : 'The project'}
            </div>
            <button
              className="btn"
              onClick={() => void pick()}
              style={{ width: '100%', justifyContent: 'flex-start', height: 32 }}
            >
              <Icon name="folder" size={13} />
              <span
                className="mono"
                style={{
                  flex: 1,
                  textAlign: 'left',
                  fontSize: 11.5,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color: (mode === 'new' ? parent : existing) ? 'var(--text)' : 'var(--text-3)',
                }}
              >
                {mode === 'new'
                  ? parent
                    ? short(parent)
                    : 'Choose the folder to put it in…'
                  : existing
                    ? short(existing)
                    : 'Choose the repository to add the harness to…'}
              </span>
              <span className="dim3">{(mode === 'new' ? parent : existing) ? 'Change' : 'Browse'}</span>
            </button>
          </div>
          )}

          {mode === 'new' ? (
          <div>
            <div className="stat-k" style={{ marginBottom: 7 }}>Name</div>
            <input
              autoFocus
              value={name}
              placeholder="q3-launch"
              spellCheck={false}
              onChange={(e) => setName(toSlug(e.target.value))}
              onKeyDown={(e) => e.key === 'Enter' && void submit()}
              style={{
                width: '100%',
                height: 32,
                borderRadius: 'var(--r-md)',
                border: '1px solid var(--line)',
                background: 'var(--bg)',
                padding: '0 11px',
                font: '13px var(--f-mono)',
                outline: 'none',
              }}
            />
            <div
              className="dim3"
              style={{ fontSize: 11.5, marginTop: 6, ...(name && !SLUG.test(name) ? { color: 'var(--fail)' } : {}) }}
            >
              {name && !SLUG.test(name)
                ? 'A name needs at least one letter or number.'
                : parent && name && !WEB
                  ? `Lands at ${parent.replace(/^\/Users\/[^/]+/, '~')}/${name}`
                  : 'Lowercase letters, numbers and dashes - anything else is fixed as you type.'}
            </div>
          </div>
          ) : (
            <div className="dim3" style={{ fontSize: 12, lineHeight: 1.6 }}>
              The harness goes in alongside what is already there:{' '}
              <code style={{ fontFamily: 'var(--f-mono)' }}>.factory/</code>,{' '}
              <code style={{ fontFamily: 'var(--f-mono)' }}>AGENTS.md</code> and the skills. Any file
              the project already has is left exactly as it is. Afterwards, ask the agent for the{' '}
              <b style={{ color: 'var(--text-2)' }}>{kind === 'market' ? 'marketing-setup' : 'adopt'}</b> skill to {kind === 'market'
                ? 'set up the marketing context and plan.'
                : 'turn its existing plans and todos into tickets.'}
            </div>
          )}

          <div>
            <div className="stat-k" style={{ marginBottom: 7 }}>Harness</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {KINDS.map(([id, label, sub]) => (
                <button
                  key={id}
                  className="btn"
                  aria-pressed={kind === id}
                  onClick={() => setKind(id)}
                  style={{
                    height: 'auto',
                    padding: '9px 10px',
                    alignItems: 'flex-start',
                    flexDirection: 'column',
                    gap: 3,
                    borderColor: kind === id ? 'var(--accent-line)' : 'var(--line)',
                    background: kind === id ? 'var(--accent-bg)' : 'var(--surface)',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600 }}>
                    <span className="swatch" style={{ background: KIND_COLORS[id] }} />
                    {label}
                  </span>
                  <span className="dim3" style={{ fontSize: 11, fontWeight: 400 }}>
                    {sub}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {skills.length > 0 && (
            <div>
              <div className="stat-k" style={{ marginBottom: 7 }}>Extras</div>
              <div className="picks" style={{ maxHeight: 190, overflowY: 'auto', paddingRight: 4 }}>
                {skills.map((s) => (
                  <label key={s.name} className="pick">
                    <input
                      type="checkbox"
                      checked={wanted.includes(s.name)}
                      onChange={(e) =>
                        setWanted((w) =>
                          e.target.checked ? [...w, s.name] : w.filter((n) => n !== s.name),
                        )
                      }
                    />
                    <span>
                      <b>{s.name}</b>
                      <small>{s.summary}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div
              style={{
                color: 'var(--fail)',
                fontSize: 12.5,
                background: '#FF5C5C14',
                border: '1px solid #FF5C5C40',
                borderRadius: 'var(--r-md)',
                padding: '9px 11px',
              }}
            >
              {error}
            </div>
          )}

          {busy && step && (
            <div className="dim3" style={{ fontSize: 12 }}>
              {step}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost" onClick={() => set('creating', false)} disabled={busy}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={() => void submit()} disabled={!valid || busy || !catalogReady}>
              {busy
                ? mode === 'new'
                  ? 'Creating…'
                  : WEB
                    ? 'Cloning…'
                    : 'Adding…'
                : mode === 'new'
                  ? 'Create project'
                  : WEB
                    ? 'Clone it'
                    : 'Add the harness'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
