// What a person needs to try a slice: its steps, what must be true, and its evidence. All of it comes
// from the slice file.

export interface ProofFile {
  /** Relative to the project. */
  path: string
  kind: 'image' | 'video' | 'other'
  shows: string
}

export interface TryView {
  /** Markdown. Empty when the slice has no steps. */
  steps: string
  /** The table of acceptance examples, as Markdown. */
  examples: string
  doneWhen: { text: string; checked: boolean }[]
  files: ProofFile[]
  /** Evidence that names no file. */
  notes: string[]
}

export function tryView(body: string): TryView {
  const parts = body.split(/^##[ \t]+(.+?)[ \t]*$/m)
  const section = (...names: string[]): string => {
    for (let i = 1; i < parts.length; i += 2) if (names.includes(parts[i].toLowerCase()) && parts[i + 1].trim()) return parts[i + 1].trim()
    return ''
  }
  const lines = section('evidence').split('\n').flatMap((l) => /^- (?:\d{4}-\d{2}-\d{2} )?(.+?)\s*$/.exec(l)?.[1] ?? [])
  const files: ProofFile[] = []
  const notes: string[] = []
  for (const line of lines) {
    const m = /^`?((?:[\w@.-]+\/)*[\w@.-]+\.[a-z]\w{1,4})`?(?: - (.*))?$/i.exec(line)
    if (m) files.push({ path: m[1], kind: kindOf(m[1]), shows: m[2] ?? '' })
    else notes.push(line)
  }
  return {
    steps: section('how to try it', 'try it'),
    examples: section('acceptance examples'),
    doneWhen: section('done when').split('\n').flatMap((line) => {
      const m = /^\s*[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line)
      return m ? [{ text: m[2], checked: m[1] !== ' ' }] : []
    }),
    files,
    notes,
  }
}

function kindOf(file: string): ProofFile['kind'] {
  if (/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(file)) return 'image'
  if (/\.(mp4|webm|mov|m4v)$/i.test(file)) return 'video'
  return 'other'
}

/** An evidence file that shows as text: a log, a report or a note. */
export function textProof(file: string): boolean {
  return /\.(log|txt|md|json|out|csv)$/i.test(file)
}
