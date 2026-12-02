// The layout of the window is kept in preferences.json, beside the other preferences, and the
// numbers of the answers come from the `attention` object of `factory status --json`.
import { expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { setHost } from '../src/core/host'
import { herdrSidebarHidden, layout, setBrowserOutside, setHerdrSidebarHidden, setLayout } from '../src/core/registry'
import { answerStats } from '../src/core/factory'
import { nodeHost } from './host'

const host = nodeHost()
setHost(host)

it('keeps the width, the fold and the last project, one key at a time', async () => {
  expect(await layout()).toEqual({ columnWidth: null, columnFolded: null, lastProject: null })
  await setBrowserOutside(true)
  await setLayout({ columnWidth: 300.4 })
  await setLayout({ columnFolded: true })
  await setLayout({ lastProject: 'abc' })
  expect(await layout()).toEqual({ columnWidth: 300, columnFolded: true, lastProject: 'abc' })
  const prefs = JSON.parse(await fs.readFile(path.join(host.userData, 'preferences.json'), 'utf8'))
  expect(prefs.browserOutside).toBe(true)
})

it('ignores a value of a wrong type', async () => {
  await setLayout({ columnWidth: 'wide' as never, columnFolded: 'yes' as never })
  expect((await layout()).columnWidth).toBe(300)
  expect((await layout()).columnFolded).toBe(true)
})

it('hides the sidebar of herdr until the user turns it off', async () => {
  expect(await herdrSidebarHidden()).toBe(true)
  await setHerdrSidebarHidden(false)
  expect(await herdrSidebarHidden()).toBe(false)
  await setHerdrSidebarHidden(true)
  expect(await herdrSidebarHidden()).toBe(true)
})

it('reads the numbers of the answers, and nothing from a wrong shape', () => {
  expect(answerStats({ days: 7, questions: 4, answered: 2, blockedMinutes: 13, medianAnswerMinutes: 3, defaultShare: null })).toEqual({
    days: 7, questions: 4, answered: 2, blockedMinutes: 13, medianAnswerMinutes: 3,
  })
  expect(answerStats({ days: 7, questions: 0, answered: 0, blockedMinutes: 0, medianAnswerMinutes: null })?.medianAnswerMinutes).toBeNull()
  expect(answerStats(undefined)).toBeNull()
  expect(answerStats({ days: 7, questions: '4' })).toBeNull()
})
