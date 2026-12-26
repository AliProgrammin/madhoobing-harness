// One second check of a risky change, by a reviewer that did not build it. See "One second check" in SKILL.md.
// With --user it is a user test: the reviewer uses finished features like a real person. See "Use the app like a real user".
//   models                         which reviewers this computer has, and which are from a different vendor
//   run <brief.md> --model <name> --why "<reason>" [--effort medium] [--browser] [--user] [--minutes 9, or 14 with --user]
//   prepare <brief.md> [--browser] [--user] a clean copy and a prompt for a fresh subagent, when there is no different vendor
//   confirm <folder>               copy the current project files again and repeat each reported defect
// Exit 0: every "Done when" line was checked and no defect was repeated. Exit 1: at least one was. Exit 2: wrong use. Exit 3: no result or a line was not checked, so use a fresh subagent.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const [action, target, ...rest] = process.argv.slice(2)
const option = (name, fallback) => rest.includes('--' + name) ? rest[rest.indexOf('--' + name) + 1] : fallback
const stop = (code, text) => { console.error(text); process.exit(code) }
const quiet = (bin, args, timeout = 20000) => spawnSync(bin, args, { encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024, shell: process.platform === 'win32' && bin !== process.execPath })
const settings = JSON.parse(fs.readFileSync(path.join(root, '.harness/config.json'), 'utf8'))
const browserTool = path.join(root, '.harness/browser.mjs'), tool = `node ${JSON.stringify(browserTool)}`

// The tool that runs this script built the change. OpenCode can use any vendor, so the agent names it with --builder.
const builder = [target, ...rest].includes('--builder') ? process.argv[process.argv.indexOf('--builder') + 1]
  : process.env.CLAUDECODE ? 'claude' : process.env.CODEX_THREAD_ID || process.env.CODEX_SANDBOX ? 'codex' : 'unknown'

function reviewers() {
  const found = []
  if (quiet('codex', ['login', 'status']).status === 0) {
    // Codex describes its own models, so no list here can go stale.
    let models = []
    try {
      models = JSON.parse(quiet('codex', ['debug', 'models']).stdout).models.filter(m => m.visibility === 'list')
        .map(m => ({ model: m.slug, about: m.description }))
    } catch {}
    found.push({ vendor: 'codex', models })
  }
  if (quiet('claude', ['auth', 'status']).status === 0) found.push({ vendor: 'claude', models: [
    { model: 'haiku', about: 'Smallest and fastest.' },
    { model: 'sonnet', about: 'Everyday model for coding.' },
    { model: 'opus', about: 'Stronger and slower. Good with screens.' },
    { model: 'fable', about: 'Strongest and most expensive.' },
  ] })
  return found.map(r => ({ vendor: r.vendor, different: r.vendor !== builder, models: r.models }))
}

