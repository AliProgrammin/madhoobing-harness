// Pin the Codex app server protocol that src/core/codex.ts uses.
//
// The installed Codex writes its own TypeScript types (`codex app-server generate-ts
// --experimental`). This script keeps only the types that the Codex link uses, with each type
// they import, in src/core/codex-protocol/, and writes the Codex version there. Run it after a
// Codex update, then run the type check and the Codex tests:
//   node scripts/codex-protocol.mjs [path of the codex binary]
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const ROOTS = [
  'InitializeParams',
  'InitializeResponse',
  'v2/GetAccountResponse',
  'v2/ThreadStartParams',
  'v2/ThreadStartResponse',
  'v2/ThreadResumeParams',
  'v2/ThreadResumeResponse',
  'v2/TurnStartParams',
  'v2/TurnStartResponse',
  'v2/TurnSteerParams',
  'v2/TurnInterruptParams',
  'v2/TurnCompletedNotification',
  'v2/ItemStartedNotification',
  'v2/ItemCompletedNotification',
  'v2/AgentMessageDeltaNotification',
  'v2/CommandExecutionOutputDeltaNotification',
  'v2/ErrorNotification',
  'v2/CommandExecutionRequestApprovalParams',
  'v2/CommandExecutionRequestApprovalResponse',
  'v2/FileChangeRequestApprovalParams',
  'v2/FileChangeRequestApprovalResponse',
  'v2/ToolRequestUserInputParams',
  'v2/ToolRequestUserInputResponse',
  'v2/McpServerElicitationRequestResponse',
  'v2/PermissionsRequestApprovalResponse',
]

const bin = process.argv[2] || 'codex'
const version = execFileSync(bin, ['--version'], { encoding: 'utf8' }).trim().replace(/^codex-cli\s+/, '')
const tmp = mkdtempSync(path.join(os.tmpdir(), 'codex-ts-'))
const out = path.resolve(import.meta.dirname, '../src/core/codex-protocol')
try {
  execFileSync(bin, ['app-server', 'generate-ts', '--experimental', '--out', tmp], { stdio: 'ignore' })
  const keep = new Set()
  const walk = (rel) => {
    if (keep.has(rel)) return
    const file = path.join(tmp, `${rel}.ts`)
    if (!existsSync(file)) throw new Error(`Codex ${version} has no type ${rel}`)
    keep.add(rel)
    for (const m of readFileSync(file, 'utf8').matchAll(/from "(\.{1,2}\/[^"]+)"/g))
      walk(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])))
  }
  ROOTS.forEach(walk)
  rmSync(out, { recursive: true, force: true })
  for (const rel of keep) {
    mkdirSync(path.join(out, path.dirname(rel)), { recursive: true })
    writeFileSync(path.join(out, `${rel}.ts`), readFileSync(path.join(tmp, `${rel}.ts`)))
  }
  writeFileSync(
    path.join(out, 'version.ts'),
    `// The Codex version whose app server protocol this folder holds. scripts/codex-protocol.mjs\n// writes this folder from \`codex app-server generate-ts --experimental\`.\nexport const CODEX_PROTOCOL_VERSION = '${version}'\n`,
  )
  console.log(`Codex ${version}: kept ${keep.size} types in ${path.relative(process.cwd(), out)}`)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
