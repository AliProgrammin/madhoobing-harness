// Pure helpers for the native Harness Plannotator Review tab:
// - Parse a markdown plan into sections, Mermaid blocks, local diagram images, and interactive decisions.
// - Resolve relative asset URLs safely against the plan's assetsBaseUrl.
// - Format structured Markdown feedback from choices and inline comments.
import type { PlanComment, PlanDecision } from './types.js'

export interface DecisionOption {
  id: string
  label: string
  value: string
  description: string
  recommended: boolean
  checked: boolean
}

export type PlanBlock =
  | { kind: 'markdown'; id: string; text: string }
  | { kind: 'mermaid'; id: string; code: string; caption?: string }
  | { kind: 'diagram'; id: string; alt: string; src: string; caption?: string }
  | { kind: 'decision'; id: string; key: string; prompt: string; options: DecisionOption[] }

export interface PlanSection {
  id: string
  heading: string
  level: number
  blocks: PlanBlock[]
  raw: string
}

export interface ParsedPlan {
  title: string
  intro: string
  sections: PlanSection[]
  decisions: Array<{ id: string; key: string; prompt: string; section: string; options: DecisionOption[] }>
  diagramCount: number
  mermaidCount: number
}

const DECISION_SECTION_RE = /\b(decisions?|open questions?|questions?|choices?|options?|trade-?offs?)\b/i
const QUESTION_HEADING_RE = /^(?:Q\d+|D\d+|Decision\s+\d+|Question\s+\d+)(?:[:.\s—–-]+(.*))?$/i
const CHECKBOX_RE = /^[-*]\s+\[([ xX])\]\s+(.+)$/
const OPTION_BULLET_RE = /^(?:[-*]|\d+\.)\s+(?:\*\*([^*]+)\*\*(?:\s*(?:[:—–-]|\s+-)\s*(.*))?|\*\*([A-Z])\)\*\*\s*(.*)|([A-Z])\)\s+\*\*([^*]+)\*\*(?:\s*(?:[:—–-]|\s+-)\s*(.*))?)$/
const STANDALONE_IMAGE_RE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/
const DIAGRAM_EXT_RE = /\.(svg|png|jpe?g|webp|gif|avif)(?:[?#].*)?$/i

function slugify(text: string): string {
  const s = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'section'
}

/** Strip YAML frontmatter when present and return optional title + body. */
function stripFrontmatter(raw: string): { title: string; body: string } {
  const normalized = raw.replace(/\r\n?/g, '\n')
  if (!normalized.startsWith('---\n')) return { title: '', body: normalized }
  const end = normalized.indexOf('\n---', 4)
  if (end < 0) return { title: '', body: normalized }
  const after = normalized.slice(end + 4)
  if (after.length && after[0] !== '\n') return { title: '', body: normalized }
  const fm = normalized.slice(4, end)
  const titleMatch = fm.match(/^title:\s*(.+)$/m)
  const title = titleMatch ? titleMatch[1].trim().replace(/^["']|["']$/g, '') : ''
  return { title, body: after.replace(/^\n/, '') }
}

/** Extract a clean label, value, description and recommended flag from an option line. */
function parseOptionLine(rawText: string, index: number, checked: boolean): DecisionOption {
  const trimmed = rawText.trim()
  const recommended = /\(recommended\)|\brecommended\b/i.test(trimmed)
  let label = trimmed
  let description = ''

  const boldLead = trimmed.match(/^\*\*([^*]+)\*\*(?:\s*\(recommended\))?(?:\s*(?:[:—–-]|\s+-)\s*(.+))?$/i)
  if (boldLead) {
    label = boldLead[1].trim()
    description = (boldLead[2] ?? '').trim()
  } else {
    const split = trimmed.match(/^([^:—–-]{2,80}?)\s*(?:—|–|\s-\s|:\s)\s*(.+)$/)
    if (split) {
      label = split[1].trim()
      description = split[2].trim()
    }
  }

  const cleanLabel = label
    .replace(/\s*\(recommended\)\s*/gi, '')
    .replace(/^\*\*|\*\*$/g, '')
    .trim() || label
  return {
    id: `opt-${index + 1}`,
    label: cleanLabel,
    value: cleanLabel,
    description,
    recommended,
    checked,
  }
}

/** Derive a stable decision key like "Q1" from a heading or prompt text. */
function decisionKeyFrom(prompt: string, fallbackIndex: number, usedKeys: Set<string>): string {
  const code = prompt.match(/^(Q\d+|D\d+)\b/i)
  let base = code ? code[1].toUpperCase() : ''
  if (!base) {
    const cleaned = prompt
      .replace(/^#+\s*/, '')
      .replace(/^\*\*|\*\*$/g, '')
      .replace(/[:?]+$/, '')
      .trim()
    base = cleaned && cleaned.length <= 48 ? cleaned : `Q${fallbackIndex}`
  }
  let key = base
  let n = 2
  while (usedKeys.has(key)) {
    key = `${base}-${n++}`
  }
  usedKeys.add(key)
  return key
}

/** Parse the body of one section into markdown, mermaid, diagram, and decision blocks. */
function parseSectionBlocks(
  raw: string,
  sectionSlug: string,
  sectionHeading: string,
  usedKeys: Set<string>,
  counter: { decision: number; mermaid: number; diagram: number },
): PlanBlock[] {
  const lines = raw.split('\n')
  const blocks: PlanBlock[] = []
  let mdBuf: string[] = []
  let blockIdx = 0
  let currentSubheading = ''
  let inQuestion = false
  const inDecisionSection = DECISION_SECTION_RE.test(sectionHeading)

  const flushMd = (): void => {
    const text = mdBuf.join('\n').trim()
    if (text) {
      blocks.push({ kind: 'markdown', id: `${sectionSlug}-md-${++blockIdx}`, text })
    }
    mdBuf = []
  }

  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    // 1. Fenced code block (``` or ~~~). Keep non-mermaid fences intact as markdown so nothing inside is misparsed.
    const fence = trimmed.match(/^(`{3,}|~{3,})\s*([a-zA-Z0-9_-]*)(.*)$/)
    if (fence) {
      const marker = fence[1]
      const lang = (fence[2] || '').toLowerCase()
      const fenceLines: string[] = [line]
      i++
      while (i < lines.length) {
        fenceLines.push(lines[i])
        const closeRe = new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`)
        if (closeRe.test(lines[i])) {
          i++
          break
        }
        i++
      }
      if (lang === 'mermaid') {
        flushMd()
        const code = fenceLines.slice(1, fenceLines.length > 1 && /^\s*(`{3,}|~{3,})\s*$/.test(fenceLines[fenceLines.length - 1]) ? -1 : undefined).join('\n').trim()
        if (code) {
          counter.mermaid++
          blocks.push({
            kind: 'mermaid',
            id: `${sectionSlug}-mermaid-${counter.mermaid}`,
            code,
            ...(currentSubheading ? { caption: currentSubheading } : {}),
          })
        }
      } else {
        mdBuf.push(...fenceLines)
      }
      continue
    }

    // The fence lines of a `:::question` card are syntax of the review page, not text. The
    // options inside the card stay a decision picker, with the same key as before.
    if (/^:::question(?:-multi|-text)?$/.test(trimmed)) {
      inQuestion = true
      i++
      continue
    }
    if (inQuestion && trimmed === ':::') {
      inQuestion = false
      i++
      continue
    }

    // Track ### / #### subheadings to label decisions and diagrams cleanly.
    const sub = trimmed.match(/^#{3,4}\s+(.+?)\s*$/)
    if (sub) {
      currentSubheading = sub[1].trim()
      mdBuf.push(line)
      i++
      continue
    }

    // 2. Standalone image (e.g. ![Architecture](arch.svg))
    const imgMatch = trimmed.match(STANDALONE_IMAGE_RE)
    if (imgMatch && (DIAGRAM_EXT_RE.test(imgMatch[2]) || !/^https?:\/\//i.test(imgMatch[2]))) {
      flushMd()
      counter.diagram++
      blocks.push({
        kind: 'diagram',
        id: `${sectionSlug}-diagram-${counter.diagram}`,
        alt: imgMatch[1].trim() || imgMatch[2],
        src: imgMatch[2].trim(),
        ...(imgMatch[3] ? { caption: imgMatch[3].trim() } : currentSubheading ? { caption: currentSubheading } : {}),
      })
      i++
      continue
    }

    // 3. Interactive Decision Picker:
    //    (a) Checkbox list `- [ ] ...` anywhere
    //    (b) Bold/labeled option list inside a Decisions/Questions section or under a `### Q1...` subheading
    const isCheckbox = CHECKBOX_RE.test(trimmed)
    const isDecisionContext = inDecisionSection || QUESTION_HEADING_RE.test(currentSubheading)
    const isOptionBullet = !isCheckbox && isDecisionContext && OPTION_BULLET_RE.test(trimmed)

    if (isCheckbox || isOptionBullet) {
      const optionLines: Array<{ text: string; checked: boolean }> = []
      const start = i
      while (i < lines.length) {
        const cur = lines[i].trim()
        if (!cur) {
          // Allow single blank line between options if the next line continues the same list
          if (i + 1 < lines.length) {
            const nxt = lines[i + 1].trim()
            if ((isCheckbox && CHECKBOX_RE.test(nxt)) || (isOptionBullet && OPTION_BULLET_RE.test(nxt))) {
              i++
              continue
            }
          }
          break
        }
        if (isCheckbox) {
          const m = cur.match(CHECKBOX_RE)
          if (!m) break
          optionLines.push({ text: m[2], checked: m[1].toLowerCase() === 'x' })
        } else {
          if (!OPTION_BULLET_RE.test(cur)) break
          optionLines.push({ text: cur.replace(/^(?:[-*]|\d+\.)\s+/, ''), checked: false })
        }
        i++
      }

      // Need at least 2 options to render a decision picker (a single checkbox is usually a checklist item, unless in a question context)
      if (optionLines.length >= 2 || (isCheckbox && isDecisionContext && optionLines.length >= 1)) {
        // Check if the last non-empty line in mdBuf is the question prompt (e.g. `### Q1: ...` or `**Q1: ...**`)
        let prompt = currentSubheading || sectionHeading
        const nonEmpty = mdBuf.map((l, idx) => ({ l: l.trim(), idx })).filter((x) => x.l.length > 0)
        if (nonEmpty.length > 0) {
          const last = nonEmpty[nonEmpty.length - 1]
          const lastHeading = last.l.match(/^#{3,4}\s+(.+)$/)
          const lastBold = last.l.match(/^\*\*(.+?)\*\*\s*$/)
          if (lastHeading) {
            prompt = lastHeading[1].trim()
            mdBuf.splice(last.idx)
          } else if (lastBold && (QUESTION_HEADING_RE.test(lastBold[1]) || lastBold[1].endsWith('?'))) {
            prompt = lastBold[1].trim()
            mdBuf.splice(last.idx)
          }
        }
        flushMd()
        counter.decision++
        const key = decisionKeyFrom(prompt, counter.decision, usedKeys)
        const options = optionLines.map((o, idx) => parseOptionLine(o.text, idx, o.checked))
        blocks.push({
          kind: 'decision',
          id: `${sectionSlug}-decision-${counter.decision}`,
          key,
          prompt,
          options,
        })
        continue
      } else {
        // Rewind and emit as regular markdown
        for (let k = start; k < i; k++) mdBuf.push(lines[k])
        continue
      }
    }

    mdBuf.push(line)
    i++
  }

  flushMd()
  return blocks
}

/** Parse a markdown plan document into structured sections, diagrams, Mermaid blocks, and decisions. */
export function parsePlan(raw: string, fallbackTitle = 'Plan'): ParsedPlan {
  const { title: fmTitle, body } = stripFrontmatter(raw)
  const lines = body.split('\n')

  let title = fmTitle
  const introLines: string[] = []
  const rawSections: Array<{ heading: string; level: number; lines: string[] }> = []
  let active: { heading: string; level: number; lines: string[] } | null = null
  let inFence: { char: string; len: number } | null = null

  for (const line of lines) {
    const trimmed = line.trim()
    const fence = trimmed.match(/^(`{3,}|~{3,})/)
    if (fence) {
      if (!inFence) {
        inFence = { char: fence[1][0], len: fence[1].length }
      } else if (fence[1][0] === inFence.char && fence[1].length >= inFence.len && trimmed === inFence.char.repeat(trimmed.length)) {
        inFence = null
      }
      if (active) active.lines.push(line)
      else introLines.push(line)
      continue
    }

    if (!inFence) {
      if (!title && !active && /^#\s+(.+)$/.test(trimmed)) {
        title = trimmed.replace(/^#\s+/, '').trim()
        continue
      }
      const h2 = trimmed.match(/^##\s+(.+)$/)
      if (h2) {
        active = { heading: h2[1].trim(), level: 2, lines: [] }
        rawSections.push(active)
        continue
      }
    }

    if (active) active.lines.push(line)
    else introLines.push(line)
  }

  // The intro shows as text, so the fence lines of a question card leave it too.
  const intro = introLines.filter((l) => !/^:::(?:question(?:-multi|-text)?)?$/.test(l.trim())).join('\n').trim()
  const hadSections = rawSections.length > 0
  if (!hadSections) {
    rawSections.push({ heading: 'Overview', level: 2, lines: introLines })
  }

  const usedSlugs = new Set<string>()
  const usedKeys = new Set<string>()
  const counter = { decision: 0, mermaid: 0, diagram: 0 }
  const decisions: ParsedPlan['decisions'] = []

  const sections: PlanSection[] = rawSections.map((sec) => {
    const baseSlug = slugify(sec.heading)
    let id = baseSlug
    let n = 2
    while (usedSlugs.has(id)) id = `${baseSlug}-${n++}`
    usedSlugs.add(id)

    const rawBody = sec.lines.join('\n').trim()
    const blocks = parseSectionBlocks(rawBody, id, sec.heading, usedKeys, counter)
    for (const b of blocks) {
      if (b.kind === 'decision') {
        decisions.push({ id: b.id, key: b.key, prompt: b.prompt, section: sec.heading, options: b.options })
      }
    }
    return { id, heading: sec.heading, level: sec.level, blocks, raw: rawBody }
  })

  return {
    title: title || fallbackTitle,
    intro: hadSections ? intro : '',
    sections,
    decisions,
    diagramCount: counter.diagram,
    mermaidCount: counter.mermaid,
  }
}

/** Resolve a diagram or image src inside a plan against its assetsBaseUrl safely.
 *  Keeps relative paths within the project root URL (refusing traversal above it). */
export function resolvePlanAssetUrl(src: string, assetsBaseUrl: string): string | null {
  const cleanSrc = src.trim()
  if (!cleanSrc) return null
  if (/^(javascript|vbscript):/i.test(cleanSrc)) return null
  if (/^data:image\//i.test(cleanSrc)) return cleanSrc
  if (/^https?:\/\//i.test(cleanSrc)) return cleanSrc
  if (!assetsBaseUrl) return null

  const normalizedBase = assetsBaseUrl.endsWith('/') ? assetsBaseUrl : `${assetsBaseUrl}/`
  const marker = '/.factory/plans/'
  const markerIdx = normalizedBase.indexOf(marker)
  const projectBase = markerIdx >= 0 ? normalizedBase.slice(0, markerIdx + 1) : normalizedBase

  try {
    const target = cleanSrc.startsWith('.factory/')
      ? new URL(cleanSrc, projectBase)
      : new URL(cleanSrc, normalizedBase)
    // Never escape above the project root
    if (!target.href.startsWith(projectBase)) return null
    return target.href
  } catch {
    return null
  }
}

/** The answers of a question round, read from the stored feedback of the plan review page
 *  ("16 of 16 questions answered"). Null when the review is not a question round. */
export function answeredQuestions(feedback: string | null | undefined): { answered: number; total: number } | null {
  const m = /^(\d+) of (\d+) questions? answered\b/m.exec(feedback ?? '')
  return m ? { answered: Number(m[1]), total: Number(m[2]) } : null
}

/** The number of `:::question` blocks in a plan: each one is an answer card in the review page. */
export function questionBlockCount(content: string): number {
  return (content.match(/^:::question(?:-multi|-text)?[ \t]*$/gm) ?? []).length
}

/** Build structured Markdown feedback from review choices and inline comments. */
export function formatReviewFeedback(input: {
  title: string
  decision: PlanDecision
  choices: Record<string, string>
  comments: PlanComment[]
  summaryNote?: string
}): string {
  const lines: string[] = [
    '# Review Feedback',
    '',
    `- **Plan**: ${input.title || 'Plan'}`,
    `- **Decision**: ${input.decision === 'approved' ? 'Approved' : 'Changes requested'}`,
  ]

  const choiceEntries = Object.entries(input.choices).filter(([, v]) => typeof v === 'string' && v.trim().length > 0)
  if (choiceEntries.length > 0) {
    lines.push('', '## Decisions', '')
    for (const [key, value] of choiceEntries) {
      lines.push(`- **${key}**: ${value.trim()}`)
    }
  }

  const note = input.summaryNote?.trim()
  if (note) {
    lines.push('', '## Summary', '', note)
  }

  const validComments = input.comments.filter((c) => c.text.trim().length > 0)
  if (validComments.length > 0) {
    lines.push('', '## Comments', '')
    for (const c of validComments) {
      lines.push(`### ${c.section || 'General'}`, '')
      if (c.quote && c.quote.trim()) {
        const quoted = c.quote
          .trim()
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n')
        lines.push(quoted, '')
      }
      lines.push(c.text.trim(), '')
    }
  } else if (!note && choiceEntries.length === 0) {
    lines.push('', input.decision === 'approved' ? 'Approved with no additional comments.' : 'Changes requested.')
  }

  return lines.join('\n').trim() + '\n'
}
