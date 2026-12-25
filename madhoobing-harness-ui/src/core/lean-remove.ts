// Take the harness out of a project. `.harness` goes to the Trash, so the user can put it back.
// The other files that the installer wrote go away, or lose only the lines of the harness. Each of
// them is first copied into the folder that goes to the Trash. The user's own files stay.
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import type { UninstallPlan } from '../shared/types.js'
import { LEAN_DIR, installer, readSlices } from './lean.js'

/** What replaces a file: its new text, or null when nothing of it is the user's. */
type Changes = Map<string, string | null>

const RULES = '# Project rules'
const LINKS = ['.claude/skills', '.agents/skills']

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

async function changes(dir: string): Promise<Changes> {
  const out: Changes = new Map()
  const text = (rel: string): Promise<string | null> => fs.readFile(path.join(dir, rel), 'utf8').catch(() => null)
  const template = (rel: string): Promise<string> => fs.readFile(path.join(path.dirname(path.dirname(installer())), rel), 'utf8')

  const guide = await text('AGENTS.md')
  if (guide?.startsWith((await template('AGENTS.md')).split('\n')[0])) {
    const own = guide.split(/^# Project rules[ \t]*$/m).slice(1).join(RULES).trim()
    out.set('AGENTS.md', !own || own.startsWith('Write the rules that only this project needs below this line.') ? null : `${RULES}\n\n${own}\n`)
  }
  const claude = await text('CLAUDE.md')
  if (claude?.includes(`@${LEAN_DIR}/`)) {
    const ours = (line: string): boolean => line.startsWith(`@${LEAN_DIR}/`) || line === '@docs/MEMORY.md' || (line === '@AGENTS.md' && out.get('AGENTS.md') === null)
    const own = claude.split(/\r?\n/).filter((line) => !ours(line.trim()))
    out.set('CLAUDE.md', own.join('\n').trim() ? own.join('\n') : null)
  }
  for (const rel of ['.claude/settings.json', '.codex/hooks.json']) {
    const raw = await text(rel)
    if (!raw?.includes('activity.mjs')) continue
    const value = JSON.parse(raw.replace(/^\uFEFF/, ''))
    for (const [event, groups] of Object.entries<any[]>(value.hooks ?? {})) {
      const kept = groups
        .map((g) => ({ ...g, hooks: (g.hooks ?? []).filter((h: any) => !/activity\.mjs/.test(h.command ?? '')) }))
        .filter((g) => g.hooks.length)
      if (kept.length) value.hooks[event] = kept
      else delete value.hooks[event]
    }
    if (value.hooks && !Object.keys(value.hooks).length) delete value.hooks
    if (value.autoMemoryEnabled === false) delete value.autoMemoryEnabled
    if (value.outputStyle === 'action-first') delete value.outputStyle
    out.set(rel, Object.keys(value).length ? `${JSON.stringify(value, null, 2)}\n` : null)
  }
  // A file that nobody changed is still the one of the template.
  for (const rel of ['docs/MEMORY.md', 'docs/PRODUCT.md', '.opencode/plugins/activity.js', '.claude/output-styles/action-first.md'])
    if ((await text(rel)) === (await template(rel))) out.set(rel, null)
  const ignore = await text('.ignore')
  if (ignore?.includes(LEAN_DIR)) {
    const ours = (await template('.ignore')).split('\n')
    const own = ignore.split(/\r?\n/).filter((line) => !ours.includes(line))
    out.set('.ignore', own.length ? `${own.join('\n')}\n` : null)
  }
  return out
}

/** The two folders that show the skills of `.harness` to an agent. A real folder is the user's. */
async function links(dir: string): Promise<string[]> {
  const skills = path.join(dir, LEAN_DIR, 'skills')
  const ours = await Promise.all(LINKS.map(async (rel) => {
    const to = await fs.readlink(path.join(dir, rel)).catch(() => null)
    return to !== null && path.resolve(dir, path.dirname(rel), to) === skills
  }))
  return LINKS.filter((_, i) => ours[i])
}

export async function leanRemovePlan(dir: string): Promise<UninstallPlan> {
  const edits = await changes(dir)
  const slices = (await readSlices(dir)).length
  const skills = (await fs.readdir(path.join(dir, LEAN_DIR, 'skills')).catch(() => [])).filter((name) => /^(?:learned|project)-/.test(name)).length
  const has = [count(slices, 'slice', 'slices'), ...(skills ? [count(skills, 'skill of this project', 'skills of this project')] : [])]
  if (existsSync(path.join(dir, LEAN_DIR, 'local', 'credentials.md'))) has.push('your saved logins')
  const gone = [...edits].filter(([, next]) => next === null).map(([rel]) => rel)
  const docs = ['docs/MEMORY.md', 'docs/PRODUCT.md'].some((rel) => existsSync(path.join(dir, rel)) && !gone.includes(rel))
  const cut = [...edits].filter(([, next]) => next !== null).map(([rel]) => `${rel}: only the lines of the harness`)
  return {
    remove: [`${LEAN_DIR}/ to the Trash: ${has.join(', ')}`, ...gone, ...(await links(dir)), ...cut],
    keep: ['your code and all other files', ...(docs ? ['docs/, the documents and the memory of the project'] : [])],
  }
}

/** `trash` moves a folder to the Trash. Until it succeeds, nothing in the project is changed. */
export async function leanRemove(dir: string, name: string, trash: (dir: string) => Promise<void>): Promise<string[]> {
  const plan = await leanRemovePlan(dir)
  const edits = await changes(dir)
  const shortcuts = await links(dir)
  const own = path.join(dir, LEAN_DIR)
  const copies = path.join(own, 'state', 'before-remove')
  for (const rel of edits.keys()) {
    await fs.mkdir(path.dirname(path.join(copies, rel)), { recursive: true })
    await fs.copyFile(path.join(dir, rel), path.join(copies, rel))
  }
  // Finder hides a name that starts with a dot, also in the Trash.
  const seen = path.join(dir, `${name.replace(/[/:]/g, '-')} harness`)
  if (existsSync(seen)) throw new Error(`Rename or move the folder "${path.basename(seen)}" in this project first. The harness needs that name in the Trash.`)
  await fs.rename(own, seen)
  try {
    await trash(seen)
  } catch (err) {
    await fs.rename(seen, own)
    throw err
  }
  for (const rel of shortcuts) await fs.unlink(path.join(dir, rel))
  for (const [rel, next] of edits) {
    if (next === null) await fs.unlink(path.join(dir, rel))
    else await fs.writeFile(path.join(dir, rel), next)
  }
  // rmdir takes only an empty folder.
  for (const rel of ['docs', '.opencode/plugins', '.opencode', '.claude/output-styles', '.claude', '.agents', '.codex']) await fs.rmdir(path.join(dir, rel)).catch(() => undefined)
  return plan.remove
}
