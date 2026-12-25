// A stand-in for `codex app-server`, for the tests of src/core/codex.ts. It speaks the JSON-RPC
// of the app server over stdin and stdout, and plays back the real turns of codex-turns.json:
// what the real app server sent, in its order. A request of the server waits for the answer of
// the client, and the answer goes to <folder>/response-<n>.json.
//
// The first word of a message picks the turn: "blocking:" (a question, a file change and two
// command approvals), "async:" (an async question; the client answers with turn/steer, which
// goes to steer.json), "stopped:" (a command that runs until turn/interrupt), "crash:" (the
// process exits), and "echo:" (the text comes back as the answer).
//
// It writes what it got: argv.json, env.json (the API key variables it sees), init.json,
// thread.json (thread/start or thread/resume). FAKE_CODEX_ACCOUNT is "none" (not signed in) or
// "apikey"; FAKE_CODEX_RESUME "fail" makes thread/resume fail as the real one does.
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

const fixture = JSON.parse(readFileSync(new URL('./codex-turns.json', import.meta.url), 'utf8'))
const here = process.cwd()
const THREAD = 'thread-fake-1'
const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`)
const save = (name, v) => writeFileSync(path.join(here, name), JSON.stringify(v, null, 1))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

save('argv.json', process.argv.slice(2))
save('env.json', { OPENAI_API_KEY: process.env.OPENAI_API_KEY ?? null, CODEX_API_KEY: process.env.CODEX_API_KEY ?? null })

/** The answers of the client to the requests of this server, by id. */
const answers = new Map()
/** The client called this method: its params, by method. */
const calls = new Map()
let responses = 0
let interrupted = null

function waitFor(map, key) {
  return new Promise((resolve) => {
    const tick = () => (map.has(key) ? resolve(map.get(key)) : setTimeout(tick, 5))
    tick()
  })
}

/** The messages that the real app server sent in a turn, with the thread id of this server. */
function played(name) {
  const wire = fixture.turns[name].wire
  const real = wire.find((m) => m.msg.result?.thread)?.msg.result.thread.id
  const start = wire.findIndex((m) => m.dir === 'out' && m.msg.method === 'turn/start')
  return wire
    .slice(start + 1)
    .filter((m) => m.dir === 'in' && m.msg.method)
    .map((m) => JSON.parse(JSON.stringify(m.msg).replaceAll(real, THREAD)))
}

async function play(name) {
  const turn = played(name).find((m) => m.method === 'turn/started').params.turn.id
  for (const msg of played(name)) {
    if (name === 'stopped' && msg.method === 'turn/completed') {
      // The recorded turn ended with the interrupt of the client.
      await waitFor({ has: () => interrupted !== null, get: () => interrupted }, 'x')
    }
    if (name === 'async' && msg.method === 'item/started' && msg.params.item.type === 'sleep') {
      out(msg)
      const steer = await waitFor(calls, 'turn/steer')
      save('steer.json', steer)
      continue
    }
    if (msg.id !== undefined) {
      out(msg)
      const answer = await waitFor(answers, msg.id)
      save(`response-${responses++}.json`, { method: msg.method, result: answer })
      continue
    }
    out(msg)
    await sleep(msg.method?.endsWith('/delta') || msg.method?.endsWith('outputDelta') ? 2 : 5)
  }
  return turn
}

let turnCount = 0
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  const msg = JSON.parse(line)
  if (msg.id !== undefined && !msg.method) {
    answers.set(msg.id, msg.result ?? { error: msg.error })
    return
  }
  if (!msg.method || msg.id === undefined) return
  calls.set(msg.method, msg.params)
  const reply = (result) => out({ id: msg.id, result })
  switch (msg.method) {
    case 'initialize':
      save('init.json', msg.params)
      return reply({ userAgent: 'harness/0.177.3 (Fake OS; test)', codexHome: '/home/user/.codex', platformFamily: 'unix', platformOs: 'macos' })
    case 'account/read': {
      const kind = process.env.FAKE_CODEX_ACCOUNT
      const account = kind === 'none' ? null : kind === 'apikey' ? { type: 'apiKey' } : { type: 'chatgpt', email: null, planType: 'plus', workspaceName: null }
      return reply({ account, userId: null, requiresOpenaiAuth: true, workspaceRouting: null })
    }
    case 'thread/start':
      save('thread.json', { method: msg.method, params: msg.params })
      return reply({ thread: { id: THREAD }, model: 'fake', cwd: here })
    case 'thread/resume':
      save('thread.json', { method: msg.method, params: msg.params })
      if (process.env.FAKE_CODEX_RESUME === 'fail') return out({ id: msg.id, error: { code: -32600, message: `no rollout found for thread id ${msg.params.threadId}` } })
      return reply({ thread: { id: msg.params.threadId }, model: 'fake', cwd: here })
    case 'turn/interrupt':
      interrupted = msg.params
      save('interrupt.json', msg.params)
      return reply({})
    case 'turn/steer':
      return reply({ turnId: msg.params.expectedTurnId })
    case 'turn/start': {
      const text = msg.params.input[0].text
      const kind = /^(\w+):/.exec(text)?.[1]
      if (kind === 'crash') process.exit(3)
      if (kind === 'blocking' || kind === 'async' || kind === 'stopped') {
        const turn = played(kind).find((m) => m.method === 'turn/started').params.turn.id
        reply({ turn: { id: turn, items: [], status: 'inProgress', error: null } })
        await play(kind)
        return
      }
      const id = `turn-echo-${++turnCount}`
      reply({ turn: { id, items: [], status: 'inProgress', error: null } })
      out({ method: 'turn/started', params: { threadId: THREAD, turn: { id, status: 'inProgress' } } })
      out({ method: 'item/completed', params: { threadId: THREAD, turnId: id, item: { type: 'agentMessage', id: `msg-${id}`, text: text.replace(/^echo:\s*/, ''), phase: 'final_answer', delivery: null, questions: null } } })
      out({ method: 'turn/completed', params: { threadId: THREAD, turn: { id, items: [], status: 'completed', error: null } } })
      return
    }
    default:
      return out({ id: msg.id, error: { code: -32601, message: `fake: ${msg.method}` } })
  }
})
