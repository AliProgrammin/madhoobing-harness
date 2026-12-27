// Put the packed app in /Applications, with a way back. The user works in the installed app, so this waits until no
// agent works in it and no review page holds a comment that the user did not send yet.
//   node scripts/install-app.mjs --check     say what works in the installed app now. Changes nothing.
//   node scripts/install-app.mjs             wait at most 2 hours, back up, install, open
//   node scripts/install-app.mjs --now       the user said to install now: a working agent does not hold it and stops.
//                                            Comments that are not sent still hold it, because they would be lost.
// The old app and the lists of the user go to dist/backup/<version>/. The two newest backups stay.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const built = path.join(root, 'dist/mac-arm64/Harness.app'), installed = '/Applications/Harness.app'
const backups = path.join(root, 'dist/backup'), data = path.join(os.homedir(), 'Library/Application Support/madhoobing-harness-ui')
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1e8 })
const sleep = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000))
const version = (app) => run('defaults', 'read', app + '/Contents/Info', 'CFBundleShortVersionString').trim()

const seconds = (time) => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
/** The processes of the installed app, and everything that they started. */
function processes() {
  const all = run('ps', '-axo', 'pid=,ppid=,time=,command=').split('\n').map((line) => /^\s*(\d+)\s+(\d+)\s+([\d:.]+)\s+(.*)$/.exec(line)).filter(Boolean)
    .map(([, pid, ppid, time, command]) => ({ pid: Number(pid), ppid: Number(ppid), cpu: seconds(time), command }))
  // A review page that the app opened runs in a process of its own and stays open during an install.
  const app = all.filter((p) => p.command.startsWith(installed + '/Contents/MacOS/Harness') && !p.command.includes('/review.mjs'))
  const under = (top) => { const kids = all.filter((p) => p.ppid === top.pid); return [...kids, ...kids.flatMap(under)] }
  return { app, children: [...new Set(app.flatMap(under))], under }
}

/** An agent that runs a command. One that only waits for a review page does not work: the page has its own process and
 *  writes the answers in the project, and the next message in the chat gives them to the agent. */
const runsCommand = (p) => p.command.includes('shell-snapshots/') && !/ eval '(?:cd \S+ && )?node \S*interrogator\/review\.mjs [^;&|']*'/.test(p.command)

const AGENT = 'an agent works in the chat'
/** The folders where an agent works now. */
const folders = (agents) => [...new Set(agents.map((p) => /\nn(\/.*)/.exec(spawnSync('lsof', ['-a', '-p', String(p.pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8' }).stdout)?.[1]).filter(Boolean))]

/** What an install would break now. The terminal sessions are in herdr and go on without the app. */
async function busy() {
  const first = processes()
  await sleep(10)
  const { children, under } = processes(), found = []
  for (const chat of children.filter((p) => / serve .*--no-browser/.test(p.command) && p.command.includes('/t3 '))) {
    const agents = under(chat)
    const spent = (p) => p.cpu - (first.children.find((q) => q.pid === p.pid)?.cpu ?? 0)
    if (agents.reduce((sum, p) => sum + spent(p), 0) > 0.5 || agents.some(runsCommand))
      found.push(`${AGENT}: ${folders(agents.filter((p) => spent(p) > 0.1 || runsCommand(p))).join(', ')}`)
  }
  for (const page of children.filter((p) => /hook\/server\/index\.ts (?:annotate|review)\b/.test(p.command))) {
    const port = /127\.0\.0\.1:(\d+)/.exec(spawnSync('lsof', ['-nP', '-a', '-p', String(page.pid), '-iTCP', '-sTCP:LISTEN'], { encoding: 'utf8' }).stdout)?.[1]
    // 204 says that nothing is typed. An answer that we cannot read counts as something to lose.
    const draft = await fetch(`http://127.0.0.1:${port}/api/draft`).then((r) => r.status, () => 0)
    if (draft !== 204) found.push(`the review page on port ${port} has comments that are not sent`)
  }
  return found
}

if (process.argv.includes('--check')) {
  const found = await busy()
  console.log(found.length ? found.join('\n') : 'nothing works in the installed app now')
  process.exit(found.length ? 1 : 0)
}

const next = version(built), now = existsSync(installed) ? version(installed) : null
if (next === now) throw Error(`Version ${next} is installed already. Raise the version first.`)
run('codesign', '--verify', '--deep', '--strict', built)
const hurry = process.argv.includes('--now')
for (let quiet = 0, end = Date.now() + 7_200_000, last = ''; quiet < (hurry ? 1 : 6);) {
  const all = await busy(), found = hurry ? all.filter((f) => !f.startsWith(AGENT)) : all
  if (hurry) for (const f of all) console.log(f.startsWith(AGENT) ? `stops now: ${f}` : f)
  const text = found.join(', ') || 'quiet'
  if (text !== last) console.log(new Date().toLocaleTimeString(), text)
  last = text
  quiet = found.length ? 0 : quiet + 1
  if (Date.now() > end) throw Error('Not installed: the app was in use all the time.')
}

if (now) {
  const keep = path.join(backups, now)
  await fs.rm(keep, { recursive: true, force: true })
  await fs.mkdir(keep, { recursive: true })
  run('ditto', installed, path.join(keep, `Harness-${now}.app`))
  run('codesign', '--verify', '--deep', '--strict', path.join(keep, `Harness-${now}.app`))
  for (const name of ['projects.json', 'preferences.json']) if (existsSync(path.join(data, name))) await fs.copyFile(path.join(data, name), path.join(keep, name))
}
const stop = () => processes().app
for (const p of stop()) try { process.kill(p.pid, 'SIGTERM') } catch { /* it ended by itself */ }
for (let i = 0; i < 80 && stop().length; i++) await sleep(0.25)
if (stop().length) throw Error('Not installed: the app did not end.')
await fs.rm(installed, { recursive: true, force: true })
run('ditto', built, installed)
run('codesign', '--verify', '--deep', '--strict', installed)
run('open', '-g', '-a', installed)
const age = (await fs.readdir(backups)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
for (const old of age.slice(0, -2)) await fs.rm(path.join(backups, old), { recursive: true, force: true })
console.log(`installed ${version(installed)}. The old app is in dist/backup/${now ?? ''}`)
