// Files and artifacts. Everything is read relative to the project root and refused
// outside it: a path from the renderer is input, never a permission.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { READ_ONLY, type Artifact, type FileNode, type OfficeDoc } from '../shared/types.js'

const SKIP = new Set(['node_modules', '.git', 'dist', 'out', '.next', 'build', '.DS_Store'])
const DESIGN = new Set(['.html', '.htm'])
const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif'])
const VIDEO = new Set(['.mp4', '.webm', '.mov', '.m4v'])
/** Files a viewer shows as what they are, not as text. Any other file is text when its
 *  bytes say so: see `looksText`. */
const VIEWED = new Set(['.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.mp4', '.webm', '.mov', '.m4v', '.pdf', '.docx', '.xlsx'])

/** Text by content: no NUL byte in the first 8000 bytes, and the first 64 KB decode as UTF-8.
 *  This is how git and most editors decide; an extension list misses Dockerfile, Makefile and
 *  every dotfile. */
export function looksText(bytes: Uint8Array): boolean {
  if (bytes.subarray(0, 8000).includes(0)) return false
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, 64 * 1024), { stream: true })
    return true
  } catch {
    return false
  }
}

/** What a file is called on the wire, by extension. Both hosts serve project files: the
 *  web server over http, the desktop app over its own scheme for a frame. */
export const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
}

/** Refuse anything that resolves outside the project. */
export function inside(root: string, target: string): string {
  const resolved = path.resolve(root, target)
  const rel = path.relative(path.resolve(root), resolved)
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('That path is outside the project.')
  return resolved
}

/** The same refusal after symlinks are followed. A link inside the project may point outside
 *  it, and `inside` cannot see that. The path may name a file that does not exist yet, so
 *  the deepest ancestor that does exist is the one resolved. */
export async function realInside(root: string, target: string): Promise<string> {
  const full = inside(root, target)
  let existing = full
  const rest: string[] = []
  while (!(await fs.lstat(existing).catch(() => null))) {
    rest.unshift(path.basename(existing))
    const up = path.dirname(existing)
    if (up === existing) break
    existing = up
  }
  // A link whose target is missing has no real path: refuse it rather than guess.
  const [realRoot, realExisting] = await Promise.all([fs.realpath(root), fs.realpath(existing)]).catch(() => {
    throw new Error('That path is outside the project.')
  })
  const real = path.join(realExisting, ...rest)
  const between = path.relative(realRoot, real)
  if (between.startsWith('..') || path.isAbsolute(between)) throw new Error('That path is outside the project.')
  return real
}

export async function tree(root: string, rel = '', depth = 3): Promise<FileNode[]> {
  const dir = inside(root, rel)
  let entries: import('node:fs').Dirent[]
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const nodes: FileNode[] = []
  for (const e of entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))) {
    if (SKIP.has(e.name)) continue
    const childRel = path.join(rel, e.name)
    if (e.isDirectory()) {
      nodes.push({
        name: e.name,
        path: childRel,
        dir: true,
        // A folder past the depth has no children list yet: the page asks for it on open.
        ...(depth > 0 ? { children: await tree(root, childRel, depth - 1) } : {}),
      })
    } else {
      nodes.push({ name: e.name, path: childRel, dir: false })
    }
  }
  return nodes
}

export function kindOf(file: string): Artifact['kind'] {
  const ext = path.extname(file).toLowerCase()
  if (DESIGN.has(ext)) return 'design'
  if (IMAGE.has(ext)) return 'image'
  if (VIDEO.has(ext)) return 'video'
  return 'other'
}


/** The most text the page is handed at once. A bigger file belongs to the app that owns it. */
export const MAX_TEXT = 8 * 1024 * 1024

/** A file for the editor. `text` is null for a file a viewer shows (an image, a pdf) and for a
 *  file whose bytes are not text (`kind: 'binary'`). `asText` reads a binary file as text
 *  anyway, for reading only. */
