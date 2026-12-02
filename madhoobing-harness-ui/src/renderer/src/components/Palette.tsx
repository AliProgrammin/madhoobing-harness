import { useEffect, useMemo, useState } from 'react'
import { useStore, type Tab } from '../store'
import { Icon } from '../icons'
import { keyLabels } from '../column'
import { MAC, currentRows, openNext, openRow, toggleColumn } from './ProjectsColumn'

interface Item {
  label: string
  sub: string
  group: string
  color?: string
  run: () => void
}

export function Palette(): React.JSX.Element {
  const { projects, states, attention, behind, openId, herdrSidebarHidden, set, setHerdrSidebar, addProject, scanProjects, say, openFile } = useStore()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [files, setFiles] = useState<string[]>([])

  // The files of the open project, read once each time the palette opens.
  useEffect(() => {
    if (!openId) return
    let live = true
    void window.harness.files.list(openId).then((r) => {
      if (live && r.ok) setFiles(r.data.paths)
    })
    return () => {
      live = false
    }
  }, [openId])

  const items = useMemo<Item[]>(() => {
    const keys = keyLabels(MAC)
    const list: Item[] = currentRows().map((row) => ({
      label: row.project.name,
      sub: row.key ? keys.project.replace('1-9', String(row.key)) : row.project.kind,
      group: 'Projects',
      color: row.project.color,
      run: () => openRow(row),
    }))
    if (openId)
      for (const [tab, label] of [
        ['board', 'Board'],
        ['review', 'Review'],
        ['artifacts', 'Artifacts'],
        ['files', 'Files'],
        ['browser', 'Browser'],
      ] as [Tab, string][])
        list.push({ label, sub: 'this project', group: 'Go to', run: () => set('tab', tab) })

    if (projects.length)
      list.push(
        { label: 'Next that needs you', sub: keys.next, group: 'Go to', run: openNext },
        { label: 'Fold or open the projects column', sub: keys.fold, group: 'Do', run: toggleColumn },
      )
    list.push(
      {
        label: herdrSidebarHidden ? 'Show the herdr sidebar in the terminal' : 'Hide the herdr sidebar in the terminal',
        sub: 'herdr config',
        group: 'Do',
        run: () => void setHerdrSidebar(!herdrSidebarHidden),
      },
      { label: 'Create a project…', sub: 'new, from a harness', group: 'Do', run: () => set('creating', true) },
      { label: 'Add a project…', sub: 'one that already exists', group: 'Do', run: () => void addProject() },
      { label: 'Scan a folder…', sub: 'add every project in it', group: 'Do', run: () => void scanProjects() },
      {
        label: 'Switch theme',
        sub: 'light and dark',
        group: 'Do',
        run: () => {
          const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
          document.documentElement.dataset.theme = next
          void window.harness.theme.set(next as 'light' | 'dark')
          say(`Switched to ${next}`)
        },
      },
    )
    return list
  }, [projects, states, attention, behind, openId, herdrSidebarHidden, set, setHerdrSidebar, addProject, scanProjects, say])

  // A file matches by its name first, then by its path. Typing is what asks for files.
  const found = useMemo<Item[]>(() => {
    const needle = q.trim().toLowerCase()
    if (!needle || !openId) return []
    const rank = (p: string): number => {
      const name = p.slice(p.lastIndexOf('/') + 1).toLowerCase()
      return name.startsWith(needle) ? 0 : name.includes(needle) ? 1 : p.toLowerCase().includes(needle) ? 2 : -1
    }
    return files
      .map((p) => [p, rank(p)] as const)
      .filter(([, r]) => r >= 0)
      .sort((a, b) => a[1] - b[1] || a[0].length - b[0].length)
      .slice(0, 30)
      .map(([p]) => ({
        label: p.slice(p.lastIndexOf('/') + 1),
        sub: p.slice(0, Math.max(0, p.lastIndexOf('/'))),
        group: 'Files',
        run: () => void openFile(p, openId),
      }))
  }, [q, files, openId, openFile])

  const shown = [
    ...items.filter((i) => !q || (i.label + i.sub).toLowerCase().includes(q.toLowerCase())),
    ...found,
  ]
  const groups = [...new Set(shown.map((i) => i.group))]

  const fire = (i: Item | undefined): void => {
    if (!i) return
    set('palette', false)
    i.run()
  }

  return (
    <div className="veil" onClick={(e) => e.target === e.currentTarget && set('palette', false)}>
      <div className="palette" role="dialog" aria-label="Command palette">
        <div className="pal-input">
          <Icon name="search" size={15} />
          <input
            autoFocus
            value={q}
            placeholder={openId ? 'Search files, projects, panels and actions…' : 'Search projects, panels and actions…'}
            onChange={(e) => {
              setQ(e.target.value)
              setSel(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setSel((s) => Math.min(s + 1, shown.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setSel((s) => Math.max(s - 1, 0))
              } else if (e.key === 'Enter') {
                fire(shown[sel])
              }
            }}
          />
          <span className="kbd">esc</span>
        </div>
        <div className="pal-list scroll">
          {shown.length ? (
            groups.map((g) => (
              <div key={g}>
                <div className="pal-group">{g}</div>
                {shown
                  .filter((i) => i.group === g)
                  .map((i) => {
                    const index = shown.indexOf(i)
                    return (
                      <button
                        key={g + i.sub + i.label}
                        className="pal-item"
                        data-sel={index === sel}
                        onMouseEnter={() => setSel(index)}
                        onClick={() => fire(i)}
                      >
                        {i.color ? (
                          <span className="swatch" style={{ background: i.color }} />
                        ) : (
                          <span className="dim3">
                            <Icon name="chev" size={12} />
                          </span>
                        )}
                        <span style={{ flex: 1 }}>{i.label}</span>
                        <span className="dim3 mono" style={{ fontSize: 11 }}>
                          {i.sub}
                        </span>
                      </button>
                    )
                  })}
              </div>
            ))
          ) : (
            <div className="dim3" style={{ padding: '18px 12px', fontSize: 12.5 }}>
              Nothing matches “{q}”.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
