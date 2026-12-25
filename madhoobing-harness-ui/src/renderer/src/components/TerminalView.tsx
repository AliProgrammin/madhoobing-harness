// The terminal of a project: its Herdr session in xterm.js.
import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'
import { useStore } from '../store'
import { Icon } from '../icons'
import type { Project } from '@shared/types'
import { wheelReport, wheelReports } from '@shared/terminal-wheel'

/** Read the app's own palette so the terminal belongs to the window rather than being a
 *  black rectangle sitting in it. The palette is read where the terminal sits, so a
 *  workspace with its own palette gets its own terminal colors. */
export function themeColors(at: Element = document.documentElement): Record<string, string> {
  const css = getComputedStyle(at)
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback
  return {
    background: v('--sunken', '#0A0C0F'),
    foreground: v('--text', '#E8EBF1'),
    cursor: v('--work', '#17C4A0'),
    selectionBackground: v('--accent-bg', '#6B5CFF33'),
    black: v('--sunken', '#0A0C0F'),
    brightBlack: v('--text-3', '#727B8B'),
    white: v('--text-2', '#A8B0BF'),
    brightWhite: v('--text', '#E8EBF1'),
    green: '#17C4A0',
    brightGreen: '#2FE0BC',
    yellow: '#FFB020',
    brightYellow: '#FFC352',
    red: '#FF5C5C',
    brightRed: '#FF8080',
    blue: v('--accent', '#8A7DFF'),
    brightBlue: '#A79CFF',
    magenta: '#C6A0FF',
    cyan: '#5AD3E6',
  }
}

/** Each image in a paste or a drop becomes a file in the project, and its path is typed into
 *  the terminal with a space after it, in the order the files came. A file that is not an
 *  image is left to whatever else handles the event. */
async function pasteImages(projectId: string, files: FileList): Promise<void> {
  for (const file of Array.from(files)) {
    if (!file.type.startsWith('image/')) continue
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
    const saved = await window.harness.files.pasteImage(projectId, dataUrl)
    if (saved.ok) await window.harness.terminal.write(projectId, saved.data + ' ')
    else console.error('paste image:', saved.error)
  }
}

