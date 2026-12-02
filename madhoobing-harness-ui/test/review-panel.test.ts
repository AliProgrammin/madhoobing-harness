import { afterEach, describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { listPlans, readPlan, readReview, submitPlanReview } from '../src/core/factory'
import { watch, unwatchAll } from '../src/core/watch'
import { setHost } from '../src/core/host'
import { answeredQuestions, formatReviewFeedback, parsePlan, questionBlockCount, resolvePlanAssetUrl } from '../src/shared/plan'

const roots: string[] = []
afterEach(async () => {
  unwatchAll()
  vi.restoreAllMocks()
  while (roots.length) {
    const dir = roots.pop()!
    await fs.rm(dir, { recursive: true, force: true })
  }
})

async function makeProject(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-plans-'))
  roots.push(dir)
  await fs.mkdir(path.join(dir, '.factory', 'plans'), { recursive: true })
  await fs.mkdir(path.join(dir, '.factory', 'state'), { recursive: true })
  await fs.mkdir(path.join(dir, '.factory', 'tickets', 'todo'), { recursive: true })
  return dir
}

describe('plan disk contract (plans:list, plans:read, plans:submit)', () => {
  it('lists plans newest first, marks waiting plan from review.json, reads content, and writes .review.json', async () => {
    const dir = await makeProject()
    const older = path.join(dir, '.factory', 'plans', 'alpha.md')
    const newer = path.join(dir, '.factory', 'plans', 'beta.md')
    await fs.writeFile(older, '# Alpha Plan\n\n## Goals\nShip alpha.\n', 'utf8')
    await fs.writeFile(newer, '---\ntitle: Beta Architecture\n---\n\n## Architecture\n![Arch](arch.svg)\n', 'utf8')
    const t1 = new Date('2026-11-18T10:00:00Z')
    const t2 = new Date('2026-11-20T10:00:00Z')
    await fs.utimes(older, t1, t1)
    await fs.utimes(newer, t2, t2)

    // Active waiting review for beta.md
    await fs.writeFile(
      path.join(dir, '.factory', 'state', 'review.json'),
      JSON.stringify({
        url: 'http://127.0.0.1:4391',
        title: 'Beta Architecture',
        pages: [newer],
        reviewFile: path.join(dir, '.factory', 'plans', 'beta.review.json'),
        pid: process.pid,
        startedAt: '2026-11-20T10:01:00.000Z',
      }),
      'utf8',
    )

    const active = await readReview(dir)
    expect(active).toEqual({
      url: 'http://127.0.0.1:4391/',
      title: 'Beta Architecture',
      plan: '.factory/plans/beta.md',
      reviewFile: '.factory/plans/beta.review.json',
      startedAt: '2026-11-20T10:01:00.000Z',
    })

    const listed = await listPlans(dir)
    expect(listed.map((p) => p.name)).toEqual(['beta', 'alpha'])
    expect(listed[0]).toMatchObject({
      name: 'beta',
      relPath: '.factory/plans/beta.md',
      title: 'Beta Architecture',
      waiting: true,
      decision: null,
      reviewFile: '.factory/plans/beta.review.json',
    })
    expect(listed[1]).toMatchObject({
      name: 'alpha',
      relPath: '.factory/plans/alpha.md',
      title: 'Alpha Plan',
      waiting: false,
      decision: null,
      reviewFile: '.factory/plans/alpha.review.json',
    })

    const detail = await readPlan(dir, '.factory/plans/beta.md')
    expect(detail.relPath).toBe('.factory/plans/beta.md')
    expect(detail.title).toBe('Beta Architecture')
    expect(detail.content).toContain('![Arch](arch.svg)')
    expect(detail.review).toBeNull()
    expect(detail.waiting).toBe(true)
    expect(detail.assetsBaseUrl.startsWith('file://')).toBe(true)
    expect(detail.assetsBaseUrl.endsWith('/.factory/plans/')).toBe(true)

    const submitted = await submitPlanReview(dir, '.factory/plans/beta.md', {
      title: 'Beta Architecture',
      decision: 'annotated',
      choices: { Q1: 'Option A' },
      comments: [{ section: 'Architecture', quote: 'Arch', text: 'Split cache layer' }],
      feedback: '# Review Feedback\n\nChanges requested.\n',
    })

    expect(submitted).toMatchObject({
      version: 1,
      plan: '.factory/plans/beta.md',
      title: 'Beta Architecture',
      decision: 'annotated',
      choices: { Q1: 'Option A' },
      comments: [{ section: 'Architecture', quote: 'Arch', text: 'Split cache layer' }],
      feedback: '# Review Feedback\n\nChanges requested.\n',
    })
    expect(Number.isNaN(Date.parse(submitted.at))).toBe(false)

    // Verify exact JSON file written beside the plan
    const rawDisk = JSON.parse(await fs.readFile(path.join(dir, '.factory', 'plans', 'beta.review.json'), 'utf8'))
    expect(rawDisk).toEqual(submitted)

    // Re-read reflects the submitted decision
    const reread = await readPlan(dir, '.factory/plans/beta.md')
    expect(reread.review).toEqual(submitted)
    const listedAfter = await listPlans(dir)
    expect(listedAfter[0].decision).toBe('annotated')
    expect(listedAfter[0].answered).toBeNull()

    // A question round: the stored feedback of the plan review page carries the answer count.
    await fs.writeFile(
      path.join(dir, '.factory', 'plans', 'alpha.review.json'),
      JSON.stringify({
        version: 1,
        plan: '.factory/plans/alpha.md',
        title: 'Alpha Plan',
        decision: 'annotated',
        feedback: '# File Feedback\n\n## Answers to your questions\n\n16 of 16 questions answered.\n\n### Q1. What next (line 30)\nAnswer: A\n',
        at: '2026-12-01T06:54:00Z',
      }),
      'utf8',
    )
    const round = (await listPlans(dir)).find((p) => p.name === 'alpha')
    expect(round?.answered).toEqual({ answered: 16, total: 16 })
    expect(answeredQuestions('1 of 1 question answered.')).toEqual({ answered: 1, total: 1 })
    expect(answeredQuestions('# Review Feedback\n\nChanges requested.\n')).toBeNull()
    expect(questionBlockCount(':::question\nA?\n- [ ] Yes\n:::\n\n:::question-multi\nB?\n:::\n\n:::question-text\nC?\n:::\n')).toBe(3)
    expect(questionBlockCount('## Q1: old form\n- [ ] Yes\n')).toBe(0)
  })

  it('rejects path traversal, symlinks outside .factory/plans, non-markdown files, and invalid decisions', async () => {
    const dir = await makeProject()
    await fs.writeFile(path.join(dir, '.factory', 'credentials.md'), 'secret: 123\n', 'utf8')
    await fs.writeFile(path.join(dir, '.factory', 'plans', 'ok.md'), '# Ok\n', 'utf8')
    await fs.symlink('/etc/hosts', path.join(dir, '.factory', 'plans', 'leak.md'))

    await expect(readPlan(dir, '.factory/plans/../credentials.md')).rejects.toThrow(/\.factory\/plans/)
    await expect(readPlan(dir, '../credentials.md')).rejects.toThrow(/\.factory\/plans/)
    await expect(readPlan(dir, '/etc/passwd')).rejects.toThrow(/\.factory\/plans/)
    await expect(readPlan(dir, '.factory/plans/ok.json')).rejects.toThrow(/\.md/)
    await expect(readPlan(dir, '.factory/plans/leak.md')).rejects.toThrow(/outside the project/)

    await expect(
      submitPlanReview(dir, '.factory/plans/../credentials.md', {
        decision: 'approved',
        choices: {},
        comments: [],
        feedback: '',
      }),
    ).rejects.toThrow(/\.factory\/plans/)

    await expect(
      submitPlanReview(dir, '.factory/plans/ok.md', {
        decision: 'maybe' as never,
        choices: {},
        comments: [],
        feedback: '',
      }),
    ).rejects.toThrow(/approved|annotated/)
  })

  it('watches .factory/plans for live updates', async () => {
    const dir = await makeProject()
    const send = vi.fn()
    setHost({ userData: dir, harnessCli: '', node: process.execPath, nodeEnv: {}, send, openUrl: vi.fn(() => true) })
    watch('plans-probe', dir)
    await new Promise((r) => setTimeout(r, 700))
    send.mockClear()

    await fs.writeFile(path.join(dir, '.factory', 'plans', 'live.md'), '# Live Plan\n', 'utf8')
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith('project:changed', 'plans-probe'), { timeout: 3000 })
  }, 10_000)
})

