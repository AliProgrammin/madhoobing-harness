import { useEffect, useMemo, useState } from 'react'
import { marked } from 'marked'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { FileNode, Project } from '@shared/types'

const EDITABLE = /\.(md|txt|json|ts|tsx|js|jsx|mjs|css|html|ya?ml|toml|sh|py|rs|go|sql)$/i
const MARKDOWN = /\.(md|markdown)$/i

function Tree({
  nodes,
  depth,
  current,
  onPick,
}: {
  nodes: FileNode[]
  depth: number
  current: string | null
  onPick: (n: FileNode) => void
}): React.JSX.Element {
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  return (
    <>
      {nodes.map((n) => (
        <div key={n.path}>
          <button
            className="tnode"
            aria-current={current === n.path}
            style={{ paddingLeft: 8 + depth * 13 }}
            onClick={() => (n.dir ? setClosed((c) => ({ ...c, [n.path]: !c[n.path] })) : onPick(n))}
          >
            <span className="ind">
              <Icon name={n.dir ? 'folder' : 'file'} size={13} />
            </span>
            {n.name}
          </button>
          {n.dir && !closed[n.path] && n.children?.length ? (
            <Tree nodes={n.children} depth={depth + 1} current={current} onPick={onPick} />
          ) : null}
        </div>
      ))}
    </>
  )
}

export function FilesPanel({ project }: { project: Project }): React.JSX.Element {
  const say = useStore((s) => s.say)
  const [tree, setTree] = useState<FileNode[]>([])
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

  const openFile = async (rel: string): Promise<void> => {
    const r = await window.harness.files.read(project.id, rel)
    if (!r.ok) return say(r.error)
    setFile(rel)
    setContent(r.data)
    setDraft(r.data.text ?? '')
    setDirty(false)
  }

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
    <div className="panel" style={{ flexDirection: 'row' }}>
      <nav className="tree scroll" aria-label="Files">
        <Tree nodes={tree} depth={0} current={file} onPick={(n) => void openFile(n.path)} />
      </nav>

      <div className="editor">
        {file ? (
          <>
            <div className="ed-head">
              <span className="chip">{file.split('/').pop()}</span>
              {canEdit ? (
                <>
                  <span className="dim3" style={{ fontSize: 11.5 }}>
                    {dirty ? 'Unsaved changes' : 'Saved'}
                  </span>
                  {MARKDOWN.test(file) && (
                    <button className="btn btn-sm btn-ghost" onClick={() => setPreview((p) => !p)}>
                      <Icon name="eye" size={12} />
                      {preview ? 'Edit only' : 'Preview'}
                    </button>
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
                  {MARKDOWN.test(file) && preview && (
                    <div
                      className="scroll"
                      style={{ flex: 1, minWidth: 0, borderLeft: '1px solid var(--line)', padding: '18px 26px' }}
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
            <p>Markdown opens editable with a live preview. Everything else opens to read.</p>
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
