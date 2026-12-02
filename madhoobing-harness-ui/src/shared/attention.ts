import type { Attention, Project, ProjectState } from './types.js'

/** The board and attention list describe the same project snapshot. */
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
    for (const w of state.waiting ?? []) {
      const at = w.on.lastIndexOf(' - default: ')
      out.push({ id: `${p.id}:wait:${w.item}`, projectId: p.id, kind: 'question',
        title: at < 0 ? w.on : w.on.slice(0, at), default: at < 0 ? undefined : w.on.slice(at + 12),
        meta: `${p.name} · ${w.item}`, ticket: /^Q\d+$/.test(w.item) ? null : w.item,
        ...(w.since ? { since: w.since } : {}) })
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

/** The rows of one project that wait on the user: a ready feature is news, and a plan
 *  review has its own label. */
export function waitsOnYou(project: Project, state: ProjectState | undefined): number {
  return state ? attentionOf([project], { [project.id]: state }).filter((a) => a.kind !== 'ready' && a.kind !== 'plan').length : 0
}
