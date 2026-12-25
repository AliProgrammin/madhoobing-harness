// The work of Claude in the chat, as in the mock: each run of tool calls is one compact block
// ("Edited 1 file · Ran 1 command") that opens to the tool lines. Each tool line opens to its
// input, the diff of each file it changes (with Files and Changes buttons), and its result or the
// live output of its command. A command that runs shows under the block while the block is
// closed, so its output is always in view.
import { useState } from 'react'
import { toolFiles, toolRunning, workSummary, type ToolDiff, type ToolItem } from '@shared/chat'
import { Icon } from '../icons'
import { counts, diffRows, type DiffRow } from './diffrows'
import { DiffLines } from './DiffLines'
import { openInChanges, openInFiles, relPath, showTerminal } from './chats'

const KIND_ICON: Record<string, string> = { edit: 'edit', delete: 'trash', move: 'edit', execute: 'term', read: 'file', search: 'search', fetch: 'globe' }

/** The state of a tool line in words. A line that did not end in a turn that ended stopped. */
export function toolState(tool: ToolItem, working: boolean, waiting: boolean): string {
  if (toolRunning(tool)) return !working ? 'Stopped' : waiting ? 'Waits for you' : 'Running'
  switch (tool.status) {
    case 'completed':
      return 'Done'
    case 'failed':
      return tool.term?.exit != null ? `Failed, exit ${tool.term.exit}` : 'Failed'
    case 'refused':
      return 'Not allowed'
    default:
      return 'Stopped'
  }
}

function FileDiff({ projectId, diff }: { projectId: string; diff: ToolDiff }): React.JSX.Element {
  const rel = relPath(projectId, diff.path)
  const name = rel ?? diff.path
  return (
    <div className="mw-call-diff">
      <div className="mw-row">
        <span className="mw-call-path" title={diff.path}>{name}</span>
        {rel !== null && (
          <>
            <button className="mw-ghost mw-end mw-small" onClick={() => openInFiles(projectId, diff.path, diff.line)}>
              <Icon name="file" size={12} /> Open in Files
            </button>
            <button className="mw-ghost mw-small" onClick={() => openInChanges(projectId, diff.path)}>
              <Icon name="branch" size={12} /> Open in Changes
            </button>
          </>
        )}
      </div>
      <DiffLines rows={diffRows(diff.oldText, diff.newText, diff.line ?? 1, 2)} label={`Changes in ${name}`} numbered={diff.line !== null || diff.oldText === null} />
    </div>
  )
}

/** The input, the diffs and the result of one tool call. The permission card shows it too,
 *  `brief`: with no result, because the tool has not run. */
export function ToolDetail({ projectId, tool, working, brief = false }: { projectId: string; tool: ToolItem; working: boolean; brief?: boolean }): React.JSX.Element {
  const running = toolRunning(tool) && working
  return (
    <div className="mw-call-body">
      {tool.command ? (
        <pre className="mw-cmd"><span>$</span> {tool.command}</pre>
      ) : (
        tool.input && (
          <>
            <small>Input</small>
            <pre className="mw-pre">{tool.input}</pre>
          </>
        )
      )}
      {(tool.diffs ?? []).map((d, i) => <FileDiff key={i} projectId={projectId} diff={d} />)}
      {brief ? null : tool.term ? (
        <>
          <div className="mw-row mw-call-out">
            <small>Output</small>
            <button className="mw-ghost mw-small mw-end" onClick={() => showTerminal(projectId, 'agent')}>
              <Icon name="term" size={12} /> Show in Terminal
            </button>
          </div>
          <pre className="mw-pre mw-term-out" data-live={running || undefined}>
            {tool.term.text || (running ? 'Waiting for output...' : 'No output.')}
          </pre>
        </>
      ) : (
        tool.output && (
          <>
            <small>Result</small>
            <pre className="mw-pre">{tool.output}</pre>
          </>
        )
      )}
    </div>
  )
}

function ToolLine({ projectId, tool, working, waiting }: { projectId: string; tool: ToolItem; working: boolean; waiting: boolean }): React.JSX.Element {
  // An edit opens to its diff, and a running command to its output, until the user opens or
  // closes the line.
  const [chosen, setOpen] = useState<boolean | null>(null)
  const open = chosen ?? (!!tool.diffs?.length || (toolRunning(tool) && working && tool.tool === 'execute'))
  const state = toolState(tool, working, waiting)
  return (
    <div className="mw-call" data-status={toolRunning(tool) && !working ? 'stopped' : tool.status} data-tool-id={tool.id}>
      <button className="mw-call-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={KIND_ICON[tool.tool ?? ''] ?? 'bolt'} size={13} />
        <span className="mw-call-title">{tool.title}</span>
        {tool.name && <small className="mw-call-name">{tool.name}</small>}
        <small className="mw-call-state">{state}</small>
      </button>
      {open && <ToolDetail projectId={projectId} tool={tool} working={working} />}
    </div>
  )
}

