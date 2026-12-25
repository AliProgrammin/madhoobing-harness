// The harness of a project: the app creates a project with it, shows its slices and questions, moves a
// project of the first harness to it, and takes it out again.
import { beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { commands } from '../src/core/checks'
import { savePastedImage } from '../src/core/files'
import { setHost } from '../src/core/host'
import { answerSlice, askSliceAgain, installPlan, sliceStatus } from '../src/core/lean'
import { leanRemove, leanRemovePlan } from '../src/core/lean-remove'
import { openerEnv } from '../src/core/opener'
import { createCredentials, createProject, initProject, isOld, isProject, moveProject, prepareProject, readProject } from '../src/core/project'
import { needsYou } from '../src/shared/needs'
import { workState } from '../src/shared/work'
import { nodeHost } from './host'

const folder = (): Promise<string> => fs.mkdtemp(path.join(os.tmpdir(), 'lean-'))
const shop = async (): Promise<string> => createProject(await folder(), 'shop')
const write = async (dir: string, rel: string, text: string): Promise<void> => {
  await fs.mkdir(path.dirname(path.join(dir, rel)), { recursive: true })
  await fs.writeFile(path.join(dir, rel), text)
}
const slice = (title: string, status: string): string => `# ${title}\n\n**Status** ${status}\n\n**Outcome** A user does one thing.\n`

/** A project of the first harness with one open ticket. */
async function oldProject(): Promise<string> {
  const dir = await folder()
  await write(dir, '.factory/config', 'profile: standard\n')
  await write(dir, '.factory/cli.mjs', "throw new Error('the old CLI ran')\n")
  await write(dir, '.factory/tickets/todo/F001-cart.md', '---\nid: F001\ntitle: Cart\nowner: agent\n---\n\n## Goal\n\nIt works.\n')
  await write(dir, 'AGENTS.md', '# Working Agreement\n')
  return dir
}

describe('the harness of a project', () => {
  beforeAll(() => setHost(nodeHost()))

  it('creates a clean project that the app opens with no error', async () => {
    const dir = await shop()
    expect(isProject(dir)).toBe(true)
    expect(existsSync(path.join(dir, '.factory'))).toBe(false)
    expect(await readProject('p', dir)).toMatchObject({ error: null, old: false, work: [], questions: { asks: [], readyAt: null }, review: null })
    await expect(createProject(path.dirname(dir), 'shop')).rejects.toThrow(/already exists/)
    await expect(initProject(dir)).rejects.toThrow(/already has/)
    await expect(initProject(path.join(dir, 'nowhere'))).rejects.toThrow(/does not exist/)
  })

  // npm fetches each submodule of this repository. Interrogator is private, so a required one stops `npx` for others.
  it('lets a person start a project from GitHub without access to a private part', async () => {
    const parts = (await fs.readFile(path.join(__dirname, '../../.gitmodules'), 'utf8')).split('[submodule').slice(1)
    for (const part of parts) expect(part).toContain('update = none')
  })

  it('starts the Git history of a new project, and says how each step went', async () => {
    const dir = await shop()
    const env = { GIT_AUTHOR_NAME: 'Sam', GIT_AUTHOR_EMAIL: 's@example.test', GIT_COMMITTER_NAME: 'Sam', GIT_COMMITTER_EMAIL: 's@example.test' }
    setHost({ ...nodeHost(), nodeEnv: { ...process.env, ...env } })
    expect((await prepareProject(dir)).map((s) => [s.step, s.ok])).toEqual([['git', true], ['first commit', true], ['first commit', true]])
    expect(execFileSync('git', ['log', '--format=%an|%B'], { cwd: dir, encoding: 'utf8' }).trim()).toBe('Sam|Start the project with the harness')
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe('')
  })

  it('shows each slice in its lane, and a question as a wait on the user', async () => {
    const dir = await shop()
    await write(dir, '.harness/slices/a-ready.md', slice('Ready one', 'ready'))
    await write(dir, '.harness/slices/b-now.md', slice('Now', 'working - half done'))
    await write(dir, '.harness/slices/c-ask.md', slice('Ask', 'needs you - Which bank?'))
    await write(dir, '.harness/slices/d-later.md', slice('Later', 'later'))
    await write(dir, '.harness/slices/e-done.md', slice('Done', 'done - Works.'))
    await write(dir, '.harness/slices/f-old.md', slice('Old words', 'Started on the old board.'))
    const state = await readProject('p', dir)
    expect(Object.fromEntries(state.work.map((w) => [w.title, workState(w)]))).toEqual({
      'Ready one': 'To do', Now: 'In progress', Ask: 'Waits for you', Later: 'Later', Done: 'Done', 'Old words': 'Later',
    })
    expect(state.work.find((w) => w.id === 'c-ask')!.waitingOn).toBe('Which bank?')
    // Agents still have work, so the page of questions is not ready.
    expect(state.questions).toMatchObject({ readyAt: null, asks: [{ item: 'c-ask', title: 'Ask', question: 'Which bank?', fallback: '', about: 'A user does one thing.' }] })
    const project = { id: 'p', name: 'shop' } as never
    expect(needsYou([project], { p: state }, [])).toMatchObject([{ kind: 'single', head: 'Which bank?', why: 'Ask' }])
    // With a plan, the card has the result of the plan and its steps.
    await write(dir, '.harness/slices/d-plan.md', slice('Pay', 'needs you - Customers pay by card on Monday') + '\n## Plan\n\n### Before\n\n```text\nshop/  a.md\n```\n\n1. I add **Tap**.\n\n## Questions\n\n:::question\nWhich day?\n- [ ] Monday\n:::\n')
    expect(needsYou([project], { p: await readProject('p', dir) }, [])).toMatchObject([{ kind: 'questions', label: 'Plan with 2 decisions', head: 'Customers pay by card on Monday', why: '1. I add Tap.', open: 'Review' }])
    expect(sliceStatus('no status')).toEqual({ word: 'later', note: '' })
  })

  it('says when the agents have no more work without an answer', async () => {
    const dir = await shop()
    await write(dir, '.harness/slices/ask.md', slice('Ask', 'needs you - Which bank?'))
    const at = new Date('2026-12-04T10:00:00.000Z')
    await fs.utimes(path.join(dir, '.harness/slices/ask.md'), at, at)
    expect((await readProject('p', dir)).questions.readyAt).toBe(at.toISOString())
    await write(dir, '.harness/slices/other.md', slice('Other', 'ready'))
    expect((await readProject('p', dir)).questions.readyAt).toBeNull()
  })

  it('writes an answer in the slice, and refuses an answer to a question that changed', async () => {
    const dir = await shop()
    const ask = 'Which bank? - default: no bank'
    await write(dir, '.harness/slices/a.md', slice('Pay', `needs you - ${ask}`))
    await write(dir, '.harness/slices/b.md', slice('Refund', `needs you - ${ask}`))
    await expect(answerSlice(dir, 'a', 'Which city?', 'Riffa')).rejects.toThrow(/changed/)
    expect(await answerSlice(dir, 'a', 'Which bank?', 'The $& bank,\nnot the other')).toBe('.harness/slices/a.md')
    const a = await fs.readFile(path.join(dir, '.harness/slices/a.md'), 'utf8')
    expect(a).toMatch(/^\*\*Status\*\* ready - The user answered on \d{4}-\d\d-\d\d: "The \$& bank, not the other"\. The question was: Which bank\?$/m)
    expect(a).toContain('**Outcome** A user does one thing.')
    await answerSlice(dir, 'b', 'Which bank?', null)
    const state = await readProject('p', dir)
    expect(state.questions.asks).toEqual([])
    expect(state.work.map((w) => workState(w))).toEqual(['To do', 'Later'])
    // The question that the user left for later can come back.
    expect(state.work.map((w) => w.asksLater)).toEqual([false, true])
    await askSliceAgain(dir, 'b')
    expect((await readProject('p', dir)).questions.asks.map((q) => q.question)).toEqual(['Which bank?'])
    await expect(answerSlice(dir, '../../package', 'Which bank?', 'x')).rejects.toThrow()
  })

  it('shows a review page only while its process lives and has no answer', async () => {
    const dir = await shop()
    const record = (pid: number, extra = {}): string => JSON.stringify({ file: 'plan.md', title: 'Plan', started: '2026-12-22T10:00:00Z', url: 'http://127.0.0.1:4555', pid, ...extra })
    await write(dir, '.harness/state/reviews/session-a/request.json', record(process.pid))
    // The page of all questions is no plan: the questions themselves already wait.
    await write(dir, '.harness/state/reviews/session-q/request.json', record(process.pid, { kind: 'questions', started: '2026-12-22T11:00:00Z' }))
    expect((await readProject('p', dir)).review).toMatchObject({ url: 'http://127.0.0.1:4555', title: 'Plan', startedAt: '2026-12-22T10:00:00Z' })
    await write(dir, '.harness/state/reviews/session-a/result.json', '{}')
    await write(dir, '.harness/state/reviews/session-b/request.json', record(2 ** 30))
    expect((await readProject('p', dir)).review).toBeNull()
  })

  it('keeps what the app saves in .harness, and out of Git', async () => {
    const dir = await shop()
    expect(await savePastedImage(dir, 'data:image/png;base64,AAAA')).toMatch(/\.harness\/state\/pasted\//)
    await createCredentials(dir)
    await write(dir, '.harness/config.json', JSON.stringify({ check: 'npm test' }))
    expect(existsSync(path.join(dir, '.factory'))).toBe(false)
    expect((await readProject('p', dir)).handy.hasCredentials).toBe(true)
    expect(await commands(dir)).toEqual([{ label: 'Project check', command: 'npm test' }])
    execFileSync('git', ['init', '-q'], { cwd: dir })
    const seen = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: dir, encoding: 'utf8' })
    expect(seen).toContain('.harness/config.json')
    expect(seen).not.toMatch(/credentials|pasted/)
    const env = { ...process.env, ...openerEnv(dir), HARNESS_REAL_OPEN: '/usr/bin/true' }
    execFileSync(path.join(env.HARNESS_BIN!, 'open'), ['http://localhost:1/'], { env })
    expect(await fs.readFile(path.join(dir, '.harness/state/browser.url'), 'utf8')).toBe('http://localhost:1/\n')
  })

  it('shows no work of a project of the first harness, says what the move does, and moves its open tickets', async () => {
    const dir = await oldProject()
    expect(isOld(dir)).toBe(true)
    expect(await readProject('p', dir)).toMatchObject({ old: true, work: [], error: null })
    expect(await installPlan(dir)).toMatchObject({ mode: 'move', slices: ['cart'] })
    expect(existsSync(path.join(dir, '.harness'))).toBe(false)
    await moveProject(dir)
    expect(existsSync(path.join(dir, '.factory'))).toBe(false)
    const state = await readProject('p', dir)
    expect(state).toMatchObject({ old: false, error: null })
    expect(state.work.map((w) => w.id)).toEqual(['cart', 'old-notes'])
    await expect(moveProject(dir)).rejects.toThrow(/already uses/)
  })

  it('removes the harness: it goes to the Trash, and the files of the user are as before', async () => {
    const dir = await folder()
    const own: Record<string, string> = {
      'src/app.js': 'run()\n',
      'AGENTS.md': 'Use tabs.\n',
      '.ignore': 'dist/\n',
      '.claude/settings.json': `${JSON.stringify({ model: 'opus', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say done' }] }] } }, null, 2)}\n`,
      '.claude/agents/me.md': 'mine\n',
      '.factory/memory.md': 'old\n',
      '.factory/config': 'profile: standard\n',
    }
    for (const [rel, text] of Object.entries(own)) await write(dir, rel, text)
    await initProject(dir)
    await write(dir, '.harness/slices/pay.md', slice('Pay', 'ready'))
    await write(dir, '.harness/skills/project-ship/SKILL.md', 'ship\n')
    await write(dir, 'docs/MEMORY.md', '- Prices include tax.\n')
    const plan = await leanRemovePlan(dir)
    expect(plan.remove[0]).toMatch(/^\.harness\/ to the Trash: \d+ slices, 1 skill of this project$/)
    expect(plan.keep.join()).toContain('docs/')

    // A Trash that refuses changes nothing.
    const guide = await fs.readFile(path.join(dir, 'AGENTS.md'), 'utf8')
    await expect(leanRemove(dir, 'shop', async () => { throw new Error('no Trash') })).rejects.toThrow('no Trash')
    expect(await fs.readFile(path.join(dir, 'AGENTS.md'), 'utf8')).toBe(guide)
    expect(existsSync(path.join(dir, '.harness/slices/pay.md'))).toBe(true)

    const bin = path.join(await folder(), 'trash')
    await leanRemove(dir, 'shop', async (from) => {
      expect(path.basename(from)).toBe('shop harness')
      await fs.rename(from, bin)
    })
    expect(existsSync(path.join(bin, 'slices/pay.md'))).toBe(true)
    expect(await fs.readFile(path.join(bin, 'state/before-remove/AGENTS.md'), 'utf8')).toBe(guide)
    const left = (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => !e.isDirectory()).map((e) => path.relative(dir, path.join(e.parentPath, e.name))).sort()
    // The installer put .factory in .harness, so it goes to the Trash too. The documents stay, and
    // CLAUDE.md still loads the rules of the project.
    const stay = Object.keys(own).filter((r) => !r.startsWith('.factory/'))
    expect(left).toEqual([...stay, 'CLAUDE.md', 'docs/MEMORY.md'].sort())
    expect((await fs.readFile(path.join(dir, 'CLAUDE.md'), 'utf8')).trim()).toBe('@AGENTS.md')
    for (const rel of stay.filter((r) => r !== 'AGENTS.md')) expect(await fs.readFile(path.join(dir, rel), 'utf8'), rel).toBe(own[rel])
    expect(await fs.readFile(path.join(dir, 'AGENTS.md'), 'utf8')).toMatch(/^# Project rules\n\nUse tabs\./)
  })

  it('removes the harness from a new project and leaves no part of it', async () => {
    const dir = await shop()
    await leanRemove(dir, 'shop', (from) => fs.rm(from, { recursive: true }))
    expect((await fs.readdir(dir)).filter((f) => f !== '.git').sort()).toEqual(['.gitignore', 'README.md'])
  })
})