// The brief must not carry the builder's explanation, because it leads the reviewer to the same blind spots.
function readBrief(file) {
  if (!file || !fs.existsSync(file)) stop(2, 'Name a brief file with the headings Goal, Done when and How to run.')
  const text = fs.readFileSync(file, 'utf8').trim()
  const headings = [...text.matchAll(/^#+\s*(.+?)\s*$/gm)].map(m => m[1].toLowerCase())
  if (headings.join() !== 'goal,done when,how to run') stop(2, 'Use exactly three headings: Goal, Done when, How to run. Leave out what you built, how and your doubts.')
  return text
}

const hidden = /^(?:\.harness|\.agents|\.claude|\.codex|\.opencode|\.factory|\.github)\/|(?:^|\/)(?:AGENTS|CLAUDE)(?:\.local)?\.md$|(?:^|\/)\.env(?:\.(?!example|sample)[^/]*)?$/
function copyProject(app) {
  // A folder without Git gets an empty list outside it, so that .gitignore still holds.
  const list = path.join(app, '..', 'list.git'), bare = !fs.existsSync(path.join(root, '.git')) && spawnSync('git', ['rev-parse'], { cwd: root }).status !== 0
  if (bare) spawnSync('git', ['init', '-q', '--bare', list])
  const git = (args, at) => {
    const r = spawnSync('git', [...(bare && !at ? ['--git-dir', list, '--work-tree', root] : []), ...args], { cwd: path.join(root, at), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    if (r.status !== 0) stop(2, 'Git could not list the files. ' + r.stderr)
    return r.stdout.split('\0').filter(Boolean).map(f => at + f)
  }
  // Git lists a repository inside this one as one folder, so its files come from its own list.
  const repos = ['']
  const tree = at => git(['ls-files', '-coz', '--exclude-standard'], at).flatMap(f => {
    if (hidden.test(f) || !fs.existsSync(path.join(root, f))) return []
    if (!fs.lstatSync(path.join(root, f)).isDirectory()) return [f]
    if (!fs.existsSync(path.join(root, f, '.git'))) return []
    repos.push(f.replace(/\/$/, '') + '/')
    return tree(repos.at(-1))
  })
  const files = new Set(tree(''))
  const old = path.join(app, '..', 'files.json')
  if (fs.existsSync(old)) for (const f of JSON.parse(fs.readFileSync(old, 'utf8'))) if (!files.has(f)) fs.rmSync(path.join(app, f), { force: true })
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true })
    fs.cpSync(path.join(root, f), path.join(app, f), { force: true, verbatimSymlinks: true })
  }
  fs.writeFileSync(old, JSON.stringify([...files]))
  // Installed packages are linked, not copied.
  for (const d of repos.flatMap(at => git(['ls-files', '-oiz', '--exclude-standard', '--directory'], at)).map(d => d.replace(/\/$/, ''))) {
    if (!/(?:^|\/)(?:node_modules|\.venv|venv)$/.test(d) || hidden.test(d + '/')) continue
    const link = path.join(app, d)
    fs.mkdirSync(path.dirname(link), { recursive: true })
    if (!fs.existsSync(link)) fs.symlinkSync(path.join(root, d), link, 'junction')
  }
}

function prepare(brief) {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'second-check-')))
  const app = path.join(folder, 'app')
  fs.mkdirSync(path.join(app, 'second-check'), { recursive: true })
  copyProject(app)
  fs.writeFileSync(path.join(app, 'second-check/brief.md'), brief + '\n')
  return { folder, app }
}

const place = app => `Work only in ${app}. It is a local copy with test data, so you can change its data, but do not edit the files of the app. Send requests only to this copy on this computer.`

const person = app => `This is a user test. The owner of this app asks you to use it like a real person before release. You did not build it. ${place(app)}

Read second-check/brief.md. Start the app as it says. Each "Done when" line is a journey of one person. Take each journey from its first step to its last, as that person would: read the screen, click, type, go back, reload, leave and return. Do not read the code before you used the app, because a person cannot see it.

Then connect the journeys, because features work alone and break together. What a person saves in one feature must be right in the next one, for each other person who sees it, and after a reload. Also do what a hurried person does: a double click, an empty field, a wrong value and its correction, two tabs.

Report what stops a person, loses their work, shows a wrong result, or tells them something false.`

const check = app => `This is an acceptance test. The owner of this app asks you to check a finished change before release. You did not build it. ${place(app)}

Read second-check/brief.md. Start the app as it says and use it as a person or a client would. Check each "Done when" line in normal use and in the cases that a builder forgets: another test user, the same action twice or at the same time, a stop in the middle, unusual input, a limit and one step past it, a reload. Read the code to choose the cases, but a defect counts only if you saw it happen.`

