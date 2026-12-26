// The captain changes the list of projects when the user asks: `./projects add <folder>` in its folder.
// The command writes its words in a file, the app does the work and writes the answer beside it. So a change
// of the captain and one of the user go the same way, and each one has an Undo. Folders and chats always stay.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Project } from '../shared/types.js'
import { moveId } from '../shared/rail.js'
import { forget } from './handlers.js'
import { host } from './host.js'
import * as registry from './registry.js'

const dir = (): string => path.join(host().userData, 'captain', '.asks')

let undoLast: (() => Promise<string>) | null = null
let watcher: fs.FSWatcher | null = null

/** The page shows what changed, with Undo. */
function changed(text: string, undo: (() => Promise<string>) | null): string {
  undoLast = undo
  host().send('projects:changed', { text, undo: !!undo })
  return text
}

export async function undo(): Promise<string> {
  if (!undoLast) throw new Error('There is no change to take back.')
  return undoLast()
}

function find(list: Project[], name: string): Project {
  const want = name.trim().toLowerCase()
  const hits = [(p: Project) => p.name.toLowerCase() === want || p.path === name, (p: Project) => p.name.toLowerCase().includes(want)]
  const found = hits.map((hit) => list.filter(hit)).find((all) => all.length)
  if (!want || !found) throw new Error(`No project of the list has the name "${name}". The list has: ${list.map((p) => p.name).join(', ') || 'nothing'}.`)
  if (found.length > 1) throw new Error(`More than one project fits "${name}": ${found.map((p) => p.name).join(', ')}.`)
  return found[0]
}

async function run([verb = '', ...rest]: string[], t3Id: (id: string) => string | null): Promise<string> {
  const list = await registry.list()
  if (verb === 'list') return list.map((p) => `${p.name}  projectId=${t3Id(p.id) ?? 'none'}  ${p.path}`).join('\n') || 'The list is empty.'
  if (verb === 'undo') return undo()
  if (verb === 'add') {
    const folder = path.resolve(os.homedir(), rest.join(' ').replace(/^~(?=\/|$)/, os.homedir()))
    if (!fs.existsSync(folder)) throw new Error(`There is no folder ${folder}.`)
    const known = list.find((p) => p.path === folder)
    if (known) return `${known.name} is in the list already.`
    const made = await registry.add(folder)
    return changed(`${made.name} is in the list.`, async () => {
      await forget(made.id)
      return changed(`${made.name} is off the list again.`, null)
    })
  }
  if (verb === 'remove') {
    const p = find(list, rest.join(' '))
    await forget(p.id)
    return changed(`${p.name} is off the list. Its folder and its chats stay.`, async () => {
      await registry.restore(p.id)
      return changed(`${p.name} is back in the list.`, null)
    })
  }
  if (verb === 'move') {
    const at = rest.findIndex((w, i) => i > 0 && ['first', 'last', 'before', 'after'].includes(w))
    if (at < 0) throw new Error('Say where: first, last, before <name> or after <name>.')
    const p = find(list, rest.slice(0, at).join(' '))
    const others = list.filter((o) => o.id !== p.id)
    const near = ['first', 'last'].includes(rest[at]) ? (rest[at] === 'first' ? others[0] : others.at(-1)) : find(others, rest.slice(at + 1).join(' '))
    const before = list.map((o) => o.id)
    if (near) await registry.order(moveId(before, p.id, near.id, ['first', 'before'].includes(rest[at]) ? 'before' : 'after'))
    return changed(`${p.name} has a new place in the list.`, async () => {
      await registry.order(before)
      return changed(`${p.name} is back in its old place.`, null)
    })
  }
  throw new Error('Use: ./projects list | add <folder> | remove <name> | move <name> first|last|before <name>|after <name> | undo')
}

/** Answer the command, while the app runs. `t3Id` gives the id of a project for the tools of T3 Code. */
export function serveProjects(t3Id: (id: string) => string | null): void {
  if (watcher) return
  fs.rmSync(dir(), { recursive: true, force: true })
  fs.mkdirSync(dir(), { recursive: true })
  let last: Promise<unknown> = Promise.resolve()
  const take = async (file: string): Promise<void> => {
    let words: string[]
    try {
      words = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)
      fs.rmSync(file)
    } catch {
      return // The system can name a new file two times.
    }
    const answer = await run(words, t3Id).then((text) => `ok\n${text}\n`, (e: Error) => `no\n${e.message}\n`)
    const out = file.replace(/\.ask$/, '.out')
    fs.writeFileSync(`${out}.tmp`, answer)
    fs.renameSync(`${out}.tmp`, out)
  }
  watcher = fs.watch(dir(), (_, name) => {
    if (name?.endsWith('.ask')) last = last.then(() => take(path.join(dir(), name)))
  })
}
