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
const free = tool === 'Bash' ? /^\\s*(graphify (query|path|explain)|\\.\\/projects (list|add|remove|move|undo))\\b[^;&|<>\`$\\n\\r]*$/.test(input.command ?? '') : real(path.resolve(cwd, input.file_path ?? '')) === memory
if (!free) {
  console.error('You are the captain. Send this work to a chat in the right project with t3_thread_launch. Here you write only docs/MEMORY.md and run only "./projects" and "graphify query".')
  process.exit(2)
}
`

/** The command that changes the list of projects of the app (captain-projects.ts answers it). It needs no Node,
 *  because an app started from the Finder has a short PATH. */
const PROJECTS_TOOL = `#!/bin/sh
# The app writes this file. It changes the list of projects of the app, and nothing on the disk.
cd "$(dirname "$0")/.asks" || exit 1
id="$$-$(date +%s)"
printf '%s\\n' "$@" > "$id.tmp" && mv "$id.tmp" "$id.ask"
n=0
while [ ! -f "$id.out" ] && [ "$n" -lt 100 ]; do sleep 0.1; n=$((n+1)); done
[ -f "$id.out" ] || { echo "The app did not answer." >&2; exit 1; }
sed 1d "$id.out"
ok=$(sed -n 1p "$id.out")
rm -f "$id.out"
[ "$ok" = ok ]
`

export function prepare(): Project {
  const put = (rel: string, text: string, own = false, mode = 0o644): void => {
    const file = path.join(dir(), rel)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
    if (now === null || (!own && now !== text)) fs.writeFileSync(file, text, { mode })
  }
  put('AGENTS.md', CAPTAIN_RULES)
  put('CLAUDE.md', '@AGENTS.md\n@docs/MEMORY.md\n')
  put('docs/MEMORY.md', CAPTAIN_MEMORY, true)
  put('.claude/guard.mjs', GUARD)
  put('projects', PROJECTS_TOOL, false, 0o755)
  const settings = {
    // Only the user answers a question of a project, and the list of projects is the one of the app: the
    // delete of T3 Code also takes the chats. Claude Code holds this also with full access.
    permissions: { deny: ['pending_request', 'project_create', 'project_clone', 'project_update', 'project_delete'].map((t) => `mcp__t3-code__t3_${t}`) },
    hooks: { PreToolUse: [{ matcher: 'Bash|Write|Edit|NotebookEdit', hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/guard.mjs"', timeout: 10 }] }] },
    autoMemoryEnabled: false,
  }
  put('.claude/settings.json', JSON.stringify(settings, null, 2) + '\n')
  return captain()!
}
