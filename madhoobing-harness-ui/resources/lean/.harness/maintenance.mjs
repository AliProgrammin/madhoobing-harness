// Bound only harness-owned output. Never run a repository-wide clean or force removal.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = fileURLToPath(new URL('../', import.meta.url))
const stat = file => fs.lstatSync(file, {throwIfNoEntry:false})
const children = dir => stat(dir)?.isDirectory() ? fs.readdirSync(dir).map(n => path.join(dir,n)) : []
const regular = file => stat(file)?.isFile() && stat(file).nlink === 1
const slug = /^[a-z0-9][a-z0-9-]{0,63}$/
const week = 7 * 86400000
const git = (cwd,...args) => execFileSync('git',args,{cwd,encoding:'utf8',timeout:10000,stdio:'pipe'})

function treeSize(dir) {
  let size = 0
  for (const file of children(dir)) {
    const s = stat(file)
    if (s?.isFile()) size += s.size
    if (s?.isDirectory()) size += treeSize(file)
  }
  return size
}

// Only a released, detached Git worktree below this checkout's private state can expire.
function eligible(cwd, dir) {
  if (!stat(dir)?.isDirectory() || !regular(path.join(dir,'.git'))) return
  const row = git(cwd,'worktree','list','--porcelain','-z').split('\0\0')
    .map(item => item.split('\0')).find(parts => parts[0] === 'worktree ' + fs.realpathSync(dir).replaceAll('\\','/'))
  if (!row?.includes('detached') || row.some(v => v.startsWith('locked') || v.startsWith('prunable'))) return
  const head = git(dir,'rev-parse','HEAD').trim()
  git(cwd,'merge-base','--is-ancestor',head,'HEAD')
  if (git(dir,'status','--porcelain','--ignored','--untracked-files=all').length) return
  return head
}

export function maintain(cwd, { apply=false, release, retain, limitGB=5, now=Date.now() }={}) {
  if (!Number.isFinite(limitGB) || limitGB <= 0) throw Error('storageLimitGB must be positive')
  const state = path.join(cwd,'.harness/state')
  if (!stat(path.dirname(state))?.isDirectory() || !stat(state)?.isDirectory()) throw Error('Run setup in this checkout first.')
  const trees = path.join(state,'worktrees')
  const proof = path.join(state,'proof')
  const released = name => path.join(state,'released-' + name + '.json')
  if (retain !== undefined) {
    if (!slug.test(retain) || !regular(released(retain))) throw Error('No release record for this worktree.')
    fs.unlinkSync(released(retain))
  }
  if (release !== undefined) {
    if (!slug.test(release) || !stat(trees)?.isDirectory()) throw Error('Specify a managed worktree name.')
    const dir = path.join(trees,release)
    const head = eligible(cwd,dir)
    if (!head) throw Error('Only a clean, detached, merged and unlocked worktree can be released.')
    fs.writeFileSync(released(release),JSON.stringify({head, at:now, identity:stat(dir).ino}),{flag:'wx'})
  }
  const limit = Math.floor(limitGB * 1e9)
  const bytes = treeSize(proof) + treeSize(trees)
  const result = {apply,release,retain,bytes,limit,remaining:bytes,items:[],warnings:[]}
  if (bytes <= limit) return result
  const cutoff = now - week
  // If Git tracks any state, leave it alone. Never delete through a symlink.
  if (fs.existsSync(path.join(cwd,'.git')) && git(cwd,'ls-files','--','.harness/state').length) {
    result.warnings.push('Git tracks local state. No cleanup performed.')
    return result
  }
  const candidates = []
  for (const feature of children(proof)) {
    if (!slug.test(path.basename(feature))) continue
    const runs = children(feature).filter(dir => stat(dir)?.isDirectory() &&
      /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-\d+$/.test(path.basename(dir)))
    const protectedStates = new Set()
    for (const dir of runs.sort().reverse()) {
      const report = path.join(dir,'proof.md')
      if (!regular(report)) continue
      const text = fs.readFileSync(report,'utf8')
      const status = text.match(/^# .+ - (Passed|Failed|Incomplete)\r?\n/)?.[1]
      if (!status || !/(?:Test file|Checked inputs) SHA-256 [a-f0-9]{64}/.test(text)) continue
      if (!protectedStates.has(status)) { protectedStates.add(status); continue }
      if (stat(report).mtimeMs > cutoff || stat(path.join(dir,'.keep'))) continue
      const files = children(dir).filter(f => {
        const name = path.basename(f)
        return /^[\w-]+\.(png|jpe?g|webm|mp4)$/i.test(name) && regular(f) &&
          stat(f).mtimeMs <= cutoff && text.includes('['+name+']('+name+')')
      })
      if (files.length) candidates.push({dir,time:stat(report).mtimeMs,files,report,text})
    }
  }
  for (const {dir,files,report,text} of candidates.sort((a,b) => a.time-b.time)) {
    if (result.remaining <= limit) break
    if (stat(path.join(dir,'.keep')) || !regular(report) || fs.readFileSync(report,'utf8') !== text) continue
    let updated = text
    for (const file of files) {
      if (result.remaining <= limit) break
      if (!regular(file) || stat(file).mtimeMs > cutoff) continue
      const size = stat(file).size
      if (fs.realpathSync(dir) !== path.join(fs.realpathSync(cwd),path.relative(cwd,dir))) continue
      if (apply) fs.unlinkSync(file)
      result.remaining -= size
      result.items.push(path.relative(cwd,file))
      const name = path.basename(file)
      updated = updated.replace('!['+name+'](', '['+name+'](').replace('['+name+']('+name+')',name+' expired under local retention.')
    }
    if (apply && updated !== text) fs.writeFileSync(report,updated)
  }
  for (const dir of children(trees)) {
    if (result.remaining <= limit) break
    const name = path.basename(dir)
    const marker = released(name)
    if (!slug.test(name) || !regular(marker)) continue
    try {
      const record = JSON.parse(fs.readFileSync(marker,'utf8'))
      if (!Number.isFinite(record.at) || record.at > cutoff || !record.head ||
          stat(dir)?.ino !== record.identity || eligible(cwd,dir) !== record.head) continue
      const size = treeSize(dir)
      if (apply) {
        git(cwd,'worktree','remove','--',dir)
        fs.unlinkSync(marker)
      }
      result.remaining -= size
      result.items.push(path.relative(cwd,dir))
    } catch { result.warnings.push('Protected worktree ' + name + '. Git could not confirm safe removal.') }
  }
  if (result.remaining > limit) result.warnings.push('Above budget. Protected or unrecognized files remain.')
  return result
}

export function automatic(cwd,limitGB) {
  try {
    const r = maintain(cwd,{apply:true,limitGB})
    if (r.items.length || r.warnings.length) console.error('Local storage', JSON.stringify(r))
  } catch (e) { console.error('Cleanup skipped.',e.message) }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  if (args.length && !(args.length === 1 && args[0] === '--apply') &&
      !(args.length === 2 && ['--release','--retain'].includes(args[0]))) throw Error('Use no arguments, --apply or --release/--retain <name>.')
  const { storageLimitGB } = JSON.parse(fs.readFileSync(path.join(root,'.harness/config.json'),'utf8'))
  console.log(JSON.stringify(maintain(root,{apply:args[0]==='--apply',release:args[0]==='--release'?args[1]:undefined,retain:args[0]==='--retain'?args[1]:undefined,limitGB:storageLimitGB}),null,2))
}
