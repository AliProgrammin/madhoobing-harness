// The board beside the captain's chat: each order, with the last words of its agent (shared/captain.ts).
// What needs the user is on top, with the button for it. A click on an order shows what its agent said
// until now, and opens or stops its chat.
import { useEffect, useState } from 'react'
import { quietFor, sumOf, type Card, type Said } from '@shared/captain'
import type { Need } from '@shared/needs'
import { ago } from '../editor/model'
import { ProjectIcon } from '../marks'
import { useStore } from '../store'
import { projectOf, useOrders } from './Captain'
import { openChat } from './chats'
import { answersOf, openNeed } from './needs'
import { useMinute } from './ProjectList'

const STATE = { needs: 'Needs you', works: 'Works', left: 'Still runs', stopped: 'Stopped', done: 'Done' }
const clock = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** What the agent of a chat said until now, the newest last. `news` changes when it says more. */
function Log({ id, news }: { id: string; news: string }): React.JSX.Element {
  const [said, setSaid] = useState<Said[] | null>(null)
  useEffect(() => {
    let live = true
    void window.harness.t3.said(id).then((r) => live && setSaid(r.ok ? r.data : []))
    return () => {
      live = false
    }
  }, [id, news])
  if (!said?.length) return <p className="mb-none">{said ? 'The agent said nothing yet.' : 'Reading the chat.'}</p>
  return (
    <ul className="mb-log">
      {said.map((s) => <li key={s.at + s.text}><small>{clock(s.at)}</small><span>{s.text}</span></li>)}
    </ul>
  )
}

function Order({ card: { t, state, need }, open, onOpen }: { card: Card; open: boolean; onOpen: () => void }): React.JSX.Element {
  const project = projectOf(t.projectId)
  const quiet = state === 'works' ? quietFor(t) : null
  const words = need ? need.head : t.said?.text ?? (state === 'works' ? 'No words yet' : '')
  const when = need ? (need.label ?? '') : quiet ? `Quiet for ${quiet} min` : state === 'works' ? (t.said ? ago(t.said.at) : '') : state === 'left' ? `In the background: ${t.left}` : ago(t.updatedAt)
  const answers = need ? answersOf(need) : []
  const stop = async (): Promise<void> => {
    const r = await window.harness.t3.stop(t.id)
    if (!r.ok) useStore.getState().warn(r.error)
  }
  return (
    <li className="mb-card" data-state={state} data-order={t.id}>
      <button className="mb-head" aria-expanded={open} onClick={onOpen}>
        <span className="mb-top">
          <ProjectIcon id={t.projectId!} size={16} />
          <b>{project?.name}</b>
          <span className="mb-state">{STATE[state]}</span>
        </span>
        <span className="mb-title">{t.title}</span>
        {words && <span className="mb-words">{words}</span>}
        {when && <small>{when}</small>}
      </button>
      {open && <Log id={t.id} news={t.said?.at ?? ''} />}
      {(need || open) && (
        <div className="mb-acts">
          {need && (answers.length
            ? answers.map((a) => <button key={a.id} className="mw-button" onClick={() => void a.run()}>{a.label}</button>)
            : <button className="mw-primary" onClick={() => void openNeed(need)}>Answer</button>)}
          {open && <button className="mw-button" onClick={() => openChat(t.projectId!, `t3:${t.id}`)}>Open the chat</button>}
          {open && state === 'works' && <button className="mw-button" onClick={() => void stop()}>Stop</button>}
        </div>
      )}
    </li>
  )
}

/** The board in some words, for its head. */
export function BoardSum({ needs }: { needs: Need[] }): React.JSX.Element {
  return <small className="mb-sum">{sumOf(useOrders(needs))}</small>
}

export function Board({ needs }: { needs: Need[] }): React.JSX.Element {
  const cards = useOrders(needs)
  const [open, setOpen] = useState<string | null>(null)
  useMinute()
  const ended = cards.filter((c) => c.state === 'done' || c.state === 'stopped')
  const now = cards.filter((c) => !ended.includes(c))
  const list = (some: Card[]): React.JSX.Element => (
    <ul>{some.map((c) => <Order key={c.t.id} card={c} open={open === c.t.id} onOpen={() => setOpen(open === c.t.id ? null : c.t.id)} />)}</ul>
  )
  return (
    <div className="mb">
      {now.length > 0 ? list(now) : <p className="mb-none">Nothing runs. An order shows here while an agent works on it.</p>}
      {ended.length > 0 && <h4>Ended today <small>{ended.length}</small></h4>}
      {ended.length > 0 && list(ended)}
    </div>
  )
}
