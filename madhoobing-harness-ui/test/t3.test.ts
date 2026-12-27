// F175: the pure part of T3 Code as the chat - the pin, the setting, the forward-only version
// rule, the shell stream, the waits and their answers, the Midnight files and the file links.
// The approval shapes are a real Claude turn of T3 Code 0.1.16 (test/fixtures).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  T3_ARCHIVES,
  T3_THEME_ID,
  T3_VERSION,
  agentOf,
  agentsFrom,
  answerCommand,
  applyShell,
  archivedFrom,
  chatFrom,
  compareVersions,
  emptyShell,
  existingThread,
  fileLink,
  placeOfItem,
  firstSettings,
  midnightTheme,
  newThreadModel,
  oldTokens,
  openCodeRecent,
  plainTitle,
  questionIdOf,
  t3Settings,
  withFullAccess,
  titleAction,
  versionRefusal,
  waitFrom,
  folderOfFile,
  folderRefusal,
  projectFolders,
  trackCommand,
  untrackCommand,
  type ShellThread,
} from '../src/shared/t3'
import { needsYou } from '../src/shared/needs'
import type { Project } from '../src/shared/types'

const recorded = JSON.parse(readFileSync(path.join(__dirname, 'fixtures/t3-approval-projection.json'), 'utf8'))

