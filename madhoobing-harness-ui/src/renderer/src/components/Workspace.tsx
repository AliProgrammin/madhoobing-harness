import { useEffect, useState } from 'react'
import { useStore, type Tab } from '../store'
import type { Handy, HandyNote } from '@shared/types'
import { Icon } from '../icons'
import { BoardPanel } from './BoardPanel'
import { ReviewPanel } from './ReviewPanel'
import { ArtifactsPanel } from './ArtifactsPanel'
import { FilesPanel } from './FilesPanel'
import { BrowserPanel } from './BrowserPanel'
import { Dock } from './Dock'
import { UpdateHarness } from './UpdateHarness'
import { SourceControl } from './SourceControl'
import { ChangesPanel, markAllChangesSeen, seenChangeIds } from './ChangesPanel'
import type { Project } from '@shared/types'
import { hasQuestions, questionLabel, questionsOf, waitsOnYou } from '@shared/attention'
import { ageText } from '@shared/notify'
import { useNow } from '../now'
import { storedFold, storeFold, type Fold } from '../fold'

/** The width under which a project is one column (styles.css, "the phone"). */
const NARROW = '(max-width:719px)'

const TABS: [Tab, string, string][] = [
  ['board', 'Board', 'board'],
  ['review', 'Review', 'review'],
  ['artifacts', 'Artifacts', 'art'],
  ['files', 'Files', 'file'],
  ['browser', 'Browser', 'globe'],
]

/** Projects whose "harness behind" question was answered this app run - either way. Asking
 *  again every time the workspace remounts would nag. "Not now" is kept on disk for that
 *  version and skips the question next launch too; an escape or a close is not, so a
 *  newer harness, or the next launch, asks again - the gap only widens while the app keeps
 *  shipping newer harnesses. */
const askedBehind = new Set<string>()

