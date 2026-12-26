// F175: the page's picture of T3 Code, the chat of the new workspace. The main process runs the
// server and pushes each change (`t3:changed`): the state of the install and the server, the
// threads of each project with their waits, and the thread that shows in each project.
import { create } from 'zustand'
import { WORKING, type ChatSetting, type T3Folder, type T3Snapshot, type T3Thread, type T3Wait } from '@shared/t3'
import { useStore } from '../store'

export interface T3Store {
  snap: T3Snapshot | null
  /** The waits that the user answered a moment ago, by request id: they go from the screen at
   *  once, before the main process says so. */
  answered: Record<string, boolean>
  /** Why the last call failed, in words a person reads. */
  error: string | null
  /** F177: the projects whose first thread the page asked for, by project id: it asks once,
   *  and not again after a failure. A project that has a thread loses its mark. */
  auto: Record<string, 'pending' | 'failed'>
  /** F169: the folder that the Files and Changes tabs show in each project, by project id: an
   *  added folder, else (no entry) the project itself. */
  folderOf: Record<string, string>
  apply: (snap: T3Snapshot) => void
}

export const useT3 = create<T3Store>((set) => ({
  snap: null,
  answered: {},
  error: null,
  auto: {},
  folderOf: {},
  apply: (snap) => set({ snap }),
}))

/** True when the chat column shows T3 Code: the setting says so and T3 Code can run here. While
 *  it installs or starts, the column shows that. When it failed or cannot run, the Harness chat
 *  shows, with a line that says why. */
export function t3Active(setting: ChatSetting | null, snap: T3Snapshot | null): boolean {
  if (typeof window === 'undefined' || !window.harness || window.harness.platform === 'web') return false
  const chat = setting ?? snap?.status.defaultChat ?? null
  if (chat !== 't3') return false
  return !snap || (snap.status.state !== 'unsupported' && snap.status.state !== 'failed')
}

/** The threads of one project, newest first. */
export function threadsOf(snap: T3Snapshot | null, projectId: string): T3Thread[] {
  return (snap?.threads ?? []).filter((t) => t.projectId === projectId)
}

/** The thread that shows in a project: the last one the user opened, else the newest. */
export function shownThread(snap: T3Snapshot | null, projectId: string): T3Thread | null {
  const own = threadsOf(snap, projectId)
  return own.find((t) => t.id === snap?.current[projectId]) ?? own[0] ?? null
}

/** The wait of a thread, unless the user answered it a moment ago. */
export function waitOf(s: Pick<T3Store, 'answered'>, t: T3Thread): T3Wait | null {
  return t.wait && !s.answered[t.wait.requestId] ? t.wait : null
}

/** Install T3 Code when needed and start its server. Each call also adds new projects. */
export async function startT3(): Promise<void> {
  const r = await window.harness.t3.start()
  if (r.ok) useT3.getState().apply(r.data)
  else useT3.setState({ error: r.error })
}

/** Read the state once, for the default of the setting. */
export async function loadT3(): Promise<void> {
  const r = await window.harness.t3.snapshot()
  if (r.ok) useT3.getState().apply(r.data)
}

/** A new T3 Code thread in a project, on the default agent or on the agent that the user picked
 *  (F168). It shows in the chat column. */
export async function newThread(projectId: string, agent?: string): Promise<void> {
  useT3.setState({ error: null })
  const r = await window.harness.t3.create(projectId, agent)
  if (!r.ok) {
    useT3.setState({ error: r.error })
    return
  }
  const snap = useT3.getState().snap
  if (snap) useT3.getState().apply({ ...snap, current: { ...snap.current, [projectId]: r.data } })
}

/** F177: a project with no thread opens in the chat column: the main process gives its thread,
 *  or makes one with the defaults of New chat. The page asks once for each project; after a
 *  failure the column shows the reason and New chat. */
export async function autoThread(projectId: string): Promise<void> {
  if (useT3.getState().auto[projectId]) return
  useT3.setState((s) => ({ auto: { ...s.auto, [projectId]: 'pending' }, error: null }))
  const r = await window.harness.t3.ensure(projectId)
  if (!r.ok) {
    useT3.setState((s) => ({ auto: { ...s.auto, [projectId]: 'failed' }, error: r.error }))
    return
  }
  const snap = useT3.getState().snap
  if (snap) useT3.getState().apply({ ...snap, current: { ...snap.current, [projectId]: r.data } })
}

