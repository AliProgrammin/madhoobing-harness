// A test run of the app (HARNESS_E2E) must not change the herdr config of the person who runs
// it. The module reads its config path when it loads, so each case loads it again with a temp
// HOME: if the guard fails, the write goes to the temp folder, not to a real config.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BEFORE = 'onboarding = false\n'
let home = ''

async function load(env: Record<string, string | undefined>) {
  home = mkdtempSync(path.join(os.tmpdir(), 'herdr-e2e-'))
  mkdirSync(path.join(home, '.config', 'herdr'), { recursive: true })
  writeFileSync(path.join(home, '.config', 'herdr', 'config.toml'), BEFORE)
  vi.stubEnv('HOME', home)
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string)
  vi.resetModules()
  return import('../src/core/terminal')
}

const config = (): string => readFileSync(path.join(home, '.config', 'herdr', 'config.toml'), 'utf8')

afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true })
})

describe('the herdr config in a test run', () => {
  it('says when a write is allowed', async () => {
    const { mayWriteHerdrConfig } = await load({})
    expect(mayWriteHerdrConfig({})).toBe(true)
    expect(mayWriteHerdrConfig({ HARNESS_E2E: '1' })).toBe(false)
    expect(mayWriteHerdrConfig({ HARNESS_E2E: '1', HARNESS_HERDR_CONFIG: '/tmp/x/config.toml' })).toBe(true)
  })

  it('does not write the sidebar lines or the scroll block into the config of the user', async () => {
    const t = await load({ HARNESS_E2E: '1', HARNESS_HERDR_CONFIG: undefined })
    expect(t.applySidebar(true)).toBe(false)
    t.configureScrolling()
    expect(config()).toBe(BEFORE)
    expect(existsSync(path.join(home, '.config', 'herdr', 'config.toml.harness-backup'))).toBe(false)
  })

  it('writes a config that the test run names itself', async () => {
    const own = path.join(mkdtempSync(path.join(os.tmpdir(), 'herdr-own-')), 'config.toml')
    writeFileSync(own, BEFORE)
    const t = await load({ HARNESS_E2E: '1', HARNESS_HERDR_CONFIG: own })
    expect(t.applySidebar(true)).toBe(true)
    expect(readFileSync(own, 'utf8')).toContain(t.SIDEBAR_MARK)
    expect(config()).toBe(BEFORE)
    rmSync(path.dirname(own), { recursive: true, force: true })
  })
})
