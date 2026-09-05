// The right-click menu, as a list Electron can build. It lives here, away from Electron, so
// the choice of items and which are enabled is a plain function a test can call. The main
// process turns each item into a real menu entry and does the clicking.

/** The slice of Electron's ContextMenuParams that decides the menu. */
export interface MenuParams {
  isEditable: boolean
  selectionText: string
  linkURL: string
  editFlags: { canCut: boolean; canCopy: boolean; canPaste: boolean; canSelectAll: boolean }
}

/** What the menu can do beyond editing: only the browser view has a history and a place to
 *  open a link. The viewer in the app window has neither, so it passes nothing. */
export interface MenuContext {
  canGoBack?: boolean
  canGoForward?: boolean
  onBack?: () => void
  onForward?: () => void
  onReload?: () => void
  onCopyLink?: (url: string) => void
  onOpenLink?: (url: string) => void
}

export type MenuEntry =
  | { type: 'separator' }
  | { label: string; role: 'copy' | 'paste' | 'cut' | 'selectAll'; enabled: boolean; accelerator: string }
  | { label: string; enabled: boolean; click: () => void }

/** Build the menu for one right-click. Items that do not apply are disabled, not hidden, so
 *  the menu keeps one shape a person can learn. Link items appear only on a link. */
export function contextMenu(params: MenuParams, ctx: MenuContext = {}): MenuEntry[] {
  const items: MenuEntry[] = []
  if (ctx.onReload) {
    items.push(
      { label: 'Back', enabled: Boolean(ctx.canGoBack), click: () => ctx.onBack?.() },
      { label: 'Forward', enabled: Boolean(ctx.canGoForward), click: () => ctx.onForward?.() },
      { label: 'Reload', enabled: true, click: () => ctx.onReload?.() },
      { type: 'separator' },
    )
  }
  const f = params.editFlags
  items.push({ label: 'Copy', role: 'copy', enabled: f.canCopy && params.selectionText.length > 0, accelerator: 'CmdOrCtrl+C' })
  if (params.isEditable) {
    items.push(
      { label: 'Paste', role: 'paste', enabled: f.canPaste, accelerator: 'CmdOrCtrl+V' },
      { label: 'Cut', role: 'cut', enabled: f.canCut && params.selectionText.length > 0, accelerator: 'CmdOrCtrl+X' },
    )
  }
  items.push({ label: 'Select All', role: 'selectAll', enabled: f.canSelectAll, accelerator: 'CmdOrCtrl+A' })
  if (params.linkURL && ctx.onOpenLink) {
    const url = params.linkURL
    items.push(
      { type: 'separator' },
      { label: 'Copy Link', enabled: true, click: () => ctx.onCopyLink?.(url) },
      { label: 'Open Link in Browser Tab', enabled: true, click: () => ctx.onOpenLink?.(url) },
    )
  }
  return items
}
