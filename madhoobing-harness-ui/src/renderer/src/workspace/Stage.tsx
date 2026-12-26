// The three parts of the workspace, side by side: the projects, the chat and the stage
// (shared/parts.ts). The head of each part folds it to a strip, and a drag of the head moves the
// part before or after another one. The order is CSS only: a move or a fold never mounts a part
// again, so the T3 Code page keeps its draft.
//
// The chat part has two tabs: the chat, and the Herdr terminal of the project. The stage (F173,
// D273) shows one tool at a time (Work, Files, Changes, Browser) with tabs on top. The pin keeps the
// tool on the left of the stage and splits it in two; a pin while one tool is pinned swaps them,
// so never more than two tools show. Below about 700 px of stage width the two tools stack. Ctrl+`
// also opens the Terminal at the bottom of the stage, beside the chat: it shows in one place at a
// time. The lines between the parts resize them.
//
// Each tool draws into a node of its own, and the node moves into the slot of its place. So a
// pin or a tab never mounts a tool again: the editor and the terminal keep their state. The chat
// never moves. The Files editor and the Terminal stay mounted once they showed; Work and Changes
// mount while they show. The browser is a native view over the window, so it mounts only while
// it can be seen.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PANEL_LABEL, TOOLS, goBack, onStage, pinTab, resize, showTool, size, unpin, type Layout, type PanelId } from '@shared/layout'
import { PART_LABEL, foldPart, isFolded, movePart, stepPart, type PartId, type Parts } from '@shared/parts'
import { cover } from '../cover'
import { fold as foldRow, useRail } from './rail'
import { useStore } from '../store'
import { Icon } from '../icons'

export const PANEL_ICON: Record<PanelId, string> = {
  chat: 'comment',
  terminal: 'term',
  files: 'folder',
  changes: 'branch',
  browser: 'globe',
  work: 'board',
}
const PART_ICON: Record<PartId, string> = { rail: 'sidebar', chat: 'comment', stage: 'board' }

const PANELS: PanelId[] = ['chat', ...TOOLS, 'terminal']
/** The board of the captain, in the list of what the user folded. */
const BOARD = 'board'
/** Below this stage width the two tools of a split stack. */
const STACK_BELOW = 700
/** A press on a head becomes a drag after this many pixels. */
const DRAG_AFTER = 6
const mac = (): boolean => window.harness.platform === 'darwin'
export const MOD = (): string => (mac() ? 'Cmd' : 'Ctrl')

/** The node of a panel moves into this slot. */
function Slot({ host, hidden, behind }: { host: HTMLElement; hidden?: boolean; behind?: boolean }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const slot = ref.current!
    slot.appendChild(host)
    return () => {
      if (host.parentNode === slot) slot.removeChild(host)
    }
  }, [host])
  return <div className="mw-body" ref={ref} hidden={hidden} data-behind={behind || undefined} inert={behind || undefined} />
}

/** A line between two parts. A drag sets the share of the part before it (or after it, for
 *  the Terminal, which grows from the bottom). `measure` gives the share when the two parts do
 *  not fill their parent. */
function Divider({
  axis,
  label,
  value,
  onValue,
  from = 'start',
  order,
  measure,
}: {
  axis: 'x' | 'y'
  label: string
  value: number
  onValue: (v: number) => void
  from?: 'start' | 'end'
  order?: number
  measure?: (point: number) => number
}): React.JSX.Element {
  const share = (el: HTMLElement, point: number): number => {
    if (measure) return measure(point)
    const box = el.parentElement!.getBoundingClientRect()
    const v = axis === 'x' ? (point - box.left) / box.width : (point - box.top) / box.height
    return from === 'end' ? 1 - v : v
  }
  return (
    <div
      className="mw-divider"
      data-axis={axis}
      role="separator"
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(value * 100)}
      tabIndex={0}
      style={{ order }}
      onKeyDown={(e) => {
        if (!e.key.startsWith('Arrow')) return
        e.preventDefault()
        const less = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        onValue(value + (less === (from === 'start') ? -0.03 : 0.03))
      }}
      onPointerDown={(e) => {
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        e.preventDefault()
        const uncover = cover()
        // The page of the chat would take the pointer when the drag goes over it.
        const desk = el.closest<HTMLElement>('.mw-desk')!
        desk.dataset.sizing = 'true'
        el.onpointermove = (m) => onValue(share(el, axis === 'x' ? m.clientX : m.clientY))
        el.onlostpointercapture = () => {
          delete desk.dataset.sizing
          el.onpointermove = null
          uncover()
        }
      }}
    />
  )
}

