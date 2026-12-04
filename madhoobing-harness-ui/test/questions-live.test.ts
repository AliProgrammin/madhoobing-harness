// The app starts the question page of a project in the real review tool, through the CLI of
// the project. This test needs the installed review tool, so it runs only when
// HARNESS_LIVE_QUESTIONS names a project that has an open question with a reason.
import { describe, expect, it } from 'vitest'
import * as plannotator from '../src/core/plannotator'

const dir = process.env.HARNESS_LIVE_QUESTIONS

describe.skipIf(!dir)('the question page in the real review tool', () => {
  it('starts one page for the project, gives the same page on a second call, and the page answers', async () => {
    const first = await plannotator.questions(dir!, process.execPath, {})
    expect(first.mode).toBe('questions')
    const res = await fetch(first.url)
    expect(res.status).toBe(200)
    const plan = await (await fetch(`${first.url}/api/plan`)).text()
    expect(plan).toContain(':::question')
    const second = await plannotator.questions(dir!, process.execPath, {})
    expect(second.url).toBe(first.url)
    plannotator.stopAll()
  }, 30_000)
})
