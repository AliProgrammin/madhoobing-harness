// Small marks the editor shows in many places: the file tag, the git letter, +/- counts.
import { tag } from './lang'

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
  up: '<path d="M3.5 10 8 5.5l4.5 4.5"/>',
  folder: '<path d="M1.8 4.2c0-.7.5-1.2 1.2-1.2h3l1.5 1.6H13c.7 0 1.2.5 1.2 1.2v5.9c0 .7-.5 1.2-1.2 1.2H3c-.7 0-1.2-.5-1.2-1.2z"/>',
  file: '<path d="M4 1.8h5l3 3v9.4H4z"/><path d="M9 1.8v3h3"/>',
  files: '<path d="M5.5 4.5V2h5l3 3v7h-3"/><path d="M2.5 4.5h5l3 3V14h-8z"/>',
  search: '<circle cx="7" cy="7" r="4.2"/><path d="m10.2 10.2 3.3 3.3"/>',
  x: '<path d="m4 4 8 8M12 4l-8 8"/>',
  check: '<path d="m3 8.5 3.2 3L13 4.5"/>',
  branch: '<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="4.5" cy="12.5" r="1.5"/><circle cx="11.5" cy="5.5" r="1.5"/><path d="M4.5 5v6M11.5 7c0 2.5-7 1.5-7 4"/>',
  split: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M8 2.5v11"/>',
  panel: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 9.5h12"/>',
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

/** Two letters for an agent's tag: "glowing-wibbling-flurry" is GW. */
export const initials = (agent: string): string =>
  agent
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
