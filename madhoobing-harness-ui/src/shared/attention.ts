import type { Attention, Project, ProjectState, Questions } from './types.js'

/** The question count of one project. */
export interface QuestionCount extends Questions {
  count: number
  /** The CLI is from before the question page: the count is its recorded waits. */
  old: boolean
}

/** The question count of a project: the cards of its question page plus the questions of the
 *  plan that waits for review on the same page. A CLI from before the question page has no
 *  `questions`: each of its `waiting` entries counts as an old question, so the project keeps
 *  its signal until its harness is updated. */
export function questionsOf(state: ProjectState | undefined): QuestionCount {
  if (state?.questions) return { ...state.questions, count: state.questions.open + (state.questions.plan?.questions ?? 0), old: false }
  return { open: 0, page: null, ready: false, readyAt: null, topics: [], count: state?.waiting?.length ?? 0, old: true }
}

/** The question page has something for the user: a card or a plan. */
export const hasQuestions = (q: QuestionCount): boolean => q.count > 0 || !!q.plan

/** "3 questions", "1 question", "A plan and 3 questions", "A plan to review", or "2 old
 *  questions" for a CLI from before the question page. */
export function questionLabel(q: Pick<QuestionCount, 'count' | 'old' | 'plan'>): string {
  const n = `${q.count} ${q.old ? 'old ' : ''}question${q.count === 1 ? '' : 's'}`
  if (q.plan) return q.count ? `A plan and ${n}` : 'A plan to review'
  return n
}

/** The separate chip of a plan review stays only where the question page does not show that
 *  plan: a CLI from before the plan was on the page (no `plan` field), or a review of a page
 *  that the CLI does not put there. */
export function planOutsidePage(state: ProjectState | undefined): boolean {
  if (!state?.review) return false
  const q = state.questions
  if (!q || !('plan' in q)) return true
  if (q.plan) return false
  return !!state.review.plan && state.review.plan !== q.page
}

/** The board and attention list describe the same project snapshot. The questions of a
 *  project are one row with a count, never one row for each question. */
export function attentionOf(projects: Project[], states: Record<string, ProjectState>): Attention[] {
  const out: Attention[] = []
  for (const p of projects) {
    const state = states[p.id]
    if (!state) continue
    if (state.agent === 'blocked') {
      const pane = state.panes.find((x) => x.state === 'blocked')
      out.push({
        id: `${p.id}:blocked`, projectId: p.id, kind: 'blocked',
        title: pane?.message || 'An agent is waiting on an answer',
        meta: `${p.name} · ${pane?.title ?? 'pane'} blocked`, ticket: state.next?.item ?? null,
      })
    }
    if (state.review) {
      out.push({
        id: `${p.id}:plan`, projectId: p.id, kind: 'plan', title: `Plan ready for review: ${state.review.title}`,
        meta: `${p.name} · plan review`, ticket: null, url: state.review.url || undefined,
        ...(state.review.plan ? { plan: state.review.plan } : {}),
        ...(state.review.startedAt ? { since: state.review.startedAt } : {}),
      })
    }
    for (const r of state.ready ?? []) {
      out.push({ id: `${p.id}:ready:${r.feature}:${r.at}`, projectId: p.id, kind: 'ready', title: `Ready to try: ${r.feature}`,
        meta: r.getTo ? `${p.name} · ${r.getTo}` : p.name, ticket: null, url: r.url ?? undefined, seenKey: `${r.feature}\n${r.at}` })
    }
    const q = questionsOf(state)
    if (hasQuestions(q)) {
      out.push({ id: `${p.id}:questions`, projectId: p.id, kind: 'question', title: questionLabel(q), meta: p.name, ticket: null,
        count: q.count, old: q.old, ready: q.ready, ...(q.page ? { plan: q.page } : {}), ...(q.readyAt ? { since: q.readyAt } : {}) })
    }
    // With the review gates off, a ticket in review is the agent's work, not the user's.
    if (!state.gates) continue
    for (const t of state.tickets.filter((t) => t.status === 'in-review')) {
      out.push({ id: `${p.id}:${t.id}`, projectId: p.id, kind: 'review', title: t.title,
        meta: `${p.name} · ${t.id} in review`, ticket: t.id })
    }
  }
  return out
}

/** The rows of one project that wait on the user apart from its questions and its plan
 *  review, which each have their own label: an agent that waits in its terminal, and a
 *  ticket in review with the review gates on. A ready feature is news, not a wait. */
export function waitsOnYou(project: Project, state: ProjectState | undefined): number {
  return state ? attentionOf([project], { [project.id]: state }).filter((a) => a.kind === 'blocked' || a.kind === 'review').length : 0
}
