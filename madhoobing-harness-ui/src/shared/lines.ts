// The lines of a text as git counts them. The line break at the end of a text closes its last
// line; it does not start an empty one. A last line with no break carries NOEOL, so a text
// that only gains or loses its final break still differs, as it does for git. The renderer's
// diff and the host's revert both use these two functions, so they agree on every index.
export const NOEOL = '\u0000'

export function gitLines(text: string | null): string[] {
  if (text === null || text === '') return []
  const out = text.split('\n')
  if (out[out.length - 1] === '') out.pop()
  else out[out.length - 1] += NOEOL
  return out
}

export function joinLines(lines: string[]): string {
  if (!lines.length) return ''
  const open = lines[lines.length - 1].endsWith(NOEOL)
  return lines.map(shown).join('\n') + (open ? '' : '\n')
}

/** A line for a person to read: without the NOEOL mark. */
export const shown = (line: string): string => (line.endsWith(NOEOL) ? line.slice(0, -1) : line)
