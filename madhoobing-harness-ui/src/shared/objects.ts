// Which object is the picture of which project. The id of the project picks one, so it looks
// random and stays the same. When an older project has that object, the next free one is taken.
export function objectsOf(projects: { id: string; addedAt: number }[], count: number): Record<string, number> {
  const taken = new Set<number>()
  const out: Record<string, number> = {}
  for (const { id } of [...projects].sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id))) {
    let hash = 2166136261
    for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0
    let at = hash % count
    if (taken.size < count) while (taken.has(at)) at = (at + 1) % count
    taken.add(at)
    out[id] = at
  }
  return out
}
