// The list of projects and chats, as the user left it (shared/rail.ts), and what the user does with a
// chat or a project in it.
import { create } from 'zustand'
import { chatsShown, foldRail, moveId, newsAfter, railFrom, railWidth, type Rail } from '@shared/rail'
import { CAPTAIN } from '@shared/captain'
import { isFolded } from '@shared/parts'
import type { T3Thread } from '@shared/t3'
import { useStore } from '../store'
import { openChat, useChats } from './chats'
import { shownThread, t3Active, threadStatus, threadsOf, useT3, waitOf } from './t3'

const KEY = 'harness:rail'

function stored(): Rail {
  try {
    return railFrom(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return railFrom(null)
  }
}

export const useRail = create<Rail & { renaming: string | null }>(() => ({ ...stored(), renaming: null }))

function save(next: Rail): void {
  const { folded, width, working, news } = next
  useRail.setState({ folded, width, working, news })
  try {
    localStorage.setItem(KEY, JSON.stringify({ folded, width, working, news }))
  } catch {
    /* a page with no storage keeps the list for this visit */
  }
}

export const fold = (ids: string[], on: boolean): void => save(foldRail(useRail.getState(), ids, on))
export const setWidth = (px: number): void => save({ ...useRail.getState(), width: railWidth(px) })

/** What a row says about a chat: its dot, and its state in words. */
export function chatState(t: T3Thread, answered: Record<string, boolean>, news: string[]): { dot: string; text: string } {
  const st = threadStatus(t, waitOf({ answered }, t))
  return st.dot === 'ready' && t.status !== 'interrupted' && news.includes(t.id) ? { dot: 'new', text: 'New answer' } : st
}

/** The chats of a project for the list. A chat with no message is only an open composer: it shows
 *  while it is on the screen. */
export function listed(threads: T3Thread[], shownId: string | null): T3Thread[] {
  return threads.filter((t) => t.status !== 'idle' || t.id === shownId)
}

/** The chats that show before "Show N more". */
export const firstChats = (threads: T3Thread[], news: string[], shownId: string | null): T3Thread[] =>
  chatsShown(threads, (t) => t.id === shownId || !['ready', 'failed'].includes(chatState(t, {}, news).dot))

/** The chat that the user looks at, or null. */
function onScreen(): string | null {
  const { openId } = useStore.getState()
  const { parts } = useChats.getState()
  if (!openId || document.hidden || parts.chatTab !== 'chat' || isFolded(parts, 'chat')) return null
  return shownThread(useT3.getState().snap, openId)?.id ?? null
}

/** Follow the chats: one that ends while it is not on the screen has news until the user opens it. */
export function watchNews(): () => void {
  const look = (): void => {
    const { snap } = useT3.getState()
    if (snap?.status.state !== 'ready' || !t3Active(useChats.getState().chatView, snap)) return
    const now = useRail.getState()
    const next = newsAfter(now, snap.threads.map((t) => ({ id: t.id, dot: threadStatus(t, t.wait).dot })), onScreen())
    if (next !== now) save(next)
  }
  const off = [useT3.subscribe(look), useStore.subscribe((s, was) => s.openId !== was.openId && look()), useChats.subscribe((s, was) => s.parts !== was.parts && look())]
  document.addEventListener('visibilitychange', look)
  look()
  return () => {
    off.forEach((f) => f())
    document.removeEventListener('visibilitychange', look)
  }
}

export async function renameChat(id: string, title: string): Promise<void> {
  useRail.setState({ renaming: null })
  const r = await window.harness.t3.rename(id, title)
  if (!r.ok) useStore.getState().warn(r.error)
}

export async function archiveChat(projectId: string, t: Pick<T3Thread, 'id' | 'title'>): Promise<void> {
  const { say, warn } = useStore.getState()
  const r = await window.harness.t3.archive(t.id, true)
  if (!r.ok) return warn(r.error)
  say(`${t.title} is in the archive.`, { label: 'Undo', run: () => void unarchiveChat(projectId, t.id) })
}

export async function unarchiveChat(projectId: string, id: string): Promise<void> {
  const r = await window.harness.t3.archive(id, false)
  if (!r.ok) return useStore.getState().warn(r.error)
  openChat(projectId, `t3:${id}`)
}

/** Put a project before or after another one. The list moves at once. */
export async function moveProject(id: string, target: string, side: 'before' | 'after'): Promise<void> {
  const { projects, load, warn } = useStore.getState()
  const ids = moveId(projects.map((p) => p.id), id, target, side)
  useStore.setState({ projects: ids.map((x) => projects.find((p) => p.id === x)!) })
  const r = await window.harness.projects.order(ids)
  if (r.ok) return
  warn(r.error)
  await load()
}

/** The next or the previous chat of all projects, in the order of the list. */
export function stepChat(by: 1 | -1): void {
  const { projects, openId } = useStore.getState()
  const { snap } = useT3.getState()
  const now = openId ? shownThread(snap, openId)?.id : undefined
  const captain = shownThread(snap, CAPTAIN)
  const order = projects.flatMap((p) => listed(threadsOf(snap, p.id), now ?? null).map((t) => ({ projectId: p.id, id: t.id })))
  if (captain) order.unshift({ projectId: CAPTAIN, id: captain.id })
  if (!order.length) return
  const next = order[(Math.max(0, order.findIndex((o) => o.id === now)) + by + order.length) % order.length]
  openChat(next.projectId, `t3:${next.id}`)
}
