// A new project, or the harness in a folder that exists. Every project gets the same harness.
import { useEffect, useState } from 'react'
import type { InstallPlan } from '@shared/types'
import { adoptMessage } from '@shared/ask'
import { toSlug } from '@shared/slug'
import { useStore } from '../store'
import { Icon } from '../icons'
import { useCover } from '../cover'
import { askOpenChat } from '../workspace/chats'
import './new-project.css'

const SLUG = /^[a-z0-9][a-z0-9-]*$/
/** In the browser there is no folder dialog: every project lives in the one projects folder of the
 *  server, and "existing" means a repository cloned into it from a URL. */
const GIT_URL = /^(https?:\/\/|ssh:\/\/|git@|file:\/\/)\S+$/
const short = (p: string): string => p.replace(/^\/Users\/[^/]+/, '~')

/** What the button does to an existing folder, and what the user reads before. */
const EXISTING: Record<InstallPlan['mode'], { button: string; busy: string; done: string }> = {
  new: { button: 'Add the harness', busy: 'Adding...', done: 'Harness added' },
  add: { button: 'Add the harness', busy: 'Adding...', done: 'Harness added' },
  move: { button: 'Move the project', busy: 'Moving...', done: 'Project moved' },
  update: { button: 'Add it to the list', busy: 'Adding...', done: 'Project added' },
}

export function NewProject(): React.JSX.Element {
  const { set, load, open, say, warn } = useStore()
  const web = window.harness.platform === 'web'
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [parent, setParent] = useState('')
  const [existing, setExisting] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<InstallPlan | null>(null)
  const [adopt, setAdopt] = useState(false)
  useCover()

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || busy) return
      e.stopPropagation()
      set('creating', false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [set, busy])

  useEffect(() => {
    // The web host answers with its one folder; nothing is asked of the user.
    if (web) void window.harness.projects.pickFolder('').then((r) => r.ok && r.data && setParent(r.data))
  }, [web])

  const fresh = mode === 'new'
  const valid = fresh ? !!parent && SLUG.test(name) : web ? GIT_URL.test(existing) : !!existing && !!plan
  /** Only a folder that gets the harness now can have notes in other places. */
  const old = !fresh && !web && (plan?.mode === 'add' || plan?.mode === 'move')
  const words = web ? { button: 'Clone it', busy: 'Cloning...', done: 'Project added' } : EXISTING[plan?.mode ?? 'add']

  const pick = async (): Promise<void> => {
    const res = await window.harness.projects.pickFolder(fresh ? 'Where should the project live?' : 'Which project should get the harness?')
    if (!res.ok || !res.data) return
    setError('')
    if (fresh) return setParent(res.data)
    setExisting(res.data)
    setPlan(null)
    const p = await window.harness.projects.plan(res.data)
    if (p.ok) setPlan(p.data)
    else setError(p.error)
  }

  const submit = async (): Promise<void> => {
    if (!valid || busy) return
    setBusy(true)
    setError('')
    const res = fresh ? await window.harness.projects.create(parent, name) : await window.harness.projects.init(existing)
    setBusy(false)
    if (!res.ok) return setError(res.error)
    const { project, steps } = 'project' in res.data ? res.data : { project: res.data, steps: [] }
    const failed = steps.filter((s) => !s.ok)
    set('creating', false)
    if (failed.length) warn(`Created ${name}, but this did not work: ${failed.map((f) => f.step).join(', ')}`)
    else say(fresh ? 'Project created' : words.done)
    await load()
    await open(project.id)
    if (!old || !adopt) return
    const refused = await askOpenChat(project.id, adoptMessage())
    if (refused) warn(`No agent started: ${refused} Write "Put my old notes in order" in the chat when it works.`)
    else say('An agent reads your old notes. Its page comes under "Needs you" when it is ready.')
  }

  const chosen = fresh ? parent : existing
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && !busy && set('creating', false)}>
      <form
        className="newp"
        role="dialog"
        aria-label="New project"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <h2>Add a project</h2>
        <div className="seg">
          <button type="button" aria-pressed={fresh} onClick={() => setMode('new')}>Start something new</button>
          <button type="button" aria-pressed={!fresh} onClick={() => setMode('existing')}>{web ? 'Clone a repository' : 'Use a folder that I have'}</button>
        </div>

        {!web && (
          <div>
            <span className="newp-label">{fresh ? 'Where it lives' : 'The folder'}</span>
            <button type="button" className="btn newp-folder" onClick={() => void pick()}>
              <Icon name="folder" size={13} />
              <span className="mono" data-empty={!chosen || undefined}>{chosen ? short(chosen) : 'Choose a folder'}</span>
              <span className="dim3">{chosen ? 'Change' : 'Browse'}</span>
            </button>
          </div>
        )}
        {fresh ? (
          <label>
            <span className="newp-label">Name</span>
            <input autoFocus value={name} placeholder="q3-launch" spellCheck={false} onChange={(e) => setName(toSlug(e.target.value))} />
            <small data-bad={(name && !SLUG.test(name)) || undefined}>
              {name && !SLUG.test(name)
                ? 'A name needs at least one letter or number.'
                : parent && name && !web
                  ? `The folder is ${short(parent)}/${name}`
                  : 'Lowercase letters, numbers and dashes. The app changes the rest as you type.'}
            </small>
          </label>
        ) : web ? (
          <label>
            <span className="newp-label">Git URL</span>
            <input autoFocus value={existing} placeholder="https://github.com/you/repo.git" spellCheck={false} onChange={(e) => setExisting(e.target.value.trim())} />
          </label>
        ) : null}

        <p>
          {fresh ? (
            <>The project starts with the harness in <code>.harness</code>, an <code>AGENTS.md</code>, a <code>docs</code> folder with <code>PRODUCT.md</code> and <code>MEMORY.md</code>, and Git.</>
          ) : plan?.mode === 'move' ? (
            <>This project has the old harness. {plan.slices.length ? `Its ${plan.slices.length} open ${plan.slices.length === 1 ? 'task becomes a slice' : 'tasks become slices'}, and the` : 'The'} old files go to a backup. Stop the agents in this project first.</>
          ) : plan?.mode === 'update' ? (
            <>This project already has the harness, so nothing in it changes.</>
          ) : (
            <>The harness goes in <code>.harness</code>. Your code and your README stay as they are. Your rules in <code>AGENTS.md</code> stay below the rules of the harness.</>
          )}
        </p>
        {old && (
          <label className="newp-adopt">
            <input type="checkbox" checked={adopt} onChange={(e) => setAdopt(e.target.checked)} />
            <span>
              Put my old notes in order
              <small>An agent reads the old notes, rules, plans and folders, and shows you one page with before and after. It moves files only after your yes, and it deletes nothing.</small>
            </span>
          </label>
        )}
        {error && <p className="newp-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="btn" onClick={() => set('creating', false)} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={!valid || busy}>{busy ? (fresh ? 'Creating...' : words.busy) : fresh ? 'Create project' : words.button}</button>
        </footer>
      </form>
    </div>
  )
}
