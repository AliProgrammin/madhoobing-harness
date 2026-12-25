// Run one feature's Node tests. Keep results and media together in this checkout.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { automatic } from '../../maintenance.mjs'
import { run } from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

const [action, file, ...sources] = process.argv.slice(2)
const checking = action === '--check'
const feature = checking ? file : action
if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(feature ?? '') || (!checking && !file) || (checking && sources.length))
  throw Error('Usage: node .harness/skills/verify/proof.mjs feature-name test/path.test.mjs [sources...] or node .harness/skills/verify/proof.mjs --check feature-name')
const folder = path.resolve('.harness/state/proof', feature)
const outside = name => path.isAbsolute(name) || name === '..' || name.startsWith('..' + path.sep)
function localFile(input) {
  const name = path.relative(process.cwd(),input)
  if (outside(name) || outside(path.relative(fs.realpathSync('.'),fs.realpathSync(name))) || !fs.statSync(name).isFile())
    throw Error('Use regular files in this project')
  return name.split(path.sep).join('/')
}
function digest(inputs) {
  const hash = createHash('sha256')
  for (const input of inputs) hash.update(input).update('\0').update(createHash('sha256').update(fs.readFileSync(localFile(input))).digest())
  return hash.digest('hex')
}

function latest() {
  const runs = fs.readdirSync(folder,{withFileTypes:true})
    .filter(e => e.isDirectory() && /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-\d+$/.test(e.name))
    .map(e => e.name).sort()
  const dir = path.join(folder,runs.at(-1))
  const report = localFile(path.join(dir,'proof.md'))
  const saved = JSON.parse(fs.readFileSync(localFile(path.join(dir,'inputs.json')),'utf8'))
  if (!Array.isArray(saved.files) || !saved.files.length || digest(saved.files) !== saved.hash)
    return [2, 'Stale - listed inputs changed. Rerun required.']
  const status = saved.status
  if (!['Passed','Failed','Incomplete'].includes(status)) throw Error()
  return [status === 'Passed' ? 0 : status === 'Failed' ? 1 : 2, status + ' - listed inputs unchanged\n' + report]
}
if (checking) {
  let result
  try { result = latest() } catch { result = [2,'Missing or incomplete run or input. Rerun required.'] }
  console.log(result[1])
  process.exit(result[0])
}
const inputs = [...new Set([file, ...sources].map(localFile))]
const started = new Date().toISOString()
const dir = path.join(folder, started.replace(/[:.]/g, '-') + '-' + process.pid)
fs.mkdirSync(dir, {recursive:true})
process.env.PROOF_DIR = dir
const before = digest(inputs)
const checks = []
const clean = text => String(text).replace(/[\r\n]+/g, ' ').replace(/[\x60<>[\]]/g, '')
let failed = false, incomplete = false, passed = 0
for (const input of inputs.filter(name => /\.[cm]?js$/i.test(name))) {
  const check = spawnSync(process.execPath,['--check',path.resolve(input)],{encoding:'utf8',timeout:15000})
  if (check.status !== 0) { failed = true; console.error(check.stderr || check.error) }
  checks.push('- **' + (check.status === 0 ? 'Passed' : 'Failed') + '** JavaScript syntax in ' + clean(path.basename(input)))
}
if (!failed) for await (const {type, data} of run({ files:[path.resolve(file)], concurrency:1 })) {
  if (type === 'test:diagnostic' && data.file && data.message.startsWith('Observed ')) {
    checks.push('  - ' + clean(data.message))
    continue
  }
  if (type !== 'test:pass' && type !== 'test:fail') continue
  if (data.skip || data.todo) incomplete = true
  else if (type === 'test:fail') failed = true
  else if (data.details.type === 'suite' || (data.line === 1 && data.column === 1 &&
    [file, path.resolve(file), path.relative(process.cwd(),file), path.basename(file)].includes(data.name))) continue
  else passed++
  const outcome = data.skip || data.todo ? 'Skipped' : type === 'test:fail' ? 'Failed' : 'Passed'
  checks.push('- **' + outcome + '** ' + clean(data.name))
  if (data.details.error) console.error(data.details.error)
}
let unchanged = false
try { unchanged = digest(inputs) === before } catch { /* moved or deleted while testing */ }
if (!unchanged) {
  incomplete = true
  checks.push('- Source or test changed while checking. Rerun required.')
}
const status = failed ? 'Failed' : incomplete || !passed ? 'Incomplete' : 'Passed'
const report = ['# ' + feature.replaceAll('-', ' ') + ' - ' + status, '',
  'Run on ' + ({darwin:'macOS',win32:'Windows',linux:'Linux'}[process.platform] ?? process.platform) + ' with Node ' + process.version + ' at ' + started, '',
  'Command exit code ' + (failed ? 1 : status === 'Incomplete' ? 2 : 0), '', '## What was checked', '', ...checks, ...(!passed && !failed ? ['No passing tests ran.'] : []), '']
for (const entry of fs.readdirSync(dir, {withFileTypes:true}).sort((a,b) => a.name.localeCompare(b.name))) {
  if (!entry.isFile() || !/^[\w-]+\.(png|jpe?g|webm|mp4)$/i.test(entry.name) || !fs.statSync(path.join(dir,entry.name)).size) continue
  const image = /\.(png|jpe?g)$/i.test(entry.name)
  report.push((image ? '!' : '') + '[' + entry.name + '](' + entry.name + ')', '')
}
report.push('## Reproduce', '', '    node .harness/skills/verify/proof.mjs ' + feature + ' ' + inputs.map(f => JSON.stringify(f.replaceAll('\\','/'))).join(' '), '',
  'Checked inputs SHA-256 ' + before, '', 'This result covers the checks at run time. Rerun after code changes.')
const output = path.join(dir, 'proof.md')
fs.writeFileSync(output, report.join('\n') + '\n')
fs.writeFileSync(path.join(dir,'inputs.json'),JSON.stringify({files:inputs,hash:before,status}),{flag:'wx'})
const home = fileURLToPath(new URL('../../../',import.meta.url))
if (path.resolve(home) === process.cwd()) automatic(home, JSON.parse(fs.readFileSync(path.join(home,'.harness/config.json'),'utf8')).storageLimitGB)
console.log(status + '\n' + checks.join('\n') + '\n' + output)
process.exitCode = failed ? 1 : status === 'Incomplete' ? 2 : 0
