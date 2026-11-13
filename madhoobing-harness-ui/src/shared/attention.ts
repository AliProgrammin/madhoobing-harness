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
      out.push({ id: `${p.id}:plan`, projectId: p.id, kind: 'plan', title: `Plan ready for review: ${state.review.title}`,
        meta: `${p.name} · plan review`, ticket: null, url: state.review.url })
    }
    for (const t of state.tickets.filter((t) => t.status === 'in-review')) {
      out.push({ id: `${p.id}:${t.id}`, projectId: p.id, kind: 'review', title: t.title,
        meta: `${p.name} · ${t.id} in review`, ticket: t.id })
    }
  }
  return out
}
