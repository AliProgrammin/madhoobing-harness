import { useEffect, useMemo, useState } from 'react'
import { marked } from 'marked'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { FileNode, Project } from '@shared/types'

const EDITABLE = /\.(md|txt|json|ts|tsx|js|jsx|mjs|css|html|ya?ml|toml|sh|py|rs|go|sql)$/i
const MARKDOWN = /\.(md|markdown)$/i

/** A folder shows its contents when open, like every file tree anyone already knows.
 *  Everything starts closed except the path to what you are looking at. */
function Tree({
  nodes,
  depth,
  current,
  open,
  toggle,
  onPick,
}: {
  nodes: FileNode[]
  depth: number
  current: string | null
  open: Set<string>
  toggle: (path: string) => void
  onPick: (n: FileNode) => void
}): React.JSX.Element {
  return (
    <>
      {nodes.map((n) => {
        const isOpen = open.has(n.path)
        return (
          <div key={n.path}>
            <button
              className="tnode"
              aria-current={current === n.path}
              aria-expanded={n.dir ? isOpen : undefined}
              title={n.name}
              style={{ paddingLeft: 6 + depth * 12 }}
              onClick={() => (n.dir ? toggle(n.path) : onPick(n))}
            >
              <span className={`twist ${n.dir ? '' : 'leaf'}`}>
                {n.dir && <Icon name="chev" size={11} />}
              </span>
              <span className="ticon">
                <Icon name={n.dir ? 'folder' : 'file'} size={12.5} />
              </span>
              <span className="tname">{n.name}</span>
            </button>
            {n.dir && isOpen && n.children?.length ? (
              <Tree
                nodes={n.children}
                depth={depth + 1}
                current={current}
                open={open}
                toggle={toggle}
                onPick={onPick}
              />
            ) : null}
          </div>
        )
      })}
    </>
  )
}

/** Only what the harness owns, or everything. The harness view is the one you want most
 *  days: tickets, milestones, memory and the agreed artifacts. */
function onlyFactory(nodes: FileNode[]): FileNode[] {
  const keep = new Set(['.factory', 'AGENTS.md', 'README.md', '.claude'])
  return nodes.filter((n) => keep.has(n.name))
}

