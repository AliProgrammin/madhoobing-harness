// The Terminal panel of the new workspace, as in the mock, with three tabs:
// - Agent: the commands that Claude ran in the chat on the screen, with their output as it
//   comes, and how each one ended.
// - Shell: the terminal of the chat, a shell in the folder of the chat (core/chat-terminal.ts).
// - Project: the herdr terminal of the project.
// The panel opens on Agent, as in the mock. A project with no chat has the project terminal
// only. A tab that never showed starts nothing: the shell of a chat starts the first time its
// tab shows.
import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import type { Project } from '@shared/types'
import { agentName, toolRunning, type ChatView, type ToolItem } from '@shared/chat'
import { TerminalView, themeColors } from '../components/TerminalView'
import { useStore } from '../store'
import { useChats, type TermTab } from './chats'
import { toolState } from './Work'
import { Icon } from '../icons'

const TAB_LABEL: Record<TermTab, string> = { agent: 'Agent', shell: 'Shell', project: 'Project' }

/** The commands of the agent in a chat. */
function AgentLog({ chat }: { chat: ChatView }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const commands = chat.items.filter((i): i is ToolItem => i.kind === 'tool' && (i.tool === 'execute' || !!i.term))
  const working = chat.status === 'working'
  const last = commands[commands.length - 1]
  const waitingId = chat.ask?.kind === 'permission' ? chat.ask.card.tool?.id : undefined
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [commands.length, last?.term?.text, last?.status])
  return (
    <div className="mw-agentlog" ref={ref} aria-label={`The commands of ${agentName(chat)}`}>
      {commands.length === 0 ? (
        <p className="mw-agentlog-quiet">{agentName(chat)} ran no command in this chat yet. Each command and its output shows here while it runs.</p>
      ) : (
        commands.map((t) => (
          <div key={t.id} className="mw-agentcmd" data-status={toolRunning(t) && !working ? 'stopped' : t.status}>
            {/* Before its input comes, a command has only its title ("Terminal"). */}
            <div>{t.command ? <><span className="mw-prompt-mark">$</span> {t.command}</> : t.title}</div>
            {(t.term?.text || t.output) && <pre>{t.term?.text || t.output}</pre>}
            <small>{toolState(t, working, t.id === waitingId)}</small>
          </div>
        ))
      )}
    </div>
  )
}