/** The changed lines that the card of an edit shows. */
const CARD_LINES = 5

/** F173, the chat card of an edit (mock B): the first file that the run of tool calls changed,
 *  its +/- counts, a few changed lines, and Open in Changes. The other files are named under it. */
export function EditCard({ projectId, tools }: { projectId: string; tools: ToolItem[] }): React.JSX.Element | null {
  const done = tools.filter((t) => t.status === 'completed' && t.diffs?.length)
  const diffs: ToolDiff[] = done.flatMap((t) => t.diffs ?? [])
  if (!diffs.length) return null
  const files = [...new Set(diffs.map((d) => d.path))]
  const first = files[0]
  const rows: DiffRow[] = []
  let plus = 0
  let minus = 0
  for (const d of diffs) {
    const r = diffRows(d.oldText, d.newText, d.line ?? 1, 0)
    const c = counts(r)
    plus += c.plus
    minus += c.minus
    if (d.path === first) rows.push(...r.filter((x) => x.type === 'add' || x.type === 'del'))
  }
  const rel = relPath(projectId, first)
  const name = rel ?? first
  const others = files.slice(1).map((f) => relPath(projectId, f) ?? f)
  const numbered = diffs.find((d) => d.path === first)?.line !== null
  return (
    <div className="mw-card mw-edit-card" data-file={name}>
      <div className="mw-card-head">
        <Icon name="file" size={13} />
        <code className="mw-card-path" title={first}>{name}</code>
        <small className="mw-card-tag">Edited</small>
        <span className="mw-dp-plus">+{plus}</span>
        <span className="mw-dp-minus">-{minus}</span>
      </div>
      {rows.length > 0 && <DiffLines rows={rows.slice(0, CARD_LINES)} label={`Changed lines in ${name}`} numbered={numbered} />}
      <div className="mw-card-foot">
        {rel !== null && (
          <>
            <button className="mw-primary mw-small" onClick={() => openInChanges(projectId, first)}>
              <Icon name="branch" size={12} /> Open in Changes
            </button>
            <button className="mw-button mw-small" onClick={() => openInFiles(projectId, first)}>
              <Icon name="file" size={12} /> Open in Files
            </button>
          </>
        )}
        {(rows.length > CARD_LINES || others.length > 0) && (
          <small className="mw-end">
            {rows.length > CARD_LINES ? `${rows.length - CARD_LINES} more lines` : ''}
            {rows.length > CARD_LINES && others.length > 0 ? ', and ' : ''}
            {others.length === 1 ? `1 more file: ${others[0]}` : others.length > 1 ? `${others.length} more files` : ''}
          </small>
        )}
      </div>
    </div>
  )
}

/** One run of tool calls. `waitingId` is the tool call that a permission card waits for. */
export function WorkBlock({ projectId, tools, working, waitingId }: { projectId: string; tools: ToolItem[]; working: boolean; waitingId: string | null }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const live = working ? tools.filter((t) => toolRunning(t)) : []
  const files = [...new Set(tools.flatMap(toolFiles))]
  return (
    <div className="mw-work" data-running={live.length > 0 || undefined}>
      <button className="mw-work-sum" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'down' : 'chev'} size={11} />
        <span>{workSummary(tools)}</span>
        {live.length > 0 && <small>· Running</small>}
      </button>
      <EditCard projectId={projectId} tools={tools} />
      {open && files.length > 0 && (
        <div className="mw-row mw-wrap mw-work-files">
          {files.map((f) => (
            <button key={f} className="mw-ghost mw-small" title={`Open ${f} in Changes`} disabled={relPath(projectId, f) === null} onClick={() => openInChanges(projectId, f)}>
              <Icon name="file" size={12} /> {f.slice(f.lastIndexOf('/') + 1)}
            </button>
          ))}
        </div>
      )}
      {(open ? tools : live).map((t) => (
        <ToolLine key={t.id} projectId={projectId} tool={t} working={working} waiting={t.id === waitingId} />
      ))}
    </div>
  )
}