const prompt = (app, browser, user) => `${user ? person(app) : check(app)}
${browser ? `
A clean browser runs for you. Drive it with ${tool} <command>: open <url>, snapshot -i to see what can be clicked and filled, each with a ref such as @e3, then click @e3, fill @e4 "text", press Enter, get text "#total", wait --text "Saved", set viewport 390 844, screenshot <file>. Its address is in the environment variable CHECK_BROWSER, and this tool reads it. Your scripts use the same tool or variable and never a fixed address, because they run again later with a new browser. Do not start another browser.
` : ''}
For each defect write one script in second-check/ that starts what it needs on a free port, does the action and cleans up in less than 60 seconds. When the defect happens, it prints one line "DEFECT: <what you observed>" and exits 1. When the app behaves correctly, it exits 0. For any other problem, it exits 3. Run each script twice.

Report only behavior that breaks the goal or a "Done when" line, and that a real user, client or attacker of this app can meet. Leave out cases that no real use reaches, such as an amount far above any real order. No style remarks, no suggestions and no opinions. Report one defect once. It is a good result to find nothing.

At the end write second-check/result.json: {"findings":[{"title":"","breaks":"the line of the brief","expected":"","observed":"","whoMeetsIt":"who, and in which situation","command":"node second-check/1.mjs"}],"lines":[{"line":"one \"Done when\" line","checked":true,"how":"the cases you ran","leftOut":"each case of this line that you did not run, and why, or empty"}]}

Write one entry in "lines" for each "Done when" line. "checked" is false when you left out a case that could make the line false. An honest false is useful, and a wrong true is harmful.`