describe('parsePlan, resolvePlanAssetUrl, and formatReviewFeedback', () => {
  it('parses sections, Mermaid blocks, local diagram images, and clickable decisions', () => {
    const md = [
      '# Payment Rollout Plan',
      '',
      'Short executive intro.',
      '',
      '## Architecture',
      '',
      '### Request Flow',
      '```mermaid',
      'flowchart LR',
      '  A[Client] --> B[API]',
      '  %% # not a heading',
      '```',
      '',
      '![System Topology](topology.svg)',
      '',
      'Regular notes:',
      '- Keep existing checkout route',
      '- Reuse webhook queue',
      '',
      '## Decisions',
      '',
      '### Q1: Storage Engine',
      '- [ ] **Postgres** (Recommended) — Strong ACID guarantees',
      '- [ ] **SQLite** — Zero extra infrastructure',
      '',
      '### Q2: Retry Policy',
      '- **Exponential backoff**: Retry up to 5 times',
      '- **Fixed interval**: Retry every 10 seconds',
    ].join('\n')

    const parsed = parsePlan(md)
    expect(parsed.title).toBe('Payment Rollout Plan')
    expect(parsed.intro).toBe('Short executive intro.')
    expect(parsed.sections.map((s) => s.heading)).toEqual(['Architecture', 'Decisions'])
    expect(parsed.mermaidCount).toBe(1)
    expect(parsed.diagramCount).toBe(1)

    const archBlocks = parsed.sections[0].blocks
    expect(archBlocks.some((b) => b.kind === 'mermaid' && b.code.includes('A[Client] --> B[API]'))).toBe(true)
    expect(archBlocks.some((b) => b.kind === 'diagram' && b.src === 'topology.svg' && b.alt === 'System Topology')).toBe(true)
    // Regular bullet list in Architecture must stay markdown, not a decision picker
    expect(archBlocks.filter((b) => b.kind === 'decision')).toHaveLength(0)

    expect(parsed.decisions).toHaveLength(2)
    expect(parsed.decisions[0]).toMatchObject({
      key: 'Q1',
      prompt: 'Q1: Storage Engine',
      section: 'Decisions',
    })
    expect(parsed.decisions[0].options[0]).toMatchObject({
      label: 'Postgres',
      value: 'Postgres',
      recommended: true,
      description: 'Strong ACID guarantees',
    })
    expect(parsed.decisions[1]).toMatchObject({
      key: 'Q2',
      prompt: 'Q2: Retry Policy',
    })
    expect(parsed.decisions[1].options.map((o) => o.label)).toEqual(['Exponential backoff', 'Fixed interval'])
  })

  it('resolves local assets safely for both Electron file:// and Web content-origin URLs', () => {
    const fileBase = 'file:///Users/dev/my-app/.factory/plans/'
    expect(resolvePlanAssetUrl('arch.svg', fileBase)).toBe('file:///Users/dev/my-app/.factory/plans/arch.svg')
    expect(resolvePlanAssetUrl('../artifacts/flow.png', fileBase)).toBe('file:///Users/dev/my-app/.factory/artifacts/flow.png')
    expect(resolvePlanAssetUrl('.factory/artifacts/shot.webp', fileBase)).toBe('file:///Users/dev/my-app/.factory/artifacts/shot.webp')
    expect(resolvePlanAssetUrl('../../../../etc/passwd', fileBase)).toBeNull()
    expect(resolvePlanAssetUrl('javascript:alert(1)', fileBase)).toBeNull()

    const webBase = 'http://127.0.0.1:8081/tok123/files/proj1/.factory/plans/'
    expect(resolvePlanAssetUrl('arch.svg', webBase)).toBe('http://127.0.0.1:8081/tok123/files/proj1/.factory/plans/arch.svg')
    expect(resolvePlanAssetUrl('../artifacts/a.png', webBase)).toBe('http://127.0.0.1:8081/tok123/files/proj1/.factory/artifacts/a.png')
    expect(resolvePlanAssetUrl('../../../../etc/passwd', webBase)).toBeNull()
  })

  it('formats structured Markdown feedback from choices and inline comments', () => {
    const fb = formatReviewFeedback({
      title: 'Payment Rollout Plan',
      decision: 'annotated',
      choices: { Q1: 'Postgres', Q2: 'Custom 3 retries' },
      summaryNote: 'Clarify rollback plan before implementation.',
      comments: [
        { section: 'Architecture', quote: 'API', text: 'Add rate limiting in front of API.' },
        { section: 'Decisions', text: 'Looks good overall.' },
      ],
    })
    expect(fb).toContain('# Review Feedback')
    expect(fb).toContain('- **Plan**: Payment Rollout Plan')
    expect(fb).toContain('- **Decision**: Changes requested')
    expect(fb).toContain('## Decisions')
    expect(fb).toContain('- **Q1**: Postgres')
    expect(fb).toContain('- **Q2**: Custom 3 retries')
    expect(fb).toContain('## Summary')
    expect(fb).toContain('Clarify rollback plan before implementation.')
    expect(fb).toContain('## Comments')
    expect(fb).toContain('### Architecture')
    expect(fb).toContain('> API')
    expect(fb).toContain('Add rate limiting in front of API.')

    const cleanApprove = formatReviewFeedback({
      title: 'Simple Plan',
      decision: 'approved',
      choices: {},
      comments: [],
    })
    expect(cleanApprove).toContain('- **Decision**: Approved')
    expect(cleanApprove).toContain('Approved with no additional comments.')
  })
})