/** F177: a project that has a thread loses its mark, so that it gets a new thread again when
 *  all of its threads go. */
export function clearAuto(projectId: string): void {
  if (!useT3.getState().auto[projectId]) return
  useT3.setState((s) => {
    const auto = { ...s.auto }
    delete auto[projectId]
    return { auto }
  })
}

/** Open a thread, in its own project. */
export function openThread(projectId: string, threadId: string): void {
  const snap = useT3.getState().snap
  if (snap && snap.current[projectId] !== threadId) useT3.getState().apply({ ...snap, current: { ...snap.current, [projectId]: threadId } })
  void window.harness.t3.setCurrent(projectId, threadId)
  if (projectId !== useStore.getState().openId) void useStore.getState().open(projectId)
}

/** The T3 Code page moved to another thread: that thread shows now, in its own project. */
export function setCurrentFromPage(projectId: string, threadId: string): void {
  const snap = useT3.getState().snap
  if (!snap || snap.current[projectId] === threadId) return
  // A link in a reply can name a chat of another project. That project opens.
  const to = snap.threads.find((t) => t.id === threadId)?.projectId
  if (to) openThread(to, threadId)
}

/** Answer a wait with one of its choices. The wait goes at once; when the main process refuses
 *  the answer, it comes back with the reason. */
export async function answerT3(wait: T3Wait, choiceId: string): Promise<void> {
  useT3.setState((s) => ({ answered: { ...s.answered, [wait.requestId]: true }, error: null }))
  const r = await window.harness.t3.answer(wait.threadId, wait.requestId, choiceId)
  if (r.ok) return
  useT3.setState((s) => {
    const answered = { ...s.answered }
    delete answered[wait.requestId]
    return { answered, error: r.error }
  })
}

/* ── the folders of a chat (F169) ─────────────────────────────────────── */

const NO_FOLDERS: T3Folder[] = []

/** The folders that the user added to the chats of a project. */
export function foldersOf(snap: T3Snapshot | null, projectId: string): T3Folder[] {
  return snap?.folders?.[projectId] ?? NO_FOLDERS
}

/** Add a folder to the chats of a project: another Harness project, or a folder that the user
 *  picks in the folder dialog. False when it failed; the error says why. */
export async function addFolder(projectId: string, from: { project: string } | 'pick'): Promise<boolean> {
  useT3.setState({ error: null })
  const r = await window.harness.t3.addFolder(projectId, from)
  if (!r.ok) {
    useT3.setState({ error: r.error })
    return false
  }
  useT3.getState().apply(r.data)
  return true
}

/** Remove an added folder from the chats of a project. The panels go back to the project. */
export async function removeFolder(projectId: string, folderId: string): Promise<void> {
  useT3.setState({ error: null })
  const r = await window.harness.t3.removeFolder(projectId, folderId)
  if (!r.ok) {
    useT3.setState({ error: r.error })
    return
  }
  useT3.getState().apply(r.data)
  if (useT3.getState().folderOf[projectId] === folderId) showFolder(projectId, null)
}

/** The folder that the Files and Changes tabs show in a project: an added folder, or null for the
 *  project itself. */
export function showFolder(projectId: string, folderId: string | null): void {
  useT3.setState((s) => {
    const folderOf = { ...s.folderOf }
    if (folderId) folderOf[projectId] = folderId
    else delete folderOf[projectId]
    return { folderOf }
  })
}

/** The state of a thread in words, for the rail. */
export function threadStatus(t: T3Thread, wait: T3Wait | null): { dot: string; text: string } {
  if (wait) return { dot: 'waiting', text: 'Waiting on you' }
  if (WORKING.includes(t.status)) return { dot: 'working', text: 'Working' }
  if (t.status === 'failed') return { dot: 'failed', text: 'Stopped by an error' }
  return { dot: 'ready', text: t.status === 'idle' ? 'No message yet' : t.status === 'interrupted' ? 'Stopped' : 'Ready' }
}