export function Stage({
  layout,
  onLayout,
  parts,
  onParts,
  rail,
  railTools,
  railWidth,
  onRailWidth,
  chats = true,
  board,
  boardHead,
  waiting,
  focus,
  onFocus,
  render,
  badge,
}: {
  layout: Layout
  onLayout: (next: Layout) => void
  parts: Parts
  onParts: (next: Parts) => void
  /** The projects and what needs the user, the buttons in its head, and its width in pixels: null
   *  follows the window. */
  rail: React.ReactNode
  railTools?: React.ReactNode
  railWidth: number | null
  onRailWidth: (px: number) => void
  /** False when no chat can run here: that part then has the terminal only. */
  chats?: boolean
  /** What the captain has beside its chat in place of the tools, and what its head says. The user folds it
   *  apart from the tools. */
  board?: React.ReactNode
  boardHead?: React.ReactNode
  /** How many things wait on the user: the strip of the folded projects shows it. */
  waiting: number
  focus: PanelId
  onFocus: (id: PanelId) => void
  /** The tool of a panel. */
  render: (id: PanelId) => React.ReactNode
  /** A count on the tab of a tool. */
  badge?: (id: PanelId) => React.ReactNode
}): React.JSX.Element {
  const hosts = useMemo(
    () =>
      Object.fromEntries(
        PANELS.map((id) => {
          const el = document.createElement('div')
          el.className = 'mw-tool-host'
          el.dataset.tool = id
          return [id, el]
        }),
      ) as unknown as Record<PanelId, HTMLElement>,
    [],
  )
  const desk = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [stack, setStack] = useState(false)
  const [moving, setMoving] = useState<{ id: PartId; target: PartId | null; side: 'before' | 'after' } | null>(null)
  const solo = !!board
  const boardFolded = useRail((s) => s.folded.includes(BOARD))
  const folded = (id: PartId): boolean => (solo && id !== 'rail' ? id === 'stage' && boardFolded : isFolded(parts, id))
  const setFolded = (id: PartId, on: boolean): void => (solo && id === 'stage' ? foldRow([BOARD], on) : onParts(foldPart(parts, id, on)))
  const nameOf = (id: PartId): string => (solo && id === 'stage' ? 'Orders' : PART_LABEL[id])
  const inChat = !solo && parts.chatTab === 'terminal'
  const drawer = !solo && !inChat && layout.terminal === 'open'
  /** True when a panel can be seen. */
  const visible = (id: PanelId): boolean => {
    if (id === 'chat') return !folded('chat') && !inChat
    if (solo) return false
    if (id === 'terminal') return inChat ? !folded('chat') : drawer && !folded('stage')
    return !folded('stage') && onStage(layout, id)
  }
  // The Files editor and the Terminal stay mounted once they showed.
  const [seen, setSeen] = useState<Set<PanelId>>(() => new Set())
  const shown = PANELS.filter(visible)
  useEffect(() => {
    const keep = shown.filter((id) => (id === 'files' || id === 'terminal') && !seen.has(id))
    if (keep.length) setSeen(new Set([...seen, ...keep]))
  }, [shown.join(), seen])

  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = (): void => setStack(el.offsetWidth > 0 && el.offsetWidth < STACK_BELOW)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // The native browser view and the terminal follow the place of their slot.
  useEffect(() => {
    window.dispatchEvent(new Event('resize'))
  }, [layout.tab, layout.pin, layout.terminal, parts, stack, railWidth])

  const mounted = (id: PanelId): boolean => id === 'chat' || visible(id) || seen.has(id)
  /** True when the slot of a panel is in the page, also in a folded part. */
  const placed = (id: PanelId): boolean => id === 'chat' || (!solo && (id === 'terminal' ? inChat || drawer : onStage(layout, id)))
  const parked = PANELS.filter((id) => mounted(id) && !placed(id))
  const pinned = layout.pin
  // The chat takes about 40% of the width, and about a third while the stage is split (mock A).
  // A part that stands alone beside a strip fills the width.
  const alone = folded('chat') || folded('stage')
  const chatShare = layout.sizes.chat ?? (solo ? 0.68 : pinned ? 0.34 : size(layout, 'chat'))
  const tabs = TOOLS.filter((t) => t !== pinned)
  const focused = (id: PanelId): true | undefined => (focus === id ? true : undefined)
  const pinTitle = pinned ? `Pin ${PANEL_LABEL[layout.tab]} in place of ${PANEL_LABEL[pinned]} (${MOD()}+\\)` : `Pin ${PANEL_LABEL[layout.tab]} and split the stage (${MOD()}+\\)`
  const pin = (): void => {
    const next = pinTab(layout)
    if (pinned) useStore.getState().say(`${PANEL_LABEL[next.pin!]} is pinned now. ${PANEL_LABEL[pinned]} went back to the tabs. The chat and two tools is the most.`)
    onLayout(next)
  }

  // The places leave a gap in the numbers for the line beside the chat.
  const place = (id: PartId): number => parts.order.indexOf(id) * 2 + 2
  const chatFirst = parts.order.indexOf('chat') < parts.order.indexOf('stage')
  // The line of the list goes beside the next part. The line of the chat can be there: then it goes
  // to the other side.
  const chatLine = place('chat') + (chatFirst ? 1 : -1)
  const railLast = parts.order.indexOf('rail') === 2
  const railLine = railLast || (!alone && place('rail') + 1 === chatLine) ? place('rail') - 1 : place('rail') + 1
  const railStart = railLine > place('rail')
  /** The width of the desk, and the width of the list when the user did not set one (workspace.css). */
  const deskWidth = desk.current?.offsetWidth || innerWidth
  const railNow = railWidth ?? Math.min(278, Math.max(208, innerWidth * 0.164))
  const box = (id: PartId): DOMRect => desk.current!.querySelector(`[data-part="${id}"]`)!.getBoundingClientRect()

  /** What each part carries: its place, and the mark of a drag. */
  const part = (id: PartId) => ({
    'data-part': id,
    'data-folded': folded(id) || undefined,
    'data-moving': moving?.id === id || undefined,
    'data-drop': (moving?.target === id && moving.side) || undefined,
  })

  /** A press on the head of a part, away from its buttons: a drag moves the part. */
  const startMove = (id: PartId) => (e: React.PointerEvent<HTMLElement>): void => {
    const on = e.target as HTMLElement
    if (e.button !== 0 || (on.closest('button,a,input,select') && !on.closest('.mw-grip'))) return
    const el = e.currentTarget
    const from = e.clientX
    let uncover: (() => void) | null = null
    let drop: { target: PartId; side: 'before' | 'after' } | null = null
    el.setPointerCapture(e.pointerId)
    el.onpointermove = (m) => {
      if (!uncover) {
        if (Math.abs(m.clientX - from) < DRAG_AFTER) return
        uncover = cover()
      }
      const target = parts.order.find((p) => m.clientX >= box(p).left && m.clientX <= box(p).right)
      drop = target && target !== id ? { target, side: m.clientX < box(target).left + box(target).width / 2 ? 'before' : 'after' } : null
      setMoving({ id, target: drop?.target ?? null, side: drop?.side ?? 'before' })
    }
    el.onpointerup = () => drop && onParts(movePart(parts, id, drop.target, drop.side))
    el.onlostpointercapture = () => {
      el.onpointermove = el.onpointerup = el.onlostpointercapture = null
      uncover?.()
      setMoving(null)
    }
  }

  /** The handle of a part: the pointer drags it, and the arrow keys move it one place. */
  const grip = (id: PartId): React.JSX.Element => (
    <button
      className="mw-grip"
      aria-label={`Move ${nameOf(id)}`}
      title={`Drag to move ${nameOf(id)}. The left and right arrow keys move it too.`}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        onParts(stepPart(parts, id, e.key === 'ArrowLeft' ? -1 : 1))
      }}
    >
      <Icon name="grip" size={13} />
    </button>
  )
  const fold = (id: PartId): React.JSX.Element => (
    <button className="mw-icon mw-fold" aria-label={`Hide ${nameOf(id)}`} title={`Hide ${nameOf(id)}${id === 'chat' ? ` (${MOD()}+.)` : ''}`} onClick={() => setFolded(id, true)}>
      <Icon name={parts.order.indexOf(id) === 2 ? 'foldr' : 'foldl'} size={14} />
    </button>
  )
  /** A folded part: a strip with its name. A click opens it. */
  const strip = (id: PartId): React.JSX.Element => (
    <button className="mw-strip" aria-label={`Show ${nameOf(id)}`} title={`Show ${nameOf(id)}`} onClick={() => setFolded(id, false)}>
      <Icon name={PART_ICON[id]} size={15} />
      {id === 'rail' && waiting > 0 && <span className="mw-counter" aria-label={`${waiting} things wait on you`}>{waiting}</span>}
      <span>{nameOf(id)}</span>
    </button>
  )

  return (
    <div className="mw-desk" ref={desk} data-dragging={moving ? true : undefined} data-split={pinned ? true : undefined} data-stack={stack || undefined}>
      <aside className="mw-rail" aria-label="Projects and chats" {...part('rail')} style={{ order: place('rail'), width: folded('rail') ? undefined : (railWidth ?? undefined) }}>
        {folded('rail') && strip('rail')}
        <header className="mw-panehead" hidden={folded('rail')} onPointerDown={startMove('rail')}>
          {grip('rail')}
          <span className="mw-pane-title">Projects</span>
          <span className="mw-pane-tools">{railTools}{fold('rail')}</span>
        </header>
        <div className="mw-rail-body" hidden={folded('rail')}>{rail}</div>
      </aside>

      {!folded('rail') && (
        <Divider
          axis="x"
          label="Resize the projects"
          order={railLine}
          from={railStart ? 'start' : 'end'}
          value={railNow / deskWidth}
          measure={(x) => (railStart ? x - box('rail').left : box('rail').right - x) / deskWidth}
          onValue={(v) => onRailWidth(v * deskWidth)}
        />
      )}

      <section
        className="mw-panel mw-chatpane"
        aria-label="Chat"
        data-panel-frame="chat"
        data-focused={focused('chat')}
        {...part('chat')}
        style={{ order: place('chat'), flexGrow: alone ? 1 : chatShare }}
        onPointerDown={() => focus !== 'chat' && !inChat && onFocus('chat')}
      >
        {folded('chat') && strip('chat')}
        <header className="mw-panehead" hidden={folded('chat')} onPointerDown={startMove('chat')}>
          {grip('chat')}
          {solo && <span className="mw-pane-title">Chat</span>}
          <div className="mw-stage-tabs" role="tablist" aria-label="Chat or terminal" hidden={solo}>
            {(chats ? (['chat', 'terminal'] as const) : (['terminal'] as const)).map((t) => (
              <button
                key={t}
                role="tab"
                className="mw-stage-tab"
                aria-selected={parts.chatTab === t}
                title={t === 'chat' ? 'The chat with the agent' : 'The terminal of this project. Ctrl+` opens it beside the chat.'}
                onClick={() => {
                  onParts({ ...parts, chatTab: t })
                  onFocus(t)
                }}
              >
                <Icon name={PANEL_ICON[t]} size={13} /> {PANEL_LABEL[t]}
              </button>
            ))}
          </div>
          {!solo && <span className="mw-pane-tools">{fold('chat')}</span>}
        </header>
        {/* The page of T3 Code keeps its size behind the Terminal: a page with no size draws its text
            at a wrong width when it shows again. */}
        <Slot host={hosts.chat} hidden={folded('chat')} behind={inChat} />
        {inChat && <Slot host={hosts.terminal} hidden={folded('chat')} />}
      </section>

      {!folded('chat') && !folded('stage') && (
        <Divider
          axis="x"
          label="Resize the chat"
          order={chatLine}
          from={chatFirst ? 'start' : 'end'}
          value={chatShare}
          measure={(x) => {
            const chat = box('chat')
            return (chatFirst ? x - chat.left : chat.right - x) / (chat.width + box('stage').width)
          }}
          onValue={(v) => onLayout(resize(layout, 'chat', v))}
        />
      )}

      <div className="mw-stage" ref={stage} data-board={solo || undefined} {...part('stage')} style={{ order: place('stage'), flexGrow: alone ? 1 : 1 - chatShare }}>
        {folded('stage') && strip('stage')}
        {solo && (
          <section className="mw-panel mw-live" aria-label="Orders" hidden={folded('stage')}>
            <header className="mw-panehead" onPointerDown={startMove('stage')}>
              {grip('stage')}
              <span className="mw-pane-title">Orders</span>
              <span className="mw-pane-tools">{boardHead}{fold('stage')}</span>
            </header>
            {board}
          </section>
        )}
        {!solo && <div className="mw-panes" hidden={folded('stage')}>
          {pinned && (
            <>
              <section className="mw-panel mw-pinned" aria-label={`${PANEL_LABEL[pinned]}, pinned`} data-panel-frame={pinned} data-focused={focused(pinned)} style={{ flexBasis: `${size(layout, 'split') * 100}%` }} onPointerDown={() => focus !== pinned && onFocus(pinned)}>
                <header className="mw-panehead">
                  <span className="mw-pane-title">
                    <span className="mw-pin-mark"><Icon name="pin" size={13} /></span>
                    <Icon name={PANEL_ICON[pinned]} size={14} /> {PANEL_LABEL[pinned]}
                  </span>
                  <small className="mw-pin-note">Pinned. Stays when you open another tool.</small>
                  <span className="mw-pane-tools">
                    <button className="mw-ghost mw-small" title={`Unpin (${MOD()}+\\)`} onClick={() => onLayout(unpin(layout))}>
                      <Icon name="x" size={12} /> Unpin
                    </button>
                  </span>
                </header>
                <Slot host={hosts[pinned]} />
              </section>
              <Divider axis={stack ? 'y' : 'x'} label="Resize the two tools" value={size(layout, 'split')} onValue={(v) => onLayout(resize(layout, 'split', v))} />
            </>
          )}
          <section className="mw-panel mw-live" aria-label={PANEL_LABEL[layout.tab]} data-panel-frame={layout.tab} data-focused={focused(layout.tab)} onPointerDown={() => focus !== layout.tab && onFocus(layout.tab)}>
            <header className="mw-panehead" onPointerDown={startMove('stage')}>
              {grip('stage')}
              <div className="mw-stage-tabs" role="tablist" aria-label="Tools">
                {tabs.map((t) => (
                  <button
                    key={t}
                    role="tab"
                    className="mw-stage-tab"
                    aria-selected={t === layout.tab}
                    tabIndex={t === layout.tab ? 0 : -1}
                    onKeyDown={(event) => {
                      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
                      const index = tabs.indexOf(t)
                      const last = tabs.length - 1
                      let target
                      switch (event.key) {
                        case 'ArrowLeft': target = index === 0 ? last : index - 1; break
                        case 'ArrowRight': target = index === last ? 0 : index + 1; break
                        case 'Home': target = 0; break
                        case 'End': target = last; break
                        default: return
                      }
                      event.preventDefault()
                      const next = event.currentTarget.parentElement?.querySelectorAll('button')[target]
                      next?.focus()
                      next?.click()
                    }}
                    title={`${PANEL_LABEL[t]} (Alt+${TOOLS.indexOf(t) + 1})`}
                    onClick={() => {
                      onLayout({ ...showTool(layout, t), back: null })
                      onFocus(t)
                    }}
                  >
                    <Icon name={PANEL_ICON[t]} size={13} /> {PANEL_LABEL[t]} {badge?.(t)}
                  </button>
                ))}
              </div>
              <span className="mw-pane-tools">
                <button className="mw-icon" aria-label={pinTitle} title={pinTitle} onClick={pin}>
                  <Icon name="pin" size={13} />
                </button>
                {fold('stage')}
              </span>
            </header>
            {layout.back && (
              <div className="mw-autobar" role="status">
                <Icon name="back" size={13} />
                <span>{layout.back.why}</span>
                <button className="mw-chipbtn" onClick={() => onLayout(goBack(layout))}>
                  Back to {PANEL_LABEL[layout.back.tool === pinned ? layout.tab : layout.back.tool]} <kbd className="mw-kbd">Esc</kbd>
                </button>
              </div>
            )}
            <Slot host={hosts[layout.tab]} />
          </section>
        </div>}
        {drawer && !folded('stage') && (
          <Divider axis="y" from="end" label="Resize the Terminal" value={size(layout, 'terminal')} onValue={(v) => onLayout(resize(layout, 'terminal', v))} />
        )}
        {drawer && (
          <section className="mw-panel mw-drawer" hidden={folded('stage')} aria-label="Terminal" data-panel-frame="terminal" data-focused={focused('terminal')} style={{ flexBasis: `${size(layout, 'terminal') * 100}%` }} onPointerDown={() => focus !== 'terminal' && onFocus('terminal')}>
            <Slot host={hosts.terminal} />
          </section>
        )}
      </div>
      {/* The tools that stay mounted while they do not show. */}
      <div className="mw-park" hidden>
        {parked.map((id) => <Slot key={id} host={hosts[id]} />)}
      </div>
      {PANELS.map((id) => (mounted(id) ? createPortal(render(id), hosts[id], id) : null))}
    </div>
  )
}