export function FilesPanel({ project }: { project: Project }): React.JSX.Element {
  const { say, pendingFile, set } = useStore()
  const [tree, setTree] = useState<FileNode[]>([])
  const [scope, setScope] = useState<'harness' | 'all'>('harness')
  const [open, setOpen] = useState<Set<string>>(new Set(['.factory', '.factory/tickets']))
  const [file, setFile] = useState<string | null>(null)
  const [content, setContent] = useState<{ text: string | null; url: string; ext: string } | null>(null)
  const [draft, setDraft] = useState('')
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(true)

  useEffect(() => {
    void window.harness.files.tree(project.id).then((r) => {
      if (r.ok) setTree(r.data)
    })
  }, [project.id])

  const shown = useMemo(() => (scope === 'all' ? tree : onlyFactory(tree)), [tree, scope])

  const toggle = (path: string): void =>
    setOpen((s) => {
      const next = new Set(s)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  const openFile = async (rel: string): Promise<void> => {
    const r = await window.harness.files.read(project.id, rel)
    if (!r.ok) return say(r.error)
    setFile(rel)
    setContent(r.data)
    setDraft(r.data.text ?? '')
    setDirty(false)
    setPreview(true)
  }

  // The strip's Edit action names a file before this panel shows. Open it once, then let
  // the panel go back to its own picks.
  useEffect(() => {
    if (!pendingFile) return
    set('pendingFile', null)
    void openFile(pendingFile)
  }, [pendingFile])

  const save = async (): Promise<void> => {
    if (!file) return
    const r = await window.harness.files.write(project.id, file, draft)
    if (!r.ok) return say(r.error)
    setDirty(false)
    say(`Saved ${file.split('/').pop()}`)
  }

  const html = useMemo(
    () => (file && MARKDOWN.test(file) ? (marked.parse(draft, { async: false }) as string) : ''),
    [draft, file],
  )

  const canEdit = !!file && EDITABLE.test(file) && content?.text !== null

  return (
    <div className="panel panel-row">
      <nav className="tree" aria-label="Files">
        <div className="tree-head">
          <div className="seg" style={{ flex: 1 }}>
            <button
              style={{ flex: 1, justifyContent: 'center' }}
              aria-pressed={scope === 'harness'}
              onClick={() => setScope('harness')}
            >
              Harness
            </button>
            <button
              style={{ flex: 1, justifyContent: 'center' }}
              aria-pressed={scope === 'all'}
              onClick={() => setScope('all')}
            >
              All files
            </button>
          </div>
        </div>
        <div className="tree-body scroll">
          <Tree
            nodes={shown}
            depth={0}
            current={file}
            open={open}
            toggle={toggle}
            onPick={(n) => void openFile(n.path)}
          />
        </div>
      </nav>

      <div className="editor">
        {file ? (
          <>
            <div className="ed-head">
              <span className="chip" title={file}>
                {file.split('/').pop()}
              </span>
              {canEdit ? (
                <>
                  <span className="dim3" style={{ fontSize: 11.5 }}>
                    {dirty ? 'Unsaved changes' : 'Saved'}
                  </span>
                  {MARKDOWN.test(file) && (
                    <div className="seg">
                      <button aria-pressed={preview} onClick={() => setPreview(true)}>
                        <Icon name="eye" size={12} />
                        Preview
                      </button>
                      <button aria-pressed={!preview} onClick={() => setPreview(false)}>
                        Edit
                      </button>
                    </div>
                  )}
                  <div className="spacer" />
                  <button className="btn btn-sm" disabled={!dirty} onClick={() => void save()}>
                    <Icon name="check" size={12} />
                    Save
                  </button>
                </>
              ) : (
                <>
                  <span className="readonly">
                    <Icon name="eye" size={11} />
                    Read only
                  </span>
                  <div className="spacer" />
                  <button
                    className="btn btn-sm"
                    onClick={() => void window.harness.files.open(project.id, file)}
                  >
                    Open elsewhere
                  </button>
                </>
              )}
            </div>

            <div className="ed-body scroll" style={{ padding: 0, display: 'flex', minHeight: 0 }}>
              {canEdit ? (
                <>
                  {!(MARKDOWN.test(file) && preview) && (
                  <textarea
                    className="scroll"
                    value={draft}
                    spellCheck={false}
                    onChange={(e) => {
                      setDraft(e.target.value)
                      setDirty(true)
                    }}
                    onBlur={() => dirty && void save()}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
                        e.preventDefault()
                        void save()
                      }
                    }}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      resize: 'none',
                      border: 0,
                      outline: 'none',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      font: '12.5px/1.75 var(--f-mono)',
                      padding: '18px 22px',
                    }}
                  />
                  )}
                  {MARKDOWN.test(file) && preview && (
                    <div
                      className="scroll"
                      style={{ flex: 1, minWidth: 0, padding: '20px 30px' }}
                    >
                      <div className="doc" dangerouslySetInnerHTML={{ __html: html }} />
                    </div>
                  )}
                </>
              ) : (
                <Viewer url={content?.url ?? ''} ext={content?.ext ?? ''} name={file} />
              )}
            </div>
          </>
        ) : (
          <div className="empty" style={{ marginTop: 70 }}>
            <div className="empty-glyph">
              <Icon name="file" size={20} />
            </div>
            <h3>Pick a file</h3>
            <p>Markdown opens as a page, with an Edit toggle. Everything else opens to read.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function Viewer({ url, ext, name }: { url: string; ext: string; name: string }): React.JSX.Element {
  if (/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(name))
    return (
      <div className="scroll" style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 24 }}>
        <img src={url} alt={name} style={{ maxWidth: '100%', borderRadius: 8 }} />
      </div>
    )
  if (/\.(mp4|webm|mov|m4v)$/i.test(name))
    return (
      <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 24 }}>
        <video src={url} controls style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }} />
      </div>
    )
  if (/\.pdf$/i.test(name))
    return <iframe src={url} title={name} style={{ flex: 1, border: 0, background: '#fff' }} />
  return (
    <div className="empty" style={{ marginTop: 60 }}>
      <div className="empty-glyph">
        <Icon name="file" size={20} />
      </div>
      <h3>No viewer for {ext || 'this file'} yet</h3>
      <p>Open it in the app that owns it, and it stays where it is on disk.</p>
    </div>
  )
}
