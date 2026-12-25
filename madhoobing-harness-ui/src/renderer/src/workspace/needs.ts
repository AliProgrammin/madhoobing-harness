// What waits on the user, for the rail of the workspace and for the home page: one list, one way
// to open an item, and one way to answer it.
import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { needsYou, type Need, type NeedKind } from '@shared/needs'
import type { T3Thread } from '@shared/t3'
import { useStore } from '../store'
import { askForPlan, openChat, openPane, openPlan, openQuestionPage, useChats } from './chats'
import { projectOf, useCaptain } from './Captain'
import { answerT3, loadT3, t3Active, useT3, waitOf } from './t3'

export const NEED_ICON: Record<NeedKind, string> = {
  'agent-question': 'ask',
  'agent-permission': 'lock',
  plan: 'review',
  questions: 'ask',
  single: 'ask',
  terminal: 'term',
}

/** What the user answered or sent to an agent a moment ago: it leaves the list at once. */
const useSent = create<Record<string, boolean>>(() => ({}))
const keyOf = (pane: NonNullable<Need['pane']>): string => `${pane.id}:${pane.question}`

/** The time that an agent has to make a plan. After it, a question that is still alone shows again. */
const PLAN_MS = 10 * 60_000
const planKey = (n: Need): string => `plan:${n.projectId}:${n.head}`

async function getPlan(need: Need): Promise<void> {
  const key = planKey(need)
  useSent.setState({ [key]: true })
  const started = await askForPlan(need.projectId)
  setTimeout(() => useSent.setState({ [key]: false }), started ? PLAN_MS : 0)
}

/** The threads of T3 Code while T3 Code is the chat: with the Harness chat, no thread shows. */
export function useThreads(): T3Thread[] {
  const chatView = useChats((s) => s.chatView)
  const snap = useT3((s) => s.snap)
  const answered = useT3((s) => s.answered)
  return useMemo(
    () => (t3Active(chatView, snap) ? (snap?.threads ?? []).map((t) => ({ ...t, wait: waitOf({ answered }, t) })) : []),
    [chatView, snap, answered],
  )
}

export function useNeeds(): Need[] {
  const list = useStore((s) => s.projects)
  const captain = useCaptain()
  const projects = useMemo(() => (captain ? [captain, ...list] : list), [captain?.path, list])
  const states = useStore((s) => s.states)
  const views = useChats((s) => s.views)
  const threads = useThreads()
  const sent = useSent()
  return useMemo(
    () => needsYou(projects, states, Object.values(views), threads).filter((n) => !(n.pane && sent[keyOf(n.pane)]) && !(n.kind === 'single' && sent[planKey(n)])),
    [projects, states, views, threads, sent],
  )
}

/** Read the chats once, for a page that shows before a project opens. It starts no agent. */
export function useChatState(): void {
  useEffect(() => {
    if (window.harness.platform === 'web') return
    void useChats.getState().load()
    if (!useT3.getState().snap) void loadT3()
  }, [])
}

async function answerPane(pane: NonNullable<Need['pane']>, choice: string): Promise<void> {
  const key = keyOf(pane)
  useSent.setState({ [key]: true })
  const r = await window.harness.herdr.answer(pane.id, pane.question, choice)
  // The same question at a later time is a new one.
  setTimeout(() => useSent.setState({ [key]: false }), r.ok ? 5000 : 0)
  if (!r.ok) useStore.getState().warn(r.error)
}

/** The answers that can go from the list as they are: the choices of a T3 Code wait, and those of
 *  a question on the screen of a terminal. For one question alone, an agent makes a plan of it. */
export function answersOf(need: Need): { id: string; label: string; run: () => unknown }[] {
  const { t3: wait, pane } = need
  if (need.kind === 'single') return t3Active(useChats.getState().chatView, useT3.getState().snap) ? [{ id: 'plan', label: 'Get the plan', run: () => getPlan(need) }] : []
  if (wait) return wait.choices.map((c) => ({ ...c, run: () => answerT3(wait, c.id) }))
  return (pane?.send ?? []).map((c) => ({ id: c, label: c, run: () => answerPane(pane!, c) }))
}

/** Open the place of a wait: the chat at its card, the page of the plan or of the questions, or the
 *  terminal. */
export async function openNeed(need: Need): Promise<void> {
  const store = useStore.getState()
  const id = need.projectId
  if (!projectOf(id)) return
  if (need.chat) return openChat(id, need.chat)
  if (id !== store.openId) await store.open(id)
  if (need.kind === 'plan') return openPlan(id)
  if (need.kind === 'questions' || need.kind === 'single') return openQuestionPage(id)
  await openPane(id, need.pane?.id)
}