export async function read(
  root: string,
  rel: string,
  asText = false,
): Promise<{ text: string | null; kind: string; ext: string; url: string; size: number; binary?: boolean }> {
  const full = await realInside(root, rel)
  const ext = path.extname(full).toLowerCase()
  const url = 'file://' + full
  const st = await fs.stat(full)
  if (VIEWED.has(ext) && !asText) return { text: null, kind: kindOf(full), ext, url, size: st.size }
  if (st.size > MAX_TEXT && !asText && !(await headLooksText(full))) return { text: null, kind: 'binary', ext, url, size: st.size }
  if (st.size > MAX_TEXT)
    throw new Error(`${path.basename(full)} is ${(st.size / 1048576).toFixed(1)} MB, too big to show here. Use Open elsewhere.`)
  const bytes = await fs.readFile(full)
  const text = looksText(bytes)
  if (!text && !asText) return { text: null, kind: 'binary', ext, url, size: st.size }
  return { text: bytes.toString('utf8'), kind: kindOf(full), ext, url, size: st.size, ...(text ? {} : { binary: true }) }
}

/** A Word or Excel file as something the page can draw: docx as html, xlsx as rows per
 *  sheet. The converter loads the first time a file of its kind is asked for, never at
 *  startup. A result is kept by path and mtime, so a second look costs one stat. */
const OFFICE = new Map<string, { mtime: number; doc: OfficeDoc }>()
export async function office(root: string, rel: string): Promise<OfficeDoc> {
  const full = await realInside(root, rel)
  const st = await fs.stat(full)
  const hit = OFFICE.get(full)
  if (hit && hit.mtime === st.mtimeMs) return hit.doc
  const ext = path.extname(full).toLowerCase()
  let doc: OfficeDoc
  if (ext === '.docx') {
    const mammoth = await import('mammoth')
    doc = { kind: 'docx', html: (await mammoth.convertToHtml({ path: full })).value }
  } else if (ext === '.xlsx') {
    const XLSX = await import('xlsx')
    const book = XLSX.read(await fs.readFile(full), { type: 'buffer' })
    doc = {
      kind: 'xlsx',
      sheets: book.SheetNames.map((name) => ({
        name,
        rows: XLSX.utils.sheet_to_json<string[]>(book.Sheets[name], { header: 1, raw: false, defval: '' }),
      })),
    }
  } else throw new Error('No converter for that file.')
  if (OFFICE.size >= 20) OFFICE.delete(OFFICE.keys().next().value!)
  OFFICE.set(full, { mtime: st.mtimeMs, doc })
  return doc
}

/** The first 64 KB of a file, or null when it does not exist. */
async function head(full: string): Promise<Buffer | null> {
  return fs.open(full, 'r').then(async (f) => {
    try {
      const b = Buffer.alloc(64 * 1024)
      const { bytesRead } = await f.read(b, 0, b.length, 0)
      return b.subarray(0, bytesRead)
    } finally {
      await f.close()
    }
  }, () => null)
}
const headLooksText = async (full: string): Promise<boolean> => looksText((await head(full)) ?? Buffer.alloc(0))

export async function write(root: string, rel: string, text: string): Promise<void> {
  const full = await realInside(root, rel)
  // A binary file opened as text shows replacement characters: saving them would break it.
  const now = await head(full)
  if (VIEWED.has(path.extname(full).toLowerCase()) || (now && !looksText(now))) throw new Error('That file is not text. It is read only here.')
  // A file deleted on disk while a tab held edits is written again, its folder too.
  await fs.mkdir(path.dirname(full), { recursive: true }).then(() => fs.writeFile(full, text, 'utf8')).catch((e) => {
    throw new Error(writeError(e))
  })
}

/** A failed write in words a person reads, not an errno string. */
function writeError(e: NodeJS.ErrnoException): string {
  if (e.code === 'EACCES' || e.code === 'EPERM') return READ_ONLY
  if (e.code === 'ENOSPC') return 'The disk is full.'
  if (e.code === 'EROFS') return 'The disk is read-only.'
  if (e.code === 'EISDIR') return 'A folder has this name.'
  if (e.code === 'ENOTDIR') return 'A file has the name of a folder in this path.'
  return `The system refused the write (${e.code ?? e.message}).`
}

