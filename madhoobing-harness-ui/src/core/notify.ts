// Notifications for a new wait on the user.
//
// The core reads each project state for the page. Each read comes through here: a wait
// that is new since the last read becomes one notification, which the host shows. A host
// with no `notify` shows nothing, and this module then does nothing.
import { host } from './host.js'
import * as registry from './registry.js'
import * as herdr from './herdr.js'
import { bundle, decide } from '../shared/notify.js'
import type { Project, ProjectState } from '../shared/types.js'

/** For each project: the ids that need no notification, and the last state read. */
const seen = new Map<string, Set<string>>()
const last = new Map<string, { project: Project; state: ProjectState }>()

/** A project state was read. Show a notification for each wait that is new. With
 *  `panesKnown` false, herdr did not answer: the panes of the last read stay, so an agent
 *  that waits does not look new again when herdr answers. */
export async function observe(project: Project, read: ProjectState, panesKnown = true): Promise<void> {
  const h = host()
  if (!h.notify) return
  const finished = await registry.notifyFinished().catch(() => false)
  // No await from here on: two reads of one project must not both find the same wait new.
  const before = last.get(project.id)?.state
  const state = panesKnown || !before ? read : { ...read, panes: before.panes, agent: before.agent }
  last.set(project.id, { project, state })
  const result = decide({ project, state, seen: seen.get(project.id) ?? null, viewing: h.viewing?.() ?? null, finished })
  seen.set(project.id, result.seen)
  for (const note of bundle(project, result.notes)) {
    try {
      h.notify(note)
    } catch {
      /* a notification that the system refuses must not break the read */
    }
  }
}

/** An agent starts to wait, or finishes, in herdr with no write to disk, and a hidden page
 *  does not ask herdr. So the host asks here on a timer: one call answers for every project
 *  that was read before. */
export async function pollPanes(): Promise<void> {
  if (!host().notify || !last.size) return
  const known = [...last.values()]
  let byProject: Awaited<ReturnType<typeof herdr.panesByProject>>
  try {
    byProject = await herdr.panesByProject(known.map(({ project: p }) => ({ id: p.id, path: p.path, name: p.name })))
  } catch {
    return
  }
  for (const { project, state } of known) {
    const panes = byProject[project.id]
    if (!panes || JSON.stringify(panes) === JSON.stringify(state.panes)) continue
    // A newer read can be there after the await: put the panes on that one.
    const now = last.get(project.id)?.state ?? state
    await observe(project, { ...now, panes, agent: herdr.rollup(panes) })
  }
}

/** A project left the app. */
export function forget(projectId: string): void {
  seen.delete(projectId)
  last.delete(projectId)
}
