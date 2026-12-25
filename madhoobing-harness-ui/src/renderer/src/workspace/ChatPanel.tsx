// The Chat panel of the new workspace: the messages of one agent chat (Claude or Codex), the
// work of the agent in compact blocks (Work.tsx), the card of a question or a permission that
// waits on the user, and the composer. While the agent works, the composer says so, and Enter
// queues the draft: it sends when the turn ends.
import { useEffect, useRef } from 'react'
import { agentName, chatEntries, toolRunning, type ChatAsk, type ChatView, type PermissionCard, type QuestionCard, type QuestionReply, type ToolItem } from '@shared/chat'
import { NO_HINT } from '@shared/follow'
import { Icon } from '../icons'
import { askOf, busy, openInChanges, showTerminal, statusText, useChats } from './chats'
import { ToolDetail, WorkBlock } from './Work'

export function ChatPanel({ view, onTerminal }: { view: ChatView; onTerminal: () => void }): React.JSX.Element {
  const draft = useChats((s) => s.drafts[view.key] ?? '')
  const error = useChats((s) => s.errors[view.key])
  const queued = useChats((s) => !!s.queued[view.key])
  const ask = useChats((s) => askOf(s, view))
  const { setDraft, send, cancel, unqueue } = useChats.getState()
  const stream = useRef<HTMLDivElement>(null)
  const working = busy(view)
  const name = agentName(view)

  useEffect(() => {
    const el = stream.current
    if (el) el.scrollTop = el.scrollHeight
  }, [view.items.length, ask?.id, view.items[view.items.length - 1]])

  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (draft.trim() && !queued) void send(view.key)
  }

  return (
    <>
      <div className="mw-stream" ref={stream}>
        <div className="mw-reading">
          {view.items.length === 0 && !view.error && (
            <div className="mw-empty">
              <b>{name} is ready when you are</b>
              <p>Write what you want. When {name} asks a question, it shows here with its own choices.</p>
            </div>
          )}
          {chatEntries(view.items).map((entry) => {
            if (entry.kind === 'work')
              return (
                <WorkBlock
                  key={`w${entry.tools[0].id}`}
                  projectId={view.projectId}
                  tools={entry.tools}
                  working={view.status === 'working'}
                  waitingId={ask?.kind === 'permission' ? ask.card.tool?.id ?? null : null}
                />
              )
            const { item, at } = entry
            switch (item.kind) {
              case 'user':
                return <div key={at} className="mw-bubble">{item.text}</div>
              case 'answer':
                return <div key={at} className="mw-bubble mw-answer"><small>Your answer</small>{item.text}</div>
              case 'agent':
                return <p key={at} className="mw-agent-text">{item.text}</p>
              case 'notice':
                return <p key={at} className="mw-notice">{item.text}</p>
              default:
                return null
            }
          })}
          {ask && <AskCard view={view} ask={ask} />}
          {view.status === 'failed' && (
            <div className="mw-failed" role="alert">
              <b><Icon name="warn" size={15} /> {name} cannot run in this chat</b>
              <p>{view.error}</p>
              <p>Send a message to try again, or use {name} in the terminal of this project.</p>
              <button className="mw-button" onClick={onTerminal}>
                <Icon name="term" size={14} /> Open the terminal
              </button>
            </div>
          )}
        </div>
      </div>
      <Chips view={view} />
      <form className="mw-composer" onSubmit={submit} data-queued={queued || undefined}>
        {error && <p className="mw-error" role="alert">{error}</p>}
        {queued && (
          <p className="mw-queued" role="status">
            <Icon name="send" size={12} /> Queued. This message sends when {name} finishes.
            <button type="button" className="mw-ghost mw-small mw-end" onClick={() => unqueue(view.key)}>
              Do not send
            </button>
          </p>
        )}
        <textarea
          rows={2}
          className="mw-prompt"
          aria-label="Message"
          placeholder={working ? `${name} is working. Write the next message: Enter queues it.` : `Message ${name}...`}
          value={draft}
          onChange={(e) => setDraft(view.key, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
          }}
        />
        <div className="mw-row">
          <span className="mw-state" data-status={ask ? 'waiting' : view.status}>
            <span className="mw-state-dot" />
            {name} · {statusText(view)}
          </span>
          <button
            type="button"
            className="mw-ghost mw-small mw-chat-term"
            title={`Open the terminal of this chat in ${view.cwd}`}
            onClick={() => showTerminal(view.projectId, 'shell')}
          >
            <Icon name="term" size={13} /> Terminal
          </button>
          {view.status === 'working' && (
            <button type="button" className="mw-end mw-ghost mw-stop" onClick={() => void cancel(view.key)}>
              <span className="mw-stop-mark" /> Stop
            </button>
          )}
          <button
            className="mw-primary mw-send"
            disabled={!draft.trim() || queued}
            aria-label={working ? 'Queue message' : 'Send message'}
            title={working ? `Queue: send when ${name} finishes` : 'Send'}
          >
            <Icon name="send" size={14} />
          </button>
        </div>
      </form>
    </>
  )
}

function AskCard({ view, ask }: { view: ChatView; ask: ChatAsk }): React.JSX.Element {
  return ask.kind === 'question' ? (
    <QuestionForm chatKey={view.key} askId={ask.id} card={ask.card} name={agentName(view)} />
  ) : (
    <PermissionForm view={view} askId={ask.id} card={ask.card} />
  )
}

const EMPTY: QuestionReply = { picks: {}, other: {} }

