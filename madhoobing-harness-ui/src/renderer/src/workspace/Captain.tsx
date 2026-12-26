// The captain in the list: the first row, above what needs the user. It opens as a chat with the board of
// its orders beside it (Board.tsx) and no tools, because the work is in the projects (shared/captain.ts).
import { CAPTAIN, cardsOf, sumOf, type Card } from '@shared/captain'
import type { Need } from '@shared/needs'
import type { T3Snapshot } from '@shared/t3'
import type { Project } from '@shared/types'
import { menuProps } from '../components/ProjectMenu'
import { ProjectIcon } from '../marks'
import { useStore } from '../store'
import { showChat, useChats } from './chats'
import { useThreads } from './needs'
import { chatState, useRail } from './rail'
import { newThread, shownThread, t3Active, useT3 } from './t3'

/** The captain as a project, while T3 Code is the chat. */
export const captainOf = (snap: T3Snapshot | null): Project | null =>
  snap?.captain && t3Active(useChats.getState().chatView, snap) ? { id: CAPTAIN, name: 'Captain', path: snap.captain, addedAt: 0 } : null

export function useCaptain(): Project | null {
  useChats((s) => s.chatView)
  return captainOf(useT3((s) => s.snap))
}

/** A project of the list, or the captain. */
export const projectOf = (id: string | null | undefined): Project | undefined =>
  useStore.getState().projects.find((p) => p.id === id) ?? (id === CAPTAIN ? (captainOf(useT3.getState().snap) ?? undefined) : undefined)

/** The orders of the captain, as its board shows them. */
export function useOrders(needs: Need[]): Card[] {
  return cardsOf(useThreads(), needs)
}

/** What the captain and its orders do now, in words. Null when there is nothing to say. */
export function useCaptainState(needs: Need[]): { dot: string; text: string } | null {
  const orders = useOrders(needs)
  const sum = sumOf(orders)
  const answered = useT3((s) => s.answered)
  const seen = useRail((s) => s.news)
  const t = useT3((s) => shownThread(s.snap, CAPTAIN))
  const st = t && chatState(t, answered, seen)
  if (!sum) return st && st.dot !== 'ready' ? st : null
  const news = st?.dot === 'new'
  return { dot: orders[0].state === 'needs' ? 'waiting' : news ? 'new' : 'working', text: news ? `${st.text}, ${sum}` : sum }
}

export async function openCaptain(): Promise<void> {
  showChat()
  if (useStore.getState().openId !== CAPTAIN) await useStore.getState().open(CAPTAIN)
}

/** A new chat with the captain. The old one goes to the archive, and the memory stays. */
export async function newCaptainChat(): Promise<void> {
  const old = shownThread(useT3.getState().snap, CAPTAIN)
  await openCaptain()
  await newThread(CAPTAIN)
  if (old && old.status !== 'idle') await window.harness.t3.archive(old.id, true)
}

export function CaptainRow({ open, needs }: { open: boolean; needs: Need[] }): React.JSX.Element | null {
  const captain = useCaptain()
  const st = useCaptainState(needs)
  if (!captain) return null
  return (
    <button className="mw-captain" aria-current={open || undefined} title="Talk to all of your projects in one chat" onClick={() => void openCaptain()} {...menuProps(CAPTAIN)}>
      <ProjectIcon id={CAPTAIN} />
      <span>
        Captain
        {st && <small data-status={st.dot}>{st.text}</small>}
      </span>
    </button>
  )
}