/** Let the owner write the file: the "Make writable and save" of a failed save. */
export async function makeWritable(root: string, rel: string): Promise<void> {
  const full = await realInside(root, rel)
  const st = await fs.stat(full)
  await fs.chmod(full, st.mode | 0o200).catch((e: NodeJS.ErrnoException) => {
    throw new Error(e.code === 'EPERM' ? 'You do not own this file, so Harness cannot make it writable.' : `The system refused to make the file writable (${e.code ?? e.message}).`)
  })
}

/** An image pasted or dropped on the terminal. Claude Code in a terminal reads an image from
 *  a path, and on a headless machine a path is the only route, so the bytes land in the
 *  project and the caller types the path into the prompt. Named by day and a counter, so a
 *  session's pastes sort in order and never collide. */
export const MAX_PASTE = 10 * 1024 * 1024
export const PASTE_DIR = path.join('.factory', 'artifacts', 'pasted')
const PASTE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }

export async function savePastedImage(root: string, dataUrl: string): Promise<string> {
  const m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  const ext = m && PASTE_TYPES[m[1]]
  if (!m || !ext) throw new Error('That is not an image the terminal can take: png, jpeg, gif or webp.')
  const bytes = Buffer.from(m[2], 'base64')
  if (bytes.length === 0 || bytes.length > MAX_PASTE) throw new Error('An image pasted into the terminal must be under 10 MB.')
  const dir = await realInside(root, PASTE_DIR)
  await fs.mkdir(dir, { recursive: true })
  const day = new Date().toISOString().slice(0, 10)
  const taken = (await fs.readdir(dir)).filter((f) => f.startsWith(day + '-')).length
  const full = path.join(dir, `${day}-${taken + 1}.${ext}`)
  await fs.writeFile(full, bytes, { flag: 'wx' })
  return full
}

/** Outside `.factory/artifacts`, a file shows only when a person can look at it: source
 *  and notes are not artifacts. */
const VIEWABLE = new Set([...DESIGN, ...IMAGE, ...VIDEO, '.pdf', '.docx', '.xlsx'])
/** Tool output and caches, on top of SKIP, that the whole-project walk does not read. */
const OUTPUT = new Set([...SKIP, 'coverage', 'cdk.out', 'target', 'test-results', 'playwright-report', '__pycache__', 'venv', 'Pods'])

/** Artifacts are what the agent made for you to look at. Design mocks first: they are
 *  the ones that carry a decision. Everything in `.factory/artifacts` counts, and so does a
 *  viewable file anywhere else in the project, git-ignored or not: agents save videos and
 *  exports in folders of their own. */
export async function artifacts(root: string): Promise<Artifact[]> {
  const base = path.join('.factory', 'artifacts')
  const out: Artifact[] = []

  async function walk(rel: string, depth: number, whole: boolean): Promise<void> {
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(inside(root, rel), { withFileTypes: true })
    } catch {
      return
    }
    // Hidden folders are tools' own, and `.factory/artifacts` has its own walk. A link can
    // point out of the project, where the viewer refuses to follow it.
    const plain = entries.filter(
      (e) =>
        !e.name.startsWith('.') &&
        (!whole || (!e.isSymbolicLink() && (e.isDirectory() ? !OUTPUT.has(e.name) : VIEWABLE.has(path.extname(e.name).toLowerCase())))),
    )
    // One stat per file, a whole folder's at once, and its folders walked at the same time:
    // thousands in a row is what made the list slow to appear.
    // A file gone between the read and the stat, or a broken link, is no file.
    const stats = await Promise.all(
      plain.map((e) => (e.isDirectory() ? null : fs.stat(inside(root, path.join(rel, e.name))).catch(() => undefined))),
    )
    const below: Promise<void>[] = []
    for (const [i, e] of plain.entries()) {
      const childRel = path.join(rel, e.name)
      const st = stats[i]
      if (st === undefined) continue
      if (!st) {
        if (depth > 0) below.push(walk(childRel, depth - 1, whole))
        continue
      }
      out.push({
        name: e.name,
        path: childRel,
        ext: path.extname(e.name).toLowerCase(),
        size: st.size,
        mtime: st.mtimeMs,
        kind: kindOf(e.name),
      })
    }
    await Promise.all(below)
  }

  await Promise.all([walk(base, 3, false), walk('', 8, true)])
  const rank = { design: 0, image: 1, video: 2, other: 3 }
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || b.mtime - a.mtime)
}

