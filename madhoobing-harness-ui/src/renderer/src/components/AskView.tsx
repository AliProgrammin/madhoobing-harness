// The answer view: one question of a project at a time, with the answers that fit it. It is for the
// phone, and for a computer with no Interrogator. Else all questions are on one page (openQuestionPage).
//
// An answer goes in the slice that asks. With T3 Code as the chat, it also starts an agent in that
// project, which reads the slice and continues it. The next question then shows.
import { useEffect, useMemo, useRef, useState } from 'react'
import { answerMessage, type Choice, type SliceAsk } from '@shared/ask'
import type { Project } from '@shared/types'
import { useStore } from '../store'
import { useCover } from '../cover'
import { Icon } from '../icons'
import { ProjectIcon } from '../marks'
import { openChat, openInFiles, useChats } from '../workspace/chats'
import { t3Active, useT3 } from '../workspace/t3'
import './ask.css'

/** The answer that keeps what the slice says for no answer. */
const DEFAULT = 'Use the default'

type Row = { project: Project; ask: SliceAsk }

/** Each open question of the slices, in the order of the projects. */
export function useAsks(): Row[] {
  const projects = useStore((s) => s.projects)
  const states = useStore((s) => s.states)
  return useMemo(() => projects.flatMap((project) => (states[project.id]?.questions?.asks ?? []).map((ask) => ({ project, ask }))), [projects, states])
}

export function AskView(): React.JSX.Element | null {
  const asking = useStore((s) => s.asking)
  const rows = useAsks()
  const at = rows.findIndex((r) => r.project.id === asking?.projectId && (!asking.item || (r.ask.item === asking.item && r.ask.question === asking.question)))
  const row = rows[at]
  const close = (): void => useStore.getState().set('asking', null)
  const show = (r: Row | undefined): void => useStore.getState().set('asking', r ? { projectId: r.project.id, item: r.ask.item, question: r.ask.question } : null)

  // The question can go while the view is open: an agent or an editor changed the slice.
  useEffect(() => {
    if (asking && !row) close()
  }, [asking, row])
  useCover(!!asking)

  if (!asking || !row) return null
  return (
    <div className="veil ask-veil" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <Question key={`${row.project.id}:${row.ask.item}:${row.ask.question}`} row={row} at={at} total={rows.length} onStep={(by) => show(rows[(at + by + rows.length) % rows.length])}
        onDone={() => show(rows.length > 1 ? rows[(at + 1) % rows.length] : undefined)} onClose={close} />
    </div>
  )
}