// End the whole process group, because a reviewer or its script can leave a server behind.
function runShell(bin, args, { cwd, env, seconds, shell = false }) {
  return new Promise(resolve => {
    const child = spawn(bin, args, { cwd, env, shell, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let output = '', late = false
    const end = () => { try { process.kill(-child.pid, 'SIGKILL') } catch {} }
    for (const s of [child.stdout, child.stderr]) { s.setEncoding('utf8'); s.on('data', t => { output = (output + t).slice(-20000) }) }
    const timer = setTimeout(() => { late = true; end(); child.kill('SIGKILL') }, seconds * 1000)
    child.on('error', e => { clearTimeout(timer); resolve({ code: 127, output: String(e) }) })
    child.on('exit', code => { clearTimeout(timer); end(); setTimeout(() => resolve({ code, output, late }), 200) })
  })
}

async function confirm(folder, facts = {}) {
  const app = path.join(folder, 'app')
  const file = path.join(app, 'second-check/result.json')
  let result
  try { result = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return stop(3, 'The reviewer left no readable second-check/result.json in ' + app + '. ' + instead) }
  // The project files again, so that nothing the reviewer changed can cause a defect.
  copyProject(app)
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  const browser = fs.existsSync(path.join(folder, 'browser')) ? await startBrowser(folder) : null
  if (browser) env.CHECK_BROWSER = browser.address
  const confirmed = [], dropped = []
  for (const f of result.findings ?? []) {
    const r = await runShell(String(f.command ?? 'exit 3'), [], { cwd: app, env, seconds: 90, shell: true })
    const seen = /^DEFECT: (.+)$/m.exec(r.output)?.[1]
    if (r.code === 1 && seen) confirmed.push({ ...f, observed: seen })
    else dropped.push({ title: f.title, why: r.code === 0 ? 'The behavior is correct now.' : r.late ? 'The script did not end in 90 seconds.' : 'The script failed without showing the defect.' })
  }
  browser?.close()
  // Silence is not a pass. Each line of the brief needs an answer.
  const wanted = fs.readFileSync(path.join(app, 'second-check/brief.md'), 'utf8').split(/^#+\s*/m).find(s => /^done when/i.test(s)).match(/^\s*[-*] /gm)?.length ?? 1
  const lines = Array.isArray(result.lines) ? result.lines : []
  const complete = lines.length >= wanted && lines.every(l => l.checked === true)
  console.log(JSON.stringify({ ...facts, confirmed, complete, notRepeated: dropped, lines, folder }, null, 2))
  if (!complete) console.error('Not every "Done when" line was checked. Give the open lines to a fresh subagent, or check them yourself and say so.')
  process.exitCode = confirmed.length ? 1 : complete ? 0 : 3
}

const instead = 'The second check has no result. Run prepare with the same brief and give the text to a fresh subagent.'

// A browser cannot start inside the Codex sandbox. Start a clean one here and let the reviewer connect to it.
async function startBrowser(folder) {
  const session = path.basename(folder), run = (...args) => quiet(process.execPath, [browserTool, '--session', session, ...args], 120000)
  fs.writeFileSync(path.join(folder, 'browser'), '')
  const r = run('--idle-timeout', '3h', 'open', 'about:blank'), address = run('get', 'cdp-url').stdout.trim()
  if (r.status !== 0 || !address) stop(2, 'The browser did not start. ' + r.stderr)
  const url = 'http://' + new URL(address).host
  // First the connection that the reviewer left open, then the browser itself.
  return { address: url, close: () => { spawnSync(process.execPath, [browserTool, 'close', '--all'], { env: { ...process.env, CHECK_BROWSER: url }, timeout: 20000 }); run('close') } }
}

if (action === 'models') {
  const found = reviewers()
  console.log(JSON.stringify({ builder, otherVendorAllowed: settings.secondModel !== false, reviewers: found }, null, 2))
} else if (action === 'prepare') {
  const { folder, app } = prepare(readBrief(target))
  const browser = rest.includes('--browser') ? await startBrowser(folder) : null
  console.log('Give a fresh subagent only the text below the line. Then run: confirm ' + folder + (browser ? ' and then: node .harness/browser.mjs --session ' + path.basename(folder) + ' close' : '') +
    '\n---\n' + prompt(app, browser, rest.includes('--user')) + (browser ? '\n\nSet CHECK_BROWSER=' + browser.address + ' in each command.' : ''))
} else if (action === 'confirm') {
  if (!target || !fs.existsSync(path.join(target, 'app'))) stop(2, 'Name the folder that run or prepare printed.')
  await confirm(target)
} else if (action === 'run') {
  const brief = readBrief(target)
  const model = option('model'), why = option('why'), effort = option('effort', 'medium')
  if (!model || !why) stop(2, 'Give --model and --why "<one sentence: why this model fits this change>".')
  const other = settings.secondModel === false ? [] : reviewers().filter(r => r.different)
  if (!other.length) stop(3, 'No reviewer from a different vendor is available. ' + instead)
  const reviewer = other.find(r => r.models.some(m => m.model === model)) ?? stop(2, 'Unknown model ' + model + '. Run models to see the list.')
  const { folder, app } = prepare(brief)
  const seconds = Number(option('minutes', rest.includes('--user') ? '14' : '9')) * 60
  const env = { ...process.env }
  for (const k of Object.keys(env)) if (/^(CLAUDECODE$|CLAUDE_CODE_|ORCA_)/.test(k)) delete env[k]
  const browser = rest.includes('--browser') ? await startBrowser(folder) : null
  if (browser) env.CHECK_BROWSER = browser.address
  const text = prompt(app, browser, rest.includes('--user')), started = Date.now()
  const [bin, args] = reviewer.vendor === 'codex'
    ? ['codex', ['exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--ignore-rules', '-s', 'workspace-write',
      '-c', 'sandbox_workspace_write.network_access=true',
      '-c', 'model_reasoning_effort=' + effort, '-m', model, '-C', app, text]]
    : ['claude', ['-p', text, '--model', model, '--effort', effort, '--safe-mode', '--no-session-persistence', '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Bash,Read,Write,Edit,Glob,Grep']]
  const r = await runShell(bin, args, { cwd: app, env, seconds })
  browser?.close()
  fs.writeFileSync(path.join(folder, 'reviewer.log'), r.output)
  if (r.code !== 0) stop(3, (r.late ? 'The reviewer did not finish in time. ' : /flagged for possible/.test(r.output) ? 'The model refused this check. ' : 'The reviewer failed. ') + instead + ' Log: ' + path.join(folder, 'reviewer.log'))
  await confirm(folder, { builder, reviewer: reviewer.vendor + ' ' + model + ', ' + effort + ' effort', why, reviewSeconds: Math.round((Date.now() - started) / 1000) })
} else stop(2, 'Use models, run, prepare or confirm.')
