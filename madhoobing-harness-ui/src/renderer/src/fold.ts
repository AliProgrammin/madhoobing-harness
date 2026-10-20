/** Which side of a project is folded into a rail: the board side, the terminal dock, or
 *  neither. Remembered per project, because one project is mostly watched in its terminal
 *  and another mostly on its board. */
export type Fold = 'board' | 'dock' | null

const key = (projectId: string): string => `fold:${projectId}`

export function storedFold(projectId: string): Fold {
  const v = localStorage.getItem(key(projectId))
  return v === 'board' || v === 'dock' ? v : null
}

export function storeFold(projectId: string, fold: Fold): void {
  if (fold) localStorage.setItem(key(projectId), fold)
  else localStorage.removeItem(key(projectId))
}
