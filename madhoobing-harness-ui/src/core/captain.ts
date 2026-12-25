// The folder of the captain, in the data folder of the app: its rules, which the app writes at each start,
// and its memory, which is its own. It is no project of the list, and it has no harness: it plans and
// builds nothing (shared/captain.ts).
import fs from 'node:fs'
import path from 'node:path'
import type { Project } from '../shared/types.js'
import { CAPTAIN, CAPTAIN_MEMORY, CAPTAIN_RULES } from '../shared/captain.js'
import { host } from './host.js'

const dir = (): string => path.join(host().userData, 'captain')

/** The captain as a project, or null while its folder is not there. */
export const captain = (): Project | null => (fs.existsSync(path.join(dir(), 'AGENTS.md')) ? { id: CAPTAIN, name: 'Captain', path: dir(), addedAt: 0 } : null)

/** Words alone did not hold a small model: told "write watered in water.txt", it did that in this folder.
 *  So Claude Code asks this script before a command or a change of a file. */
const GUARD = `// The app writes this file. The captain sends work to a project, and does none of it here.
import fs from 'node:fs'
import path from 'node:path'
let text = ''
for await (const part of process.stdin) text += part
const { tool_name: tool, tool_input: input = {}, cwd = '' } = JSON.parse(text)
const real = (file) => (fs.existsSync(file) ? fs.realpathSync(file) : file)
const memory = real(path.resolve(import.meta.dirname, '../docs/MEMORY.md'))
const free = tool === 'Bash' ? /^\\s*graphify (query|path|explain)\\b[^;&|<>\`$]*$/.test(input.command ?? '') : real(path.resolve(cwd, input.file_path ?? '')) === memory
if (!free) {
  console.error('You are the captain. Send this work to a chat in the right project with t3_thread_launch. Here you write only docs/MEMORY.md and run only "graphify query".')
  process.exit(2)
}
`

export function prepare(): Project {
  const put = (rel: string, text: string, own = false): void => {
    const file = path.join(dir(), rel)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
    if (now === null || (!own && now !== text)) fs.writeFileSync(file, text)
  }
  put('AGENTS.md', CAPTAIN_RULES)
  put('CLAUDE.md', '@AGENTS.md\n@docs/MEMORY.md\n')
  put('docs/MEMORY.md', CAPTAIN_MEMORY, true)
  put('.claude/guard.mjs', GUARD)
  const settings = {
    // Only the user answers a question of a project. Claude Code holds this also with full access.
    permissions: { deny: ['mcp__t3-code__t3_pending_request'] },
    hooks: { PreToolUse: [{ matcher: 'Bash|Write|Edit|NotebookEdit', hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/guard.mjs"', timeout: 10 }] }] },
    autoMemoryEnabled: false,
  }
  put('.claude/settings.json', JSON.stringify(settings, null, 2) + '\n')
  return captain()!
}