export function Workspace({ project }: { project: Project }): React.JSX.Element {
  const { tab, states, set, openReview, openQuestions, attention, asked, reveal } = useStore()
  const now = useNow()
  const state = states[project.id]
  // The wait that a notification opened: an agent that waits in its terminal, or a ticket in
  // review. It goes away with its wait, or on the x. Questions open their own page.
  const askedRow = attention.find((a) => a.id === asked && a.projectId === project.id && (a.kind === 'blocked' || a.kind === 'review'))
  const handy = state?.handy
  const [notes, setNotes] = useState(false)
  const [showChanges, setShowChanges] = useState(false)
  const [seenChanges, setSeenChanges] = useState<Set<string>>(() => seenChangeIds(project.id))
  // On a phone the terminal and the panel take turns; on the desktop this is never read.
  const [dock, setDock] = useState(false)
  const [source, setSource] = useState(false)
  const [folds, setFolds] = useState<Record<string, Fold>>({})
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches)
  useEffect(() => {
    const media = window.matchMedia(NARROW)
    const change = (): void => setNarrow(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  // One column has no side to fold into, so a narrow window ignores the saved fold.
  const fold = narrow ? null : project.id in folds ? folds[project.id] : storedFold(project.id)
  const setFold = (next: Fold): void => {
    storeFold(project.id, next)
    setFolds((f) => ({ ...f, [project.id]: next }))
  }
  useEffect(() => {
    setNotes(false)
    setShowChanges(false)
    setSource(false)
    setSeenChanges(seenChangeIds(project.id))
  }, [project.id])
  const show = (key: Tab): void => {
    set('tab', key)
    setDock(false)
  }
  // A click on a notification must show the question and the terminal with no more clicks:
  // a folded side opens, and a phone shows the panel.
  useEffect(() => {
    if (reveal !== project.id) return
    if (fold) setFold(null)
    setDock(false)
    set('reveal', null)
  }, [reveal, project.id])
  const open = (state?.tickets ?? []).filter((t) => t.status !== 'done').length
  const review = waitsOnYou(project, state)
  const questions = questionsOf(state)
  const changes = state?.changes ?? []
  const unseenChanges = changes.filter((c) => !seenChanges.has(c.id))
  const unreportedChanges = unseenChanges.filter((c) => !c.reported)
  const changesBadge = unreportedChanges.length > 0 ? unreportedChanges.length : unseenChanges.length

  // The embedded browser is a native view laid over this window, so it has to be told
  // to get out of the way the moment another panel is showing.
  useEffect(() => {
    if (tab !== 'browser') void window.harness.preview.hide(project.id)
  }, [tab, project.id])

  return (
    <div className="pj" data-show={dock ? 'dock' : 'panel'} data-source={source || undefined}>
      {fold === 'board' ? (
        <button className="fold-rail" title="Show the board" onClick={() => setFold(null)}>
          <Icon name="board" size={14} />
          <span>Board</span>
        </button>
      ) : (
      <div className="pj-main">
        <div className="tabs" role="tablist">
          <div className="tabs-in">
          {TABS.map(([key, label, icon]) => (
            <button
              key={key}
              className="tab"
              role="tab"
              aria-selected={tab === key}
              onClick={() => show(key)}
            >
              <Icon name={icon} size={13} />
              {label}
              {key === 'board' && open > 0 && <span className="badge">{open}</span>}
              {key === 'review' && state?.review && <span className="dot dot-wait" title={`Waiting: ${state.review.title}`} />}
            </button>
          ))}
          <div className="spacer" />
          {/* The queue, where the project can see it. The cards it points at are on the
              board, so pressing it goes there. */}
          {state?.review && (
            <span
              className="chip chip-live"
              title={`Plan ready for review: ${state.review.title}`}
              onClick={() => void openReview(project.id, state.review?.plan)}
              role="button"
            >
              <span className="dot dot-wait" />
              plan review
            </span>
          )}
          {hasQuestions(questions) && (
            <span
              className="chip chip-live chip-q"
              data-ready={questions.ready || undefined}
              title={questions.ready ? 'The agent has no more work that it can do with no answer.' : 'The agent continues with other work.'}
              onClick={() => void openQuestions(project.id)}
              role="button"
            >
              <span className={`dot ${questions.ready ? 'dot-q' : 'dot-idle'}`} />
              {questionLabel(questions)}
            </span>
          )}
          {review > 0 && (
            <span
              className="chip chip-live"
              title="Blocked agents and reviews waiting on you"
              onClick={() => show('board')}
              role="button"
            >
              <span className="dot dot-wait" />
              needs you {review}
            </span>
          )}
          {state?.next?.item && (
            <span className="chip" title={state.next.reason}>
              next {state.next.item}
            </span>
          )}
          <button
            className="tab changes-toggle"
            aria-pressed={showChanges}
            title="Recent behavior changes"
            onClick={() => setShowChanges(!showChanges)}
          >
            <Icon name="pulse" size={13} />
            <span>Changes</span>
            {changes.length > 0 && changesBadge > 0 && (
              <span className={`badge${unreportedChanges.length > 0 ? ' badge-hot' : ''}`}>{changesBadge}</span>
            )}
          </button>
          <button
            className="iconbtn"
            aria-pressed={notes}
            title="What you need to try this project"
            onClick={() => setNotes(!notes)}
          >
            <Icon name="inbox" size={14} />
          </button>
          <button
            className="iconbtn"
            title="Reveal in Finder"
            onClick={() => void window.harness.projects.reveal(project.id)}
          >
            <Icon name="folder" size={14} />
          </button>
          </div>
          <button className="iconbtn fold-btn" title="Fold the board" onClick={() => setFold('board')}>
            <Icon name="foldl" size={14} />
          </button>
          <button
            className="tab"
            title="Review before-and-after git changes in Interrogator"
            onClick={() => void useStore.getState().reviewInPlannotator(project.id)}
          >
            <Icon name="review" size={13} />
            <span>Diff</span>
          </button>
          <button className="tab source-toggle" aria-label="Toggle Source Control" title="Source Control" aria-pressed={source} onClick={() => setSource(!source)}>
            <Icon name="branch" size={14} /><span>Source</span>
          </button>
          {/* The switch a phone shows: the terminal in place of the panel, and back. */}
          <button className="tab tab-dock" aria-pressed={dock} onClick={() => setDock(!dock)}>
            <Icon name="term" size={13} />
            Terminal
          </button>
        </div>

        {showChanges && (
          <ChangesPanel
            changes={changes}
            projectId={project.id}
            seenIds={seenChanges}
            onMarkAllSeen={() => setSeenChanges(markAllChangesSeen(project.id, changes.map((c) => c.id)))}
            onClose={() => setShowChanges(false)}
          />
        )}

        {notes && handy && (
          <HandyPanel handy={handy} projectId={project.id} onClose={() => setNotes(false)} />
        )}

        {askedRow && (
          <div className="attn-card pj-asked" role="status">
            <span className="attn-icon">
              <Icon name={askedRow.kind === 'review' ? 'eye' : 'ask'} size={15} />
            </span>
            <span className="attn-body">
              <div className="attn-title">{askedRow.title}</div>
              {askedRow.default && <div className="attn-default">Default: {askedRow.default}</div>}
              <div className="attn-meta">
                <span className="attn-meta-text">{[askedRow.meta, ageText(askedRow.since, now)].filter(Boolean).join(' · ')}</span>
              </div>
            </span>
            <span className="attn-actions">
              <button className="iconbtn" title="Hide the question" aria-label="Hide the question" onClick={() => set('asked', null)}>
                <Icon name="x" size={14} />
              </button>
            </span>
          </div>
        )}

        <div className="pj-body">
          {tab === 'board' && <BoardPanel project={project} />}
          {tab === 'review' && <ReviewPanel project={project} />}
          {tab === 'artifacts' && <ArtifactsPanel project={project} />}
          {tab === 'files' && <FilesPanel project={project} />}
          {tab === 'browser' && <BrowserPanel project={project} />}
        </div>
      </div>
      )}
      {source && <SourceControl key={project.id} project={project} onClose={() => setSource(false)} />}
      {/* The dock waits for the answer: mounting it starts the session, and an update that
          lands after the agent read its files is an update the session never sees. */}
      <BehindGate project={project}>
        <Dock project={project} fold={fold} setFold={setFold} />
      </BehindGate>
    </div>
  )
}

/** An old harness is asked about at the door, once, in a modal the user cannot miss. The
 *  dock waits for the answer: mounting it starts the session, and an update that lands
 *  after the agent read its files is an update the session never sees. */
function BehindGate({
  project,
  children,
}: {
  project: Project
  children: React.ReactNode
}): React.JSX.Element {
  const { behind, load } = useStore()
  const [, force] = useState(0)
  const b = behind[project.id]
  const gate = !!b && !b.notNow && !askedBehind.has(project.id)

  if (!gate) return <>{children}</>
  return (
    <UpdateHarness
      project={project}
      behind={b}
      onClose={(why) => {
        askedBehind.add(project.id)
        force((n) => n + 1)
        if (why === 'updated') void load()
      }}
    />
  )
}

/** What a person needs to try the project, from the two files that hold it: `verify.md`
 *  (or `memory.md` in a project from before harness version 45) for the recipe, the urls and
 *  the account names, `credentials.md` for the values. One group per file, each
 *  named after its file, so a glance says what is committed and what never leaves this
 *  machine. It sits under the header rather than in a dialog, so it can stay open while you
 *  use the app. */
function HandyPanel({
  handy,
  projectId,
  onClose,
}: {
  handy: Handy
  projectId: string
  onClose: () => void
}): React.JSX.Element {
  const { say, warn, openInBrowser, openFile, refresh } = useStore()
  // Values stay behind dots until asked for. Copy hands over the real value either way.
  const [revealed, setRevealed] = useState(false)
  const notes = handy.notes.filter((n) => !n.local)
  const secrets = handy.notes.filter((n) => n.local)
  const copy = (text: string, what: string): void => {
    void navigator.clipboard.writeText(text)
    say(`Copied ${what}`)
  }
  const create = async (): Promise<void> => {
    const r = await window.harness.files.createCredentials(projectId)
    if (!r.ok) return warn(r.error)
    say('Created credentials.md')
    await refresh(projectId)
  }
  const rows = (list: HandyNote[], masked: boolean): React.JSX.Element[] =>
    list.map((n, i) =>
      n.heading ? (
        <div className="handy-sub" key={`${n.label}-${i}`}>
          {n.label}
        </div>
      ) : (
        <div className="handy-row" key={`${n.label}-${i}`}>
          <span className="handy-label">{n.label || 'note'}</span>
          <span className="handy-body mono" data-masked={masked || undefined}>
            {masked ? '••••••••••' : n.body}
          </span>
          {n.url && (
            <button className="btn btn-sm" onClick={() => void openInBrowser(n.url!, projectId)}>
              Open
            </button>
          )}
          <button className="btn btn-sm btn-ghost" onClick={() => copy(n.body, n.label || 'note')}>
            Copy
          </button>
        </div>
      ),
    )
  return (
    <div className="handy">
      <div className="handy-group">
        <div className="handy-head">
          <Icon name="inbox" size={13} />
          Try it yourself
          <span className="handy-file" title="Committed with the project">
            {handy.source}
          </span>
          <span className="rule" />
          <button className="btn-flat" onClick={() => void openFile(handy.source, projectId)}>
            Edit
          </button>
        </div>
        <div className="handy-in scroll">
          {notes.length ? (
            rows(notes, false)
          ) : handy.source === '.factory/verify.md' ? (
            <p className="handy-hint">
              Nothing here yet. This comes from the <code>Recipe</code> and the{' '}
              <code>Feature map</code> in verify.md.
            </p>
          ) : (
            <p className="handy-hint">
              Nothing here yet. Put a url or an account under <code>Try it yourself</code> in
              memory.md, one line each.
            </p>
          )}
        </div>
      </div>
      <div className="handy-group">
        <div className="handy-head">
          <Icon name="lock" size={13} />
          Credentials
          <span className="handy-file" title="Gitignored: yours, never committed">
            .factory/credentials.md · local
          </span>
          <span className="rule" />
          {secrets.some((n) => !n.heading) && (
            <button className="btn-flat" aria-pressed={revealed} onClick={() => setRevealed(!revealed)}>
              <Icon name="eye" size={12} />
              {revealed ? 'Mask' : 'Reveal'}
            </button>
          )}
          {handy.hasCredentials ? (
            <button className="btn-flat" onClick={() => void openFile('.factory/credentials.md', projectId)}>
              Edit
            </button>
          ) : (
            <button className="btn-flat" onClick={() => void create()}>
              Create credentials.md
            </button>
          )}
          <button className="btn-flat" onClick={onClose}>
            hide
          </button>
        </div>
        <div className="handy-in scroll">
          {secrets.length ? (
            rows(secrets, !revealed)
          ) : (
            <p className="handy-hint">
              Nothing here yet. Put a password in credentials.md as <code>label: value</code>, one
              line each. The file is gitignored and no agent reads it.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
