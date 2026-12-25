// The three parts of the workspace: the projects, the chat and the stage. The user folds each
// part to a narrow strip and drags them into another order. The chat part shows the chat or the
// Herdr terminal of the project. One choice for all projects, saved by the page. Pure, so the
// tests use the same rules.

export const PARTS = ['rail', 'chat', 'stage'] as const
export type PartId = (typeof PARTS)[number]

export const PART_LABEL: Record<PartId, string> = { rail: 'Projects', chat: 'Chat', stage: 'Tools' }

export interface Parts {
  /** From left to right. */
  order: PartId[]
  folded: PartId[]
  chatTab: 'chat' | 'terminal'
}

export const defaultParts = (): Parts => ({ order: [...PARTS], folded: [], chatTab: 'chat' })

/** Saved parts, checked. What is not valid takes its default. */
export function partsFrom(raw: unknown): Parts {
  const base = defaultParts()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Partial<Record<keyof Parts, unknown>>
  const order = Array.isArray(r.order) && r.order.length === PARTS.length && PARTS.every((p) => (r.order as unknown[]).includes(p)) ? (r.order as PartId[]) : base.order
  const folded = Array.isArray(r.folded) ? PARTS.filter((p) => (r.folded as unknown[]).includes(p)) : []
  const parts: Parts = { order, folded: [], chatTab: r.chatTab === 'terminal' ? 'terminal' : 'chat' }
  return folded.reduce((p, id) => foldPart(p, id, true), parts)
}

export const isFolded = (parts: Parts, id: PartId): boolean => parts.folded.includes(id)

/** Fold or show a part. The chat and the stage never fold together: the window would be empty. */
export function foldPart(parts: Parts, id: PartId, on: boolean): Parts {
  if (isFolded(parts, id) === on) return parts
  const other = id === 'chat' ? 'stage' : id === 'stage' ? 'chat' : null
  const folded = parts.folded.filter((p) => p !== id && !(on && p === other))
  return { ...parts, folded: on ? [...folded, id] : folded }
}

/** Put a part before or after another one. */
export function movePart(parts: Parts, id: PartId, target: PartId, side: 'before' | 'after'): Parts {
  if (id === target) return parts
  const order = parts.order.filter((p) => p !== id)
  order.splice(order.indexOf(target) + (side === 'after' ? 1 : 0), 0, id)
  return { ...parts, order }
}

/** Move a part one place to the left or to the right, for the arrow keys. */
export function stepPart(parts: Parts, id: PartId, by: -1 | 1): Parts {
  const target = parts.order[parts.order.indexOf(id) + by]
  return target ? movePart(parts, id, target, by < 0 ? 'before' : 'after') : parts
}
