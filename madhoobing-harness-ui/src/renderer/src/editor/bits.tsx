// Small marks the editor shows in many places: the file tag, the git letter, +/- counts.
import { tag } from './lang'
import type { Notice as Note } from './model'

export function FileTag({ path, binary = false }: { path: string; binary?: boolean }): React.JSX.Element {
  if (binary)
    return (
      <span className="ft ft-bin" aria-hidden="true">
        01
      </span>
    )
  const t = tag(path)
  return t ? (
    <span className={`ft ft-${t.cls}`} aria-hidden="true">
      {t.code}
    </span>
  ) : (
    <span className="ft ft-text" aria-hidden="true">
      <Ic name="file" size={13} />
    </span>
  )
}

const LABEL = { M: 'Changed since the last commit', A: 'New file, not committed', D: 'Deleted, not committed' }
export function Status({ code }: { code: 'M' | 'A' | 'D' }): React.JSX.Element {
  return (
    <span className={`gs ${code}`} title={LABEL[code]}>
      {code}
    </span>
  )
}

export function Stat({ plus, minus }: { plus: number; minus: number }): React.JSX.Element {
  return (
    <span className="stat">
      {(plus > 0 || !minus) && (
        <span className="p" title={`${plus} lines added`}>
          +{plus}
        </span>
      )}
      {minus > 0 && (
        <span className="m" title={`${minus} lines removed`}>
          −{minus}
        </span>
      )}
    </span>
  )
}

/** The icons of the mock, on its 16 grid. */
export const IC: Record<string, string> = {
  chev: '<path d="M6 3.5 10.5 8 6 12.5"/>',
  down: '<path d="M3.5 6 8 10.5 12.5 6"/>',
  left: '<path d="M10 3.5 5.5 8 10 12.5"/>',
  up: '<path d="M3.5 10 8 5.5l4.5 4.5"/>',
  folder: '<path d="M1.8 4.2c0-.7.5-1.2 1.2-1.2h3l1.5 1.6H13c.7 0 1.2.5 1.2 1.2v5.9c0 .7-.5 1.2-1.2 1.2H3c-.7 0-1.2-.5-1.2-1.2z"/>',
  file: '<path d="M4 1.8h5l3 3v9.4H4z"/><path d="M9 1.8v3h3"/>',
  newfile: '<path d="M12.500 6.500V4.800l-3-3H4v12.400h4"/><path d="M9 1.800v3h3"/><path d="M12 9.800v4.400M9.800 12h4.400"/>',
  newfolder: '<path d="M14.200 8V5.800c0-.7-.5-1.200-1.200-1.200H7.500L6 3H3c-.7 0-1.200.5-1.200 1.200v7.500c0 .7.5 1.200 1.200 1.200h5"/><path d="M12 9.800v4.400M9.800 12h4.400"/>',
  files: '<path d="M5.5 4.5V2h5l3 3v7h-3"/><path d="M2.5 4.5h5l3 3V14h-8z"/>',
  search: '<circle cx="7" cy="7" r="4.2"/><path d="m10.2 10.2 3.3 3.3"/>',
  x: '<path d="m4 4 8 8M12 4l-8 8"/>',
  check: '<path d="m3 8.5 3.2 3L13 4.5"/>',
  branch: '<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="4.5" cy="12.5" r="1.5"/><circle cx="11.5" cy="5.5" r="1.5"/><path d="M4.5 5v6M11.5 7c0 2.5-7 1.5-7 4"/>',
  one: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M5 6.2h6M5 9h6"/>',
  side: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M6 2.5v11"/>',
  spark: '<path d="m7 2 1.3 3.7L12 7l-3.700 1.300L7 12 5.700 8.300 2 7l3.700-1.300zM12.500 11v3M11 12.500h3"/>',
  split: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M8 2.5v11"/>',
  panel: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 9.5h12"/>',
  pencil: '<path d="M3 13l.7-2.900 7.100-7.100 2.200 2.200-7.100 7.100zM9.400 4.400l2.200 2.200"/>',
  play: '<path d="M5 3.5v9l7.5-4.5z"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1.2"/>',
  outline: '<path d="M2.5 4h11M5.5 8h8M5.5 12h8"/>',
  wrap: '<path d="M2.5 4h11M2.5 8h8.7a2 2 0 0 1 0 4H9m1.4-1.5L9 12l1.4 1.5M2.5 12H6"/>',
  more: '<circle cx="3.5" cy="8" r=".9"/><circle cx="8" cy="8" r=".9"/><circle cx="12.5" cy="8" r=".9"/>',
  undo: '<path d="M4 6.5h5.5a3 3 0 0 1 0 6H6M4 6.5 6.5 4M4 6.5 6.5 9"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/>',
  warn: '<path d="M8 2.2 14.2 13H1.8z"/><path d="M8 6.5v3M8 11.2v.2"/>',
  err: '<circle cx="8" cy="8" r="6"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',
  annotate: '<path d="M2.5 3.5h11a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H6.8l-3 2.3v-2.3H2.5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M5 7h6M5 9.3h4"/>',
}
export function Ic({ name, size = 14 }: { name: string; size?: number }): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: IC[name] ?? '' }}
    />
  )
}

/** A failure or a warning over the text, with the ways out. */
export function Notice({ notice }: { notice: Note }): React.JSX.Element {
  return (
    <div className={`g-notice ${notice.kind}`} role="alert">
      <span className="n-ic">
        <Ic name={notice.kind} size={15} />
      </span>
      <span className="n-text">
        <b>{notice.title}</b>
        <span>{notice.text}</span>
      </span>
      <span className="n-acts">
        {notice.actions.map((a) => (
          <button key={a.label} className={`btn btn-sm${a.primary ? ' btn-primary' : ''}`} onClick={a.run}>
            {a.label}
          </button>
        ))}
      </span>
    </div>
  )
}

/** Two letters for an agent's tag: "glowing-wibbling-flurry" is GW. */
export const initials = (agent: string): string =>
  agent
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