/** When each file last changed on disk, or null when it is gone. The editor asks for the
 *  files it shows, to see an agent's write without reading the whole text again. */
export async function stamps(root: string, rels: string[]): Promise<Record<string, number | null>> {
  if (!Array.isArray(rels) || rels.length > 1000) throw new Error('Ask for at most 1000 files.')
  const out: Record<string, number | null> = {}
  await Promise.all(rels.map(async (rel) => {
    out[rel] = await realInside(root, rel).then((full) => fs.stat(full)).then((st) => st.mtimeMs, () => null)
  }))
  return out
}

/** Every file of the project, for "go to file" by name: the files the tree shows, without
 *  tool output, up to `max` paths. */
export async function list(root: string, max = 20000): Promise<{ paths: string[]; capped: boolean }> {
  const paths: string[] = []
  async function walk(rel: string, depth: number): Promise<void> {
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(inside(root, rel), { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (paths.length >= max) return
      if (e.isSymbolicLink() || OUTPUT.has(e.name)) continue
      const childRel = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) {
        if (depth > 0) await walk(childRel, depth - 1)
      } else paths.push(childRel)
    }
  }
  await walk('', 12)
  return { paths, capped: paths.length >= max }
}

export interface SearchHit { path: string; line: number; col: number; text: string }

/** Every line of the project's text files that holds `query`, case-insensitive unless
 *  `matchCase`. It reads the same files the tree shows, skips tool output, and stops at
 *  `max` hits so a common word cannot flood the page. */
export async function search(root: string, query: string, matchCase = false, max = 2000): Promise<{ hits: SearchHit[]; files: number; capped: boolean }> {
  if (typeof query !== 'string' || !query || query.length > 500) throw new Error('Type 1 to 500 characters to search.')
  const needle = matchCase ? query : query.toLowerCase()
  const hits: SearchHit[] = []
  let files = 0
  async function walk(rel: string, depth: number): Promise<void> {
    if (hits.length >= max) return
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(inside(root, rel), { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (hits.length >= max) return
      if (e.isSymbolicLink() || OUTPUT.has(e.name)) continue
      const childRel = path.join(rel, e.name)
      if (e.isDirectory()) {
        if (depth > 0) await walk(childRel, depth - 1)
        continue
      }
      if (VIEWED.has(path.extname(e.name).toLowerCase())) continue
      const full = inside(root, childRel)
      const st = await fs.stat(full).catch(() => null)
      if (!st || st.size > 1024 * 1024) continue
      const bytes = await fs.readFile(full).catch(() => null)
      if (!bytes || !looksText(bytes)) continue
      const text = bytes.toString('utf8')
      const lines = text.split('\n')
      let found = false
      for (let i = 0; i < lines.length && hits.length < max; i++) {
        const col = (matchCase ? lines[i] : lines[i].toLowerCase()).indexOf(needle)
        if (col < 0) continue
        found = true
        const from = Math.max(0, col - 60)
        // `col` is where the match starts in `text`, the part of the line sent.
        hits.push({ path: childRel, line: i + 1, col: col - from, text: lines[i].slice(from, col + 200) })
      }
      if (found) files++
    }
  }
  await walk('', 12)
  return { hits, files, capped: hits.length >= max }
}
