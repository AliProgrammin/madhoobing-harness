// The rows of a colored diff (diffrows.ts): the line number, the + or -, and the line. The
// chat shows one edit with it, and the Diff panel one file.
import type { DiffRow } from './diffrows'

/** `numbered` false: the first line of the change is not known, so the rows show no numbers. */
export function DiffLines({ rows, label, numbered = true }: { rows: DiffRow[]; label: string; numbered?: boolean }): React.JSX.Element {
  return (
    <div className="mw-diff" role="table" aria-label={label}>
      {rows.map((r, i) =>
        r.type === 'gap' ? (
          <div key={i} className="mw-line gap" role="row">
            <span />
            <span />
            <code>{r.text || '...'}</code>
          </div>
        ) : (
          <div key={i} className={`mw-line ${r.type}`} role="row">
            <span>{numbered ? r.n : ''}</span>
            <span>{r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' '}</span>
            <code>{r.text || ' '}</code>
          </div>
        ),
      )}
    </div>
  )
}
