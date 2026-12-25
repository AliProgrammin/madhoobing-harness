// The menu of a small button, or of a right click: the arrow keys move, Escape closes.
import { useEffect, useLayoutEffect, useRef } from 'react'

export type Item = { label: string; keys?: string; detail?: string; icon?: React.JSX.Element; sep?: boolean; danger?: boolean; run: () => void; off?: boolean }

export const SEPARATOR: Item = { label: '', sep: true, run: () => {} }

export function Menu({ anchor, close, items, note, left = false }: { anchor: HTMLElement; close: () => void; items: Item[]; note?: string; left?: boolean }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const r = anchor.getBoundingClientRect()
  // With no room under its button, the menu opens over it.
  useLayoutEffect(() => {
    const el = ref.current
    if (el && r.bottom + 4 + el.offsetHeight > innerHeight - 8) el.style.top = `${Math.max(8, r.top - 4 - el.offsetHeight)}px`
  })
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.menu-item:not(:disabled)')?.focus()
    const away = (e: MouseEvent): void => {
      if (!(e.target instanceof Node) || !ref.current?.contains(e.target)) close()
    }
    addEventListener('mousedown', away, true)
    return () => removeEventListener('mousedown', away, true)
  }, [close])
  return (
    <div
      className="menu"
      role="menu"
      ref={ref}
      style={{ position: 'fixed', top: r.bottom + 4, ...(left ? { left: Math.max(8, Math.min(r.left, innerWidth - 228)) } : { right: Math.max(8, innerWidth - r.right) }) }}
      onKeyDown={(e) => {
        const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>('.menu-item:not(:disabled)') ?? [])]
        const i = all.findIndex((button) => button === document.activeElement)
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          close()
          anchor.focus()
        }
      }}
    >
      {note && <div className="menu-note">{note}</div>}
      {items.map((it, i) =>
        it.sep ? (
          <div key={`sep${i}`} className="menu-sep" />
        ) : (
          <button
            key={`${i}:${it.label}`}
            className={`menu-item${it.danger ? ' danger' : ''}`}
            role="menuitem"
            disabled={it.off}
            onClick={() => {
              close()
              it.run()
            }}
          >
            {it.icon}
            <span>{it.label}</span>
            {it.detail && <em>{it.detail}</em>}
            {it.keys && <kbd className="kbd">{it.keys}</kbd>}
          </button>
        ),
      )}
    </div>
  )
}
