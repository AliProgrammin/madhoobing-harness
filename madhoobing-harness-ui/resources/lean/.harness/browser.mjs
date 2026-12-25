#!/usr/bin/env node
// Drives a web page for an agent: node .harness/browser.mjs <command>. See .harness/skills/agent-browser/SKILL.md.
// It starts one fixed version of agent-browser (Apache-2.0, github.com/vercel-labs/agent-browser), which lives in
// .harness/state of this checkout. The first command downloads it from npm, and nothing is installed for the computer.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { load } from './load.mjs'

const version = '0.45.1'
const root = fileURLToPath(new URL('../', import.meta.url)), state = path.join(root, '.harness/state')
const stop = text => { console.error(text); process.exit(2) }
const args = process.argv.slice(2)
if (args.includes('--auto-connect')) stop('--auto-connect takes over the browser of the user. Leave it out: this tool has a clean browser of its own.')

const read = file => { try { return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')) } catch { return {} } }
const settings = { ...read('.harness/config.json'), ...read('.harness/local/config.json') }
if ((settings.browser ?? 'chromium') !== 'chromium') stop('This tool drives Chromium. For ' + settings.browser + ' write a Playwright test.')
if (/brave/i.test(settings.executablePath ?? '')) stop('Tests never use Brave. Set executablePath to null in .harness/config.json.')

if (process.env.CODEX_SANDBOX && !process.env.CHECK_BROWSER) stop('A browser cannot start inside the closed box of Codex, and no option changes that. Run this command outside the box, with the approval that Codex asks for.')

// The newest complete Chromium of Playwright, so that a test never opens the browser of the user.
function chromium() {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), { darwin: 'Library/Caches/ms-playwright', win32: 'AppData/Local/ms-playwright' }[process.platform] ?? '.cache/ms-playwright')
  const builds = (fs.existsSync(cache) ? fs.readdirSync(cache) : []).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.slice(9) - a.slice(9))
  for (const build of builds) for (const dir of fs.readdirSync(path.join(cache, build)).filter(d => d.startsWith('chrome-')))
    for (const name of ['Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'Chromium.app/Contents/MacOS/Chromium', 'chrome', 'chrome.exe']) {
      const file = path.join(cache, build, dir, name)
      if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return file
    }
  stop('The test browser is missing. Run: npx -y playwright install chromium')
}

// Another tool of the harness asks for the clean browser.
if (args[0] === 'which-browser') { console.log(settings.executablePath ?? chromium()); process.exit(0) }

// load.mjs starts this in a process of its own.
if (args[0] === 'load-program') {
  const home = path.join(state, 'agent-browser-' + version), fresh = fs.mkdtempSync(path.join(state, 'agent-browser-new-'))
  const r = spawnSync('npm', ['install', '--prefix', fresh, '--cache', path.join(fresh, 'cache'), '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock', 'agent-browser@' + version], { encoding: 'utf8', shell: process.platform === 'win32' })
  fs.rmSync(path.join(fresh, 'cache'), { recursive: true, force: true })
  if (r.status === 0 && !fs.existsSync(home)) try { fs.renameSync(fresh, home) } catch {}
  fs.rmSync(fresh, { recursive: true, force: true })
  if (!fs.existsSync(home)) stop('It could not be downloaded from npm. ' + (r.stderr || r.error?.message || '').trim().split('\n').slice(-3).join(' '))
  for (const old of fs.readdirSync(state)) if (/^agent-browser-[\d.]+$/.test(old) && old !== path.basename(home)) fs.rmSync(path.join(state, old), { recursive: true, force: true })
  process.exit(0)
}

async function program() {
  const home = path.join(state, 'agent-browser-' + version), pack = path.join(home, 'node_modules/agent-browser')
  await load(home, fileURLToPath(import.meta.url)).catch(error => stop('agent-browser ' + version + ': ' + error.message))
  const { findNativeBinary, nativeTarget } = await import(pathToFileURL(path.join(pack, 'scripts/native.js')).href)
  const target = nativeTarget(), file = target && findNativeBinary(pack, target)
  if (!file) stop('agent-browser has no program for ' + process.platform + ' ' + process.arch + '.')
  try { fs.accessSync(file, fs.constants.X_OK) } catch { fs.chmodSync(file, 0o755) }
  return file
}

// Each agent has its own browsers, also when two of them pick the same --session name. No other setting of the computer counts.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('AGENT_BROWSER_')))
const agent = process.env.CHECK_BROWSER || process.env.CLAUDE_CODE_SESSION_ID || process.env.CODEX_THREAD_ID || ''
Object.assign(env, {
  AGENT_BROWSER_SOCKET_DIR: path.join(os.tmpdir(), 'browser-' + createHash('sha256').update(root + '\0' + agent).digest('hex').slice(0, 12)),
  AGENT_BROWSER_SCREENSHOT_DIR: path.join(state, 'shots'),
  AGENT_BROWSER_IDLE_TIMEOUT_MS: String(20 * 60000), // a forgotten browser ends by itself
  AGENT_BROWSER_NO_VERSION_CHECK: '1',
  // Without this, macOS asks the user for the keychain password.
  AGENT_BROWSER_ARGS: '--use-mock-keychain,--password-store=basic',
})
if (settings.headless === false) env.AGENT_BROWSER_HEADED = '1'
// The second check starts one clean browser, and the reviewer uses that one.
if (process.env.CHECK_BROWSER) env.AGENT_BROWSER_CDP = process.env.CHECK_BROWSER
else env.AGENT_BROWSER_EXECUTABLE_PATH = settings.executablePath ?? chromium()

const r = spawnSync(await program(), args, { env, stdio: 'inherit' })
process.exit(r.status ?? 1)
