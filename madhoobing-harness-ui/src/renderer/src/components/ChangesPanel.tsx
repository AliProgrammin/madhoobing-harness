import { Icon } from '../icons'
import { useStore } from '../store'
import type { ChangeEntry, ChangeStatus } from '@shared/types'

const seenKey = (projectId: string): string => `changesSeen:${projectId}`

/** Which change entries this user marked as seen in the UI. Stored per project in
 *  localStorage so nothing writes into `.factory/`. */
export function seenChangeIds(projectId: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(seenKey(projectId)) || '[]')
    return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [])
  } catch {
    return new Set()
  }
}

export function markAllChangesSeen(projectId: string, ids: string[]): Set<string> {
  const merged = new Set([...seenChangeIds(projectId), ...ids])
  try {
    localStorage.setItem(seenKey(projectId), JSON.stringify([...merged]))
  } catch {
    /* ignore storage quota errors */
  }
  return merged
}

/** Return the first valid http/https URL embedded in `where`, or null. */
export function extractUrl(where: string): string | null {
  const match = where.match(/https?:\/\/[^\s)>`]+/i)
  if (!match) return null
  const cleaned = match[0].replace(/[.,;:!?]+$/, '')
  try {
    const u = new URL(cleaned)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

/** Format an ISO or YYYY-MM-DD date as a short relative or calendar label. */
export function formatShortDate(date: string, now = Date.now()): string {
  const trimmed = date.trim()
  if (!trimmed) return ''
  const parsed = Date.parse(trimmed)
  if (Number.isNaN(parsed)) return trimmed
  const diffMs = now - parsed
  const hasTime = trimmed.includes('T') || /\d{2}:\d{2}/.test(trimmed)
  if (hasTime && diffMs >= 0 && diffMs < 7 * 24 * 60 * 60 * 1000) {
    const mins = Math.floor(diffMs / 60_000)
    if (mins < 1) return 'just now'
    if (mins < 60) return `${mins}m ago`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24) return `${hrs}h ago`
    return `${Math.floor(hrs / 24)}d ago`
  }
  const d = new Date(parsed)
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear()
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  })
}

const STATUS_LABEL: Record<ChangeStatus, string> = {
  live: 'Live',
  built: 'Built',
  blocked: 'Blocked',
}

export function ChangesPanel({
  changes,
  projectId,
  seenIds,
  onMarkAllSeen,
  onClose,
}: {
  changes: ChangeEntry[]
  projectId: string
  seenIds: Set<string>
  onMarkAllSeen: () => void
  onClose: () => void
}): React.JSX.Element {
  const openInBrowser = useStore((s) => s.openInBrowser)
  const unseenCount = changes.filter((c) => !seenIds.has(c.id)).length

  return (
    <section className="changes-panel" aria-label="What changed">
      <div className="changes-head">
        <Icon name="pulse" size={13} />
        <span>What changed</span>
        {changes.length > 0 && <span className="changes-file">.factory/changes.json</span>}
        <span className="rule" />
        {unseenCount > 0 && (
          <button className="btn-flat" onClick={onMarkAllSeen}>
            <Icon name="check" size={12} />
            Mark all seen
          </button>
        )}
        <button className="btn-flat" onClick={onClose}>
          hide
        </button>
      </div>
      <div className="changes-list scroll">
        {changes.length === 0 ? (
          <p className="changes-hint">
            No recorded behavior changes yet. Entries written to <code>.factory/changes.json</code> appear here live.
          </p>
        ) : (
          changes.map((entry) => {
            const url = extractUrl(entry.where)
            const unseen = !seenIds.has(entry.id)
            const shortDate = formatShortDate(entry.date)
            return (
              <div className="change-row" key={entry.id} data-unseen={unseen || undefined}>
                <span className={`change-pill is-${entry.status}`}>{STATUS_LABEL[entry.status]}</span>
                <div className="change-body">
                  <div className="change-top">
                    <span className="change-title">{entry.title}</span>
                    {shortDate && (
                      <span className="change-date mono" title={entry.date}>
                        {shortDate}
                      </span>
                    )}
                  </div>
                  {entry.behavior && entry.behavior !== entry.title && (
                    <p className="change-desc">{entry.behavior}</p>
                  )}
                  {entry.where && (
                    <div className="change-where-row">
                      {url ? (
                        <button
                          className="change-link mono"
                          title={`Open ${url}`}
                          onClick={() => void openInBrowser(url, projectId)}
                        >
                          <Icon name="external" size={11} />
                          <span>{entry.where}</span>
                        </button>
                      ) : (
                        <span className="change-where mono">{entry.where}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </section>
  )
}
