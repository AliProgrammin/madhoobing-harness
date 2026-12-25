// The Codex link of a chat: the Codex app server (`codex app-server`), JSON-RPC over stdin and
// stdout, one thread in it. codex-acp drops the questions of Codex, so Codex keeps this native
// link (decision D257). The protocol types come from the installed Codex and are pinned in
// codex-protocol/ (scripts/codex-protocol.mjs); codex-items.ts maps them to the chat.
//
// Each Codex chat starts its own app server in the project folder. It runs the `codex` of this
// machine with the user's own Codex login: the app passes no API key, and a Codex that is signed
// in with an API key does not start. The chat changes no Codex settings on disk; it passes what
// it needs on the command line and with each thread:
// - `--enable default_mode_request_user_input`: a model of multi-agent version 1 can then ask
//   its questions (`request_user_input`) outside plan mode. A model of version 2 asks with
//   `request_user_input_async`, which needs no flag.
// - approval policy `untrusted` in the `workspace-write` sandbox: Codex asks before each file
//   change and each command that is not plainly read-only, as Claude does in a chat.
// - developer instructions that ask a version 2 model to wait in the same turn for the answer
//   of a question, so the answer reaches that turn (`turn/steer`).
//
// Stop sends `turn/interrupt`. After a restart the chat continues the same thread
// (`thread/resume`). When Codex cannot continue it, the chat says so and starts a new thread.
import { spawn, execFileSync, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { host } from './host.js'
import { START_TIMEOUT, STOPPED, lastError, sentence, type Link, type LinkHost, type TurnEnd } from './chat-link.js'
import { CODEX_PROTOCOL_VERSION } from './codex-protocol/version.js'
import {
  ASYNC_SKIPPED,
  applyAgentDelta,
  applyItem,
  applyOutputDelta,
  asyncAnswer,
  asyncCard,
  asyncQuestions,
  commandCard,
  decisionOf,
  fileCard,
  userInputCard,
  userInputResponse,
} from './codex-items.js'
import { replySummary, type PermissionCard, type QuestionReply, type ToolItem } from '../shared/chat.js'
import type { InitializeParams } from './codex-protocol/InitializeParams'
import type { InitializeResponse } from './codex-protocol/InitializeResponse'
import type { GetAccountResponse } from './codex-protocol/v2/GetAccountResponse'
import type { ThreadStartParams } from './codex-protocol/v2/ThreadStartParams'
import type { ThreadStartResponse } from './codex-protocol/v2/ThreadStartResponse'
import type { ThreadResumeParams } from './codex-protocol/v2/ThreadResumeParams'
import type { ThreadResumeResponse } from './codex-protocol/v2/ThreadResumeResponse'
import type { TurnStartParams } from './codex-protocol/v2/TurnStartParams'
import type { TurnStartResponse } from './codex-protocol/v2/TurnStartResponse'
import type { TurnSteerParams } from './codex-protocol/v2/TurnSteerParams'
import type { TurnInterruptParams } from './codex-protocol/v2/TurnInterruptParams'
import type { TurnCompletedNotification } from './codex-protocol/v2/TurnCompletedNotification'
import type { ItemStartedNotification } from './codex-protocol/v2/ItemStartedNotification'
import type { ItemCompletedNotification } from './codex-protocol/v2/ItemCompletedNotification'
import type { AgentMessageDeltaNotification } from './codex-protocol/v2/AgentMessageDeltaNotification'
import type { CommandExecutionOutputDeltaNotification } from './codex-protocol/v2/CommandExecutionOutputDeltaNotification'
import type { ErrorNotification } from './codex-protocol/v2/ErrorNotification'
import type { CommandExecutionRequestApprovalParams } from './codex-protocol/v2/CommandExecutionRequestApprovalParams'
import type { CommandExecutionRequestApprovalResponse } from './codex-protocol/v2/CommandExecutionRequestApprovalResponse'
import type { FileChangeRequestApprovalParams } from './codex-protocol/v2/FileChangeRequestApprovalParams'
import type { FileChangeRequestApprovalResponse } from './codex-protocol/v2/FileChangeRequestApprovalResponse'
import type { ToolRequestUserInputParams } from './codex-protocol/v2/ToolRequestUserInputParams'
import type { McpServerElicitationRequestResponse } from './codex-protocol/v2/McpServerElicitationRequestResponse'
import type { ThreadItem } from './codex-protocol/v2/ThreadItem'

/** The command line of each app server. */
export const CODEX_ARGS = ['app-server', '--enable', 'default_mode_request_user_input']

/** What a Codex thread of a chat gets on top of the instructions of the user. */
export const DEVELOPER_INSTRUCTIONS =
  'Harness shows each question of request_user_input_async as a card with its options and an Other box. ' +
  'When your next step needs the answer, wait for it in the same turn with the sleep tool. Do not end the turn only to wait for an answer.'

/** The settings of each thread: Codex asks before file changes and commands. */
const THREAD = { approvalPolicy: 'untrusted', sandbox: 'workspace-write', developerInstructions: DEVELOPER_INSTRUCTIONS } as const

/** The `codex` of this machine, or null. `HARNESS_CODEX_BIN` replaces it for the tests. An app
 *  that starts from the Finder has a short PATH, so the usual install folders come first. */
export function codexBin(): string | null {
  if (process.env.HARNESS_CODEX_BIN) return process.env.HARNESS_CODEX_BIN
  const home = os.homedir()
  for (const p of ['/opt/homebrew/bin/codex', '/usr/local/bin/codex', `${home}/.local/bin/codex`, `${home}/.npm-global/bin/codex`, `${home}/.bun/bin/codex`])
    if (existsSync(p)) return p
  try {
    return execFileSync('which', ['codex'], { encoding: 'utf8', timeout: 5000 }).trim() || null
  } catch {
    return null
  }
}

/** The environment of the app server: the one of this app, with no API key, and with the folder
 *  of `codex` first on the PATH, because the npm `codex` is a node script. */
export function codexEnv(base: NodeJS.ProcessEnv, bin: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(base)) if (v !== undefined && k !== 'OPENAI_API_KEY' && k !== 'CODEX_API_KEY') env[k] = v
  const dirs = [path.dirname(bin), '/opt/homebrew/bin', '/usr/local/bin', ...(env.PATH ?? '').split(':')].filter(Boolean)
  return { ...env, PATH: [...new Set(dirs)].join(':'), HARNESS_UI: '1' }
}