/** The terminal of a project: its herdr session in xterm, or why it cannot show. */
export function TerminalView({ project }: { project: Project }): React.JSX.Element {
  const { herdrInstalled, warn } = useStore()
  const host = useRef<HTMLDivElement>(null)
  const term = useRef<Terminal | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    if (!host.current || !herdrInstalled) return
    const terminal = new Terminal({
      fontFamily:
        getComputedStyle(document.documentElement).getPropertyValue('--f-mono').trim() ||
        'ui-monospace, monospace',
      fontSize: 12,
      lineHeight: 1.25,
      cursorBlink: true,
      allowProposedApi: true,
      theme: themeColors(host.current),
      // Some programs write light grey on the accent colour, for example the tab of Herdr.
      minimumContrastRatio: 4.5,
      // Herdr and the focused app own history, so wheel events still pass through to them.
      // xterm itself keeps none: recording Herdr's full-screen redraws here would expose
      // blank and half-painted old frames instead of the application's real history.
      scrollback: 0,
      // OSC 8 links - the ones a program marks up itself - go the same way.
      linkHandler: {
        activate: (_e, uri) => void window.harness.browser.open(uri, project.id),
        allowNonHttpProtocols: false,
      },
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    // A url an agent prints is the main thing worth clicking in here, and a terminal shows
    // it as plain text unless something says otherwise. Clicking one lands it in the app's
    // own browser rather than in whichever browser the machine happens to prefer.
    terminal.loadAddon(
      new WebLinksAddon((event, uri) => {
        event.preventDefault()
        void window.harness.browser.open(uri, project.id)
      }),
    )
    terminal.open(host.current)
    fit.fit()
    term.current = terminal

    let live = true
    const off = window.harness.on('terminal:data', (msg: { projectId: string; data: string }) => {
      if (live && msg.projectId === project.id) terminal.write(msg.data)
    })

    void window.harness.terminal.open(project.id, terminal.cols, terminal.rows).then((res) => {
      if (!live) return
      if (!res.ok) return warn(res.error)
      if (!res.data.herdr) return setMissing(true)
      // Nothing is replayed: the main process asks herdr to redraw instead, so what lands
      // here is one clean frame of the session as it stands. The terminal takes the focus
      // only when no search is open and no other text box has it.
      const at = document.activeElement
      const typing = at instanceof HTMLElement && at.matches('input,textarea,[contenteditable="true"]') && !at.closest('.xterm')
      if (!useStore.getState().palette && !typing) terminal.focus()
    })

    terminal.onData((data) => void window.harness.terminal.write(project.id, data))

    // Herdr turns on mouse reports and scrolls its pane for each wheel report. xterm sends one
    // report per wheel event however far it went, and cuts trackpad movement to 30%, so the
    // dock scrolled at half the speed of a native terminal. This sends as many reports as the
    // distance needs. The encoding follows mode 1006, which the app in the pane turns on.
    let sgr = false
    const track = (on: boolean) => (params: (number | number[])[]): boolean => {
      if (params.includes(1006)) sgr = on
      return false
    }
    terminal.parser.registerCsiHandler({ prefix: '?', final: 'h' }, track(true))
    terminal.parser.registerCsiHandler({ prefix: '?', final: 'l' }, track(false))
    let pending = 0
    terminal.attachCustomWheelEventHandler((ev) => {
      if (terminal.modes.mouseTrackingMode === 'none' || ev.shiftKey) return true
      const screen = terminal.element?.querySelector('.xterm-screen')?.getBoundingClientRect()
      if (!screen?.height) return true
      const cellPx = screen.height / terminal.rows
      const r = wheelReports(pending, ev.deltaY, ev.deltaMode, cellPx, terminal.rows)
      pending = r.pending
      if (r.reports) {
        const col = Math.min(terminal.cols, Math.max(1, Math.ceil((ev.clientX - screen.left) / (screen.width / terminal.cols))))
        const row = Math.min(terminal.rows, Math.max(1, Math.ceil((ev.clientY - screen.top) / cellPx)))
        void window.harness.terminal.write(project.id, wheelReport(r.reports < 0, col, row, sgr).repeat(Math.abs(r.reports)))
      }
      ev.preventDefault()
      return false
    })

    // Every resize is a SIGWINCH to every process in the session, and a full-screen TUI
    // answers each one by repainting everything. Dragging the dock edge fires one per
    // mouse move, so the pty hears about a drag once, when it settles.
    let settle: ReturnType<typeof setTimeout> | undefined
    const resize = (): void => {
      clearTimeout(settle)
      settle = setTimeout(() => {
        // A folded dock measures zero. Fitting to that would shrink every herdr pane to
        // two columns; the panes keep their size until the dock opens again.
        if (!host.current?.offsetWidth) return
        try {
          fit.fit()
          void window.harness.terminal.resize(project.id, terminal.cols, terminal.rows)
        } catch {
          /* the pane can be measured mid-layout */
        }
      }, 150)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(host.current)
    window.addEventListener('resize', resize)

    return () => {
      live = false
      off()
      clearTimeout(settle)
      ro.disconnect()
      window.removeEventListener('resize', resize)
      terminal.dispose()
      term.current = null
    }
  }, [project.id, herdrInstalled, warn])

  return herdrInstalled && !missing ? (
    <div
      className="term-host"
      ref={host}
      onMouseDown={() => term.current?.focus()}
      // herdr owns the right-click here: it ships its own controls, and the app's
      // menu on top of them was two menus. Preventing the default keeps the host
      // from asking for one, so the terminal is the only surface without it.
      onContextMenu={(e) => e.preventDefault()}
      // An image pasted or dropped here goes to the project as a file, and its path
      // goes into the prompt, which is how Claude Code reads an image from a terminal.
      // xterm takes the text of a paste itself; an image-only paste has none.
      // xterm handles paste on its hidden textarea and stops the event before it
      // bubbles. Capture it here first so a real browser clipboard image reaches us.
      onPasteCapture={(e) => void pasteImages(project.id, e.clipboardData.files)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void pasteImages(project.id, e.dataTransfer.files)
      }}
    />
  ) : (
    <div className="term-host scroll">
      <div className="empty" style={{ padding: '34px 16px' }}>
        <div className="empty-glyph">
          <Icon name="term" size={20} />
        </div>
        <h3>herdr is not installed</h3>
        <p>
          Agents live in herdr so they survive this window closing, the machine
          sleeping, and the app quitting.
        </p>
        <code style={{ font: '12px var(--f-mono)', color: 'var(--accent)' }}>
          brew install herdr
        </code>
      </div>
    </div>
  )
}
