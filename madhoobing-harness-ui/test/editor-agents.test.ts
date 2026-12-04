import { afterEach, beforeEach, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writers } from '../src/core/agents'

let tmp: string
let dir: string
const S = '11111111-2222-3333-4444-555555555555'
const now = () => new Date().toISOString()
const use = (id: string, name: string, input: object, extra: object = {}) =>
  JSON.stringify({ type: 'assistant', sessionId: S, slug: 'brave-quiet-otter', timestamp: now(), message: { content: [{ type: 'tool_use', id, name, input }] }, ...extra })
const result = (id: string, error = false) =>
  JSON.stringify({ type: 'user', sessionId: S, timestamp: now(), message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: error, content: 'secret text that must never show' }] } })

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'harness-agents-')))
  dir = path.join(tmp, 'project')
  await fs.mkdir(path.join(dir, '.factory', 'tickets', 'in-progress'), { recursive: true })
  await fs.writeFile(path.join(dir, '.factory', 'tickets', 'in-progress', 'F042-x.md'), `---\nid: F042\ntitle: Retry gate\nsession: ${S}\n---\n`)
  process.env.HARNESS_CLAUDE_PROJECTS = path.join(tmp, 'claude')
  process.env.HARNESS_CODEX_SESSIONS = path.join(tmp, 'codex')
  process.env.HARNESS_OPENCODE_DB = path.join(tmp, 'opencode.db')
})
afterEach(async () => {
  delete process.env.HARNESS_CLAUDE_PROJECTS
  delete process.env.HARNESS_CODEX_SESSIONS
  delete process.env.HARNESS_OPENCODE_DB
  await fs.rm(tmp, { recursive: true, force: true })
})

it('names the session that wrote a file last, its subagent, and the ticket it moved to in-progress', async () => {
  for (const f of ['gate.py', 'sub.py', 'failed.py', 'later.py']) await fs.writeFile(path.join(dir, f), 'x\n')
  const folder = path.join(tmp, 'claude', dir.replace(/[^a-zA-Z0-9]/g, '-'))
  await fs.mkdir(path.join(folder, S, 'subagents'), { recursive: true })
  await fs.writeFile(path.join(folder, `${S}.jsonl`), [
    use('b1', 'Bash', { command: './factory ticket move F042 in-progress' }),
    use('e1', 'Edit', { file_path: path.join(dir, 'gate.py'), old_string: 'a', new_string: 'b' }),
    result('e1'),
    use('e2', 'Write', { file_path: path.join(dir, 'failed.py'), content: 'y' }),
    result('e2', true),
    use('e3', 'Write', { file_path: path.join(dir, 'later.py'), content: 'y' }),
    result('e3'),
    use('e4', 'Write', { file_path: '/elsewhere/outside.py', content: 'y' }),
    result('e4'),
    '',
  ].join('\n'))
  await fs.writeFile(path.join(folder, S, 'subagents', 'agent-abcdef1234.jsonl'),
    [use('s1', 'Write', { file_path: path.join(dir, 'sub.py'), content: 'z' }, { agentId: 'abcdef1234', attributionAgent: 'general-purpose' }), result('s1'), ''].join('\n'))
  // A person changes later.py well after the agent wrote it.
  const late = new Date(Date.now() + 60_000)
  await fs.utimes(path.join(dir, 'later.py'), late, late)
  const w = await writers(dir, ['gate.py', 'sub.py', 'failed.py', 'later.py', 'none.py'])
  expect(Object.keys(w).sort()).toEqual(['gate.py', 'sub.py'])
  expect(w['gate.py']).toMatchObject({ agent: 'brave-quiet-otter', session: S, ticket: 'F042', live: true })
  expect(w['sub.py']).toMatchObject({ agent: 'general-purpose abcdef', ticket: 'F042' })
  expect(JSON.stringify(w)).not.toContain('secret')
})

it('reads a Codex apply_patch in the project, and only the bytes added since the last read', async () => {
  await fs.writeFile(path.join(dir, 'codex.ts'), 'x\n')
  const d = new Date()
  const day = path.join(tmp, 'codex', String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0'))
  await fs.mkdir(day, { recursive: true })
  const file = path.join(day, 'rollout-x.jsonl')
  await fs.writeFile(file, [
    JSON.stringify({ timestamp: now(), type: 'session_meta', payload: { id: 'codex-session-1', cwd: dir } }),
    JSON.stringify({ timestamp: now(), type: 'response_item', payload: { type: 'custom_tool_call', name: 'apply_patch', call_id: 'c1', input: '*** Begin Patch\n*** Update File: codex.ts\n@@\n-x\n+y\n*** End Patch' } }),
    '',
  ].join('\n'))
  expect(await writers(dir, ['codex.ts'])).toEqual({})
  await fs.appendFile(file, JSON.stringify({ timestamp: now(), type: 'response_item', payload: { type: 'custom_tool_call_output', call_id: 'c1', output: 'Exit code: 0\nSuccess.' } }) + '\n')
  expect((await writers(dir, ['codex.ts']))['codex.ts']).toMatchObject({ agent: 'codex codex-se', session: 'codex-session-1', ticket: null })
})

it('reads OpenCode edit/write and ticket move events from opencode.db', async () => {
  const { execFileSync } = await import('node:child_process')
  await fs.writeFile(path.join(dir, 'oc.ts'), 'x\n')
  const db = path.join(tmp, 'opencode.db')
  const t0 = Date.now()
  execFileSync('sqlite3', [
    db,
    `CREATE TABLE session (id text PRIMARY KEY, slug text, directory text, time_updated integer);
     CREATE TABLE part (id text PRIMARY KEY, message_id text, session_id text, time_created integer, time_updated integer, data text);
     INSERT INTO session VALUES ('${S}', 'swift-falcon', '${dir}', ${t0});
     INSERT INTO part VALUES ('p1', 'm1', '${S}', ${t0}, ${t0}, '${JSON.stringify({
       type: 'tool',
       tool: 'shell',
       state: { status: 'completed', input: { command: './factory ticket move F042 in-progress' } },
     })}');
     INSERT INTO part VALUES ('p2', 'm1', '${S}', ${t0 + 1}, ${t0 + 1}, '${JSON.stringify({
       type: 'tool',
       tool: 'edit',
       state: { status: 'completed', input: { path: path.join(dir, 'oc.ts') } },
     })}');`,
  ])
  const w = await writers(dir, ['oc.ts'])
  expect(w['oc.ts']).toMatchObject({ agent: 'opencode swift-falcon', session: S, ticket: 'F042', live: true })
})
