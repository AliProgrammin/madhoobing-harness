// The short form of a ticket: what a person reads first. The CLI gives it with
// `show <id> --short --json`. A CLI from before that command gives nothing, so the app reads
// the same parts from the ticket file. The long parts fold away under "Details".
import type { Evidence, ProofFile, ShortTicket } from './types.js'

export interface ShortView {
  forWhom: string
  howToTry: string
  /** The goal of a ticket from before "For whom and why". Empty when that part exists. */
  goal: string
  doneWhen: { text: string; checked: boolean }[]
  want: 'screenshot' | 'video' | ''
  files: ProofFile[]
  /** The rest of the ticket: commits, hand-off notes, checks, steps. */
  details: string
}

/** The parts that the short form shows. Each other `##` part goes to Details. */
const SHORT = ['for whom and why', 'how to try it', 'done when', 'goal', 'evidence']
/** Text that the ticket template writes: a part with only this text is empty. */
const TEMPLATE = /^(one sentence on what has to become true\.?|something you can observe being true or false|another one)$/i

function sections(body: string): { head: string; text: string }[] {
  const parts = body.split(/^##[ \t]+(.+?)[ \t]*$/m)
  const out = [{ head: '', text: parts[0] }]
  for (let i = 1; i < parts.length; i += 2) out.push({ head: parts[i], text: parts[i + 1] ?? '' })
  return out
}

const named = (all: { head: string; text: string }[], name: string): string =>
  all.find((s) => s.head.trim().toLowerCase() === name)?.text.trim() ?? ''

const filled = (text: string): string => (TEMPLATE.test(text.trim()) ? '' : text)

function checklist(text: string): { text: string; checked: boolean }[] {
  return text.split('\n').flatMap((line) => {
    const m = /^\s*[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line)
    return m && !TEMPLATE.test(m[2]) ? [{ text: m[2], checked: m[1] !== ' ' }] : []
  })
}

export function kindOf(file: string): ProofFile['kind'] {
  if (/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(file)) return 'image'
  if (/\.(mp4|webm|mov|m4v)$/i.test(file)) return 'video'
  return 'other'
}

/** The short form from the CLI when it gives one, else from the ticket file and its
 *  evidence. Details is always the ticket file without the parts that the short form shows. */
export function shortView(body: string, cli: ShortTicket | null, evidence: Evidence[]): ShortView {
  const all = sections(body)
  const details = all
    .filter((s) => !SHORT.includes(s.head.trim().toLowerCase()))
    .map((s) => (s.head ? `## ${s.head}\n${s.text.trim()}` : s.text.trim()))
    .filter(Boolean)
    .join('\n\n')
  const forWhom = cli ? cli.forWhom : filled(named(all, 'for whom and why'))
  return {
    forWhom,
    howToTry: cli ? cli.howToTry : filled(named(all, 'how to try it')),
    goal: forWhom ? '' : filled(named(all, 'goal')),
    doneWhen: cli ? cli.doneWhen : checklist(named(all, 'done when')),
    // A CLI from before the short form has no proof request either.
    want: cli ? cli.proof.want : '',
    // The evidence of the ticket is proof too: each file shows one time.
    files: [
      ...(cli?.proof.files ?? []),
      ...evidence
        .filter((e) => !cli?.proof.files.some((f) => f.path === e.path))
        .map((e) => ({ path: e.path, kind: kindOf(e.path), exists: true, shows: e.note })),
    ],
    details,
  }
}
