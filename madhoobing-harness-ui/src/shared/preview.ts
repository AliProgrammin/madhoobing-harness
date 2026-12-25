// Per-project browser state shared between Electron main, web server, and tests.
// Keeps up to MAX_PREVIEW_VIEWS live views in LRU order while remembering every
// project's URL and console output even after a hidden view is evicted.

export const MAX_PREVIEW_VIEWS = 6
export const DEFAULT_PREVIEW_PROJECT = 'default'
export const MAX_CONSOLE_LINES = 400

export interface ConsoleLine {
  level: string
  text: string
  source: string
  line: number
}

/** Parse both the legacy `(bounds, url)` and the per-project `(bounds, projectId)` or
 *  `(bounds, url, projectId)` call shapes of `preview:show`. */
export function parseShowArgs(
  urlOrProjectId?: string,
  projectId?: string,
): { url: string; projectId?: string } {
  if (typeof projectId === 'string' && projectId.trim()) {
    return { url: typeof urlOrProjectId === 'string' ? urlOrProjectId : '', projectId: projectId.trim() }
  }
  if (!urlOrProjectId || typeof urlOrProjectId !== 'string') {
    return { url: '', projectId: undefined }
  }
  const trimmed = urlOrProjectId.trim()
  if (!trimmed) return { url: '', projectId: undefined }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith('/')) {
    return { url: trimmed, projectId: undefined }
  }
  return { url: '', projectId: trimmed }
}

export class PreviewManager<TView> {
  readonly maxViews: number
  private views = new Map<string, TView>()
  private urls = new Map<string, string>()
  private readonly closed = new Set<string>()
  private logs = new Map<string, ConsoleLine[]>()
  private activeId: string = DEFAULT_PREVIEW_PROJECT

  constructor(maxViews = MAX_PREVIEW_VIEWS) {
    this.maxViews = Math.max(1, maxViews)
  }

  /** Resolve an optional projectId to a concrete key. Falls back to the active project
   *  (starting at 'default'), so callers that omit projectId stay backward compatible. */
  resolve(projectId?: string): string {
    if (typeof projectId === 'string' && projectId.trim()) return projectId.trim()
    return this.activeId || DEFAULT_PREVIEW_PROJECT
  }

  get active(): string {
    return this.activeId
  }

  setActive(projectId?: string): string {
    const id = this.resolve(projectId)
    this.activeId = id
    this.touch(id)
    return id
  }

  /** Move an existing view to the most-recently-used position. */
  touch(projectId: string): void {
    const view = this.views.get(projectId)
    if (view === undefined) return
    this.views.delete(projectId)
    this.views.set(projectId, view)
  }

  getView(projectId?: string): TView | undefined {
    return this.views.get(this.resolve(projectId))
  }

  /** Store a live view for `projectId`. When the pool exceeds `maxViews`, evict
   *  least-recently-used hidden views while keeping their remembered URLs and logs. */
  setView(
    projectId: string,
    view: TView,
    protectIds: Iterable<string> = [],
  ): { id: string; view: TView }[] {
    this.views.delete(projectId)
    this.views.set(projectId, view)
    const protectedSet = new Set<string>([projectId, this.activeId, ...protectIds])
    const evicted: { id: string; view: TView }[] = []
    while (this.views.size > this.maxViews) {
      let victim: string | undefined
      for (const key of this.views.keys()) {
        if (!protectedSet.has(key)) {
          victim = key
          break
        }
      }
      if (victim === undefined) {
        for (const key of this.views.keys()) {
          if (key !== projectId) {
            victim = key
            break
          }
        }
      }
      if (victim === undefined) break
      const old = this.views.get(victim)!
      this.views.delete(victim)
      evicted.push({ id: victim, view: old })
    }
    return evicted
  }

  deleteView(projectId: string): TView | undefined {
    const old = this.views.get(projectId)
    if (old !== undefined) this.views.delete(projectId)
    return old
  }

  allViews(): [string, TView][] {
    return [...this.views.entries()]
  }

  viewCount(): number {
    return this.views.size
  }

  getUrl(projectId?: string): string {
    return this.urls.get(this.resolve(projectId)) ?? ''
  }

  setUrl(projectId: string | undefined, url: string): string {
    const id = this.resolve(projectId)
    this.urls.set(id, url)
    this.closed.delete(id)
    return id
  }

  /** The page closed itself, as a review page does after it is sent. Its address stays for Reload. */
  setClosed(projectId: string): void {
    this.closed.add(projectId)
  }

  isClosed(projectId?: string): boolean {
    return this.closed.has(this.resolve(projectId))
  }

  getLogs(projectId?: string): ConsoleLine[] {
    return this.logs.get(this.resolve(projectId)) ?? []
  }

  pushLog(projectId: string, line: ConsoleLine): number {
    let list = this.logs.get(projectId)
    if (!list) {
      list = []
      this.logs.set(projectId, list)
    }
    list.push(line)
    if (list.length > MAX_CONSOLE_LINES) list.shift()
    return list.length
  }

  clearLogs(projectId?: string): void {
    const list = this.logs.get(this.resolve(projectId))
    if (list) list.length = 0
  }

  findProjectByView(predicate: (view: TView) => boolean): string | undefined {
    for (const [id, view] of this.views) {
      if (predicate(view)) return id
    }
    return undefined
  }
}

/** Why a page did not load, and what to do, for a person who is no programmer. The code is the one of
 *  Chromium; the console of the panel keeps it. */
export function failText(code: number, url: string): { title: string; text: string } {
  let host = url
  let port = ''
  try {
    ;({ host, port } = new URL(url))
  } catch {
    /* shown as it is */
  }
  if (code === -105 || code === -137) return { title: `There is no page at ${host}`, text: 'Look at the address for a typing mistake. With no internet, only the pages of this computer open.' }
  if (code === -106) return { title: 'This computer has no internet', text: 'Connect it, then press Reload.' }
  if (code === -312) return { title: `Browsers do not open port ${port}`, text: 'Start your app on another port, for example 3000.' }
  if (code === -6) return { title: 'This file is not on the disk', text: decodeURI(url.replace(/^file:\/\//, '')) }
  if ([-100, -101, -102, -104, -7, -118, -324].includes(code)) return { title: `Nothing answers at ${host}`, text: 'Start your app, then press Reload.' }
  return { title: 'This page did not load', text: `${url} gave an error. Press Reload to try again. The console says more.` }
}

/** The script that puts these words on the empty page that a failed load leaves. */
export const failScript = (said: { title: string; text: string }): string => `(() => {
  const said = ${JSON.stringify(said).replace(/</g, '\\u003c')}
  const box = document.createElement('div')
  const title = document.createElement('div')
  const text = document.createElement('div')
  title.textContent = said.title
  text.textContent = said.text
  Object.assign(document.body.style, { margin: 0, background: '#17191e' })
  Object.assign(box.style, { height: '100vh', display: 'grid', alignContent: 'center', justifyItems: 'center', gap: '8px', padding: '20px', boxSizing: 'border-box', textAlign: 'center', font: '13px/1.5 -apple-system, sans-serif', color: '#a2a9b8' })
  Object.assign(title.style, { font: '600 16px/1.4 -apple-system, sans-serif', color: '#f4f6fb', overflowWrap: 'anywhere' })
  box.append(title, text)
  document.title = said.title
  document.body.replaceChildren(box)
})()`