describe('the pin', () => {
  it('pins one archive for Apple silicon, with the size and checksum of the release', () => {
    expect(T3_VERSION).toBe('0.1.16')
    expect(Object.keys(T3_ARCHIVES)).toEqual(['darwin-arm64'])
    expect(T3_ARCHIVES['darwin-arm64'].file).toBe('t3-0.1.16-darwin-arm64.tar.gz')
    expect(T3_ARCHIVES['darwin-arm64'].sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('moves only forward: a binary older than the data refuses to run', () => {
    expect(compareVersions('0.1.16', '0.1.9')).toBe(1)
    expect(compareVersions('v0.1.16', '0.1.16')).toBe(0)
    expect(compareVersions('0.1.16-nightly.1', '0.1.16')).toBe(-1)
    expect(versionRefusal('0.1.16', null)).toBeNull()
    expect(versionRefusal('0.1.16', '0.1.16')).toBeNull()
    expect(versionRefusal('0.1.17', '0.1.16')).toBeNull()
    expect(versionRefusal('0.1.16', '0.1.17')).toMatch(/newer than 0\.1\.16.*cannot go back/)
  })
})

describe('the setting', () => {
  it('reads only the two choices, and null when the user never chose', () => {
    expect(chatFrom('t3')).toBe('t3')
    expect(chatFrom('harness')).toBe('harness')
    expect(chatFrom('orca')).toBeNull()
    expect(chatFrom(null)).toBeNull()
  })
})

describe('the shell stream', () => {
  const [snapshot, pending, completed] = recorded.shell

  it('keeps the projects and the live threads of the snapshot', () => {
    const shell = applyShell(emptyShell(), {
      kind: 'snapshot',
      snapshot: {
        projects: [{ id: 'p1', title: 'orchard', workspaceRoot: '/work/orchard' }, { id: 'p2', title: 'old', workspaceRoot: '/old', archivedAt: 'x' }],
        threads: [pending.thread, { ...pending.thread, id: 'gone', archivedAt: '2026-12-15T00:00:00Z' }],
      },
    })
    expect([...shell.projects.keys()]).toEqual(['p1'])
    expect([...shell.threads.keys()]).toEqual([pending.thread.id])
  })

  it('follows a recorded turn: the pending approval, then the end of the turn', () => {
    let shell = applyShell(emptyShell(), snapshot)
    shell = applyShell(shell, pending)
    const t = shell.threads.get(pending.thread.id)!
    // T3 Code keeps the run state 'running' while it waits: the wait is the pending request.
    expect(t.status).toBe('running')
    expect(t.pendingRuntimeRequest).toMatchObject({ kind: 'file-change', blocking: true })
    shell = applyShell(shell, completed)
    expect(shell.threads.get(pending.thread.id)!.pendingRuntimeRequest).toBeNull()
    expect(shell.threads.get(pending.thread.id)!.status).toBe('completed')
  })

  it('merges a git identity snapshot, which can be older than the updates before it', () => {
    // Seen live: two projects added, then an identity snapshot that has only the second one.
    let shell = applyShell(emptyShell(), { kind: 'snapshot', snapshot: { projects: [], threads: [], archivedThreads: [] } })
    shell = applyShell(shell, { kind: 'project.updated', sequence: 1, project: { id: 'p1', title: 'orchard', workspaceRoot: '/work/orchard' } })
    shell = applyShell(shell, { kind: 'project.updated', sequence: 2, project: { id: 'p2', title: 'beacon', workspaceRoot: '/work/beacon' } })
    shell = applyShell(shell, {
      kind: 'snapshot',
      resolvedRepositoryIdentityRoots: ['/work/beacon'],
      snapshot: { snapshotSequence: 1, projects: [{ id: 'p2', title: 'beacon', workspaceRoot: '/work/beacon', repositoryIdentity: { root: '/work/beacon' } }], threads: [], archivedThreads: [] },
    })
    expect([...shell.projects.keys()].sort()).toEqual(['p1', 'p2'])
    expect((shell.projects.get('p2') as any).repositoryIdentity).toEqual({ root: '/work/beacon' })
  })

  it('applies patches and removals, and ignores what it does not know', () => {
    let shell = applyShell(emptyShell(), { kind: 'thread.updated', location: 'active', thread: pending.thread })
    shell = applyShell(shell, { kind: 'thread.patched', threadId: pending.thread.id, patch: { title: 'Write note' } })
    expect(shell.threads.get(pending.thread.id)!.title).toBe('Write note')
    expect(applyShell(shell, { kind: 'something.new' })).toBe(shell)
    shell = applyShell(shell, { kind: 'thread.removed', threadId: pending.thread.id })
    expect(shell.threads.size).toBe(0)
  })

  it('names the agent by its provider', () => {
    expect(agentOf('claudeAgent')).toBe('Claude')
    expect(agentOf('codex')).toBe('Codex')
    // F168: the Cursor provider of T3 Code 0.1.16 has the id `cursor` and the label "Grok Build".
    expect(agentOf('opencode')).toBe('OpenCode')
    expect(agentOf('cursor')).toBe('Cursor')
    expect(agentOf(undefined)).toBe('The agent')
  })
})

describe('the waits', () => {
  const request = recorded.runtimeRequests[0]

  it('reads the recorded approval: the file, and the default choices', () => {
    const wait = waitFrom('th1', request.id ?? request.requestId, recorded.turnItems)!
    expect(wait.kind).toBe('permission')
    expect(wait.head).toBe('Edit probe.txt')
    expect(wait.choices.map((c) => c.label)).toEqual(['Allow', 'Allow for this chat', 'Decline'])
    expect(answerCommand(wait, 'accept', 'c1')).toEqual({ type: 'runtime-request.respond', commandId: 'c1', threadId: 'th1', requestId: wait.requestId, decision: 'accept' })
    expect(answerCommand(wait, 'always', 'c1')).toBeNull()
  })

  it('is null while the turn item is not there yet', () => {
    expect(waitFrom('th1', 'nope', recorded.turnItems)).toBeNull()
    expect(waitFrom('th1', 'nope', undefined)).toBeNull()
  })

  const question = (questions: unknown[]) => [{ type: 'user_input_request', requestId: 'r2', status: 'waiting', questions }]

  it('sends one single-pick question from Needs you, with the id of the question', () => {
    const items = question([{ id: 'q1', header: 'Color', question: 'Which accent color?', options: [{ label: 'Blue', description: '' }, { label: 'Green', description: '' }], multiSelect: false }])
    const wait = waitFrom('th1', 'r2', items)!
    expect(wait).toMatchObject({ kind: 'question', head: 'Which accent color?', shown: [] })
    expect(wait.choices.map((c) => c.label)).toEqual(['Blue', 'Green'])
    expect(questionIdOf('r2', items)).toBe('q1')
    expect(answerCommand(wait, 'Green', 'c2', 'q1')).toMatchObject({ requestId: 'r2', answers: { q1: 'Green' } })
    expect(answerCommand(wait, 'Green', 'c2')).toBeNull()
  })

  it('leaves two questions or a multi-pick to the thread, and shows their choices', () => {
    const two = waitFrom('th1', 'r2', question([
      { id: 'q1', header: 'A', question: 'First?', options: [{ label: 'Yes' }], multiSelect: false },
      { id: 'q2', header: 'B', question: 'Second?', options: [{ label: 'No' }], multiSelect: false },
    ]))!
    expect(two.choices).toEqual([])
    expect(two.shown).toEqual(['Yes'])
    expect(two.head).toMatch(/^2 questions\. The first: /)
    const multi = waitFrom('th1', 'r2', question([{ id: 'q1', header: 'A', question: 'Pick?', options: [{ label: 'X' }, { label: 'Y' }], multiSelect: true }]))!
    expect(multi.choices).toEqual([])
  })

  it('puts a wait in Needs you with its project, kind and choices', () => {
    const project = { id: 'p1', name: 'orchard', path: '/work/orchard' } as Project
    const wait = waitFrom('th1', request.id ?? request.requestId, recorded.turnItems)!
    const needs = needsYou([project], {}, [], [{ id: 'th1', projectId: 'p1', title: 'Write note', status: 'waiting', agent: 'Claude', updatedAt: '', wait }])
    expect(needs).toHaveLength(1)
    expect(needs[0]).toMatchObject({ project: 'orchard', kind: 'agent-permission', label: 'Claude asks for permission', head: 'Edit probe.txt', chat: 't3:th1' })
    expect(needs[0].choices).toEqual(['Allow', 'Allow for this chat', 'Decline'])
  })
})

describe('the Midnight files', () => {
  it('gives full access, picks the Midnight theme and makes text with Claude', () => {
    expect(firstSettings(new Date('2026-12-15T10:00:00Z'))).toEqual({
      defaultRuntimeMode: 'full-access',
      defaultTheme: T3_THEME_ID,
      defaultThemeSetAt: '2026-12-15T10:00:00.000Z',
      textGenerationModelSelection: { instanceId: 'claudeAgent', model: 'claude-haiku-5-5' },
      // F168: OpenCode and Cursor (the "Grok Build" provider of T3 Code) are on.
      providerInstances: { opencode: { driver: 'opencode', enabled: true }, cursor: { driver: 'cursor', enabled: true } },
    })
  })

  it('moves the settings of an earlier version to full access, and keeps the rest', () => {
    const old = { defaultRuntimeMode: 'approval-required', defaultTheme: 'dracula', projectSettingsOverrides: { p1: { defaultRuntimeMode: 'auto', defaultAutoPull: true } } }
    expect(withFullAccess(old)).toEqual({ defaultRuntimeMode: 'full-access', defaultTheme: 'dracula', projectSettingsOverrides: { p1: { defaultAutoPull: true } } })
  })

  it('gives T3 Code the colors of the app', () => {
    const css = readFileSync(path.join(__dirname, '../src/renderer/src/styles.css'), 'utf8')
    const color = (name: string) => new RegExp(`--mw-${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css)?.[1]?.toLowerCase()
    const theme = midnightTheme() as { appearance: string; canvas: string; accent: string; colors: Record<string, string> }
    expect(theme.appearance).toBe('dark')
    expect(theme.canvas).toBe(color('bg'))
    expect(theme.accent).toBe(color('accent'))
    expect(theme.colors.text).toBe(color('fg'))
    expect(theme.colors.border).toBe(color('line'))
    expect([theme.colors.surface, theme.colors.error, theme.colors.warning]).toEqual([color('surface'), color('red'), color('amber')])
  })
})

// B089: T3 Code makes titles, commit messages and pull request text with Codex by default. Harness
// sends that text only to the agent of the chat, and names a thread itself when its agent is not
// that agent.
describe('the text that T3 Code makes', () => {
  const now = new Date('2026-12-15T10:00:00Z')
  const claude = { instanceId: 'claudeAgent', model: 'claude-haiku-5-5' }
  const agentsOn = { opencode: { driver: 'opencode', enabled: true }, cursor: { driver: 'cursor', enabled: true } }

  it('moves the text of an old state folder from Codex to Claude, and keeps the rest', () => {
    const old = {
      defaultRuntimeMode: 'full-access',
      defaultTheme: 'dracula',
      textGenerationModelSelection: { instanceId: 'codex', model: 'gpt-6-luna', options: [{ id: 'reasoningEffort', value: 'low' }] },
      sourceControlWriterModelSelection: { instanceId: 'codex', model: 'gpt-6.3-astra' },
      reviewGuideModelSelection: { instanceId: 'claudeAgent', model: 'claude-opus-5-5' },
      speechPostProcessingModelSelection: { instanceId: 'my-api', model: 'x' },
      projectSettingsOverrides: {
        p1: { textGenerationModelSelection: { instanceId: 'codex', model: 'gpt-6-luna' }, defaultAutoPull: true },
        p2: { sourceControlWriterModelSelection: { instanceId: 'claudeAgent', model: 'claude-sonnet-5-5' } },
      },
    }
    expect(t3Settings(old, now)).toEqual({
      defaultRuntimeMode: 'full-access',
      defaultTheme: 'dracula',
      textGenerationModelSelection: claude,
      providerInstances: agentsOn,
      reviewGuideModelSelection: { instanceId: 'claudeAgent', model: 'claude-opus-5-5' },
      projectSettingsOverrides: {
        p1: { defaultAutoPull: true },
        p2: { sourceControlWriterModelSelection: { instanceId: 'claudeAgent', model: 'claude-sonnet-5-5' } },
      },
    })
  })

  it('keeps a Claude model that the user picked, and changes nothing then', () => {
    const mine = { defaultRuntimeMode: 'approval-required', textGenerationModelSelection: { instanceId: 'claudeAgent', model: 'claude-sonnet-5-5' }, providerInstances: agentsOn }
    expect(t3Settings(mine, now)).toEqual(mine)
  })

  it('follows the default agent of the chat when the user picked one', () => {
    const codexUser = { defaultModelSelection: { instanceId: 'codex', model: 'gpt-6.3-astra' } }
    expect(t3Settings(codexUser, now).textGenerationModelSelection).toEqual({ instanceId: 'codex', model: 'gpt-6-luna' })
  })

  // F168: OpenCode and Cursor make text with the model of the chat: they have no small default.
  it('makes the text with OpenCode or Cursor when that is the default agent of the chat', () => {
    const opencode = { defaultModelSelection: { instanceId: 'opencode', model: 'openai/gpt-6-luna' }, sourceControlWriterModelSelection: { instanceId: 'claudeAgent', model: 'claude-haiku-5-5' } }
    const out = t3Settings(opencode, now)
    expect(out.textGenerationModelSelection).toEqual({ instanceId: 'opencode', model: 'openai/gpt-6-luna' })
    expect(out.sourceControlWriterModelSelection).toBeUndefined()
    const cursor = { defaultModelSelection: { instanceId: 'cursor', model: 'composer-2' } }
    expect(t3Settings(cursor, now).textGenerationModelSelection).toEqual({ instanceId: 'cursor', model: 'composer-2' })
  })

  it('makes the text with Claude when the default agent cannot make text, or is off', () => {
    // T3 Code would move the text of an agent that is off to another agent that is on.
    const off = { defaultModelSelection: { instanceId: 'opencode', model: 'openai/gpt-6-luna' }, providerInstances: { opencode: { driver: 'opencode', enabled: false } } }
    expect(t3Settings(off, now).textGenerationModelSelection).toEqual(claude)
    const noText = { defaultModelSelection: { instanceId: 'antigravity', model: 'gemini-4' } }
    expect(t3Settings(noText, now).textGenerationModelSelection).toEqual(claude)
  })

  it('turns OpenCode and Cursor on once, and keeps the choice of the user after that', () => {
    expect(t3Settings({}, now).providerInstances).toEqual(agentsOn)
    const mine = { providerInstances: { cursor: { driver: 'cursor', enabled: false }, opencode: { driver: 'opencode', enabled: true, config: { binaryPath: '/opt/oc' } }, pi: { driver: 'pi' } } }
    expect(t3Settings(mine, now).providerInstances).toEqual(mine.providerInstances)
  })

  it('writes the first settings into a new state folder', () => {
    expect(t3Settings(null, now)).toEqual(firstSettings(now))
  })

  const thread = (patch: Record<string, unknown> = {}): ShellThread => ({
    id: 't1',
    projectId: 'p1',
    title: 'New thread',
    status: 'running',
    providerInstanceId: 'claudeAgent',
    providerInstanceHistory: ['claudeAgent'],
    modelSelection: claude,
    pendingRuntimeRequest: null,
    updatedAt: '2026-12-15T10:00:00Z',
    latestUserMessageAt: '2026-12-15T10:00:00Z',
    titleRegeneration: null,
    lastTitleRegeneration: null,
    ...patch,
  })

  it('lets the agent of the text name a thread that only it worked in', () => {
    expect(titleAction(thread(), 'claudeAgent')).toBe('generate')
  })

  it('gives a plain title to a thread of another agent', () => {
    expect(titleAction(thread({ providerInstanceId: 'codex', providerInstanceHistory: ['codex'] }), 'claudeAgent')).toBe('plain')
    expect(titleAction(thread({ providerInstanceHistory: ['codex', 'claudeAgent'] }), 'claudeAgent')).toBe('plain')
    expect(titleAction(thread(), null)).toBe('plain')
    // F168: an OpenCode or Cursor thread gets a plain title while Claude makes the text, and
    // its own title when its agent makes the text.
    const opencode = thread({ providerInstanceId: 'opencode', providerInstanceHistory: ['opencode'], modelSelection: { instanceId: 'opencode', model: 'openai/gpt-6-luna' } })
    expect(titleAction(opencode, 'claudeAgent')).toBe('plain')
    expect(titleAction(opencode, 'opencode')).toBe('generate')
    expect(titleAction(thread({ providerInstanceId: 'cursor', providerInstanceHistory: ['cursor'] }), 'claudeAgent')).toBe('plain')
  })

  it('gives a plain title when the agent could not name it', () => {
    expect(titleAction(thread({ lastTitleRegeneration: { status: 'failed', requestId: 'r' } }), 'claudeAgent')).toBe('plain')
    expect(titleAction(thread({ lastTitleRegeneration: { status: 'unchanged', requestId: 'r' } }), 'claudeAgent')).toBe('plain')
  })

  it('does nothing before the first message, while a title is made, or after it has one', () => {
    expect(titleAction(thread({ latestUserMessageAt: null }), 'claudeAgent')).toBeNull()
    expect(titleAction(thread({ titleRegeneration: { requestId: 'r' } }), 'claudeAgent')).toBeNull()
    expect(titleAction(thread({ title: 'Fix the login' }), 'claudeAgent')).toBeNull()
  })

  it('makes a plain title from the first words of the message', () => {
    expect(plainTitle('\n  Create a file named note.txt\nthat holds hi')).toBe('Create a file named note.txt')
    expect(plainTitle('word '.repeat(40))).toMatch(/^(word ){10,}.*…$/)
    expect(plainTitle('word '.repeat(40)).length).toBeLessThanOrEqual(60)
    expect(plainTitle('   ')).toBe('')
  })

  it('revokes only the old bearer tokens of Harness', () => {
    const list = [
      { sessionId: 'a', method: 'bearer-access-token', client: { label: 'Harness', deviceType: 'bot' } },
      { sessionId: 'b', method: 'browser-session-cookie', client: { userAgent: 'Electron' } },
      { sessionId: 'c', method: 'bearer-access-token', client: { label: 'Other tool' } },
      { sessionId: 'd', method: 'bearer-access-token', client: { label: 'Harness' } },
      null,
    ]
    expect(oldTokens(list)).toEqual(['a', 'd'])
    expect(oldTokens({ not: 'a list' })).toEqual([])
  })
})

describe('the thread that a project opens with (F177)', () => {
  const row = (id: string, projectId: string, patch: Partial<ShellThread> = {}): ShellThread => ({
    id,
    projectId,
    title: 'New thread',
    status: 'idle',
    pendingRuntimeRequest: null,
    updatedAt: '2026-12-15T10:00:00Z',
    latestUserMessageAt: null,
    ...patch,
  })

  it('makes a thread only for a project with no thread', () => {
    expect(existingThread([], 'p1', undefined)).toBeNull()
    expect(existingThread([row('t9', 'p2')], 'p1', undefined)).toBeNull()
  })

  it('uses the empty thread of the project: it makes no second one', () => {
    expect(existingThread([row('t9', 'p2'), row('t1', 'p1')], 'p1', undefined)).toBe('t1')
  })

  it('uses the thread that shows in the project, else an empty one, else the newest', () => {
    const used = row('t1', 'p1', { latestUserMessageAt: '2026-12-15T09:00:00Z', updatedAt: '2026-12-15T11:00:00Z' })
    const empty = row('t2', 'p1', { updatedAt: '2026-12-15T08:00:00Z' })
    const older = row('t3', 'p1', { latestUserMessageAt: '2026-12-14T09:00:00Z', updatedAt: '2026-12-14T11:00:00Z' })
    expect(existingThread([used, empty, older], 'p1', 't3')).toBe('t3')
    expect(existingThread([used, empty, older], 'p1', 'gone')).toBe('t2')
    expect(existingThread([older, used], 'p1', undefined)).toBe('t1')
  })
})

// F168: the agents of New chat, from the providers of T3 Code (`server.getConfig`). The shapes
// are a real probe of T3 Code 0.1.16 on this Mac: OpenCode 2.5.1 signed in, Cursor not.
describe('the agents of New chat (F168)', () => {
  const model = (slug: string, isDefault = false) => ({ slug, name: slug, isCustom: false, ...(isDefault ? { isDefault } : {}) })
  const providers = [
    { instanceId: 'codex', driver: 'codex', displayName: 'Codex', enabled: true, installed: true, status: 'ready', auth: { status: 'authenticated' }, models: [model('gpt-6.1-terra'), model('gpt-6-astra', true)] },
    { instanceId: 'claudeAgent', driver: 'claudeAgent', displayName: 'Claude', enabled: true, installed: true, status: 'ready', auth: { status: 'authenticated' }, models: [model('claude-opus-5-5', true)] },
    { instanceId: 'cursor', driver: 'cursor', displayName: 'Grok Build', enabled: true, installed: true, status: 'error', auth: { status: 'unauthenticated' }, message: 'Sign in with Grok Build or add CURSOR_API_KEY in provider settings.', models: [] },
    { instanceId: 'opencode', driver: 'opencode', displayName: 'OpenCode', enabled: true, installed: true, status: 'ready', auth: { status: 'authenticated' }, models: [model('openrouter/aion-labs/aion-3.5'), model('openai/gpt-6-luna'), model('openrouter/openai/gpt-6.3-astra')] },
    { instanceId: 'pi', driver: 'pi', displayName: 'Pi', enabled: false, installed: false, status: 'disabled', auth: { status: 'unknown' }, models: [model('default')] },
  ]

  it('lists Claude, Codex, OpenCode and Cursor, and says why one cannot start', () => {
    expect(agentsFrom(providers)).toEqual([
      { id: 'claudeAgent', label: 'Claude', ready: true, note: null },
      { id: 'codex', label: 'Codex', ready: true, note: null },
      { id: 'opencode', label: 'OpenCode', ready: true, note: null },
      { id: 'cursor', label: 'Cursor', ready: false, note: 'Not signed in. Sign in with Grok Build or add CURSOR_API_KEY in provider settings.' },
    ])
    const missing = [{ ...providers[3], installed: false, status: 'error', message: 'OpenCode is not installed.' }]
    expect(agentsFrom(missing)).toEqual([{ id: 'opencode', label: 'OpenCode', ready: false, note: 'OpenCode is not installed.' }])
    const off = [{ ...providers[3], enabled: false, status: 'disabled', message: 'OpenCode is disabled in T3 Code settings.' }]
    expect(agentsFrom(off)[0]).toMatchObject({ ready: false, note: 'OpenCode is disabled in T3 Code settings.' })
    expect(agentsFrom(null)).toEqual([])
  })

  const row = (id: string, instanceId: string, modelSlug: string, updatedAt: string): ShellThread => ({
    id,
    projectId: 'p1',
    title: 't',
    status: 'idle',
    modelSelection: { instanceId, model: modelSlug },
    pendingRuntimeRequest: null,
    updatedAt,
  })

  it('starts a thread of an agent on the model of its newest thread', () => {
    const threads = [row('a', 'opencode', 'openai/gpt-6-luna', '2026-12-15T09:00:00Z'), row('b', 'opencode', 'openrouter/aion-labs/aion-3.5', '2026-12-14T09:00:00Z'), row('c', 'claudeAgent', 'claude-sonnet-5-5', '2026-12-15T11:00:00Z')]
    expect(newThreadModel('opencode', providers, threads, null)).toEqual({ instanceId: 'opencode', model: 'openai/gpt-6-luna' })
    expect(newThreadModel('claudeAgent', providers, threads, null)).toEqual({ instanceId: 'claudeAgent', model: 'claude-sonnet-5-5' })
  })

  it('else on the default model of the agent, else the last model of OpenCode, else its first model', () => {
    expect(newThreadModel('codex', providers, [], null)).toEqual({ instanceId: 'codex', model: 'gpt-6-astra' })
    expect(newThreadModel('opencode', providers, [], 'openrouter/openai/gpt-6.3-astra')).toEqual({ instanceId: 'opencode', model: 'openrouter/openai/gpt-6.3-astra' })
    expect(newThreadModel('opencode', providers, [], 'gone/model')).toEqual({ instanceId: 'opencode', model: 'openrouter/aion-labs/aion-3.5' })
    expect(newThreadModel('cursor', providers, [], null)).toBeNull()
  })

  it('reads the last model of OpenCode from its own state file', () => {
    expect(openCodeRecent({ recent: [{ providerID: 'openai', modelID: 'gpt-6-luna' }, { providerID: 'x', modelID: 'y' }] })).toBe('openai/gpt-6-luna')
    expect(openCodeRecent({ recent: [] })).toBeNull()
    expect(openCodeRecent('not json')).toBeNull()
  })

  it('shows the wait of an OpenCode thread in Needs you with its agent', () => {
    const wait = waitFrom('t9', 'r9', [{ type: 'approval_request', requestId: 'r9', requestKind: 'file-change', prompt: 'hello.txt' }])!
    const t3thread = { id: 't9', projectId: 'orchard', title: 'Write hello', status: 'running', agent: agentOf('opencode'), updatedAt: '2026-12-15T10:00:00Z', wait }
    const orchard: Project = { id: 'orchard', name: 'orchard', path: '/w/orchard', kind: 'develop', color: '#fff', addedAt: 0 }
    const [need] = needsYou([orchard], {}, [], [t3thread])
    expect(need).toMatchObject({ kind: 'agent-permission', head: 'Edit hello.txt', label: 'OpenCode asks for permission', chat: 't3:t9' })
    expect(answerCommand(wait, 'accept', 'c1')).toEqual({ type: 'runtime-request.respond', commandId: 'c1', threadId: 't9', requestId: 'r9', decision: 'accept' })
  })
})

describe('web links', () => {
  it('knows the two browser items in the right-click menu of T3 Code, and leaves the others alone', () => {
    expect(placeOfItem('Open in integrated browser')).toBe('app')
    expect(placeOfItem(' Open in system browser ')).toBe('outside')
    expect(placeOfItem('Copy Link')).toBeNull()
    expect(placeOfItem('Link to thread')).toBeNull()
  })
})

describe('file links', () => {
  it('reads the path and the line of a file link, and refuses web links', () => {
    expect(fileLink('/work/orchard/src/a.ts:12')).toEqual({ path: '/work/orchard/src/a.ts', line: 12 })
    expect(fileLink('/work/orchard/src/a.ts:12:4')).toEqual({ path: '/work/orchard/src/a.ts', line: 12 })
    expect(fileLink('/work/orchard/a.ts#L7')).toEqual({ path: '/work/orchard/a.ts', line: 7 })
    expect(fileLink('file:///work/my%20app/a.ts')).toEqual({ path: '/work/my app/a.ts', line: null })
    expect(fileLink('https://example.com/a.ts')).toBeNull()
    expect(fileLink('src/a.ts')).toBeNull()
  })
})

describe('the folders of a chat (F169)', () => {
  const ledger = { id: 'p1', title: 'ledger', workspaceRoot: '/work/ledger' }

  it('reads the folders that the user added to the project of a chat, not the ones that T3 Code found inside it', () => {
    expect(projectFolders(ledger)).toEqual([])
    expect(projectFolders(undefined)).toEqual([])
    const p = {
      ...ledger,
      trackedFolders: [
        { path: '/work/atlas', name: 'atlas' },
        { path: '/work/ledger/packages/api', name: 'api', discovered: true },
        { path: 7, name: 'broken' },
      ],
    }
    expect(projectFolders(p as never)).toEqual([{ path: '/work/atlas', name: 'atlas' }])
  })

  it('keeps the folders of a project through the shell stream', () => {
    let shell = applyShell(emptyShell(), { kind: 'snapshot', snapshot: { projects: [ledger], threads: [] } })
    shell = applyShell(shell, { kind: 'project.updated', project: { ...ledger, trackedFolders: [{ path: '/work/atlas', name: 'atlas' }] } })
    expect(projectFolders(shell.projects.get('p1'))).toEqual([{ path: '/work/atlas', name: 'atlas' }])
  })

  it('adds and removes a folder with the project command of T3 Code', () => {
    expect(trackCommand('p1', 'c1', { path: '/work/atlas', name: 'atlas' })).toEqual({ type: 'project.update', commandId: 'c1', projectId: 'p1', trackFolders: [{ path: '/work/atlas', name: 'atlas' }] })
    expect(untrackCommand('p1', 'c2', '/work/atlas')).toEqual({ type: 'project.update', commandId: 'c2', projectId: 'p1', untrackFolders: ['/work/atlas'] })
  })

  it('refuses a folder that would open more than the user picked', () => {
    const home = '/Users/me'
    expect(folderRefusal('/work/ledger', '/work/atlas', home)).toBeNull()
    expect(folderRefusal('/work/ledger', '/', home)).toMatch(/whole disk/)
    expect(folderRefusal('/work/ledger', home, home)).toMatch(/home folder/)
    expect(folderRefusal('/work/ledger', '/work/ledger', home)).toMatch(/is this project/)
    expect(folderRefusal('/work/ledger', '/work/ledger/src', home)).toMatch(/inside this project/)
    expect(folderRefusal('/work/ledger', '/work', home)).toMatch(/holds this project/)
    expect(folderRefusal('/work/ledger', 'work/atlas', home)).toMatch(/full path/)
    // A name that only starts like the project is another folder.
    expect(folderRefusal('/work/ledger', '/work/ledger-old', home)).toBeNull()
  })

  it('finds the added folder of a file link, and the path of the file in it', () => {
    const folders = [
      { id: 'b1', name: 'atlas', path: '/work/atlas', project: true },
      { id: 'folder-1', name: 'notes', path: '/private/tmp/notes', project: false },
    ]
    expect(folderOfFile(folders, '/work/atlas/src/a.ts')).toEqual({ id: 'b1', rel: 'src/a.ts' })
    expect(folderOfFile(folders, '/tmp/notes/x.md')).toEqual({ id: 'folder-1', rel: 'x.md' })
    expect(folderOfFile(folders, '/work/atlas-old/a.ts')).toBeNull()
    expect(folderOfFile(folders, '/work/ledger/a.ts')).toBeNull()
  })
})

describe('the archive', () => {
  const row = (id: string, extra = {}) => ({ id, projectId: 'p', title: id, status: 'completed', providerInstanceId: 'codex', pendingRuntimeRequest: null, updatedAt: '2026-12-05', latestUserMessageAt: '2026-12-01', latestRunCompletedAt: '2026-12-02', archivedAt: '2026-12-05', ...extra })
  it('lists the archived chats of one project, the last archived first, with no empty one', () => {
    const raw = { threads: [row('a'), row('b', { archivedAt: '2026-12-06' }), row('other', { projectId: 'q' }), row('empty', { latestUserMessageAt: null }), row('gone', { deletedAt: '2026-12-07' })] }
    expect(archivedFrom(raw, 'p')).toEqual([{ id: 'b', title: 'b', agent: 'Codex', updatedAt: '2026-12-02' }, { id: 'a', title: 'a', agent: 'Codex', updatedAt: '2026-12-02' }])
    expect(archivedFrom(null, 'p')).toEqual([])
  })
})
