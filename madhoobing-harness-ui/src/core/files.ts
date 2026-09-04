// Files and artifacts. Everything is read relative to the project root and refused
// outside it: a path from the renderer is input, never a permission.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Artifact, FileNode } from '../shared/types.js'

const SKIP = new Set(['node_modules', '.git', 'dist', 'out', '.next', 'build', '.DS_Store'])
const DESIGN = new Set(['.html', '.htm'])
const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif'])
const VIDEO = new Set(['.mp4', '.webm', '.mov', '.m4v'])
const TEXT = new Set([
  '.md', '.txt', '.json', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.html', '.yml',
  '.yaml', '.toml', '.sh', '.py', '.rs', '.go', '.sql', '.env', '.gitignore',
])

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
        children: depth > 0 ? await tree(root, childRel, depth - 1) : [],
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

export function editable(file: string): boolean {
  return TEXT.has(path.extname(file).toLowerCase())
}

export async function read(root: string, rel: string): Promise<{ text: string | null; kind: string; ext: string; url: string }> {
  const full = await realInside(root, rel)
  const ext = path.extname(full).toLowerCase()
  const kind = kindOf(full)
  const url = 'file://' + full
  if (TEXT.has(ext)) return { text: await fs.readFile(full, 'utf8'), kind, ext, url }
  return { text: null, kind, ext, url }
}

export async function write(root: string, rel: string, text: string): Promise<void> {
  const full = await realInside(root, rel)
  if (!editable(full)) throw new Error('That file is read only here.')
  await fs.writeFile(full, text, 'utf8')
}

/** Artifacts are what the agent made for you to look at. Design mocks first: they are
 *  the ones that carry a decision. */
export async function artifacts(root: string): Promise<Artifact[]> {
  const base = path.join('.factory', 'artifacts')
  const out: Artifact[] = []

  async function walk(rel: string, depth: number): Promise<void> {
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(inside(root, rel), { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue
      const childRel = path.join(rel, e.name)
      if (e.isDirectory()) {
        if (depth > 0) await walk(childRel, depth - 1)
        continue
      }
      const full = inside(root, childRel)
      const st = await fs.stat(full)
      out.push({
        name: e.name,
        path: childRel,
        ext: path.extname(e.name).toLowerCase(),
        size: st.size,
        mtime: st.mtimeMs,
        kind: kindOf(e.name),
      })
    }
  }

  await walk(base, 3)
  const rank = { design: 0, image: 1, video: 2, other: 3 }
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || b.mtime - a.mtime)
}
