import type { Attention } from '@shared/types'

/** Which ready features this user marked as seen. Kept per project in localStorage, so it
 *  stays after a reload and writes nothing into the project. */
const key = (projectId: string): string => `readySeen:${projectId}`

function seen(projectId: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(projectId)) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export function markSeen(projectId: string, seenKey: string): void {
  localStorage.setItem(key(projectId), JSON.stringify([...seen(projectId), seenKey]))
}

/** The rows to show: no ready feature the user saw, and at most the 5 newest per project.
 *  The list comes newest first. */
export function unseen(attention: Attention[]): Attention[] {
  const count = new Map<string, number>()
  const seenBy = new Map<string, Set<string>>()
  return attention.filter((a) => {
    if (a.kind !== 'ready') return true
    if (!seenBy.has(a.projectId)) seenBy.set(a.projectId, new Set(seen(a.projectId)))
    if (seenBy.get(a.projectId)!.has(a.seenKey!)) return false
    const n = count.get(a.projectId) ?? 0
    count.set(a.projectId, n + 1)
    return n < 5
  })
}
