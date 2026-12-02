// The app hides the sidebar of herdr through herdr's own config file. The file is the user's:
// the app adds only marked lines, removes only those, keeps a key the user set, and keeps a
// backup of the file before each write.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { SIDEBAR_MARK, applySidebar, sidebarConfig } from '../src/core/terminal'

const USER = `onboarding = false
[theme]
name = "terminal"

[ui]
mouse_capture = true
mouse_scroll_lines = 3

[ui.toast]
enabled = true
`

describe('the sidebar lines of the config', () => {
  it('adds the 2 keys under [ui] and keeps every other line', () => {
    const out = sidebarConfig(USER, true)
    expect(out).toContain(`[ui]\nsidebar_start_collapsed = true ${SIDEBAR_MARK}\nsidebar_collapsed_mode = "hidden" ${SIDEBAR_MARK}\nmouse_capture = true`)
    expect(out.split('\n').filter((l) => !l.includes(SIDEBAR_MARK)).join('\n')).toBe(USER)
  })

  it('removes only its own lines, so the file is as it was', () => {
    expect(sidebarConfig(sidebarConfig(USER, true), false)).toBe(USER)
  })

  it('changes nothing a second time', () => {
    const once = sidebarConfig(USER, true)
    expect(sidebarConfig(once, true)).toBe(once)
    expect(sidebarConfig(USER, false)).toBe(USER)
  })

  it('keeps a key that the user set', () => {
    const own = USER.replace('mouse_capture = true', 'mouse_capture = true\nsidebar_collapsed_mode = "compact"')
    const out = sidebarConfig(own, true)
    expect(out).toContain(`sidebar_start_collapsed = true ${SIDEBAR_MARK}`)
    expect(out).not.toContain(`sidebar_collapsed_mode = "hidden"`)
    expect(out).toContain('sidebar_collapsed_mode = "compact"')
  })

  it('adds a marked [ui] table when the file has none, and removes it again', () => {
    const plain = 'onboarding = false\n'
    const out = sidebarConfig(plain, true)
    expect(out).toBe(`onboarding = false\n\n[ui] ${SIDEBAR_MARK}\nsidebar_start_collapsed = true ${SIDEBAR_MARK}\nsidebar_collapsed_mode = "hidden" ${SIDEBAR_MARK}\n`)
    expect(sidebarConfig(out, false)).toBe('onboarding = false\n\n')
    expect(sidebarConfig('', true).startsWith(`[ui] ${SIDEBAR_MARK}`)).toBe(true)
  })

  it('does not take [ui.toast] for [ui]', () => {
    const only = '[ui.toast]\nenabled = true\n'
    expect(sidebarConfig(only, true)).toContain(`\n[ui] ${SIDEBAR_MARK}\n`)
  })
})

describe('writing the config', () => {
  let dir = ''
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
  })

  it('keeps a backup of the file as it was before the write', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'herdr-sidebar-'))
    const file = path.join(dir, 'config.toml')
    writeFileSync(file, USER)
    expect(applySidebar(true, file)).toBe(true)
    expect(readFileSync(`${file}.harness-backup`, 'utf8')).toBe(USER)
    expect(readFileSync(file, 'utf8')).toContain(SIDEBAR_MARK)
    expect(existsSync(`${file}.harness-tmp`)).toBe(false)
  })

  it('writes nothing when the file already says it', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'herdr-sidebar-'))
    const file = path.join(dir, 'config.toml')
    writeFileSync(file, USER)
    expect(applySidebar(false, file)).toBe(false)
    expect(existsSync(`${file}.harness-backup`)).toBe(false)
  })

  it('turns off again to the text of the user', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'herdr-sidebar-'))
    const file = path.join(dir, 'config.toml')
    writeFileSync(file, USER)
    applySidebar(true, file)
    expect(applySidebar(false, file)).toBe(true)
    expect(readFileSync(file, 'utf8')).toBe(USER)
  })

  it('makes no file to turn the setting off', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'herdr-sidebar-'))
    const file = path.join(dir, 'none', 'config.toml')
    expect(applySidebar(false, file)).toBe(false)
    expect(existsSync(file)).toBe(false)
  })
})
