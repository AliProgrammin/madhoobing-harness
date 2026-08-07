import { useMemo, useState } from 'react'
import { useStore, type Tab } from '../store'
import { Icon } from '../icons'

interface Item {
  label: string
  sub: string
  group: string
  color?: string
  run: () => void
}

export function Palette(): React.JSX.Element {
  const { projects, openId, set, open, addProject, scanProjects, say } = useStore()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)

  const items = useMemo<Item[]>(() => {
    const list: Item[] = projects.map((p) => ({
      label: p.name,
      sub: p.kind,
      group: 'Projects',
      color: p.color,
      run: () => void open(p.id),
    }))
    if (openId)
      for (const [tab, label] of [
        ['board', 'Board'],
        ['artifacts', 'Artifacts'],
        ['files', 'Files'],
        ['browser', 'Browser'],
      ] as [Tab, string][])
        list.push({ label, sub: 'this project', group: 'Go to', run: () => set('tab', tab) })

    list.push(
      { label: 'All projects', sub: 'dashboard', group: 'Go to', run: () => useStore.getState().close() },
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
  }, [projects, openId, set, open, addProject, scanProjects, say])

  const shown = items.filter(
    (i) => !q || (i.label + i.sub).toLowerCase().includes(q.toLowerCase()),
  )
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
            placeholder="Search projects, panels and actions…"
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
                        key={g + i.label}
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
