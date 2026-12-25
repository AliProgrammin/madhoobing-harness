#!/usr/bin/env node
// The program of impeccable (Apache-2.0, github.com/pbakaus/impeccable): node .harness/skills/impeccable/run.mjs <command>.
// One fixed version lives in .harness/state of this checkout. The first command loads it from its release on GitHub and
// checks its fingerprint. It gets a home of its own, sends no usage data, and never asks for the keychain.
import { spawnSync } from 'node:child_process'
import { createHash, randomInt } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { load } from '../../load.mjs'

const version = '0.1.55'
const fingerprints = {
  'darwin-arm64': '2c3042a8ec4323a961a10d389292af8ef33b1daf6fea481385dc557965944d1e',
  'darwin-x64': 'ab1ac8b8ab936e70e437d9a2481fdce9aac84859c6172e141fa64fd9072a61af',
  'linux-x64': '54f0abcb38e1c05e61af8374ecec9bb9e44138f7f7defa1b63d9ebec0669c295',
  'linux-arm64': '0f10c0d601c03a673aef0659578a238e6464abbcb89ae6893d8212e4b5e961b7',
  'win32-x64': 'bc89110b0b6667b989c73ceb54d4239521c771fc9e3e8dcc9d8e1a41f8bb5fa7',
}
const skill = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(skill, '../../..'), home = path.join(root, '.harness/state/impeccable')
const [command, ...args] = process.argv.slice(2)
const stop = text => { console.error(text); process.exit(2) }
// These read the project and write nothing, or write where you say. All others keep their files, so they run in .harness/state.
const here = ['context', 'design-lookup', 'detect', 'embed-prompt', 'first-viewport', 'font-fetch', 'measure', 'signals']
const kept = ['audit-storage', 'concept-seed', 'critique-storage', 'design-sidecar', 'motion-capture', 'shot', 'surface-brief']
if (command === 'serve-question') stop('The user answers on the one review page of this project. Write each card as a small HTML first screen and open them with the interrogator skill.')
if (![...here, ...kept, 'load-program'].includes(command)) stop('Not a part of this harness: ' + (command ?? 'no command') + '. Commands: ' + [...here, ...kept].sort().join(', ') + '.')

const exe = process.platform === 'win32' ? '.exe' : '', engine = path.join(home, 'engine-' + version + exe)
// load.mjs starts this in a process of its own.
if (command === 'load-program') {
  const target = process.platform + '-' + process.arch
  if (!fingerprints[target]) stop('impeccable has no program for ' + target + '.')
  const url = 'https://github.com/pbakaus/impeccable/releases/download/engine-v' + version + '/impeccable-' + target.replace('win32', 'windows') + exe
  try {
    const answer = await fetch(url)
    if (!answer.ok) stop('The program could not be loaded: ' + answer.status + ' ' + url)
    const bytes = Buffer.from(await answer.arrayBuffer())
    if (createHash('sha256').update(bytes).digest('hex') !== fingerprints[target]) stop('The program from ' + url + ' has a different fingerprint. It was not started.')
    fs.writeFileSync(engine + '.new', bytes, { mode: 0o755 })
    fs.renameSync(engine + '.new', engine)
  } catch (error) { stop('The program could not be loaded: ' + error.message + ' ' + (error.cause?.code ?? error.cause?.message ?? '')) }
  process.exit(0)
}

fs.mkdirSync(home, { recursive: true })
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('IMPECCABLE_')))
Object.assign(env, {
  HOME: home, USERPROFILE: home, IMPECCABLE_HOME: path.join(home, '.impeccable'), IMPECCABLE_SKILL_DIR: skill, IMPECCABLE_SELF: 'node .harness/skills/impeccable/run.mjs',
  DO_NOT_TRACK: '1', IMPECCABLE_NO_TELEMETRY: '1', IMPECCABLE_NO_UPDATE_CHECK: '1', IMPECCABLE_CREDENTIAL_STORE: 'file', IMPECCABLE_NO_KEYCHAIN_PROMPT: '1', IMPECCABLE_NO_STALENESS_CHECK: '1',
})
// With this key it offers pictures that cost money.
delete env.OPENAI_API_KEY
let fault
try { await load(engine, fileURLToPath(import.meta.url)) } catch (error) { fault = 'impeccable ' + version + ': ' + error.message }

// It names its files as if it ran in the root of the project.
const places = text => text.replace(/(?<![\w/.])\.impeccable\//g, '.harness/state/impeccable/.impeccable/')
fs.mkdirSync(path.join(home, '.impeccable'), { recursive: true })
fs.writeFileSync(path.join(home, '.impeccable/config.json'), '{ "buildPath": "code" }\n')
for (const name of ['PRODUCT.md', 'DESIGN.md']) {
  const from = path.join(root, 'docs', name), to = path.join(home, name)
  if (fs.existsSync(from)) fs.copyFileSync(from, to)
  else fs.rmSync(to, { force: true })
}
if (command === 'concept-seed' && fs.existsSync(path.join(home, 'PRODUCT.md'))) {
  const r = !fault && spawnSync(engine, [command, ...args], { cwd: home, env, encoding: 'utf8' })
  if (r && r.status === 0) {
    console.log(places(r.stdout) + '\nIN THIS HARNESS: there is no decision page. When the plan is agreed, or the user told you to build at once, ask nothing: build the assigned direction and name your assumptions. If not, show the cards on the one review page of the project with the interrogator skill.')
    process.exit(0)
  }
  // The program or its examples can go away. The roll does not need them.
  const count = Number(args[args.indexOf('--candidate-count') + 1]) || 7
  console.log('The examples could not be loaded (' + (fault ?? (r.stderr ?? '').trim().slice(0, 300)) + '). The roll goes on without them.\nASSIGNED INDEX: ' + randomInt(1, count + 1) + '\nBuild the candidate with this number of your own ordered list.\nCHALLENGERS: name three strong working systems yourself, far from this subject and from each other.\nSEED REFERENCE: seed: none (unavailable)')
  process.exit(0)
}
if (fault) stop(fault + (process.env.CODEX_SANDBOX ? ' Run this command outside the closed box, with the approval that Codex asks for.' : ''))
if (['detect', 'first-viewport', 'measure', 'motion-capture', 'shot'].includes(command)) {
  const r = spawnSync(process.execPath, [path.join(root, '.harness/browser.mjs'), 'which-browser'], { encoding: 'utf8' })
  if (r.status !== 0) stop(r.stderr.trim())
  env.IMPECCABLE_BROWSER = r.stdout.trim()
}
// A note about a page has the name of the page, so that name stays short.
const plain = here.includes(command) || command === 'surface-brief'
const full = args.map((a, i) => {
  if (['--out', '--out-dir'].includes(args[i - 1])) return path.resolve(a)
  if ((plain && !(command === 'surface-brief' && i === 2)) || !fs.existsSync(a)) return a
  return command === 'motion-capture' && a.endsWith('.html') ? pathToFileURL(path.resolve(a)).href : path.resolve(a)
})
const r = spawnSync(engine, [command, ...full], { cwd: here.includes(command) ? process.cwd() : home, env, stdio: ['inherit', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 28 })
process.stdout.write(places(r.stdout ?? ''))
process.stderr.write(places(r.stderr ?? r.error?.message ?? ''))
process.exitCode = r.status ?? 1
