import { useState } from 'react'
import type { Handy, HandyNote } from '@shared/types'
import { Icon } from '../icons'
import { useStore } from '../store'

const README = 'README.md'
const CREDENTIALS = '.harness/local/credentials.md'

/** What a person needs to try the project, from the two files that hold it: the Commands of README.md,
 *  and the logins that stay on this computer. One group per file, each named after its file, so a glance
 *  says what Git has and what never leaves this machine. It stays open while you use the app. */
export function HandyPanel({ handy, projectId, onClose }: { handy: Handy; projectId: string; onClose: () => void }): React.JSX.Element {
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
          <Icon name="term" size={13} />
          Commands
          <span className="handy-file" title="Git has this file">{README}</span>
          <span className="rule" />
          <button className="btn-flat" onClick={() => void openFile(README, projectId, 1)}>Edit</button>
        </div>
        <div className="handy-in scroll">
          {notes.length ? rows(notes, false) : (
            <p className="handy-hint">
              Nothing here yet. Put how to run the project under <code>Commands</code> in README.md, one line each.
            </p>
          )}
        </div>
      </div>
      <div className="handy-group">
        <div className="handy-head">
          <Icon name="lock" size={13} />
          Logins
          <span className="handy-file" title="Git ignores this file: it stays on this computer">{CREDENTIALS}</span>
          <span className="rule" />
          {secrets.some((n) => !n.heading) && (
            <button className="btn-flat" aria-pressed={revealed} onClick={() => setRevealed(!revealed)}>
              <Icon name="eye" size={12} />
              {revealed ? 'Hide values' : 'Show values'}
            </button>
          )}
          {handy.hasCredentials ? (
            <button className="btn-flat" onClick={() => void openFile(CREDENTIALS, projectId, 1)}>Edit</button>
          ) : (
            <button className="btn-flat" onClick={() => void create()}>Create the file</button>
          )}
          <button className="btn-flat" onClick={onClose}>Close</button>
        </div>
        <div className="handy-in scroll">
          {secrets.length ? rows(secrets, !revealed) : (
            <p className="handy-hint">
              Nothing here yet. Write each login as <code>label: value</code>, one line each. The file stays on this computer, and no agent reads it.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