function QuestionForm({ chatKey, askId, card, name }: { chatKey: string; askId: string; card: QuestionCard; name: string }): React.JSX.Element {
  const reply = useChats((s) => s.replies[askId] ?? EMPTY)
  const { setReply, answer } = useChats.getState()
  const pick = (key: string, value: string, multi: boolean): void => {
    const now = reply.picks[key] ?? []
    const next = multi ? (now.includes(value) ? now.filter((v) => v !== value) : [...now, value]) : now[0] === value ? [] : [value]
    setReply(askId, { ...reply, picks: { ...reply.picks, [key]: next } })
  }
  const anything = card.questions.some((q) => (reply.picks[q.key] ?? []).length > 0 || (q.otherKey && (reply.other[q.otherKey] ?? '').trim()))
  let n = 0
  return (
    <form
      className="mw-question"
      aria-label={`${name} asks`}
      onSubmit={(e) => {
        e.preventDefault()
        if (anything) void answer(chatKey, askId, reply)
      }}
    >
      <h3><Icon name="ask" size={17} /> {card.message || `${name} asks`}</h3>
      {!card.supported && <p className="mw-notice">This question has a field the chat cannot show. Skip it, or answer in the terminal.</p>}
      {card.questions.map((q) => (
        <fieldset key={q.key} className="mw-q">
          {(q.header || q.text) && (
            <legend>
              {q.header && <span className="mw-q-head">{q.header}</span>}
              {q.text && <span>{q.text}</span>}
              {q.multi && <small>Pick one or more</small>}
            </legend>
          )}
          {q.options.map((o) => {
            const on = (reply.picks[q.key] ?? []).includes(o.value)
            return (
              <button
                type="button"
                key={o.value}
                className="mw-option"
                role={q.multi ? 'checkbox' : 'radio'}
                aria-checked={on}
                onClick={() => pick(q.key, o.value, q.multi)}
              >
                <span className="mw-kbd">{++n}</span>
                <span className="mw-option-text">
                  {o.label}
                  {o.description && <small>{o.description}</small>}
                </span>
                {on && <Icon name="check" size={14} />}
              </button>
            )
          })}
          {q.otherKey && (
            <input
              className="mw-other"
              type={q.secret ? 'password' : 'text'}
              aria-label={q.options.length ? 'Other' : q.header || q.text || 'Answer'}
              placeholder={q.options.length ? 'Other - type your own answer, or add a note' : 'Type your answer'}
              value={reply.other[q.otherKey] ?? ''}
              onChange={(e) => setReply(askId, { ...reply, other: { ...reply.other, [q.otherKey!]: e.target.value } })}
            />
          )}
        </fieldset>
      ))}
      <div className="mw-row">
        <button type="button" className="mw-ghost mw-end" onClick={() => void answer(chatKey, askId, null)}>
          Skip
        </button>
        <button className="mw-primary" disabled={!anything || !card.supported}>
          Send
        </button>
      </div>
    </form>
  )
}

/** A permission request: what the tool wants to do, and the agent's own options. */
function PermissionForm({ view, askId, card }: { view: ChatView; askId: string; card: PermissionCard }): React.JSX.Element {
  const { answer } = useChats.getState()
  return (
    <div className="mw-question mw-permission" role="group" aria-label={`${agentName(view)} asks for permission`}>
      <h3><Icon name="lock" size={16} /> {card.title}</h3>
      {card.tool && (card.tool.command || card.tool.input || card.tool.diffs?.length) && (
        <ToolDetail projectId={view.projectId} tool={card.tool} working={false} brief />
      )}
      <div className="mw-row mw-wrap">
        {card.options.map((o) => (
          <button
            key={o.id}
            className={o.kind === 'allow_once' ? 'mw-primary' : 'mw-button'}
            data-kind={o.kind}
            onClick={() => void answer(view.key, askId, o.id)}
          >
            {o.name}
          </button>
        ))}
      </div>
    </div>
  )
}

const fileName = (f: string): string => f.slice(f.lastIndexOf('/') + 1) || f

/** F173: with "Follow the agent" off, the stage does not move by itself. A chip over the
 *  composer names the tool that shows what the agent did: Changes for its edits, the Terminal for
 *  its command. A click opens the tool; the x takes the chip away. */
function Chips({ view }: { view: ChatView }): React.JSX.Element | null {
  const hint = useChats((s) => s.hints[view.key]) ?? NO_HINT
  const { clearHint } = useChats.getState()
  const name = agentName(view)
  const run = hint.run ? view.items.find((i): i is ToolItem => i.kind === 'tool' && i.id === hint.run) : undefined
  if (!hint.files.length && !run) return null
  const last = hint.files[hint.files.length - 1]
  // The command comes with the input of the tool, a moment after the tool starts.
  const command = run?.command || 'a command'
  const running = !!run && toolRunning(run) && busy(view)
  return (
    <div className="mw-chips" role="status" aria-label="What the agent did">
      {last && (
        <span className="mw-hint" data-kind="changes">
          <button className="mw-hint-open" onClick={() => openInChanges(view.projectId, last)}>
            <Icon name="edit" size={12} />
            {name} edited {hint.files.length === 1 ? fileName(last) : `${hint.files.length} files`} - open Changes
          </button>
          <button className="mw-hint-x" aria-label="Hide this note" title="Hide this note" onClick={() => clearHint(view.key, 'files')}>
            <Icon name="x" size={11} />
          </button>
        </span>
      )}
      {run && (
        <span className="mw-hint" data-kind="terminal" data-running={running || undefined}>
          <button className="mw-hint-open" onClick={() => showTerminal(view.projectId, 'agent')}>
            <Icon name="term" size={12} />
            <span className="mw-hint-text">{name} {running ? 'runs' : 'ran'} {command}</span> - {running ? 'open Terminal' : 'show output'}
          </button>
          <button className="mw-hint-x" aria-label="Hide this note" title="Hide this note" onClick={() => clearHint(view.key, 'run')}>
            <Icon name="x" size={11} />
          </button>
        </span>
      )}
    </div>
  )
}
