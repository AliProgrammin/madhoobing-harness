import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../icons'
import { BACKUP_AGENTS, type BackupAgent } from '../../../shared/types'

const AGENT: Record<BackupAgent['agent'], { label: string; env: string; example: string }> = {
  claude: { label: 'Claude Code', env: 'CLAUDE_CONFIG_DIR', example: '~/.claude-personal' },
  codex: { label: 'Codex', env: 'CODEX_HOME', example: '~/.codex-personal' },
  opencode: { label: 'OpenCode', env: 'XDG_DATA_HOME', example: '~/.local/share-personal' },
}

const field: React.CSSProperties = {
  height: 30,
  borderRadius: 'var(--r-md)',
  border: '1px solid var(--line)',
  background: 'var(--bg)',
  padding: '0 9px',
  font: '12px var(--f-mono)',
  outline: 'none',
}

/** Who takes the work when a session in this project hits its usage limit, in order. The
 *  app first nudges an idle agent pane; with none, it starts the first entry here that is
 *  not at its own limit. Saved on each change. */
export function Backups({ projectId, onClose }: { projectId: string; onClose: () => void }): React.JSX.Element {
  const { warn } = useStore()
  const [list, setList] = useState<BackupAgent[]>([])

  useEffect(() => {
    void window.harness.backups.get(projectId).then((r) => (r.ok ? setList(r.data) : warn(r.error)))
  }, [projectId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const save = (next: BackupAgent[]): void => {
    setList(next)
    void window.harness.backups.set(projectId, next).then((r) => !r.ok && warn(r.error))
  }
  const change = (i: number, entry: Partial<BackupAgent>): void => save(list.map((b, j) => (j === i ? { ...b, ...entry } : b)))
  const swap = (i: number, j: number): void => {
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    save(next)
  }

  return (
    <div className="veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" style={{ width: 'min(640px, 92vw)' }} role="dialog" aria-label="Backup agents">
        <div className="pal-input" style={{ gap: 10 }}>
          <Icon name="reload" size={15} />
          <b style={{ flex: 1, fontSize: 14.5 }}>Backup agents</b>
          <span className="kbd">esc</span>
        </div>

        <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="dim3" style={{ fontSize: 12, lineHeight: 1.5 }}>
            When an agent here hits its usage limit, the app types &quot;continue&quot; into an idle agent
            pane. With none idle, it starts the first agent below that is not at its limit, in a new
            pane. An empty account folder is the agent&apos;s default account.
          </div>

          {list.length > 0 && (
            <ol className="backups">
              {list.map((b, i) => (
                <li key={i} className="pick" style={{ alignItems: 'center', cursor: 'default' }}>
                  <span className="mono dim3" style={{ width: 14, fontSize: 12 }}>{i + 1}</span>
                  <select
                    aria-label="Agent"
                    value={b.agent}
                    onChange={(e) => change(i, { agent: e.target.value as BackupAgent['agent'] })}
                    style={{ ...field, width: 128 }}
                  >
                    {BACKUP_AGENTS.map((a) => (
                      <option key={a} value={a}>{AGENT[a].label}</option>
                    ))}
                  </select>
                  <input
                    aria-label="Account folder"
                    title={`Sets ${AGENT[b.agent].env} for this agent`}
                    value={b.account}
                    placeholder={`${AGENT[b.agent].env}, e.g. ${AGENT[b.agent].example}`}
                    spellCheck={false}
                    onChange={(e) => change(i, { account: e.target.value })}
                    style={{ ...field, flex: 1, minWidth: 0 }}
                  />
                  <button className="iconbtn up" aria-label="Move up" disabled={i === 0} onClick={() => swap(i, i - 1)}>
                    <Icon name="chev" size={13} />
                  </button>
                  <button className="iconbtn" aria-label="Remove" onClick={() => save(list.filter((_, j) => j !== i))}>
                    <Icon name="x" size={13} />
                  </button>
                </li>
              ))}
            </ol>
          )}

          <div>
            <button className="btn btn-sm" onClick={() => save([...list, { agent: 'claude', account: '' }])}>
              <Icon name="plus" size={12} />
              Add a backup agent
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
