import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const here = name => path.join(root, name)
function read(file, optional = false) {
  if (optional && !fs.existsSync(file)) return {}
  const value = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Expected JSON object in ' + file)
  return value
}

// Everything personal stays in this checkout. Nothing is read from the home folder.
const settings = read(here('.harness/config.json'))
const personal = here('.harness/local/config.json')
const overrides = read(personal, true)
if (overrides.browser && overrides.browser !== settings.browser) settings.executablePath = null
for (const [key, value] of Object.entries(overrides)) {
  if (['storageLimitGB','remind','check','secondModel','memoryLimitChars','profileLimitChars','documentLimitChars'].includes(key)) throw Error(key + ' is a project setting. Edit .harness/config.json.')
  if (!Object.hasOwn(settings, key)) throw Error('Unknown setting ' + key + ' in ' + personal)
  settings[key] = value
}
const { browser, executablePath, headless, model } = settings
if (!['chromium', 'firefox', 'webkit'].includes(browser)) throw Error('Choose chromium, firefox or webkit.')
if (typeof headless !== 'boolean') throw Error('headless must be true or false.')
if (model !== null && typeof model !== 'string') throw Error('model must be a name or null.')
if (typeof settings.remind !== 'boolean') throw Error('remind must be true or false.')
if (settings.check != null && (typeof settings.check !== 'string' || !settings.check.trim())) throw Error('check must be a command or null.')
if (typeof settings.secondModel !== 'boolean') throw Error('secondModel must be true or false.')
if (!Number.isFinite(settings.storageLimitGB) || settings.storageLimitGB <= 0) throw Error('storageLimitGB must be positive.')
if (!['interrogator','markdown'].includes(settings.reviewTool)) throw Error('reviewTool must be interrogator or markdown.')
for (const key of ['memoryLimitChars','profileLimitChars','documentLimitChars']) {
  if (!Number.isSafeInteger(settings[key]) || settings[key] <= 0) throw Error(key + ' must be a positive whole number.')
}
if (settings.check == null) console.error('No project check is set. Set "check" in .harness/config.json to a fast test command, for example "npm test".')
const launchOptions = { headless }
if (/brave/i.test(executablePath ?? '')) throw Error('Tests never use Brave. Set executablePath to null for the browser that Playwright installs.')
if (executablePath !== null) {
  if (typeof executablePath !== 'string' || !path.isAbsolute(executablePath) ||
      !fs.statSync(executablePath, { throwIfNoEntry: false })?.isFile()) {
    throw Error('Set executablePath to an installed browser or null. No other browser was selected.')
  }
  fs.accessSync(executablePath, fs.constants.X_OK)
  launchOptions.executablePath = executablePath
}

const config = { browser: {
  browserName: browser, isolated: true, launchOptions,
  contextOptions: { viewport: { width: 1440, height: 900 } }
} }
fs.mkdirSync(here('.harness/state'), { recursive: true })
fs.writeFileSync(here('.harness/state/playwright.json'), JSON.stringify(config, null, 2) + '\n')

// The private profile loads with the agreement. Never replace what the person wrote.
const profile = here('.harness/local/USER.md')
fs.mkdirSync(path.dirname(profile), { recursive: true })
if (!fs.existsSync(profile)) {
  fs.writeFileSync(profile, '# How to work with me\n\nPrivate to this checkout. Git ignores this file. At most ' + settings.profileLimitChars + ' characters, one preference per line.\n')
}

// Each host lists the same skill files through its own folder. A Windows junction needs no Git symlink support.
const skills = here('.harness/skills')
// Remove a folder that has no file in it. rmdir refuses each other one, so nothing of the project can go.
function dropEmpty(folder) {
  if (!fs.lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return
  const entries = fs.readdirSync(folder, { recursive: true, withFileTypes: true })
  if (!entries.every(e => e.isDirectory())) return
  for (const dir of entries.map(e => path.join(e.parentPath, e.name)).sort().reverse()) fs.rmdirSync(dir)
  fs.rmdirSync(folder)
}
for (const link of [here('.claude/skills'), here('.agents/skills')]) {
  try {
    dropEmpty(link)
    if (!fs.lstatSync(link, { throwIfNoEntry: false })) {
      fs.mkdirSync(path.dirname(link), { recursive: true })
      if (process.platform === 'win32') fs.symlinkSync(skills, link, 'junction')
      else fs.symlinkSync(path.relative(path.dirname(link), skills), link, 'dir')
    }
    if (fs.realpathSync(link) !== fs.realpathSync(skills)) throw Error('Existing skills left in place')
  } catch (error) {
    console.warn('Skill shortcut unavailable at ' + path.relative(root, link) + '. Read .harness/skills directly. ' + error.message)
  }
}
// Git does not take the hooks of a clone into use by itself. A path that somebody set stays.
if (fs.existsSync(here('.githooks'))) {
  const git = (...args) => execFileSync('git', ['config', ...args], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
  try { git('--get', 'core.hooksPath') } catch { try { git('core.hooksPath', '.githooks') } catch {} }
}
const { automatic } = await import('./maintenance.mjs')
automatic(root,settings.storageLimitGB)
console.log(JSON.stringify(settings, null, 2))