/** The Codex version in the user agent of `initialize`, as `harness/0.177.3 (Mac OS ...)`. */
export function versionOf(userAgent: string): string | null {
  return /\/(\d+\.\d+\.\d+[\w.-]*)/.exec(userAgent)?.[1] ?? null
}

/** A start that the chat refuses itself, as with no login. It needs no wait for the exit. */
class Refused extends Error {}

interface RpcError {
  code?: number
  message?: string
}

/** A request of the app server that waits on the user. Codex can withdraw it. */
interface Waiting {
  controller: AbortController
  answered: boolean
}

export function codexLink(h: LinkHost): Link {
  let child: ChildProcess | null = null
  let stopping = false
  let stderr = ''
  let threadId: string | null = null
  /** The turn that runs now, from `turn/start` or `turn/started`. */
  let turnId: string | null = null
  let next = 1
  const calls = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>()
  const waiting = new Map<string | number, Waiting>()
  let turnEnd: { resolve: (end: TurnEnd) => void; reject: (e: Error) => void } | null = null
  let turnError: string | null = null
  /** The turns that ended. A late answer of `turn/start` must not make one current again. */
  const endedTurns = new Set<string>()
  /** The user pressed Stop: the cards that wait close as stopped, not as withdrawn. */
  let stopWanted = false

  const alive = (): boolean => !!child && !stopping

  function write(msg: unknown): void {
    if (!alive()) return
    child!.stdin?.write(`${JSON.stringify(msg)}\n`)
  }

  function call<T>(method: string, params: unknown): Promise<T> {
    if (!alive()) return Promise.reject(new Error('Codex does not run in this chat.'))
    const id = next++
    return new Promise<T>((resolve, reject) => {
      calls.set(id, { resolve, reject })
      write({ id, method, params })
    })
  }

  const respond = (id: string | number, result: unknown): void => write({ id, result })
  const refuse = (id: string | number, message: string): void => write({ id, error: { code: -32601, message } })

  function drop(reason: string): void {
    for (const c of calls.values()) c.reject(new Error(reason))
    calls.clear()
    // The chat closes the cards that wait: it stops the link, or the link died.
    waiting.clear()
    turnEnd?.reject(new Error(reason))
    turnEnd = null
  }

  const stop = (): void => {
    const c = child
    stopping = true
    drop('Codex stopped.')
    child = null
    if (!c || c.exitCode !== null) return
    c.stdin?.end()
    c.kill('SIGTERM')
  }

  const tool = (itemId: string): ToolItem | undefined => h.items().find((i): i is ToolItem => i.kind === 'tool' && i.id === itemId)

  /** Show a permission card and give Codex the decision. */
  async function approve(id: string | number, card: PermissionCard): Promise<void> {
    const w = hold(id)
    const reply = await h.ask({ kind: 'permission', card }, w.controller.signal)
    w.answered = true
    waiting.delete(id)
    if (w.controller.signal.aborted || !alive()) return
    const decision = reply === STOPPED ? 'cancel' : decisionOf(card, reply)
    if (reply !== STOPPED) h.answered(card.options.find((o) => o.id === decision)?.name ?? 'Cancelled')
    respond(id, { decision } satisfies CommandExecutionRequestApprovalResponse | FileChangeRequestApprovalResponse)
  }

  function hold(id: string | number): Waiting {
    const w: Waiting = { controller: new AbortController(), answered: false }
    waiting.set(id, w)
    return w
  }

  /** A blocking question: the answer goes back in the same request, in the same turn. */
  async function question(id: string | number, params: ToolRequestUserInputParams): Promise<void> {
    const w = hold(id)
    const card = userInputCard(params)
    const reply = await h.ask({ kind: 'question', card }, w.controller.signal)
    w.answered = true
    waiting.delete(id)
    if (w.controller.signal.aborted || !alive()) return
    if (reply === STOPPED) return respond(id, { answers: {} })
    h.answered(replySummary(card, reply as QuestionReply | null))
    respond(id, userInputResponse(card, reply as QuestionReply | null))
  }

  /** An async question: the card stays until the user answers, also after its turn ended. The
   *  answer goes into the turn that runs, else it starts the next turn. */
  async function asyncQuestion(item: ThreadItem): Promise<void> {
    const card = asyncCard(asyncQuestions(item) ?? [])
    const reply = await h.ask({ kind: 'question', card })
    if (reply === STOPPED || !alive()) return
    h.answered(replySummary(card, reply as QuestionReply | null))
    const text = asyncAnswer(card, reply as QuestionReply | null)
    if (turnId) {
      const params: TurnSteerParams = { threadId: threadId!, expectedTurnId: turnId, input: [{ type: 'text', text: text ?? ASYNC_SKIPPED, text_elements: [] }] }
      try {
        await call('turn/steer', params)
        return
      } catch {
        /* the turn ended in the meantime: the answer starts the next one */
      }
    }
    if (!text) return
    // The chat is ready for a new turn when the turn that ended has finished its work.
    for (let i = 0; i < 30; i++) {
      if (!alive()) return
      if (h.continueWith(text)) return
      await new Promise((r) => setTimeout(r, 100))
    }
    h.say('Your answer did not reach Codex. Send it as a message.')
  }

  function onRequest(id: string | number, method: string, params: any): void {
    if (params?.threadId && params.threadId !== threadId) return refuse(id, 'Unknown thread.')
    switch (method) {
      case 'item/commandExecution/requestApproval': {
        const p = params as CommandExecutionRequestApprovalParams
        void approve(id, commandCard(p, tool(p.itemId)))
        return
      }
      case 'item/fileChange/requestApproval': {
        const p = params as FileChangeRequestApprovalParams
        void approve(id, fileCard(p, tool(p.itemId)))
        return
      }
      case 'item/tool/requestUserInput':
        void question(id, params as ToolRequestUserInputParams)
        return
      case 'mcpServer/elicitation/request':
        h.say('A tool server of Codex asked for a form. The chat cannot show it yet, so it declined. Use Codex in the terminal for this tool.')
        return respond(id, { action: 'decline', content: null, _meta: null } satisfies McpServerElicitationRequestResponse)
      case 'item/permissions/requestApproval':
        h.say('Codex asked for more permissions. The chat does not grant them. Use Codex in the terminal to grant them.')
        return refuse(id, 'Harness does not grant more permissions.')
      default:
        return refuse(id, `Harness does not handle ${method}.`)
    }
  }

  function onNotification(method: string, params: any): void {
    if (params?.threadId && threadId && params.threadId !== threadId) return
    switch (method) {
      case 'turn/started':
        if (params.turn?.id && !endedTurns.has(params.turn.id)) turnId = params.turn.id
        return
      case 'item/started':
      case 'item/completed': {
        const item = (params as ItemStartedNotification | ItemCompletedNotification).item
        if (method === 'item/completed' && asyncQuestions(item)) {
          void asyncQuestion(item)
          return
        }
        h.setItems(applyItem(h.items(), item, method === 'item/completed'))
        return
      }
      case 'item/agentMessage/delta': {
        const p = params as AgentMessageDeltaNotification
        h.setItems(applyAgentDelta(h.items(), p.itemId, p.delta))
        return
      }
      case 'item/commandExecution/outputDelta': {
        const p = params as CommandExecutionOutputDeltaNotification
        h.setItems(applyOutputDelta(h.items(), p.itemId, p.delta))
        return
      }
      case 'serverRequest/resolved': {
        // Codex withdrew a request that waits on the user: its card closes.
        const w = waiting.get(params.requestId)
        if (w && !w.answered && !stopWanted) w.controller.abort()
        return
      }
      case 'error': {
        const p = params as ErrorNotification
        if (!p.willRetry) turnError = p.error?.message ?? turnError
        return
      }
      case 'warning':
        // The flag on the command line is one that Codex calls under development: it warns.
        if (typeof params?.message === 'string' && !params.message.includes('default_mode_request_user_input')) h.say(`Codex: ${params.message}`)
        return
      case 'turn/completed': {
        const p = params as TurnCompletedNotification
        if (turnId && p.turn.id !== turnId) return
        endedTurns.add(p.turn.id)
        turnId = null
        if (!stopWanted) for (const w of waiting.values()) if (!w.answered) w.controller.abort()
        const end = turnEnd
        turnEnd = null
        if (p.turn.status === 'interrupted') end?.resolve('cancelled')
        else if (p.turn.status === 'failed') end?.reject(new Error(sentence(p.turn.error?.message ?? turnError ?? 'Codex reported a failure.')))
        else end?.resolve('end_turn')
        return
      }
      default:
        return
    }
  }

  function onLine(line: string): void {
    let msg: any
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (msg.method && msg.id !== undefined) return onRequest(msg.id, msg.method, msg.params)
    if (msg.method) return onNotification(msg.method, msg.params)
    const c = calls.get(msg.id)
    if (!c) return
    calls.delete(msg.id)
    if (msg.error) c.reject(new Error((msg.error as RpcError).message ?? 'Codex refused the request.'))
    else c.resolve(msg.result)
  }

  return {
    async start(resumeId) {
      const bin = codexBin()
      if (!bin) throw new Error('Codex is not installed on this Mac. Install the Codex CLI, run `codex login` in a terminal, then send the message again.')
      let proc: ChildProcess
      const script = /\.(m?js)$/.test(bin)
      try {
        proc = spawn(script ? host().node : bin, script ? [bin, ...CODEX_ARGS] : CODEX_ARGS, {
          cwd: h.cwd,
          env: codexEnv(script ? host().nodeEnv : process.env, bin),
          stdio: ['pipe', 'pipe', 'pipe'],
        })
      } catch (err: any) {
        throw new Error(`The Codex app server did not start: ${err?.message ?? err}`)
      }
      child = proc
      proc.stderr?.setEncoding('utf8')
      proc.stderr?.on('data', (d: string) => {
        stderr = (stderr + d).slice(-4000)
      })
      proc.stdin?.on('error', () => undefined)
      readline.createInterface({ input: proc.stdout! }).on('line', onLine)
      const ended = new Promise<never>((_, reject) => {
        proc.once('error', (err) => reject(new Error(`The Codex app server did not start: ${err.message}`)))
        proc.once('exit', (code, signal) => {
          const why = `The Codex app server stopped (${code !== null ? `exit code ${code}` : signal}).`
          const tail = lastError(stderr)
          reject(new Error(tail ? `${why} ${tail}` : why))
        })
      })
      ended.catch((err: Error) => {
        if (child !== proc || stopping) return
        drop(err.message)
        child = null
        h.died(err.message)
      })

      let timer: ReturnType<typeof setTimeout> | undefined
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Codex did not answer in 90 seconds.')), START_TIMEOUT)
      })
      try {
        const opened = (async () => {
          const init = await call<InitializeResponse>('initialize', {
            clientInfo: { name: 'harness', title: 'Harness', version: '1' },
            // The experimental API gives the decisions that Codex takes for each approval.
            capabilities: { experimentalApi: true, requestAttestation: false },
          } satisfies InitializeParams)
          write({ method: 'initialized' })
          const version = versionOf(init.userAgent)
          if (version && version !== CODEX_PROTOCOL_VERSION)
            h.say(`Codex ${version} runs here. This chat was built and tested with Codex ${CODEX_PROTOCOL_VERSION}. If a part of the chat looks wrong, use Codex in the terminal.`)
          const account = await call<GetAccountResponse>('account/read', { refreshToken: false })
          if (!account.account)
            throw new Refused('Codex is not signed in. Run `codex login` in a terminal, then send the message again.')
          if (account.account.type === 'apiKey')
            throw new Refused('Codex is signed in with an API key on this Mac. The chat runs Codex only with your own Codex login: run `codex login` in a terminal, then send the message again.')
          if (resumeId) {
            try {
              const r = await call<ThreadResumeResponse>('thread/resume', { threadId: resumeId, cwd: h.cwd, ...THREAD, excludeTurns: true } satisfies ThreadResumeParams)
              h.say('Codex continues the earlier conversation.')
              return r.thread.id
            } catch (err) {
              if (!alive()) throw err
              h.say(`Codex could not continue the earlier conversation: ${sentence(err)} This chat starts a new conversation. The messages above stay, but Codex does not know them.`)
            }
          }
          const r = await call<ThreadStartResponse>('thread/start', { cwd: h.cwd, ...THREAD } satisfies ThreadStartParams)
          return r.thread.id
        })()
        threadId = await Promise.race([opened, ended, late])
        return threadId
      } catch (err: any) {
        if (err instanceof Refused) throw err
        // A closed pipe comes before the exit of the process, and the exit says more. Wait a
        // moment for it.
        const exit = await Promise.race([ended.catch((e: Error) => e.message), new Promise<null>((r) => setTimeout(() => r(null), 2000))])
        throw new Error(`Codex could not start in this chat. ${exit ?? err?.message ?? err}`)
      } finally {
        clearTimeout(timer)
      }
    },

    async prompt(text) {
      if (!threadId || !alive()) throw new Error('Codex does not run in this chat.')
      turnError = null
      stopWanted = false
      const done = new Promise<TurnEnd>((resolve, reject) => (turnEnd = { resolve, reject }))
      // A turn that does not start rejects here, not in `done`.
      done.catch(() => undefined)
      const r = await call<TurnStartResponse>('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }] } satisfies TurnStartParams)
      if (!endedTurns.has(r.turn.id)) turnId ??= r.turn.id
      // Stop came before Codex gave the id of the turn.
      if (stopWanted && turnId) await call('turn/interrupt', { threadId, turnId } satisfies TurnInterruptParams).catch(() => undefined)
      return done
    },

    async cancel() {
      stopWanted = true
      if (threadId && turnId) await call('turn/interrupt', { threadId, turnId } satisfies TurnInterruptParams).catch(() => undefined)
    },

    stop,
  }
}