/** The shell of a chat in xterm. The shell runs in the main process; this is a view of it. */
function ChatShell({ project, chat }: { project: Project; chat: ChatView }): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const [ended, setEnded] = useState(false)
  const [run, setRun] = useState(0)

  useEffect(() => {
    const el = host.current
    if (!el) return
    setEnded(false)
    const terminal = new Terminal({
      fontFamily: getComputedStyle(el).getPropertyValue('--f-mono').trim() || 'ui-monospace, monospace',
      fontSize: 12,
      lineHeight: 1.25,
      cursorBlink: true,
      allowProposedApi: true,
      theme: themeColors(el),
      scrollback: 5000,
      linkHandler: { activate: (_e, uri) => void window.harness.browser.open(uri, project.id), allowNonHttpProtocols: false },
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.loadAddon(new WebLinksAddon((event, uri) => {
      event.preventDefault()
      void window.harness.browser.open(uri, project.id)
    }))
    terminal.open(el)
    if (el.offsetWidth) fit.fit()
    let live = true
    let ready = false
    const early: string[] = []
    const off = window.harness.on('chatterm:data', (msg: { key: string; data: string; ended?: boolean }) => {
      if (!live || msg.key !== chat.key) return
      if (!ready) early.push(msg.data)
      else terminal.write(msg.data)
      if (msg.ended) setEnded(true)
    })
    void window.harness.chatTerminal.open(chat.key, terminal.cols, terminal.rows).then((r) => {
      if (!live) return
      if (!r.ok) {
        terminal.write(`\x1b[31m${r.error}\x1b[0m\r\n`)
        return
      }
      // The output so far, then what came while the answer was on its way.
      terminal.write(r.data.backlog)
      ready = true
      for (const d of early.splice(0)) terminal.write(d)
      const at = document.activeElement
      const typing = at instanceof HTMLElement && at.matches('input,textarea,[contenteditable="true"]') && !at.closest('.xterm')
      if (!useStore.getState().palette && !typing) terminal.focus()
    })
    terminal.onData((data) => void window.harness.chatTerminal.write(chat.key, data))
    let settle: ReturnType<typeof setTimeout> | undefined
    const resize = (): void => {
      clearTimeout(settle)
      settle = setTimeout(() => {
        // A hidden tab measures zero: the shell keeps its size until it shows again.
        if (!el.offsetWidth || !el.offsetHeight) return
        try {
          fit.fit()
          void window.harness.chatTerminal.resize(chat.key, terminal.cols, terminal.rows)
        } catch {
          /* the panel can be measured mid-layout */
        }
      }, 100)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    window.addEventListener('resize', resize)
    return () => {
      live = false
      off()
      clearTimeout(settle)
      ro.disconnect()
      window.removeEventListener('resize', resize)
      terminal.dispose()
    }
  }, [chat.key, project.id, run])

  return (
    <div className="mw-shell">
      <div className="term-host mw-shell-host" ref={host} data-chat={chat.key} onContextMenu={(e) => e.preventDefault()} />
      {ended && (
        <button className="mw-shell-again" onClick={() => setRun(run + 1)}>
          Start a new shell in {chat.cwd.slice(chat.cwd.lastIndexOf('/') + 1) || chat.cwd}
        </button>
      )}
    </div>
  )
}

export function TerminalPanel({ project, chat, bar }: { project: Project; chat: ChatView | null; bar?: React.ReactNode }): React.JSX.Element {
  const chosen = useChats((s) => s.termTab[project.id])
  const tabs: TermTab[] = chat ? ['agent', 'shell', 'project'] : ['project']
  const tab: TermTab = chosen && tabs.includes(chosen) ? chosen : chat ? 'agent' : 'project'
  // A tab mounts the first time it shows, and stays, so its terminal keeps running.
  const [seen, setSeen] = useState<Set<string>>(() => new Set())
  const id = tab === 'shell' && chat ? `shell:${chat.key}` : tab
  useEffect(() => {
    if (!seen.has(id)) setSeen(new Set([...seen, id]))
    // A terminal that shows again fits itself to the panel.
    window.dispatchEvent(new Event('resize'))
  }, [id, seen])
  const pick = (t: TermTab): void => useChats.setState((s) => ({ termTab: { ...s.termTab, [project.id]: t } }))
  return (
    <div className="mw-terminal">
      <div className="mw-subbar" hidden={!bar && tabs.length === 1}>
        {bar && (
          <span className="mw-subbar-title">
            <Icon name="term" size={13} /> Terminal
          </span>
        )}
        <div className="mw-row" role="tablist" aria-label="Terminals">
          {tabs.map((t) => (
            <button key={t} role="tab" className="mw-tab" aria-selected={t === tab} onClick={() => pick(t)} title={t === 'shell' && chat ? `A shell in ${chat.cwd}` : undefined}>
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>
        {tab === 'shell' && chat && <span className="mw-subbar-path" title={chat.cwd}>{chat.cwd}</span>}
        {bar}
      </div>
      {chat && (
        <div className="mw-term-body" hidden={tab !== 'agent'}>
          <AgentLog chat={chat} />
        </div>
      )}
      {chat && (seen.has(`shell:${chat.key}`) || tab === 'shell') && (
        <div className="mw-term-body" hidden={tab !== 'shell'}>
          <ChatShell key={chat.key} project={project} chat={chat} />
        </div>
      )}
      {(seen.has('project') || tab === 'project') && (
        <div className="mw-term-body" hidden={tab !== 'project'}>
          <TerminalView project={project} />
        </div>
      )}
    </div>
  )
}