function Question({ row: { project, ask }, at, total, onStep, onDone, onClose }: {
  row: Row
  at: number
  total: number
  onStep: (by: number) => void
  onDone: () => void
  onClose: () => void
}): React.JSX.Element {
  const [picked, setPicked] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const chat = useChats((s) => s.chatView)
  const snap = useT3((s) => s.snap)
  const starts = t3Active(chat, snap)
  const { head: title, text: facts, choices } = ask
  const options: Choice[] = [...choices, ...(ask.fallback ? [{ label: DEFAULT, detail: ask.fallback }] : [])]
  const written = text.trim()
  const chosen = picked === DEFAULT ? `${DEFAULT}: ${ask.fallback}` : picked
  const answer = [chosen, written].filter(Boolean).join('. ')

  useEffect(() => box.current?.focus(), [])

  const save = async (value: string | null, start: boolean): Promise<void> => {
    if (busy || value === '') return
    setBusy(true)
    setError(null)
    const saved = await window.harness.questions.answer(project.id, ask.item, ask.question, value)
    if (!saved.ok) {
      setBusy(false)
      setError(saved.error)
      return void useStore.getState().refresh(project.id)
    }
    const store = useStore.getState()
    onDone()
    void store.refresh(project.id)
    if (value === null) return store.say('The question is in Work, under Later. Answer it there when you want.')
    if (!start) return store.say(`Saved. The next agent in ${project.name} continues with your answer.`)
    const told = await window.harness.t3.tell(project.id, answerMessage({ question: ask.question, answer: value, page: saved.data }))
    if (told.ok) store.say(`Saved. An agent continues in ${project.name}.`, { label: 'Open the chat', run: () => openChat(project.id, `t3:${told.data}`) })
    else store.warn(`Your answer is saved, but no agent started: ${told.error}`)
  }

  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      return void save(answer, starts)
    }
    if (e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return
    const option = options[Number(e.key) - 1]
    if (option) setPicked(option.label)
    else if (e.key === 'ArrowRight' && total > 1) onStep(1)
    else if (e.key === 'ArrowLeft' && total > 1) onStep(-1)
  }

  return (
    <div className="ask" role="dialog" aria-modal="true" aria-label={`Question of ${project.name}`} ref={box} tabIndex={-1} onKeyDown={onKey}>
      <header className="ask-head">
        <ProjectIcon id={project.id} size={20} />
        <b>{project.name}</b>
        <span className="ask-count">{total > 1 ? `Question ${at + 1} of ${total}` : 'One question'}</span>
        {total > 1 && (
          <>
            <button className="iconbtn" aria-label="Previous question" title="Previous question (Left)" onClick={() => onStep(-1)}><Icon name="back" size={14} /></button>
            <button className="iconbtn" aria-label="Next question" title="Next question (Right)" onClick={() => onStep(1)}><Icon name="chev" size={14} /></button>
          </>
        )}
        <button className="iconbtn" aria-label="Close" title="Close (Esc)" onClick={onClose}><Icon name="x" size={14} /></button>
      </header>
      <div className="ask-body">
        <h2>{title}</h2>
        {facts && <p className="ask-facts" data-plan={ask.whole || undefined}>{facts}</p>}
        {ask.plan && !ask.whole && <details className="ask-plan"><summary>The plan</summary><p className="ask-facts" data-plan>{ask.plan}</p></details>}
        <p className="ask-about">
          <span>It is for:</span> {ask.title}.{' '}
          {ask.about && !ask.about.startsWith(ask.title) && <>{ask.about}{' '}</>}
          <button className="ask-link" onClick={() => {
            onClose()
            void useStore.getState().open(project.id).then(() => openInFiles(project.id, `.harness/slices/${ask.item}.md`))
          }}>Read the full slice</button>
        </p>
        {options.length > 0 && (
          <div className="ask-options" role="group" aria-label="Answers">
            {options.map(({ label, detail }, i) => (
              <button key={label} aria-pressed={picked === label} onClick={() => setPicked(picked === label ? null : label)}>
                <kbd>{i + 1}</kbd>
                <span>
                  {label}{label === ask.recommended && !ask.whole && <em>Recommended</em>}
                  {detail && <small>{detail}</small>}
                </span>
              </button>
            ))}
          </div>
        )}
        <textarea aria-label="Your answer" rows={3} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={picked ? 'Add a note (not necessary)' : options.length ? 'Or write your own answer' : 'Write your answer'} />
        {error && <p className="ask-error" role="alert">{error}</p>}
      </div>
      <footer className="ask-foot">
        <button className="btn btn-ghost" disabled={busy} title="The question leaves this list and stays in its slice" onClick={() => void save(null, false)}>Not now</button>
        <span className="spacer" />
        {starts && <button className="btn" disabled={busy || !answer} onClick={() => void save(answer, false)}>Save only</button>}
        <button className="btn btn-primary" disabled={busy || !answer} title={starts ? 'Save the answer and start an agent in this project (Cmd+Enter)' : 'Save the answer in the slice (Cmd+Enter)'} onClick={() => void save(answer, starts)}>
          {busy ? 'Saving...' : starts ? 'Answer and continue the work' : 'Save the answer'}
        </button>
      </footer>
    </div>
  )
}
