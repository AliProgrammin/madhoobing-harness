// The captain in the list: the first row, above what needs the user. It opens as a chat with no tools
// beside it, because it only talks and sends work to the projects (shared/captain.ts).
import { CAPTAIN } from '@shared/captain'
import type { T3Snapshot } from '@shared/t3'
import type { Project } from '@shared/types'
import { menuProps } from '../components/ProjectMenu'
import { ProjectIcon } from '../marks'
import { useStore } from '../store'
import { showChat, useChats } from './chats'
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

/** What the captain does now, in words. Null when it has nothing to say. */
export function useCaptainState(): { dot: string; text: string } | null {
  const answered = useT3((s) => s.answered)
  const news = useRail((s) => s.news)
  const t = useT3((s) => shownThread(s.snap, CAPTAIN))
  const st = t && chatState(t, answered, news)
  return st && st.dot !== 'ready' ? st : null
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

export function CaptainRow({ open }: { open: boolean }): React.JSX.Element | null {
  const captain = useCaptain()
  const st = useCaptainState()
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
