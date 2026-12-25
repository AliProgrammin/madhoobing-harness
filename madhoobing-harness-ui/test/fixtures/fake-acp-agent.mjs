// A stand-in for the Claude ACP adapter, for the tests of src/core/acp.ts. It speaks plain
// JSON-RPC over stdin and stdout: a prompt asks the recorded question of
// acp-question-turn.json, writes the answer it gets to answer.json in its folder, and ends
// the turn. A prompt that starts with "echo:" gets its text back, with no question. It can
// resume a session (session/resume), unless FAKE_ACP_RESUME is "fail" (the resume fails) or
// "none" (the agent does not offer it).
//
// The recorded work turns of acp-work-turn.json play back too. "work:" plays the edit turn:
// each permission request waits for the answer of the client, which goes to
// permission-<n>.json. "command:" plays the command with its live output. "stop:" plays the
// long command until the client sends session/cancel, then the end of the recorded turn, and
// the turn ends as cancelled. "hold:" asks for a permission and waits; the answer of the
// client goes to permission-hold.json.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

const turn = JSON.parse(readFileSync(new URL('./acp-question-turn.json', import.meta.url), 'utf8'))
const work = JSON.parse(readFileSync(new URL('./acp-work-turn.json', import.meta.url), 'utf8'))
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n')
const waiting = new Map()
let next = 100
let cancelled = null
/** A session/cancel that came before the turn waited for it. */
let early = false

function ask(method, params) {
  const id = next++
  send({ id, method, params })
  return new Promise((resolve) => waiting.set(id, resolve))
}

const update = (sessionId, u) => send({ method: 'session/update', params: { sessionId, update: u } })
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

/** Play a recorded turn. Each permission waits for the client. A turn with `cancelAt` waits
 *  there for session/cancel. */
async function play(sessionId, rec) {
  let n = 0
  for (let i = 0; i <= rec.updates.length; i++) {
    for (const p of rec.permissions.filter((x) => x.at === i)) {
      const answer = await ask('session/request_permission', { ...p.params, sessionId })
      writeFileSync(path.join(process.cwd(), `permission-${n++}.json`), JSON.stringify(answer))
    }
    if (rec.cancelAt !== false && i === rec.cancelAt) {
      if (!early) await new Promise((r) => (cancelled = r))
      cancelled = null
      early = false
    }
    if (i < rec.updates.length) {
      update(sessionId, rec.updates[i])
      // Live output comes in parts, as from a command that runs.
      await pause(rec.updates[i]._meta?.terminal_output_delta ? 80 : 5)
    }
  }
  return rec.result
}

readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  const m = JSON.parse(line)
  if (m.method === undefined && waiting.has(m.id)) {
    waiting.get(m.id)(m.result ?? m.error)
    waiting.delete(m.id)
    return
  }
  if (m.method === 'session/cancel') {
    appendFileSync(path.join(process.cwd(), 'cancels.jsonl'), JSON.stringify(m.params) + '\n')
    if (cancelled) cancelled()
    else early = true
    return
  }
  if (m.method === 'initialize') {
    writeFileSync(path.join(process.cwd(), 'init.json'), JSON.stringify(m.params))
    const resume = process.env.FAKE_ACP_RESUME === 'none' ? {} : { sessionCapabilities: { resume: {} } }
    return send({ id: m.id, result: { protocolVersion: 1, agentCapabilities: resume, authMethods: [] } })
  }
  if (m.method === 'session/new') return send({ id: m.id, result: { sessionId: `fake-session-${process.pid}` } })
  if (m.method === 'session/resume') {
    writeFileSync(path.join(process.cwd(), 'resumed.json'), JSON.stringify(m.params))
    if (process.env.FAKE_ACP_RESUME === 'fail') return send({ id: m.id, error: { code: -32002, message: 'Resource not found: no conversation found with that session id' } })
    return send({ id: m.id, result: {} })
  }
  if (m.method === 'session/prompt') {
    const sessionId = m.params.sessionId
    const text = m.params.prompt?.[0]?.text ?? ''
    appendFileSync(path.join(process.cwd(), 'prompts.jsonl'), JSON.stringify({ sessionId, text }) + '\n')
    if (text.startsWith('echo:')) {
      update(sessionId, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: text.slice(5).trim() } })
      return send({ id: m.id, result: { stopReason: 'end_turn' } })
    }
    const recorded = { 'work:': work.edit, 'command:': work.command, 'stop:': work.stop }[text.slice(0, text.indexOf(':') + 1)]
    early = false
    if (recorded) return send({ id: m.id, result: await play(sessionId, recorded) })
    if (text.startsWith('hold:')) {
      const call = work.edit.permissions[0].params
      update(sessionId, { sessionUpdate: 'tool_call', ...call.toolCall })
      const stop = new Promise((r) => (cancelled = r))
      const answer = await ask('session/request_permission', { ...call, sessionId })
      writeFileSync(path.join(process.cwd(), 'permission-hold.json'), JSON.stringify(answer))
      await stop
      cancelled = null
      return send({ id: m.id, result: { stopReason: 'cancelled' } })
    }
    update(sessionId, turn.updates[0])
    const answer = await ask('elicitation/create', { ...turn.request, sessionId })
    writeFileSync(path.join(process.cwd(), 'answer.json'), JSON.stringify(answer))
    update(sessionId, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Got it.' } })
    return send({ id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id !== undefined) send({ id: m.id, error: { code: -32601, message: 'Method not found' } })
})
