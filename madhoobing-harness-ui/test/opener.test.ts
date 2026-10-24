import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, existsSync, realpathSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setHost } from '../src/core/host'
import { openerEnv } from '../src/core/opener'
import { nodeHost } from './host'

setHost(nodeHost())

/** A project with a `.factory`, a home with its own zsh setup, and the env a pane gets. */
function pane(): { root: string; home: string; env: NodeJS.ProcessEnv } {
  const tmp = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'opener-')))
  const root = path.join(tmp, 'my project')
  const home = path.join(tmp, 'home')
  mkdirSync(path.join(root, '.factory'), { recursive: true })
  mkdirSync(home)
  // The worst case: your own setup puts the system folders back in front.
  writeFileSync(path.join(home, '.zshrc'), 'export FROM_USER_ZSHRC=1\nexport PATH=/usr/bin:$PATH\n')
  writeFileSync(path.join(home, '.zprofile'), 'export FROM_USER_ZPROFILE=1\n')
  const env = { HOME: home, ...openerEnv(root, '/usr/bin:/bin'), HARNESS_USER_ZDOTDIR: home }
  return { root, home, env }
}

const handoff = (root: string): string => path.join(root, '.factory', 'state', 'browser.url')

describe('F057 the open wrapper', () => {
  it('hands a url to the app and does not call the system open', () => {
    const { root, env } = pane()
    execFileSync(env.BROWSER!, ['http://127.0.0.1:4387/session/abc'], { env: { ...env, HARNESS_REAL_OPEN: '/usr/bin/false' } })
    expect(readFileSync(handoff(root), 'utf8')).toBe('http://127.0.0.1:4387/session/abc\n')
  })

  it('hands a local page over as a file url, from a relative path with spaces', () => {
    const { root, env } = pane()
    mkdirSync(path.join(root, 'docs'))
    writeFileSync(path.join(root, 'docs', 'mock.html'), '<p>hi</p>')
    execFileSync(env.BROWSER!, ['docs/mock.html'], { cwd: root, env: { ...env, HARNESS_REAL_OPEN: '/usr/bin/false' } })
    expect(readFileSync(handoff(root), 'utf8')).toBe(`file://${root}/docs/mock.html\n`)
  })

  it('passes anything else to the system open unchanged', () => {
    const { root, env } = pane()
    const out = execFileSync(env.BROWSER!, ['-a', 'Finder', '.'], { env: { ...env, HARNESS_REAL_OPEN: '/bin/echo' } })
    expect(String(out)).toBe('-a Finder .\n')
    expect(existsSync(handoff(root))).toBe(false)
    // Outside a project there is nowhere to hand a page to.
    const bare = execFileSync(env.BROWSER!, ['https://example.com'], {
      env: { ...env, HARNESS_PROJECT_ROOT: '', HARNESS_REAL_OPEN: '/bin/echo' },
    })
    expect(String(bare)).toBe('https://example.com\n')
  })
})

describe('F057 a zsh login shell in a pane', () => {
  it('finds our open first, after macOS and your own setup reorder PATH, and still runs your setup', () => {
    const { env } = pane()
    const out = String(
      execFileSync('/bin/zsh', ['-l', '-i', '-c', 'whence -p open; echo $FROM_USER_ZSHRC$FROM_USER_ZPROFILE; echo $HISTFILE'], {
        env: { ...env, TERM: 'dumb' },
      }),
    ).trim().split('\n')
    expect(out.at(-3)).toBe(path.join(env.HARNESS_BIN!, 'open'))
    expect(out.at(-2)).toBe('11')
    // History stays in your home, not in the app's folder.
    expect(out.at(-1)).not.toContain(env.ZDOTDIR!)
  })

  it('keeps it for a non-interactive login shell, the way Codex runs a command', () => {
    const { env } = pane()
    const out = String(execFileSync('/bin/zsh', ['-lc', 'whence -p open'], { env })).trim()
    expect(out).toBe(path.join(env.HARNESS_BIN!, 'open'))
  })
})
