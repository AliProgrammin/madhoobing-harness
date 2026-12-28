import { createHash } from 'node:crypto'
import { describe, test as nodeTest } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFileSync, execSync, spawn, spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

// The tests wait most of the time for small programs. So each one is a process of its own, four at a time: at its
// end this file starts itself again for each test, with the name of that test.
const only = process.env.HARNESS_TEST, tests = []
let found = false
function test(name, ...rest) {
  if (only) return name === only && (found = true) && nodeTest(name, ...rest)
  assert.ok(!tests.some(t => t.name === name), 'Two tests have the name: ' + name)
  tests.push({name,skip:rest.length > 1 && rest[0].skip})
}

test('shared skills and instructions resolve from this checkout', () => {
  assert.equal(read('CLAUDE.md').split(/\r?\n/)[0], '@AGENTS.md')
  const names = fs.readdirSync(path.join(root, '.harness/skills')).filter(name => !/^(?:\.|learned-|project-)/.test(name))
  const guide = read('.harness/README.md')
  const indexed = [...guide.matchAll(/\(skills\/([\w-]+)\/SKILL\.md\)/g)].map(m => m[1])
  assert.deepEqual(names.sort(), indexed.sort())
  for (const name of names) {
    const skill = read('.harness/skills/' + name + '/SKILL.md')
    assert.ok(skill.split(/\r?\n/).includes('name: ' + name) && skill.includes('description: '))
    // Only the user starts textboxes, so the guide of the agents does not name it.
    if (name !== 'textboxes') assert.match(read('AGENTS.md'),new RegExp('^- `' + name + '` - \\w','m'))
    const resolved = fs.realpathSync(path.join(root, '.harness/skills', name))
    assert.ok(resolved.startsWith(fs.realpathSync(root) + path.sep), name)
  }
  for (const [,file] of guide.matchAll(/\]\(([^)]+)\)/g)) {
    assert.ok(fs.existsSync(path.join(root, '.harness', file)), file)
  }
})

test('project QA, design and diagram resources are available locally', () => {
  const skills = '.harness/skills/'
  assert.match(read(skills + 'agent-browser/SKILL.md'), /node \.harness\/browser\.mjs open/)
  assert.match(read(skills + 'verify/SKILL.md'), /agent-browser/)
  assert.ok(read(skills + 'frontend-design/LICENSE.txt').includes('Apache License'))
  assert.ok(read(skills + 'impeccable/LICENSE').includes('Apache License'))
  for (const file of ['scripts/generate.py', 'scripts/setup.sh', 'requirements.txt', 'src/examples/aws-architecture.py', 'docs/icon-reference.md']) {
    assert.ok(read(skills + 'architecture-diagrams/' + file).length)
  }
})

test('setup reads settings from this checkout only and preserves what the user owns', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'portable config '))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const home = path.join(tmp, 'home')
  const cwd = path.join(tmp, 'checkout')
  const options = { cwd, encoding:'utf8', env:{ ...process.env, HOME:home, USERPROFILE:home }, stdio:['ignore','pipe','pipe'] }
  const local = path.join(cwd, '.harness/local/config.json')
  const profile = path.join(cwd, '.harness/local/USER.md')
  const ignored = path.join(home, '.harness-portable/preferences.json')
  const skills = path.join(cwd, '.harness/skills')
  const shortcut = path.join(cwd, '.claude/skills')
  fs.mkdirSync(path.dirname(ignored), { recursive:true })
  fs.writeFileSync(ignored, JSON.stringify({ headless:false }))
  fs.mkdirSync(skills, { recursive:true })
  const team = { ...JSON.parse(read('.harness/config.json')), browser:'chromium', executablePath:null, headless:true }
  fs.writeFileSync(path.join(cwd, '.harness/config.json'), JSON.stringify(team))
  fs.copyFileSync(path.join(root, '.harness/setup.mjs'), path.join(cwd, '.harness/setup.mjs'))
  fs.copyFileSync(path.join(root,'.harness/maintenance.mjs'), path.join(cwd,'.harness/maintenance.mjs'))
  const setup = () => JSON.parse(execFileSync(process.execPath, ['.harness/setup.mjs'], options))
  const browser = () => JSON.parse(fs.readFileSync(path.join(cwd, '.harness/state/playwright.json'), 'utf8')).browser
  const defaults = setup()
  assert.deepEqual(defaults, team)
  assert.equal(browser().isolated, true)
  assert.equal(browser().launchOptions.executablePath, undefined)
  for (const link of [shortcut, path.join(cwd, '.agents/skills')]) assert.equal(fs.realpathSync(link), fs.realpathSync(skills))
  assert.match(fs.readFileSync(profile, 'utf8'), /^# How to work with me/)
  fs.writeFileSync(profile, 'Short replies.\n')

  fs.writeFileSync(local, JSON.stringify({ reviewTool:'interrogator', executablePath:process.execPath, headless:false }))
  assert.equal(setup().headless, false)
  assert.equal(browser().launchOptions.executablePath, process.execPath)
  assert.equal(fs.readFileSync(profile, 'utf8'), 'Short replies.\n')
  fs.writeFileSync(local, JSON.stringify({ reviewTool:'markdown', browser:'firefox', headless:false }))
  assert.equal(setup().reviewTool, 'markdown')
  assert.equal(setup().executablePath, null)
  assert.equal(browser().browserName, 'firefox')
  assert.deepEqual(browser().launchOptions, { headless:false })
  fs.writeFileSync(local, JSON.stringify({ executablePath:path.join(tmp, 'missing') }))
  assert.throws(setup, /executablePath/)
  fs.writeFileSync(local, JSON.stringify({ executablePath:'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' }))
  assert.throws(setup, /never use Brave/)
  fs.writeFileSync(local, JSON.stringify({reviewTool:'unknown'}))
  assert.throws(setup, /reviewTool/)
  fs.writeFileSync(local, '{"headlesss":true}')
  assert.throws(setup, /Unknown setting/)

  fs.unlinkSync(local)
  fs.unlinkSync(shortcut)
  fs.mkdirSync(shortcut)
  fs.writeFileSync(path.join(shortcut, 'keep'), 'owner')
  setup()
  assert.equal(fs.readFileSync(path.join(shortcut, 'keep'), 'utf8'), 'owner')
  // After the adopt skill moved the skills of the project, only empty folders stay here.
  fs.unlinkSync(path.join(shortcut, 'keep'))
  fs.mkdirSync(path.join(shortcut, 'deploy'))
  setup()
  assert.equal(fs.realpathSync(shortcut), fs.realpathSync(skills))
})

// The hooks of the harness, without the ones that a project added.
const harnessHooks = file => Object.fromEntries(Object.entries(JSON.parse(read(file)).hooks)
  .map(([event,groups]) => [event,groups.filter(g => g.hooks.some(h => h.command.includes('activity.mjs')))]).filter(([,groups]) => groups.length))

test('project hooks honor local opt-in and omit raw inputs', async t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'portable example '))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  const bin = '.harness/activity.mjs'
  for (const file of [bin, '.opencode/plugins/activity.js']) {
    fs.mkdirSync(path.join(cwd, path.dirname(file)), { recursive: true })
    fs.copyFileSync(path.join(root, file), path.join(cwd, file))
  }
  fs.writeFileSync(path.join(cwd, 'package.json'), '{"type":"module"}')
  const activity = (...args) => JSON.parse(execFileSync(process.execPath, [bin, ...args, '--json'], { cwd }))
  for (const file of ['.claude/settings.json', '.codex/hooks.json']) {
    const events = Object.values(harnessHooks(file))
    assert.equal(new Set(events.map(event => event[0].hooks[0].command)).size, 1)
  }
  const session = 'private-sample'
  const hook = (file, type, location = path.join(cwd,'.harness')) => {
    const cmd = harnessHooks(file)[type][0].hooks[0].command
    const input = JSON.stringify({hook_event_name:type, session_id:session, tool_name:'Bash', prompt:session, tool_input:session})
    execSync(cmd, { cwd:location, input, timeout:10000 })
  }
  const claude = () => hook('.claude/settings.json', 'PostToolUseFailure')
  claude()
  assert.deepEqual(activity(), {enabled:false,skipped:0,sessions:[]})
  assert.equal(activity('on').enabled, true)
  const nested = path.join(cwd, 'nested repo')
  fs.mkdirSync(path.join(nested, '.harness'), { recursive:true })
  hook('.codex/hooks.json', 'PostToolUse', nested)
  assert.deepEqual(activity().sessions, [])
  claude()
  hook('.codex/hooks.json', 'PostToolUse')
  const plugin = (await import(pathToFileURL(path.join(cwd, '.opencode/plugins/activity.js')))).default
  const client = await plugin.server()
  await client['tool.execute.after']({sessionID:session,tool:'read'})
  const {sessions} = activity()
  assert.deepEqual(sessions.map(s => s.host).sort(), ['claude','codex','opencode'])
  assert.equal(sessions.find(s => s.host === 'claude').failures, 1)
  assert.ok(sessions.every(s => s.tools === 1 && s.reportedUsd === null))
  const log = path.join(cwd, '.harness/state/observe.jsonl')
  assert.ok(!fs.readFileSync(log, 'utf8').includes(session))
  assert.equal(activity('off').enabled, false)
  claude()
  assert.deepEqual(activity().sessions, sessions)
})

test('skills and the property checker match their recorded snapshots', () => {
  // Normalize path separators. Git executable bits vary across filesystems.
  const lock = {
    // Local copy has explicit invocation and reads Unslop directly at .harness/skills/unslop.
    ".harness/skills/technical-writing": "e81e65af2be97f9c7f5b2df486b3d24730e8ccc63c52fcc0970c49064904a4b0",
    ".harness/skills/unslop": "9e0d0bba5e154b36cdaa50e0cc0ceb24d8b88031445e625b896a3e9cc6d796cf",
    ".harness/skills/frontend-design": "d43ace63d22e3502ab5c53b63138dafd0431ed5fd2fa63320285c8167ab27de6",
    ".harness/skills/impeccable": "c3ed310fc30481d6836a39de26c5a8122c7b0234d78c79761934beab340d9165",
    ".harness/skills/wireframe-rounds": "587b626a114b3c414afb6da1cbd76becdea89c9229d91cd886217c9f00a75f34",
    ".harness/skills/architecture-diagrams": "ad25a5d437fb41d3b89135f6b09fdb84764044b2e5f33e25a793319454c0fb32",
    ".harness/skills/verify/assets": "39104e749aaadfa7b8dcc1ab4ceb989634cd04f1fafec697008f29797d637940",
    ".harness/skills/interrogator/references": "a58b40d40ce79d28f56ae3cf75a04170fb2104cf36e439c7edcf62c72fb9a2b4"
}
  for (const [dir, sha256] of Object.entries(lock)) {
    const base = path.join(root, dir)
    const files = []
    function collect(subdir) {
      for (const entry of fs.readdirSync(path.join(base, subdir), { withFileTypes: true })) {
        if (['.DS_Store', '.venv', '__pycache__'].includes(entry.name)) continue
        const file = path.posix.join(subdir, entry.name)
        if (entry.isDirectory()) collect(file)
        else {
          assert.ok(entry.isFile(), file)
          files.push(file)
        }
      }
    }
    collect('')
    const hash = createHash('sha256')
    for (const file of files.sort((a,b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))) {
      const full = path.join(base, file)
      hash.update(file + '\0')
      hash.update(createHash('sha256').update(fs.readFileSync(full)).digest())
    }
    assert.equal(hash.digest('hex'), sha256, dir)
  }
})

test('property checker finds shipping after a partial payment', t => {
  const file = '.harness/skills/verify/assets/property-checker.mjs'
  const options = { encoding: 'utf8', timeout: 5000, env: { SystemRoot: process.env.SystemRoot } }
  const run = model => execFileSync(process.execPath, [model, '--json'], options)
  const good = JSON.parse(run(path.join(root, file)))
  assert.equal(good.exhaustive, true)
  assert.ok(good.checks.every(check => check.ok))

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'order-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const broken = path.join(tmp, 'partial.mjs')
  fs.writeFileSync(broken, read(file).replace(
    "if (state.status !== 'paid') throw new Error('only a paid order ships')",
    "if (state.paid === 0) throw new Error('only a paid order ships')"
  ))
  assert.throws(() => run(broken), error => {
    assert.equal(error.status, 1)
    const failure = JSON.parse(error.stdout).checks.find(c => c.name === 'inv:shipped-means-paid')
    assert.equal(failure.ok, false)
    assert.match(failure.detail, /pay\(1\), !ship/)
    return true
  })
})

test('OpenCode attributes locationless results only to known local turns', async t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'activity check '))
  t.after(() => fs.rmSync(cwd, { recursive:true, force:true }))
  for (const file of ['.harness/activity.mjs','.opencode/plugins/activity.js']) {
    fs.mkdirSync(path.dirname(path.join(cwd,file)), {recursive:true})
    fs.copyFileSync(path.join(root,file), path.join(cwd,file))
  }
  fs.writeFileSync(path.join(cwd,'package.json'), '{"type":"module"}')
  const summary = (...args) => JSON.parse(execFileSync(process.execPath, ['.harness/activity.mjs', ...args, '--json'], {cwd}))
  summary('on')
  const plugin = (await import(pathToFileURL(path.join(cwd,'.opencode/plugins/activity.js')))).default
  const location = { directory:cwd }
  const local = {sessionID:'test-local'}
  const foreign = {sessionID:'other'}
  const hook = async () => {}
  let finish
  const finished = new Promise(resolve => { finish=resolve })
  const dispose = await plugin.setup({location, session:{hook}, tool:{hook}, event:{
    async *subscribe() {
      yield {type:'session.step.ended',location:{directory:cwd+'2'},data:foreign}
      yield {type:'session.execution.succeeded',data:foreign}
      yield {type:'session.step.ended',location,data:{...local,cost:0.25,tokens:{input:7,output:1}}}
      yield {type:'session.execution.succeeded',data:local}
      yield {type:'session.execution.succeeded',data:local}
      finish()
    }
  }})
  await finished
  dispose()
  const {sessions} = summary()
  assert.equal(sessions.length,1)
  assert.equal(sessions[0].events,2)
  assert.equal(sessions[0].turns,1)
  assert.equal(sessions[0].inputTokens,7)
  assert.equal(sessions[0].outputTokens,1)
  assert.equal(sessions[0].reportedUsd,0.25)
})

test('proof distinguishes a pass, a failure, skipped checks and an empty test file', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'proof example '))
  t.after(() => fs.rmSync(cwd,{recursive:true,force:true}))
  const proof = path.join(root,'.harness/skills/verify/proof.mjs')
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  for (const [slug, source, status, expected] of [
    ['success', "test('saved', t => t.diagnostic('Observed saved'))",0,'Observed saved'],
    ['rejected', "test('broken', () => {throw Error('broken')})",1,'Failed'],
    ['missing', "test.skip('later',()=>{})",2,'Incomplete'],
    ['empty', '',2,'Incomplete']
  ]) {
    fs.writeFileSync(path.join(cwd,'fixture.mjs'), "import test from 'node:test';" + source)
    let output
    try {
      output = execFileSync(process.execPath,[proof,slug,'fixture.mjs'],{cwd, env, encoding:'utf8',stdio:'pipe',timeout:10000})
      assert.equal(status,0)
    } catch (error) {
      assert.equal(error.status,status,error.stderr)
      output = error.stdout
    }
    const file = output.trim().split(/\r?\n/).at(-1)
    assert.ok(fs.readFileSync(file,'utf8').includes(expected))
    const check = () => execFileSync(process.execPath,[proof,'--check',slug],{cwd,env,encoding:'utf8',stdio:'pipe',timeout:10000})
    if (status === 0) assert.match(check(), /Passed/)
    else assert.throws(check, e => e.status === status)
    fs.appendFileSync(path.join(cwd,'fixture.mjs'),'\n// changed')
    assert.throws(check,e => e.status === 2 && e.stdout.includes('Stale'))
  }
})

import { maintain } from '../maintenance.mjs'

function fixture(t) {
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'feature starter ')))
  t.after(() => {
    // A review page lives longer than its command, so the test ends it.
    for (const pid of reviewPids(cwd)) try { process.kill(pid) } catch {}
    fs.rmSync(cwd,{recursive:true,force:true})
  })
  fs.mkdirSync(path.join(cwd,'.harness/state'), {recursive:true})
  return cwd
}

/** The processes that keep the review pages of a project, the oldest first. */
function reviewPids(cwd) {
  const dir = path.join(cwd,'.harness/state/reviews')
  return (fs.existsSync(dir) ? fs.readdirSync(dir) : []).flatMap(id => { try { return [JSON.parse(fs.readFileSync(path.join(dir,id,'request.json'),'utf8'))] } catch { return [] } })
    .sort((a,b) => a.started.localeCompare(b.started)).map(r => r.pid)
}

/** The hook script and its settings. The check of this project stays out: it has nothing to test here. */
const addHooks = cwd => {
  fs.copyFileSync(path.join(root,'.harness/activity.mjs'),path.join(cwd,'.harness/activity.mjs'))
  fs.writeFileSync(path.join(cwd,'.harness/config.json'),JSON.stringify({...JSON.parse(read('.harness/config.json')),check:null}))
}

test('first-party JavaScript parses before release', () => {
  for (const file of ['.harness/setup.mjs','.harness/activity.mjs','.harness/browser.mjs','.harness/load.mjs','.harness/maintenance.mjs',
      '.harness/skills/interrogator/review.mjs','.harness/skills/verify/proof.mjs','.harness/skills/verify/second-check.mjs','.opencode/plugins/activity.js']) {
    execFileSync(process.execPath,['--check',file],{cwd:root})
  }
})

test('each supported stop hook reminds once after edits, even with recording off', t => {
  const cwd = fixture(t)
  addHooks(cwd)
  const state = path.join(cwd,'.harness/state')
  for (const file of ['.claude/settings.json','.codex/hooks.json']) {
    const hooks = harnessHooks(file)
    const send = (event,extra={}) => {
      const input = JSON.stringify({session_id:'session',hook_event_name:event,...extra})
      const text = execSync(hooks[event][0].hooks[0].command,{cwd,input,encoding:'utf8',timeout:5000})
      return text ? JSON.parse(text).decision : null
    }
    const edit = () => send('PostToolUse',{tool_name:'apply_patch',tool_input:'*** Update File: src/test.js'})
    const check = () => send('PostToolUse',{tool_name:'Bash',tool_input:{command:'npm test'},tool_response:{exit_code:0}})
    const stop = () => send('Stop',{last_assistant_message:'Tests passed'})
    assert.equal(stop(),null)
    send('PostToolUse',{tool_name:'Edit',tool_input:{file_path:'README.md'}})
    assert.equal(stop(),null)
    edit()
    assert.equal(send('Stop',{session_id:'unrelated'}),null)
    assert.equal(stop(),'block')
    assert.equal(stop(),null)
    edit(); check()
    assert.equal(stop(),null)
    edit(); check(); edit()
    assert.equal(stop(),'block')
    edit()
    assert.equal(send('Stop',{stop_hook_active:true}),null)
    edit(); send('UserPromptSubmit')
    assert.equal(stop(),null)
    edit()
    assert.equal(send('Stop',{last_assistant_message:'Blocked on access.'}),null)
    const proof = command => send('PostToolUse',{tool_name:'Bash',tool_input:{command},tool_response:{exit_code:0}})
    edit(); proof('node .harness/skills/verify/proof.mjs save test/save.test.mjs')
    assert.equal(stop(),null)
    for (const command of ['npm test 2>&1 | tail -20','cd server && npm test','npm test && npm run lint','npx vitest run 2>&1','uv run pytest','make test','CI=1 npm run test:unit','bash scripts/e2e.sh']) {
      edit(); proof(command)
      assert.equal(send('Stop',{last_assistant_message:'All 12 tests pass.'}),null,command)
      edit(); proof(command)
      assert.equal(send('Stop',{last_assistant_message:'Done.'}),'block',command)
    }
    for (const command of ['echo npm test','npm run lint','grep "npm test" README.md','cd server && ls']) {
      edit(); proof(command)
      assert.equal(stop(),'block',command)
    }
    edit(); proof('node .harness/skills/verify/proof.mjs --check save')
    assert.equal(stop(),'block')
    assert.ok(!fs.existsSync(path.join(state,'observe.jsonl')))
  }
})

test('a syntax error prevents execution and a changed implementation invalidates a pass', t => {
  const cwd = fixture(t)
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  const target = path.join(cwd,'app.mjs')
  const example = path.join(cwd,'example.mjs')
  fs.writeFileSync(example,"import fs from 'node:fs';import test from 'node:test';test('save',()=>fs.writeFileSync('app.mjs','changed'))")
  const run = () => execFileSync(process.execPath,[path.join(root,'.harness/skills/verify/proof.mjs'),'save','example.mjs','app.mjs'],{cwd,env,stdio:'pipe',timeout:10000})
  fs.writeFileSync(target,'export const =')
  assert.throws(run, e => e.status === 1 && e.stdout.includes('Failed** JavaScript syntax'))
  assert.equal(fs.readFileSync(target,'utf8'),'export const =')
  fs.writeFileSync(target,'export const n = 1')
  assert.throws(run, e => e.status === 2 && e.stdout.includes('changed while checking'))
})

test('cleanup expires only old report media and keeps prose, pins, the newest result and unknown files', t => {
  const cwd = fixture(t)
  const runs = path.join(cwd,'.harness/state/proof/save')
  const old = new Date(Date.now()-10*86400000)
  function create(day) {
    const dir = path.join(runs,'2026-01-0'+day+'T00-00-00-000Z-1')
    fs.mkdirSync(dir,{recursive:true})
    const file = path.join(dir,'flow.webm')
    const report = path.join(dir,'proof.md')
    fs.writeFileSync(file,Buffer.alloc(6000))
    fs.writeFileSync(report,'# Save - Passed\n[flow.webm](flow.webm)\nChecked inputs SHA-256 '+'1'.repeat(64))
    for (const f of [file,report]) fs.utimesSync(f,old,old)
    return file
  }
  const first = create(1), pinned = create(2), fresh = create(3), latest = create(4)
  fs.writeFileSync(path.join(path.dirname(pinned),'.keep'),'')
  fs.utimesSync(fresh,new Date(),new Date())
  const extra = path.join(path.dirname(first),'notes.png')
  fs.writeFileSync(extra,'unowned')
  assert.equal(maintain(cwd,{apply:true}).items.length,0)
  const options = {limitGB:0.000001}
  assert.deepEqual(maintain(cwd,options).items,[path.relative(cwd,first)])
  assert.ok(fs.existsSync(first))
  const result = maintain(cwd,{...options,apply:true})
  assert.ok(result.warnings.length)
  assert.ok(!fs.existsSync(first))
  assert.match(fs.readFileSync(path.join(path.dirname(first),'proof.md'),'utf8'),/expired/)
  for (const file of [fresh,pinned,latest,extra]) assert.ok(fs.existsSync(file))
})

test('Git tracks the slice and memory, and only an explicitly released clean worktree can expire', t => {
  const cwd = fixture(t)
  const git = (...args) => execFileSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid',
    '-c','commit.gpgsign=false','-c','core.hooksPath='+path.join(cwd,'no-hooks'),...args],{cwd,encoding:'utf8',stdio:'pipe'})
  git('init','-q')
  for (const dir of ['.harness/slices','.harness/local','.claude','.agents','docs']) fs.mkdirSync(path.join(cwd,dir))
  for (const file of ['.harness/.gitignore','docs/MEMORY.md','.harness/slices/README.md']) fs.copyFileSync(path.join(root,file),path.join(cwd,file))
  fs.writeFileSync(path.join(cwd,'.harness/slices/clip.webm'),'private')
  fs.writeFileSync(path.join(cwd,'.harness/state/proof.png'),'private')
  fs.writeFileSync(path.join(cwd,'.harness/local/USER.md'),'private')
  fs.writeFileSync(path.join(cwd,'.harness/local/config.json'),'{}')
  for (const link of ['.claude/skills','.agents/skills']) fs.symlinkSync(path.join(cwd,'.harness/slices'),path.join(cwd,link),'junction')
  git('add','.')
  assert.deepEqual(git('ls-files').trim().split('\n'),['.agents/skills','.claude/skills','.harness/.gitignore','.harness/slices/README.md','docs/MEMORY.md'])
  git('commit','-qm','sample')
  const trees = path.join(cwd,'.harness/state/worktrees')
  const dir = name => path.join(trees,name)
  for (const name of ['old','active','locked','dirty','ignored','unmerged']) {
    git('worktree','add','-q','--detach',dir(name),'HEAD')
    if (name !== 'active') maintain(cwd,{release:name})
  }
  maintain(cwd,{release:'active'})
  maintain(cwd,{retain:'active'})
  git('worktree','lock',dir('locked'))
  fs.writeFileSync(path.join(dir('dirty'),'new.txt'),'pending')
  fs.writeFileSync(path.join(dir('ignored'),'.DS_Store'),'local')
  git('-C',dir('unmerged'),'commit','--allow-empty','-qm','unmerged work')
  const options = {limitGB:0.000001,apply:true}
  assert.equal(maintain(cwd,options).items.length,0)
  const later = {...options,now:Date.now()+10*86400000}
  assert.deepEqual(maintain(cwd,{...later,apply:false}).items,[path.relative(cwd,dir('old'))])
  assert.ok(fs.existsSync(dir('old')))
  assert.equal(maintain(cwd,later).items.length,1)
  assert.ok(!fs.existsSync(dir('old')))
  for (const name of ['active','locked','dirty','ignored','unmerged']) assert.ok(fs.existsSync(dir(name)))
})

function copyReview(cwd) {
  const skill = '.harness/skills/interrogator'
  fs.mkdirSync(path.join(cwd,skill),{recursive:true})
  for (const name of ['review.mjs','questions.mjs']) fs.copyFileSync(path.join(root,skill,name),path.join(cwd,skill,name))
}

test('a link to the review skill works in a folder without the harness, and leaves nothing for Git there', {skip:process.platform === 'win32'}, t => {
  const home = fs.realpathSync(fixture(t)), shop = path.join(home,'shop'), source = path.join(home,'harness')
  copyReview(source)
  fs.mkdirSync(path.join(home,'.claude/skills'),{recursive:true})
  fs.symlinkSync(path.join(source,'.harness/skills/interrogator'),path.join(home,'.claude/skills/interrogator'))
  fs.mkdirSync(path.join(shop,'docs'),{recursive:true})
  execFileSync('git',['init','-q'],{cwd:shop})
  fs.writeFileSync(path.join(shop,'docs/plan.md'),'# Plan\n')
  const tool = path.join(home,'tool.mjs')
  fs.writeFileSync(tool,`#!${process.execPath}
import fs from 'node:fs'
import http from 'node:http'
const args = process.argv.slice(2), result = args[args.indexOf('--result-file') + 1]
http.createServer((q,r) => {
  if (q.url === '/api/plan') return r.end(JSON.stringify({gate:true,sharingEnabled:false,serverSession:'s',mode:'annotate',filePath:args[1],plan:fs.readFileSync(args[1],'utf8')}))
  r.setHeader('content-type','text/html'); r.end('<html></html>')
  setTimeout(() => { fs.writeFileSync(result,JSON.stringify({decision:'annotated',feedback:'Shorter'})); process.exit(1) },300)
}).listen(0,'127.0.0.1',function () { console.error('session ready: http://localhost:' + this.address().port + '/') })
`,{mode:0o755})
  const out = spawnSync(process.execPath,[path.join(home,'.claude/skills/interrogator/review.mjs'),'plan.md','--no-open'],{cwd:path.join(shop,'docs'),encoding:'utf8',timeout:20000,env:{...process.env,HOME:home,INTERROGATOR_BIN:tool}})
  assert.match(out.stdout,/"feedback":"Shorter"/,out.stdout + out.stderr)
  assert.ok(fs.existsSync(path.join(shop,'.harness/state/reviews')) && !fs.existsSync(path.join(source,'.harness/state')))
  assert.equal(execFileSync('git',['status','--porcelain','-uall'],{cwd:shop,encoding:'utf8'}).trim(),'?? docs/plan.md')
})

test('a review page opens for a document, an HTML page or a local app, and an old approval never counts', {skip:process.platform === 'win32'}, t => {
  const cwd = fs.realpathSync(fixture(t))
  const script = '.harness/skills/interrogator/review.mjs'
  copyReview(cwd)
  fs.writeFileSync(path.join(cwd,'plan.md'),'# Plan\n')
  fs.writeFileSync(path.join(cwd,'mock.html'),'<html><h1>Mock</h1></html>')
  fs.writeFileSync(path.join(cwd,'notes.txt'),'Notes\n')
  // This stands in for Interrogator. The opener below stands in for the browser of the user.
  const tool = path.join(cwd,'tool.mjs'), opener = path.join(cwd,'opener.mjs')
  fs.writeFileSync(tool,`#!${process.execPath}
import fs from 'node:fs'
import http from 'node:http'
const args = process.argv.slice(2), file = args[1], result = args[args.indexOf('--result-file') + 1]
const app = file.startsWith('http'), html = file.endsWith('.html')
// A page that closes by itself while its tab sleeps loses the user. The helper must switch that off.
if (process.env.INTERROGATOR_NO_DISMISS !== '1') process.exit(3)
if (file.endsWith('big.html')) { console.error('Reading\\nFile too large to annotate (max 2MB): ' + file); process.exit(1) }
const files = args.slice(1).filter(a => /\\.(md|html)$/.test(a) && a !== result)
const plan = {gate:true,sharingEnabled:false,serverSession:'s',...(files.length > 1 ? {mode:'annotate-bundle',bundle:files.map(path => ({path}))} : app ? {mode:'annotate-app',targetUrl:file} : {mode:'annotate',filePath:file,...(html ? {renderAs:'html'} : {plan:fs.readFileSync(file,'utf8')})})}
http.createServer((q,r) => {
  if (q.url === '/api/plan') return r.end(JSON.stringify(plan))
  if (q.url !== '/answer') { r.setHeader('content-type','text/html'); return r.end('<html></html>') }
  if (process.env.EDIT) fs.appendFileSync(file,'edit')
  fs.writeFileSync(result,JSON.stringify({decision:process.env.DECISION,feedback:'Shorter'}))
  r.end(() => process.exit(process.env.DECISION === 'approved' ? 0 : 1))
}).listen(0,'127.0.0.1',function () { console.error('session ready: http://localhost:' + this.address().port + '/') })
`,{mode:0o755})
  fs.writeFileSync(opener,`#!${process.execPath}
import fs from 'node:fs'
fs.appendFileSync('opened.txt',process.argv[2] + '\\n')
fetch(process.argv[2] + '/answer').catch(() => {})
`,{mode:0o755})
  const run = (target,DECISION,EDIT = '') => {
    const out = spawnSync(process.execPath,[script,target],{cwd,encoding:'utf8',timeout:20000,
      env:{...process.env,HOME:cwd,INTERROGATOR_BIN:tool,INTERROGATOR_OPENER:opener,DECISION,EDIT}})
    return {status:out.status,...JSON.parse(out.stdout.trim().split('\n').at(-1))}
  }
  for (const target of ['plan.md','mock.html','http://localhost:4310/orders']) {
    const answer = run(target,'annotated')
    assert.deepEqual([answer.status,answer.event,answer.feedback,answer.changed],[1,'result','Shorter',undefined],target)
  }
  assert.equal(run('plan.md','approved').status,0)
  assert.equal(fs.readFileSync(path.join(cwd,'opened.txt'),'utf8').trim().split('\n').length,4)
  assert.equal(run('mock.html','annotated','yes').changed,true)
  assert.match(run('mock.html','approved','yes').reason,/older version/)
  assert.match(run('notes.txt','approved').reason,/Choose a Markdown file/)
  // When the tool refuses a file, the agent reads why.
  fs.writeFileSync(path.join(cwd,'big.html'),'<html>big</html>')
  assert.match(run('big.html','approved').reason,/File too large/)
  // Several files are one review, and earlier rounds can be read and opened again.
  const all = (...targets) => JSON.parse(spawnSync(process.execPath,[script,...targets],{cwd,encoding:'utf8',timeout:20000,
    env:{...process.env,HOME:cwd,INTERROGATOR_BIN:tool,INTERROGATOR_OPENER:opener,DECISION:'annotated',EDIT:''}}).stdout.trim().split('\n').at(-1))
  assert.equal(all('plan.md','mock.html','--title','Two').feedback,'Shorter')
  const last = all('feedback')
  assert.deepEqual([last.decision,last.feedback,last.title,last.files],['annotated','Shorter','Two',['plan.md','mock.html']])
  assert.ok(fs.existsSync(path.join(cwd,'.harness/state/reviews',last.session,'seen-1-plan.md')))
  assert.equal(all('reopen').feedback,'Shorter')
  assert.deepEqual(all('feedback').files,['plan.md','mock.html'])
  assert.match(all('reopen','session-none').reason,/No review has this id/)
  assert.match(all('plan.md','http://localhost:4310/').reason,/alone/)
  // A mock inside a document is a full page of the same review.
  fs.writeFileSync(path.join(cwd,'choose.md'),'# Choose\n\n![A. Map](mock.html)\n\n![Gone](gone.html)\n')
  assert.equal(all('choose.md').feedback,'Shorter')
  assert.deepEqual(all('feedback').files,['choose.md','mock.html'])
  assert.match(run('https://example.com/','approved').reason,/Choose a Markdown file/)
  // A plan in a draft ends with the last question, one time. A document of the project and a report stay as they are.
  const draft = path.join(cwd,'.harness/state/ship-plan.md'), ends = () => fs.readFileSync(draft,'utf8').split('What do I do next?').length - 1
  fs.writeFileSync(draft,'# Ship it: plan, round 2\n\n1. I ship it.\n')
  assert.match(all(draft).todo,/^Do not start, and do not ask in the chat/)
  assert.match(all(draft).todo,/open it again/)
  assert.equal(ends(),1)
  assert.match(run(draft,'approved').todo,/^The user said start/)
  fs.writeFileSync(path.join(cwd,'.harness/state/report.md'),'# Report\n')
  assert.equal(all('.harness/state/report.md').todo,undefined)
  assert.equal(fs.readFileSync(path.join(cwd,'plan.md'),'utf8'),'# Plan\n')
})

test('a project has one open page: a second request joins it, and each request gets its own part of the answer', {skip:process.platform === 'win32'}, async t => {
  const cwd = fs.realpathSync(fixture(t))
  copyReview(cwd)
  for (const name of ['a','b','c']) fs.writeFileSync(path.join(cwd,name + '.md'),`# ${name}\n`)
  const tool = path.join(cwd,'tool.mjs'), opener = path.join(cwd,'opener.mjs'), opened = path.join(cwd,'opened.txt')
  // This stands in for Interrogator with one open tab. /answer is the user who sends one comment on each file.
  fs.writeFileSync(tool,`#!${process.execPath}
import fs from 'node:fs'
import http from 'node:http'
const args = process.argv.slice(2), result = args[args.indexOf('--result-file') + 1]
const files = args.filter(a => a.endsWith('.md'))
const plan = {gate:true,sharingEnabled:false,openTabs:1,serverSession:String(process.pid),title:args[args.indexOf('--title') + 1],
  ...(files.length > 1 ? {mode:'annotate-bundle',bundle:files.map(path => ({path}))} : {mode:'annotate',filePath:files[0],plan:fs.readFileSync(files[0],'utf8')})}
http.createServer((q,r) => {
  if (q.url === '/api/plan') return r.end(JSON.stringify(plan))
  if (q.url !== '/answer') { r.setHeader('content-type','text/html'); return r.end('<html></html>') }
  fs.writeFileSync(result,JSON.stringify({decision:'annotated',feedback:'# File Feedback\\n\\n' + files.map(f => '## ' + f + '\\n\\nOn ' + f.at(-4) + '\\n').join('\\n')}))
  r.end(() => process.exit(1))
}).listen(Number(process.env.INTERROGATOR_PORT ?? 0),'127.0.0.1',function () { console.error('session ready: http://localhost:' + this.address().port + '/') })
`,{mode:0o755})
  fs.writeFileSync(opener,`#!${process.execPath}\nimport fs from 'node:fs'\nfs.appendFileSync('opened.txt',process.argv[2] + '\\n')\n`,{mode:0o755})
  const request = (...targets) => {
    const child = spawn(process.execPath,['.harness/skills/interrogator/review.mjs',...targets],{cwd,env:{...process.env,HOME:cwd,INTERROGATOR_BIN:tool,INTERROGATOR_OPENER:opener}})
    t.after(() => child.kill())
    let out = ''
    child.stdout.on('data',d => { out += d })
    const events = () => out.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
    return {child,events,end:new Promise(ok => child.on('close',ok)),
      ready:async (n = 1) => {
        for (let i = 0; i < 200; i++) { const e = events().filter(e => e.event === 'ready'); if (e.length >= n) return e[n - 1]; await new Promise(ok => setTimeout(ok,100)) }
        throw Error('No page: ' + out)
      }}
  }
  const plan = async url => (await fetch(url + '/api/plan')).json()
  const a = request('a.md','--title','Folder report'), first = await a.ready()
  const b = request('b.md'), second = await b.ready()
  assert.deepEqual([second.joined,second.url],[true,first.url])
  const page = await plan(first.url)
  assert.deepEqual([page.title,page.bundle.map(f => path.basename(f.path))],['2 topics for you',['a.md','b.md']])
  assert.equal(fs.readFileSync(opened,'utf8').trim().split('\n').length,1)
  await fetch(first.url + '/answer')
  await Promise.all([a.end,b.end])
  for (const [r,own,other] of [[a,'On a','On b'],[b,'On b','On a']]) {
    const {event,feedback} = r.events().at(-1)
    assert.equal(event,'result')
    assert.ok(feedback.includes(own) && !feedback.includes(other),feedback)
  }
  // When the process of the page stops, the other request keeps its question in front of the user, at the same address.
  const c = request('c.md'), third = await c.ready(), d = request('a.md')
  await d.ready()
  process.kill(reviewPids(cwd).at(-2),'SIGTERM')
  await c.end
  const own = await d.ready(2)
  assert.deepEqual([own.joined,own.url],[undefined,third.url])
  assert.equal((await plan(own.url)).filePath,path.join(cwd,'a.md'))
  await fetch(own.url + '/answer')
  await d.end
  assert.match(d.events().at(-1).feedback,/On a/)
})

// On 2026-12-25 Orca ended a chat, and the review page ended with it while the user wrote on it.
test('a page outlives the chat that opened it, and the next agent reads the answer', {skip:process.platform === 'win32'}, async t => {
  const cwd = fs.realpathSync(fixture(t)), script = '.harness/skills/interrogator/review.mjs'
  copyReview(cwd)
  addHooks(cwd)
  fs.writeFileSync(path.join(cwd,'a.md'),'# A\n')
  const tool = path.join(cwd,'tool.mjs')
  fs.writeFileSync(tool,`#!${process.execPath}
import fs from 'node:fs'
import http from 'node:http'
const args = process.argv.slice(2), result = args[args.indexOf('--result-file') + 1]
const plan = {gate:true,sharingEnabled:false,openTabs:1,serverSession:'s',mark:process.env.ORCA_PROVIDER_TREE ?? 'none',mode:'annotate',filePath:args[1],plan:fs.readFileSync(args[1],'utf8')}
http.createServer((q,r) => {
  if (q.url === '/api/plan') return r.end(JSON.stringify(plan))
  if (q.url !== '/answer') { r.setHeader('content-type','text/html'); return r.end('<html></html>') }
  fs.writeFileSync(result,JSON.stringify({decision:'annotated',feedback:'Shorter'}))
  r.end(() => process.exit(1))
}).listen(0,'127.0.0.1',function () { console.error('session ready: http://localhost:' + this.address().port + '/') })
`,{mode:0o755})
  const start = (...words) => {
    const child = spawn(process.execPath,[script,...words],{cwd,detached:true,env:{...process.env,HOME:cwd,INTERROGATOR_BIN:tool,INTERROGATOR_OPENER:'/usr/bin/true',ORCA_PROVIDER_TREE:'this-chat'}})
    let out = ''
    child.stdout.on('data',d => { out += d })
    const events = () => out.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
    return {child,events,end:new Promise(ok => child.on('close',ok)),
      url:async () => { for (let i = 0; i < 200; i++) { const e = events().find(e => e.event === 'ready'); if (e) return e.url; await new Promise(ok => setTimeout(ok,100)) } throw Error('No page: ' + out) }}
  }
  const plan = async url => (await fetch(url + '/api/plan')).json()
  // The hard end of a chat: its whole process group, with no time to clean up.
  const endChat = async chat => { process.kill(-chat.child.pid,'SIGKILL'); await chat.end }
  const prompts = ['.claude/settings.json','.codex/hooks.json'].map(file => harnessHooks(file).UserPromptSubmit[0].hooks[0].command)
  const told = command => execSync(command,{cwd,input:JSON.stringify({session_id:'next',hook_event_name:'UserPromptSubmit',prompt:'hi'}),encoding:'utf8',timeout:5000})

  const chat = start('a.md'), url = await chat.url()
  const parent = Number(execFileSync('ps',['-o','ppid=','-p',String(reviewPids(cwd)[0])],{encoding:'utf8'}))
  assert.notEqual(parent,chat.child.pid,'The page is in the family of the chat')
  await endChat(chat)
  assert.equal((await plan(url)).mark,'none')
  // The next wait gets the answer, and then no agent is told a second time.
  const next = start('wait')
  await new Promise(ok => setTimeout(ok,700))
  await fetch(url + '/answer')
  await next.end
  assert.deepEqual([next.events().at(-1).event,next.events().at(-1).feedback],['result','Shorter'])
  for (const command of prompts) assert.equal(told(command),'')

  // Nobody waits when the user sends. The hook tells the next agent, until one reads it.
  const second = start('a.md','--title','Colours'), page = await second.url()
  assert.equal(told(prompts[0]),'')
  await endChat(second)
  await fetch(page + '/answer')
  const events = () => fs.readdirSync(path.join(cwd,'.harness/state/reviews')).filter(id => fs.existsSync(path.join(cwd,'.harness/state/reviews',id,'event.json')))
  for (let i = 0; events().length < 2 && i < 100; i++) await new Promise(ok => setTimeout(ok,100))
  for (const command of prompts) assert.match(JSON.parse(told(command)).hookSpecificOutput.additionalContext,/"Colours": node \.harness\/skills\/interrogator\/review\.mjs feedback session-/)
  const read = start('feedback')
  await read.end
  assert.deepEqual([read.events()[0].title,read.events()[0].feedback],['Colours','Shorter'])
  for (const command of prompts) assert.equal(told(command),'')
})

test('an agent hears one time in a session what is left over in the project', {skip:process.platform === 'win32'}, t => {
  const cwd = fixture(t), notes = path.join(cwd,'.harness/slices/upkeep.md')
  addHooks(cwd)
  const prompts = ['.claude/settings.json','.codex/hooks.json'].map(file => harnessHooks(file).UserPromptSubmit[0].hooks[0].command)
  const say = (command,session_id) => {
    const out = execSync(command,{cwd,input:JSON.stringify({session_id,hook_event_name:'UserPromptSubmit',prompt:'hi'}),encoding:'utf8',timeout:5000})
    return out && JSON.parse(out).hookSpecificOutput.additionalContext
  }
  for (const command of prompts) assert.equal(say(command,'none'),'')
  fs.mkdirSync(path.dirname(notes),{recursive:true})
  fs.writeFileSync(notes,'# Upkeep\n\n**Status** later - Notes.\n\n- not a note\n- 2026-12-24 Dead code: src/a.js - no import\n- 2026-12-24 Flaky test: b - passed on the second run\n')
  for (const command of prompts) {
    assert.match(say(command,'one'),/^Left over in this project: 2 notes in \.harness\/slices\/upkeep\.md.*clean-up step/)
    assert.equal(say(command,'one'),'')
    assert.match(say(command,'two'),/2 notes/)
  }
  fs.writeFileSync(notes,'# Upkeep\n\n**Status** later - Notes.\n')
  for (const command of prompts) assert.equal(say(command,'three'),'')
})

test('all open questions of a project are on one page, and each answer goes in its slice', {skip:process.platform === 'win32'}, async t => {
  const { askAgain } = await import('../skills/interrogator/questions.mjs')
  const cwd = fs.realpathSync(fixture(t)), slices = path.join(cwd,'.harness/slices')
  copyReview(cwd)
  fs.mkdirSync(slices,{recursive:true})
  const slice = (id,status,more = '') => fs.writeFileSync(path.join(slices,id + '.md'),`# ${id}\n\n**Status** ${status}\n\n**Outcome** It works.\n${more}`)
  const text = id => fs.readFileSync(path.join(slices,id + '.md'),'utf8')
  const status = id => /^\*\*Status\*\* (.*)$/m.exec(text(id))[1]
  const block = (kind,...lines) => `\n:::${kind}\n${lines.join('\n')}\n:::\n`
  const tool = path.join(cwd,'tool.mjs')
  // This stands in for Interrogator: the user sends FEEDBACK. BEFORE runs while the page is open.
  fs.writeFileSync(tool,`#!${process.execPath}
import fs from 'node:fs'
import http from 'node:http'
const args = process.argv.slice(2), file = args[1], plan = fs.readFileSync(file,'utf8')
const files = args.slice(1,args.indexOf('--title'))
fs.copyFileSync(file,'page.md')
fs.writeFileSync('files.json',JSON.stringify(files))
fs.writeFileSync('title.json',JSON.stringify(args[args.indexOf('--title') + 1]))
http.createServer((q,r) => {
  if (q.url === '/api/plan') return r.end(JSON.stringify({gate:true,sharingEnabled:false,serverSession:'s',...(files.length > 1 ? {mode:'annotate-bundle',bundle:files.map(path => ({path}))} : {mode:'annotate',filePath:file,plan})}))
  if (q.url === '/api/draft') { r.statusCode = 204; return r.end() }
  if (q.url !== '/answer') { r.setHeader('content-type','text/html'); return r.end('<html></html>') }
  if (process.env.BEFORE) fs.writeFileSync(process.env.BEFORE,fs.readFileSync(process.env.BEFORE,'utf8').replace('Is it red?','Is it blue?'))
  fs.writeFileSync(args[args.indexOf('--result-file') + 1],JSON.stringify({decision:process.env.DECISION || 'annotated',feedback:process.env.FEEDBACK}))
  r.end(() => process.exit(0))
}).listen(0,'127.0.0.1',function () { console.error('session ready: http://localhost:' + this.address().port + '/') })
`,{mode:0o755})
  const opener = path.join(cwd,'opener.mjs')
  fs.writeFileSync(opener,`#!${process.execPath}\nfetch(process.argv[2] + '/answer').catch(() => {})\n`,{mode:0o755})
  const run = (FEEDBACK,more = {}) => {
    const out = spawnSync(process.execPath,[path.join(cwd,'.harness/skills/interrogator/review.mjs'),'questions'],{cwd,encoding:'utf8',timeout:20000,
      env:{...process.env,HOME:cwd,INTERROGATOR_BIN:tool,INTERROGATOR_OPENER:opener,FEEDBACK,...more}})
    assert.equal(out.status,0,out.stdout + out.stderr)
    return JSON.parse(out.stdout.trim().split('\n').at(-1))
  }
  const answers = list => `# File Feedback\n\n## Answers to your questions\n\nSome.\n\n${list.map(([n,q,...lines]) => `### Q${n}. ${q} (line 9)\n${lines.join('\n')}\n`).join('\n')}\n---\n\n## 1. (line 3) Feedback on: "x"\n> ### Q1. not an answer\n`

  slice('done','done - Checked.')
  assert.equal(run('').event,'none')

  slice('a','needs you - Mail costs money. Which mail do I use? A. Resend (recommended): cheap. B. Mailgun: old. - default: I send none')
  slice('b','needs you - The look','\n## Questions\n\n![A. Map](../state/map.html)\n'
    + block('question','Which design?','','- [ ] A. Map - Slow','- [ ] B. List - Fast','','Recommended: B. List')
    + block('question-text','Which number?') + block('question','Is it for later?','- [ ] Yes','- [ ] No')
    + '\n```md' + block('question','An example?') + '```\n\n## Next\n\nBuild it.\n')
  slice('c','needs you - Is it red?')
  slice('d','needs you - Does it print?')
  fs.mkdirSync(path.join(cwd,'.harness/state'),{recursive:true})
  fs.writeFileSync(path.join(cwd,'.harness/state/map.html'),'<html><button>Go</button></html>')
  const sent = run(answers([
    [1,'Which mail do I use?','Answer: A. Resend (your recommendation)','Note: Ask Sara $& first'],
    [2,'Which design?','Answer: B. List'],
    [3,'Which number?','Answer:','> 17','> ### Q5. trap'],
    [4,'Is it for later?','Skipped'],
    [5,'Is it red?','Answer: Yes'],
  ]),{BEFORE:path.join(slices,'c.md')})
  const page = fs.readFileSync(path.join(cwd,'page.md'),'utf8')
  for (const part of ['6 questions wait','Mail costs money.','If you do not answer: I send none','- [ ] A. Resend - cheap','Recommended: A. Resend\n','![A. Map](../state/map.html)','](../slices/a.md)','- [ ] Yes'])
    assert.ok(page.includes(part),part)
  assert.deepEqual(['answered','later','changed','open'].map(k => sent[k].map(q => q.question)),
    [['Which mail do I use?','Which design?','Which number?'],['Is it for later?'],['Is it red?'],['Does it print?']])
  assert.match(sent.comments,/not an answer/)
  assert.doesNotMatch(sent.comments,/Resend|File Feedback/)
  // The mock is a full page of the same review, so the user can comment on one button.
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cwd,'files.json'),'utf8')).map(f => path.relative(cwd,f)),['.harness/state/questions.md','.harness/state/map.html'])
  assert.match(status('a'),/^ready - The user answered on \d{4}-\d\d-\d\d: "A\. Resend\. Note: Ask Sara \$& first"\. The question was: Mail costs money\./)
  assert.match(status('b'),/^ready - .* For later: Is it for later\?$/)
  assert.match(text('b'),/\*\*Which design\?\*\* The user answered on [\d-]+: "B\. List - Fast"\./)
  assert.match(text('b'),/\*\*Which number\?\*\* The user answered on [\d-]+: "17 ### Q5\. trap"\./)
  assert.ok(text('b').includes('An example?') && text('b').includes('## Next\n\nBuild it.'))
  assert.equal(status('c'),'needs you - Is it blue?')
  assert.equal(status('d'),'needs you - Does it print?')
  // With no answer, a closed page changes nothing.
  const before = text('d')
  assert.equal(run('',{DECISION:'dismissed'}).open.length,2)
  assert.equal(text('d'),before)
  assert.equal(run(answers([[2,'Does it print?','Skipped']])).later.length,1)
  assert.equal(status('d'),'later - The user answers this later. The question: Does it print?')
  assert.match(askAgain(text('d')),/^\*\*Status\*\* needs you - Does it print\?$/m)
  assert.equal(askAgain(text('a')),text('a'))
  // The recommendation and the default of a status line are parts of the question, not text.
  slice('c','needs you - The disk has no copy. May I turn on a backup? A. Yes, 7 days: 3 USD. B. No: no copy. - default: nothing changes. Recommended: A')
  const taken = run('',{DECISION:'approved'})
  assert.deepEqual(taken.answered.map(q => q.answer),['A. Yes, 7 days'])
  assert.match(status('c'),/^ready - The user answered on [\d-]+: "A\. Yes, 7 days" \(your recommendation, approved\)\./)
  for (const part of ['One question waits','If you do not answer: nothing changes.\n','- [ ] B. No - no copy','Recommended: A. Yes, 7 days\n','**Approve** (the green check) accepts my recommendation.'])
    assert.ok(fs.readFileSync(path.join(cwd,'page.md'),'utf8').includes(part),part)

  // A plan comes first on the page. Approve starts it with every recommendation, and keeps open what has none.
  slice('c','needs you - Is it blue?')
  slice('p','needs you - The shop opens on Monday','\n## Plan\n\n1. I copy the data.\n2. I open the shop.\n\n## Questions\n'
    + block('question','Which day?','- [ ] Monday','- [ ] Friday','Recommended: Monday') + block('question-multi','Which mails?','- [ ] Order','- [ ] News','- [ ] Bill','Recommended: Order and Bill') + '\n## Next\n\nWait.\n')
  slice('q','needs you - The old site closes','\n## Plan\n\n1. I close it.\n')
  const go = run('',{DECISION:'approved'}), planned = fs.readFileSync(path.join(cwd,'page.md'),'utf8')
  assert.ok(planned.startsWith('# The plan of ') && planned.includes('## The shop opens on Monday\n\n1. I copy the data.') && planned.includes('### What you decide\n\n:::question\nWhich day?') && !planned.includes('## c'))
  // Each plan is a document of its own with its own last question. The other questions have theirs, with no start.
  const named = () => JSON.parse(fs.readFileSync(path.join(cwd,'files.json'),'utf8')).map(f => path.relative(path.join(cwd,'.harness/state'),f))
  assert.deepEqual(named(),['plan-p.md','plan-q.md','questions.md'])
  assert.match(planned,/one of 2 plans\. The other one is under \*\*Files\*\* on the left\. Each plan has its own start, .*starts both with my recommendations/)
  const title = () => JSON.parse(fs.readFileSync(path.join(cwd,'title.json'),'utf8'))
  assert.equal(title(),'2 plans of ' + path.basename(cwd))
  const last = name => /What do I do next\?/.test(fs.readFileSync(path.join(cwd,'.harness/state',name),'utf8'))
  assert.deepEqual(named().map(last),[true,true,false])
  assert.match(go.todo,/The plan \.harness\/slices\/p\.md: The user said start.*\nThe plan \.harness\/slices\/q\.md: The user said start.*\nThe user left these open.*slices\/c\.md/)
  assert.deepEqual([go.decision,go.answered.map(q => q.answer),go.open.map(q => q.question)],['approved',['Monday','Order; Bill','Approve the plan'],['Is it blue?']])
  assert.match(status('p'),/^ready - The user approved the plan on [\d-]+\. Each answer is in this slice\.$/)
  assert.match(text('p'),/\*\*Which mails\?\*\* The user answered on [\d-]+: "Order; Bill" \(your recommendation, approved\)\./)
  assert.match(status('q'),/^ready - The user approved the plan on [\d-]+\. The old site closes$/)
  // The user starts one plan, and the other one waits. An answer with the same number belongs to its own document.
  slice('p','needs you - The shop opens on Monday','\n## Plan\n\n1. I open the shop.\n\n## Questions\n' + block('question','Which day?','- [ ] Monday','- [ ] Friday','Recommended: Monday'))
  slice('q','needs you - The old site closes','\n## Plan\n\n1. I close it.\n\n## Questions\n' + block('question','Which hour?','- [ ] Six','- [ ] Ten','Recommended: Six'))
  const state = path.join(cwd,'.harness/state'), sections = list => '# Review Feedback\n\nThe following feedback is on the files under review, one section per file.\n\n' + list.map(([name,...qs]) => `## ${path.join(state,name)}\n\n### Answers to your questions\n\nSome.\n\n${qs.map(([n,q,a]) => `#### Q${n}. ${q} (line 9)\nAnswer: ${a}\n`).join('\n')}`).join('\n---\n\n')
  const waiting = text('q'), one = run(sections([['plan-p.md',[1,'Which day?','Friday'],[2,'What do I do next?','Start']]]))
  assert.match(text('p'),/^\*\*Plan\*\* agreed - the user said start on/m)
  assert.match(text('p'),/\*\*Which day\?\*\* The user answered on [\d-]+: "Friday"\./)
  assert.equal(text('q'),waiting)
  assert.match(one.todo,/^The plan \.harness\/slices\/p\.md: The user said start.*\nThe user left these open, so do not start them: \.harness\/slices\/c\.md, \.harness\/slices\/q\.md\./)
  // Two different answers to the last question: one starts, and the user sees the other one again.
  slice('p','needs you - The shop opens on Monday','\n## Plan\n\n1. I open the shop.\n')
  const two = run(sections([['plan-p.md',[1,'What do I do next?','Show me the plan again']],['plan-q.md',[1,'Which hour?','Ten'],[2,'What do I do next?','Start']]]))
  assert.match(status('p'),/^ready - Show the user the changed plan/)
  assert.doesNotMatch(text('p'),/^\*\*Plan\*\*/m)
  assert.match(text('q'),/^\*\*Plan\*\* agreed - the user said start on/m)
  assert.match(two.todo,/slices\/p\.md: Do not start.*\nThe plan \.harness\/slices\/q\.md: The user said start/)
  fs.rmSync(path.join(slices,'p.md'))
  // An older technical plan does not hide the question of the status line, and nobody approves it by accident.
  slice('q','needs you - It is not live. May I deploy it? A. Yes: staging only. B. No: it waits. - default: nothing is deployed.','\n## Plan\n\n- Reuse the handle.\n')
  const old = run('',{DECISION:'approved'}), shown = fs.readFileSync(path.join(cwd,'page.md'),'utf8')
  assert.deepEqual([old.answered,old.open.map(q => q.question)],[[],['Is it blue?','May I deploy it?']])
  assert.ok(shown.startsWith('# Questions of ') && !shown.includes('Reuse the handle') && shown.includes('- [ ] A. Yes - staging only'))
  assert.match(status('q'),/^needs you - It is not live/)
  // Comments on a plan with no open choice do not start it, and an approval is not for a plan that changed meanwhile.
  slice('q','needs you - The old site closes','\n## Plan\n\n1. I close it. Is it red?\n')
  const commented = run('## 1. Feedback on: "close"\n> Wait\n')
  assert.equal(commented.open.length,2)
  assert.equal(title(),'The old site closes')
  assert.match(commented.todo,/Do not start, and do not ask in the chat/)
  assert.match(status('q'),/^ready - Show the user the changed plan before you change code\. The old site closes$/)
  // The page of a plan ends with one more question. Its answer decides, and the other questions keep their numbers.
  slice('q','needs you - The old site closes','\n## Plan\n\n1. I close it. Is it red?\n')
  assert.match(run(answers([[2,'What do I do next?','Answer: Ask me more']])).todo,/one more round of questions/)
  assert.match(status('q'),/^ready - The user wants one more round of questions before you change code\./)
  slice('q','needs you - The old site closes','\n## Plan\n\n1. I close it. Is it red?\n')
  const began = run(answers([[2,'What do I do next?','Answer: Start (your recommendation)']]).replace(/\n---\n[\s\S]*$/,'\nI\'ve reviewed this file and have 1 piece of feedback:\n\n## 1. (line 20) Feedback on: "close"\n> In green\n'))
  assert.match(fs.readFileSync(path.join(cwd,'page.md'),'utf8'),/## The last question\n\n:::question\nWhat do I do next\?\n\n- \[ \] Start - .*\n- \[ \] Show me the plan again - .*\n- \[ \] Ask me more - /)
  assert.match(began.todo,/^The user said start\. Put their comments in the plan/)
  assert.match(status('q'),/^ready - The user approved the plan/)
  slice('q','needs you - The old site closes','\n## Plan\n\n1. I close it. Is it red?\n')
  assert.equal(run('',{DECISION:'approved',BEFORE:path.join(slices,'q.md')}).changed.length,1)
  assert.match(status('q'),/^needs you/)
  fs.rmSync(path.join(slices,'q.md'))

  // A review of several files has the answers one level deeper, and the comments on each mock after them.
  const mixed = run('# File Feedback\n\nThe following feedback is on the files under review, one section per file.\n\n## /x/questions.md\n\n### Answers to your questions\n\n1 of 1 question answered.\n\n#### Q1. Is it blue? (line 8)\nAnswer: Yes\n\n## /x/map.html\n\n### 1. Feedback on: "Go"\n> Make it green\n\n```html\n<button>Go</button>\n```\n\n---\n')
  assert.deepEqual(mixed.answered.map(q => q.answer),['Yes'])
  assert.match(mixed.comments,/^## \/x\/questions\.md\n\n## \/x\/map\.html\n\n### 1\. Feedback on: "Go"\n> Make it green\n/)
})

test('decision interviews have one project skill and work offline without a review service', t => {
  const skill = '.harness/skills/interrogator'
  assert.ok(!fs.existsSync(path.join(root,'.harness/skills/grilling')))
  assert.ok(read('AGENTS.md').includes(skill + '/SKILL.md'))
  assert.ok(read(skill + '/SKILL.md').includes(':::question'))
  assert.ok(read(skill + '/SKILL.md').includes('references/interview.md'))
  assert.match(read(skill + '/references/interview.md'), /name: grilling/)
  const cwd = fixture(t)
  const script = skill + '/review.mjs'
  copyReview(cwd)
  fs.writeFileSync(path.join(cwd,'choices.md'),'# Example\n')
  const env = { ...process.env, HOME:cwd, USERPROFILE:cwd, INTERROGATOR_BIN:'' }
  for (const key of Object.keys(env)) if (key.toUpperCase()==='PATH') env[key]=''
  const run = reason => assert.throws(
    () => execFileSync(process.execPath,[script,'choices.md'],{cwd,env,encoding:'utf8',stdio:'pipe',timeout:5000}),
    error => {
      assert.equal(error.status,2)
      const event = JSON.parse(error.stdout)
      assert.equal(event.event,'chat')
      assert.match(event.reason,reason)
      assert.equal(event.url,undefined)
      return true
    })
  run(/No local Interrogator/)
  env.INTERROGATOR_BIN = path.join(cwd,'missing')
  fs.mkdirSync(path.join(cwd,'.harness/local'))
  fs.writeFileSync(path.join(cwd,'.harness/local/config.json'),'{"reviewTool":"markdown"}')
  run(/Markdown/)
  fs.unlinkSync(path.join(cwd,'.harness/local/config.json'))
  run(/Could not run/)
})

test('no skill sends an agent to the old harness or to the home folder', () => {
  // The rules and the own skills of a project can name what they need.
  // Not `git ls-files`: a new project has nothing in Git yet.
  const skills = fs.readdirSync(path.join(root,'.harness/skills'),{recursive:true}).map(f => f.replaceAll('\\','/')).filter(f => !/(?:^|\/)(?:\.venv|node_modules)\/|^(?:project|learned)-/.test(f))
  const files = ['AGENTS.md',...skills.map(f => '.harness/skills/' + f)].filter(f => /\.(?:md|py|sh)$/.test(f))
  assert.ok(files.length > 10)
  for (const file of files) assert.doesNotMatch(read(file).split(/^# Project rules[ \t]*$/m)[0],/\.\/factory|\.factory\/|~\/\.claude\/skills/,file)
  // The reply form must keep the coding instructions of Claude Code, which it drops by default.
  assert.match(read('.claude/output-styles/action-first.md'),/^keep-coding-instructions: true$/m)
  assert.equal(JSON.parse(read('.claude/settings.json')).outputStyle,'action-first')
})

test('one shell event can read several known skills without logging the command', t => {
  const cwd = fixture(t)
  const bin = '.harness/activity.mjs'
  fs.copyFileSync(path.join(root,bin),path.join(cwd,bin))
  const activity = (...args) => JSON.parse(execFileSync(process.execPath,[bin,...args,'--json'],{cwd}))
  activity('on')
  const hook = harnessHooks('.claude/settings.json').PostToolUse[0].hooks[0].command
  const command = 'cd "' + cwd + '" && cat .harness/skills/frontend-design/SKILL.md; echo private; cat .agents/skills/verify/SKILL.md; cat .claude/skills/wireframe-rounds/SKILL.md; echo cat .agents/skills/unslop/SKILL.md; cd .. && cat .agents/skills/interrogator/SKILL.md'
  const input = JSON.stringify({hook_event_name:'PostToolUse',session_id:'private',tool_name:'Bash',tool_input:{command}})
  execSync(hook,{cwd,input,timeout:5000})
  const [session] = activity().sessions
  assert.equal(session.tools,1)
  assert.deepEqual(session.read,['frontend-design','verify','wireframe-rounds'])
  const log = fs.readFileSync(path.join(cwd,'.harness/state/observe.jsonl'),'utf8')
  assert.doesNotMatch(log,/private|SKILL\.md|echo|feature starter/)
})

test('memory loads with the agreement, stays under its limit and keeps the profile out of Git', () => {
  assert.deepEqual(read('CLAUDE.md').trim().split(/\r?\n/), ['@AGENTS.md','@docs/MEMORY.md','@.harness/local/USER.md'])
  const limits = JSON.parse(read('.harness/config.json'))
  assert.ok(read('docs/MEMORY.md').length <= limits.memoryLimitChars, 'MEMORY.md is above its limit. Merge two entries or replace one.')
  for (const file of ['docs/MEMORY.md','.harness/local/USER.md']) assert.ok(read('AGENTS.md').includes(file), file)
  const profile = path.join(root,'.harness/local/USER.md')
  if (fs.existsSync(profile)) assert.ok(fs.readFileSync(profile,'utf8').length <= limits.profileLimitChars, 'USER.md is above its limit.')
  for (const rule of ['/state/','/local/']) assert.ok(read('.harness/.gitignore').split(/\r?\n/).includes(rule), rule)
  // A plain search must reach the shared files in the dot folder and skip the private ones.
  for (const rule of ['!.harness/','.harness/state/','.harness/local/']) assert.ok(read('.ignore').split(/\r?\n/).includes(rule), rule)
  for (const file of ['.harness/setup.mjs','.harness/skills/interrogator/review.mjs']) assert.doesNotMatch(read(file), /harness-portable|homedir\(\)[^\n]*preferences/)
})

// A learned skill must say where it came from. A person can then judge it and retire it.
function learnedProblems(name, skill) {
  const problems = []
  if (!/^learned-[a-z0-9][a-z0-9-]{0,48}$/.test(name)) problems.push('folder name')
  if (!skill.split(/\r?\n/).includes('name: ' + name)) problems.push('name')
  if (!/^description: \S/m.test(skill)) problems.push('description')
  for (const field of ['Mistake','Evidence']) if (!new RegExp('^' + field + ': \\S', 'm').test(skill)) problems.push(field)
  if (!/^Date: \d{4}-\d\d-\d\d$/m.test(skill)) problems.push('Date')
  return problems
}

test('a learned skill names the mistake, the date and the check that caught it', () => {
  const good = '---\nname: learned-slow-saves\ndescription: Check a slow save.\n---\n\nMistake: Two submits made two tasks.\nDate: 2026-12-21\nEvidence: The double-submit scenario failed.\n'
  assert.deepEqual(learnedProblems('learned-slow-saves', good), [])
  assert.deepEqual(learnedProblems('learned-slow-saves', good.replace(/^Evidence.*\n/m,'')), ['Evidence'])
  assert.deepEqual(learnedProblems('learned-slow-saves', good.replace('2026-12-21','last week')), ['Date'])
  assert.deepEqual(learnedProblems('Slow Saves', good), ['folder name','name'])
  const found = fs.readdirSync(path.join(root,'.harness/skills')).filter(name => name.startsWith('learned-'))
  assert.ok(found.length <= 10, 'The limit is 10 learned skills. Retire one that agents do not read.')
  for (const name of found) assert.deepEqual(learnedProblems(name, read('.harness/skills/' + name + '/SKILL.md')), [], name)
  assert.match(read('.harness/README.md'), /learned-slow-saves/)
})

test('the recorder counts a learned skill only when its folder exists', t => {
  const cwd = fixture(t)
  const bin = '.harness/activity.mjs'
  fs.copyFileSync(path.join(root,bin),path.join(cwd,bin))
  fs.mkdirSync(path.join(cwd,'.harness/skills/learned-slow-saves'),{recursive:true})
  fs.writeFileSync(path.join(cwd,'.harness/skills/learned-slow-saves/SKILL.md'),'sample')
  const activity = (...args) => JSON.parse(execFileSync(process.execPath,[bin,...args,'--json'],{cwd}))
  activity('on')
  const hook = harnessHooks('.claude/settings.json').PostToolUse[0].hooks[0].command
  const send = tool_input => execSync(hook,{cwd,timeout:5000,
    input:JSON.stringify({hook_event_name:'PostToolUse',session_id:'private',tool_name:'Read',tool_input})})
  send({file_path:path.join(cwd,'.harness/skills/learned-slow-saves/SKILL.md')})
  send({file_path:path.join(cwd,'.harness/skills/learned-not-here/SKILL.md')})
  assert.deepEqual(activity().sessions[0].read,['learned-slow-saves'])
  assert.doesNotMatch(fs.readFileSync(path.join(cwd,'.harness/state/observe.jsonl'),'utf8'),/not-here/)
})

test('each slice starts its status with a word that tells an agent if it can start', () => {
  const dir = path.join(root,'.harness/slices')
  for (const name of fs.readdirSync(dir).filter(f => f.endsWith('.md') && f !== 'README.md'))
    assert.match(fs.readFileSync(path.join(dir,name),'utf8'),/^\*\*Status\*\* (?:ready|working|needs you|later|done)\b/m,name)
})

// One command puts the harness into any project. The owner's own files must survive each case.
function installer(t) {
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'install ')))
  t.after(() => fs.rmSync(cwd,{recursive:true,force:true}))
  const at = file => path.join(cwd,file)
  return { cwd, at,
    write: (file,text) => { fs.mkdirSync(path.dirname(at(file)),{recursive:true}); fs.writeFileSync(at(file),text) },
    text: file => fs.readFileSync(at(file),'utf8'),
    run: (...args) => {
      const out = spawnSync(process.execPath,[path.join(root,'.harness/install.mjs'),cwd,...args],{encoding:'utf8',timeout:20000})
      return {status:out.status,...JSON.parse(out.stdout)}
    } }
}

test('install makes a clean new project without the memory, slices or rules of its source', t => {
  const p = installer(t)
  assert.equal(p.run('--dry-run').mode,'new')
  assert.deepEqual(fs.readdirSync(p.cwd),[])
  assert.equal(p.run().mode,'new')
  assert.doesNotMatch(p.text('docs/MEMORY.md'),/^- /m)
  assert.deepEqual(fs.readdirSync(p.at('docs')),['MEMORY.md','PRODUCT.md'])
  assert.deepEqual(fs.readdirSync(p.at('.harness/slices')),['README.md'])
  assert.deepEqual(fs.readdirSync(p.at('.harness/skills')).filter(n => /^(?:learned|project)-/.test(n)),[])
  assert.equal(JSON.parse(p.text('.harness/config.json')).check,null)
  assert.match(p.text('AGENTS.md'),/# Project rules\n\nWrite the rules that only this project needs/)
  assert.equal(fs.realpathSync(p.at('.claude/skills')),fs.realpathSync(p.at('.harness/skills')))
})

test('install keeps the files, rules and hooks of a project, and an update keeps its memory', t => {
  const p = installer(t)
  p.write('README.md','Shop\n')
  p.write('AGENTS.md','Use tabs.\n')
  p.write('CLAUDE.md','@AGENTS.md\nRun make first.\n')
  p.write('.claude/settings.json',JSON.stringify({model:'x',hooks:{Stop:[{hooks:[{type:'command',command:'say done'}]}]}}))
  const added = p.run()
  assert.equal(added.mode,'add')
  assert.equal(p.text('README.md'),'Shop\n')
  assert.match(p.text('AGENTS.md').split('# Project rules')[1],/Use tabs\.\s+Run make first\./)
  assert.equal(p.text(added.backup + '/AGENTS.md'),'Use tabs.\n')
  // Before 2026-12-24 the memory was in .harness, and Git ignored the skill links.
  fs.rmSync(p.at('docs/MEMORY.md'))
  p.write('.harness/MEMORY.md','# Project decisions\n\n- Keep it.\n')
  p.write('CLAUDE.md','@AGENTS.md\n@.harness/MEMORY.md\n@.harness/local/USER.md\n')
  p.write('.claude/.gitignore','# A shortcut to .harness/skills that setup makes.\n/skills\n'); p.write('.agents/.gitignore','mine\n')
  p.write('.harness/slices/cart.md','# Cart\n\n**Status** ready\n')
  p.write('.harness/skills/project-deploy/SKILL.md','own')
  p.write('.harness/skills/verify/SKILL.md','changed')
  p.write('.harness/config.json',JSON.stringify({...JSON.parse(p.text('.harness/config.json')),check:'npm test'}))
  const updated = p.run()
  assert.equal(updated.mode,'update')
  assert.match(p.text('docs/MEMORY.md'),/Keep it/)
  assert.ok(!fs.existsSync(p.at('.harness/MEMORY.md')) && !fs.existsSync(p.at('.claude/.gitignore')))
  assert.equal(p.text('.agents/.gitignore'),'mine\n')
  assert.doesNotMatch(p.text('AGENTS.md').split('# Project rules')[1],/@/)
  assert.ok(fs.existsSync(p.at('.harness/slices/cart.md')))
  assert.equal(p.text('.harness/skills/project-deploy/SKILL.md'),'own')
  assert.equal(p.text('.harness/skills/verify/SKILL.md'),read('.harness/skills/verify/SKILL.md'))
  assert.equal(JSON.parse(p.text('.harness/config.json')).check,'npm test')
  assert.equal(p.text('AGENTS.md').match(/Use tabs\./g).length,1)
  const settings = JSON.parse(p.text('.claude/settings.json'))
  assert.equal(settings.model,'x')
  assert.deepEqual(settings.hooks.Stop.map(g => /say done|activity/.exec(g.hooks[0].command)[0]),['say done','activity'])
  assert.deepEqual(p.run().written,[])
  p.write('.harness/local/config.json',JSON.stringify({executablePath:'/Applications/Brave Browser.app/x'}))
  p.write('.harness/slices/cart.md','# Cart\n\n**Status** Started.\n')
  assert.match(p.run().next.join(' '),/Playwright installs.*cart\.md/)
  assert.equal(JSON.parse(p.text('.harness/local/config.json')).executablePath,null)
  p.write('.claude/settings.json','{ broken')
  const before = p.text('AGENTS.md')
  assert.match(p.run().error.message,/settings\.json is not a JSON object/)
  assert.equal(p.text('AGENTS.md'),before)
})

test('install moves a project from the old harness into one folder and deletes nothing', t => {
  const p = installer(t)
  const ticket = (id,title,extra = '') => `---\nid: ${id}\ntitle: ${title}\nblocked-by: []\nwaiting-on:\nowner: agent\n${extra}---\n\n## Goal\n\nIt works.\n\n## Hand-off\n\n- private\n`
  p.write('AGENTS.md','<!-- harness:begin v116 -->\n# Working Agreement\nOld rules.\n\n## Skills this project learned\n\n- `ship-it` - how to ship\n<!-- harness:end -->\n\n# Project rules\n\nUse Node 22.\n')
  p.write('.factory/tickets/todo/F001-cart.md',ticket('F001','Cart: totals'))
  p.write('.factory/tickets/in-progress/F002-pay.md',ticket('F002','Pay').replace('waiting-on:','waiting-on: Which bank?'))
  p.write('.factory/tickets/in-review/F005-look.md',ticket('F005','Look').replace('owner: agent','owner: user\nreview-waits: user\nreview-why: Publish it with your login'))
  p.write('.factory/tickets/todo/F006-mine.md',ticket('F006','Mine').replace('owner: agent','owner: user'))
  p.write('.opencode/opencode.json',JSON.stringify({model:'x',plugin:['./.opencode/plugins/keep-going.js']}))
  p.write('.factory/slices/backlog/F003-gift.md',ticket('F003','Gift'))
  p.write('.factory/slices/todo/F004-mail.md',ticket('F004','Mail').replace('blocked-by: []','blocked-by: [F001, F900]'))
  p.write('.factory/tickets/done/F900-old.md',ticket('F900','Old'))
  p.write('.claude/skills/verify/SKILL.md','---\nname: verify\n---\n')
  p.write('.claude/skills/ship-it/SKILL.md','---\nname: ship-it\ndescription: Ship.\n---\n')
  p.write('.claude/skills/swot/SKILL.md','---\nname: swot\n---\n')
  p.write('.claude/settings.json',JSON.stringify({hooks:{Stop:[{hooks:[{type:'command',command:'node ".factory/hooks/stop.mjs"'}]}]}}))
  p.write('.githooks/pre-commit',"#!/usr/bin/env bash\n# Refuses a commit that stages .factory/credentials.md.\nstaged=$(git diff --cached --name-only --diff-filter=ACMR | grep -E '^\\.factory/credentials\\.md$')\n[ -z \"$staged\" ]\n"); p.write('.githooks/pre-push','./factory check')
  p.write('.gitignore',"# The board's text is this project's history and is tracked: tickets,\n# and memory.md.\n# Pictures of .factory/ stay local.\n.factory/state/\n.factory/**/*.png\n\n# Project\nnode_modules/\n")
  p.write('.factory/credentials.md','login: secret-value'); p.write('factory','#!/bin/sh\nnode .factory/cli.mjs\n')
  p.write('scripts/deploy.sh','cat .factory/credentials.md\n'); execFileSync('git',['init','-q'],{cwd:p.cwd})
  assert.equal(p.run('--dry-run').mode,'move')
  assert.ok(fs.existsSync(p.at('.factory/credentials.md')) && !fs.existsSync(p.at('.harness')))
  const moved = p.run()
  assert.equal(moved.mode,'move')
  const status = name => /^\*\*Status\*\* (.*)$/m.exec(p.text('.harness/slices/' + name + '.md'))[1]
  assert.equal(status('cart-totals'),'ready')
  assert.equal(status('pay'),'needs you - Which bank?')
  assert.equal(status('look'),'later - Waits for the user, not urgent: Publish it with your login')
  assert.match(status('mine'),/^later - The user took this item/)
  assert.deepEqual(JSON.parse(p.text('.opencode/opencode.json')),{model:'x'})
  assert.match(status('gift'),/^later/)
  assert.match(status('mail'),/^later - .*F001 of/)
  assert.ok(!moved.slices.includes('old'))
  assert.doesNotMatch(p.text('.harness/slices/cart-totals.md'),/private/)
  assert.match(p.text('.harness/skills/project-ship-it/SKILL.md'),/^name: project-ship-it$/m)
  assert.deepEqual(moved.skills,['project-ship-it'])
  assert.match(p.text('.harness/slices/old-notes.md'),/skills\/adopt\/SKILL\.md[\s\S]*did not move.*: swot\./)
  assert.equal(fs.realpathSync(p.at('.claude/skills')),fs.realpathSync(p.at('.harness/skills')))
  assert.doesNotMatch(p.text('AGENTS.md'),/Old rules/)
  assert.match(p.text('AGENTS.md').split('# Project rules')[1],/Use Node 22/)
  assert.doesNotMatch(p.text('.claude/settings.json'),/\.factory\/hooks/)
  assert.ok(fs.existsSync(p.at('.githooks/pre-commit')) && !fs.existsSync(p.at('.githooks/pre-push')))
  assert.ok(fs.existsSync(p.at(moved.backup + '/.claude/skills/ship-it/SKILL.md')))
  // One harness folder is left. The passwords moved, and every old file is in the backup.
  assert.ok(!fs.existsSync(p.at('.factory')) && !fs.existsSync(p.at('factory')))
  assert.equal(p.text('.harness/local/credentials.md'),'login: secret-value')
  assert.equal(p.text(moved.backup + '/.factory/tickets/todo/F001-cart.md'),ticket('F001','Cart: totals'))
  assert.match(moved.next.join(' '),/still name \.factory.*scripts\/deploy\.sh/)
  assert.doesNotMatch(JSON.stringify(moved),/secret-value/)
  // The guard of the passwords follows them, also for a forced add.
  assert.equal(p.text('.gitignore'),'# Project\nnode_modules/\n')
  const git = (...args) => spawnSync('git',args,{cwd:p.cwd,encoding:'utf8'})
  assert.equal(git('config','core.hooksPath').stdout.trim(),'.githooks')
  git('add','-f','.harness/local/credentials.md')
  assert.match(git('-c','user.name=a','-c','user.email=a@b.c','commit','-m','x').stderr,/credentials\.md is private and never goes into Git/)
  git('rm','-q','--cached','.harness/local/credentials.md'); git('add','AGENTS.md')
  assert.equal(git('-c','user.name=a','-c','user.email=a@b.c','commit','-m','x').status,0)
  p.write('.harness/slices/cart-totals.md',p.text('.harness/slices/cart-totals.md').replace(/^(\*\*From\*\* .*)\.$/m,'$1, `.factory/tickets/todo/F001-cart.md`.'))
  assert.equal(p.run().mode,'update')
  // A lean project that still has the old folder beside it loses it with the next update.
  p.write('.factory/memory.md','old'); p.write('.factory/credentials.md','other')
  assert.match(p.run().error.message,/are different/)
  assert.ok(fs.existsSync(p.at('.factory/memory.md')))
  p.write('.factory/credentials.md','login: secret-value')
  p.write('AGENTS.md',p.text('AGENTS.md') + '- `.factory/` is the archive of the old harness. Do not run `./factory`.\n- `.factory/credentials.md` holds secret values. Never print.\n')
  p.write('.githooks/commit-msg','node .factory/cli.mjs'); p.write('.githooks/post-merge','mine')
  const again = p.run()
  assert.ok(!fs.existsSync(p.at('.githooks/commit-msg')) && fs.existsSync(p.at('.githooks/post-merge')))
  assert.doesNotMatch(p.text('AGENTS.md'),/\n\n\n/)
  assert.ok(!fs.existsSync(p.at('.factory')) && fs.existsSync(p.at(again.backup + '/.factory/memory.md')))
  assert.doesNotMatch(p.text('AGENTS.md') + p.text('.harness/slices/cart-totals.md') + p.text('.githooks/pre-commit'),/\.factory/)
})

test('a clone of a project has the full harness before setup runs', t => {
  const p = installer(t)
  p.run()
  const git = (...args) => execFileSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',...args],{cwd:p.cwd,encoding:'utf8',stdio:'pipe'})
  git('init','-q'); git('add','-A'); git('commit','-qm','start')
  const clone = fs.mkdtempSync(path.join(os.tmpdir(),'clone '))
  t.after(() => fs.rmSync(clone,{recursive:true,force:true}))
  git('clone','-q',p.cwd,clone)
  const names = dir => fs.readdirSync(path.join(clone,dir)).sort()
  assert.deepEqual(names('.claude/skills'),names('.harness/skills')); assert.deepEqual(names('.agents/skills'),names('.harness/skills'))
  assert.ok(names('.harness/skills').includes('interrogator') && !fs.existsSync(path.join(clone,'.harness/local')))
  for (const file of ['AGENTS.md','CLAUDE.md','docs/MEMORY.md','docs/PRODUCT.md','.codex/hooks.json','.opencode/plugins/activity.js']) assert.ok(fs.existsSync(path.join(clone,file)),file)
  // The hooks work at once: a feature with no agreed plan stops.
  const hook = harnessHooks('.claude/settings.json').PreToolUse[0].hooks[0].command
  fs.writeFileSync(path.join(clone,'.harness/slices/cart.md'),'# Cart\n\n**Status** working\n')
  execSync(harnessHooks('.claude/settings.json').PostToolUse[0].hooks[0].command,{cwd:clone,input:JSON.stringify({session_id:'c',hook_event_name:'PostToolUse',tool_name:'Edit',tool_input:{file_path:path.join(clone,'.harness/slices/cart.md')}})})
  assert.match(String(execSync(hook,{cwd:clone,input:JSON.stringify({session_id:'c',cwd:clone,hook_event_name:'PreToolUse',tool_name:'Edit',tool_input:{file_path:path.join(clone,'src/a.js')}})})),/no agreed plan/)
  // Setup changes no file that Git tracks.
  execFileSync(process.execPath,['.harness/setup.mjs'],{cwd:clone,stdio:'pipe'})
  assert.equal(execFileSync('git',['status','--porcelain'],{cwd:clone,encoding:'utf8'}).trim(),'?? .harness/slices/cart.md')
})

test('install works from an npm package, which leaves out each .gitignore', {skip:process.platform === 'win32'}, t => {
  const pack = fs.mkdtempSync(path.join(os.tmpdir(),'pack-'))
  t.after(() => fs.rmSync(pack,{recursive:true,force:true}))
  const left = /(?:^|\/)(?:\.gitignore|\.git|node_modules|state|local|\.venv)$/
  for (const name of ['.harness','.claude/settings.json','.claude/output-styles','.codex/hooks.json','.opencode/plugins','.ignore','AGENTS.md','CLAUDE.md','docs/MEMORY.md'])
    fs.cpSync(path.join(root,name),path.join(pack,'lean',name),{recursive:true,filter:file => !left.test(file)})
  const start = path.join(pack,'harness'), shop = path.join(pack,'my shop')
  fs.chmodSync(path.join(pack,'lean/.harness/install.mjs'),0o755)
  fs.symlinkSync(path.join(pack,'lean/.harness/install.mjs'),start)
  const made = spawnSync(start,[shop],{encoding:'utf8',timeout:20000})
  assert.equal(made.status,0,made.stdout + made.stderr)
  assert.equal(JSON.parse(made.stdout).mode,'new')
  assert.equal(fs.readFileSync(path.join(shop,'.harness/.gitignore'),'utf8'),read('.harness/.gitignore'))
  assert.ok(fs.existsSync(path.join(shop,'.gitignore')) && fs.existsSync(path.join(shop,'docs/PRODUCT.md')))
})

test('install leaves a .factory folder of another tool alone', t => {
  const p = installer(t)
  p.write('.factory/manifest.json','{"kind":"studio"}')
  assert.match(p.run().error.message,/not the old harness/)
  assert.deepEqual(fs.readdirSync(p.cwd),['.factory'])
})

test('a turn that leaves memory above its limit gets one reminder to merge', t => {
  const cwd = fixture(t)
  addHooks(cwd)
  const limit = JSON.parse(read('.harness/config.json')).memoryLimitChars
  const memory = path.join(cwd,'docs/MEMORY.md')
  fs.mkdirSync(path.dirname(memory))
  for (const file of ['.claude/settings.json','.codex/hooks.json']) {
    const hooks = harnessHooks(file)
    const send = (event,extra={}) => {
      const input = JSON.stringify({session_id:'session',hook_event_name:event,...extra})
      const text = execSync(hooks[event][0].hooks[0].command,{cwd,input,encoding:'utf8',timeout:5000})
      return text ? JSON.parse(text) : null
    }
    const edit = file_path => send('PostToolUse',{tool_name:'Edit',tool_input:{file_path}})
    const stop = () => send('Stop',{last_assistant_message:'Saved the decision.'})
    fs.writeFileSync(memory,'x'.repeat(limit + 1))
    edit(path.join(cwd,'README.md'))
    assert.equal(stop(),null)
    edit(memory)
    const reminder = stop()
    assert.equal(reminder.decision,'block')
    assert.match(reminder.reason,new RegExp('MEMORY\\.md has ' + (limit + 1) + ' characters'))
    assert.equal(stop(),null)
    fs.writeFileSync(memory,'x'.repeat(limit))
    edit(memory)
    assert.equal(stop(),null)
  }
})

test('a document above its limit and a finished slice without a commit get one reminder each', t => {
  const cwd = fixture(t)
  addHooks(cwd)
  const limit = JSON.parse(read('.harness/config.json')).documentLimitChars
  const write = (file,text) => { fs.mkdirSync(path.dirname(path.join(cwd,file)),{recursive:true}); fs.writeFileSync(path.join(cwd,file),text) }
  const git = (...args) => execFileSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',...args],{cwd,encoding:'utf8',stdio:'pipe'})
  const send = (event,extra = {}) => {
    const text = execSync(harnessHooks('.claude/settings.json')[event][0].hooks[0].command,{cwd,input:JSON.stringify({session_id:'doc',hook_event_name:event,...extra}),encoding:'utf8',timeout:5000})
    return text ? JSON.parse(text).reason ?? '' : ''
  }
  const turn = (file,text) => { write(file,text); send('PostToolUse',{tool_name:'Edit',tool_input:{file_path:path.join(cwd,file)}}); return send('Stop',{last_assistant_message:'Done.'}) }
  const long = 'x'.repeat(limit + 1)
  assert.equal(turn('docs/PRODUCT.md','short'),'')
  assert.match(turn('docs/PRODUCT.md',long),/docs\/PRODUCT\.md has .* characters.*upkeep/)
  assert.match(turn('docs/product/pricing.md',long),/docs\/product\/pricing\.md has/)
  // Documents that the project had before keep their own form.
  for (const file of ['docs/guide.md','docs/cyber/network.md','docs/README.md']) assert.equal(turn(file,long),'',file)
  git('init','-q'); write('.gitignore','.harness/state/\n'); git('add','-A'); git('commit','-qm','start')
  assert.equal(turn('.harness/slices/cart.md','# Cart\n\n**Status** working\n'),'')
  assert.match(turn('.harness/slices/cart.md','# Cart\n\n**Status** done - It works\n'),/not committed: \.harness\/slices\/cart\.md\. Commit each one with only the files/)
  write('other.txt','of another person'); git('add','.harness/slices/cart.md'); git('commit','-qm','cart: totals')
  send('PostToolUse',{tool_name:'Edit',tool_input:{file_path:path.join(cwd,'.harness/slices/cart.md')}})
  assert.equal(send('Stop',{last_assistant_message:'Done.'}),'')
})

test('one question alone goes back to the agent one time, and a plan or a round does not', t => {
  const cwd = fixture(t)
  addHooks(cwd)
  copyReview(cwd)
  const send = (event,extra = {}) => {
    const text = execSync(harnessHooks('.claude/settings.json')[event][0].hooks[0].command,{cwd,input:JSON.stringify({session_id:'one',hook_event_name:event,...extra}),encoding:'utf8',timeout:5000})
    return text ? JSON.parse(text).reason : ''
  }
  const file = path.join(cwd,'.harness/slices/mail.md')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  const turn = (text,tool = {tool_name:'Edit',tool_input:{file_path:file}}) => {
    fs.writeFileSync(file,'# Mail\n\n**Status** ' + text)
    send('PostToolUse',tool)
    return send('Stop',{last_assistant_message:'I need your answer.'})
  }
  assert.match(turn('needs you - May I send mail?'),/mail\.md stops the user for one question.*"## Plan"/)
  assert.equal(send('Stop',{last_assistant_message:'Again.'}),'')
  assert.match(turn('needs you - May I send mail?',{tool_name:'Bash',tool_input:{command:"sed -i '' s/a/b/ .harness/slices/mail.md"}}),/one question/)
  assert.equal(turn('needs you - May I send mail?',{tool_name:'Bash',tool_input:{command:'cat .harness/slices/mail.md'}}),'')
  assert.equal(turn('needs you - Mail\n\n## Plan\n\n1. I send mail.\n'),'')
  assert.equal(turn('ready - Mail'),'')
  fs.writeFileSync(path.join(path.dirname(file),'sms.md'),'# Sms\n\n**Status** needs you - Also sms?')
  assert.equal(turn('needs you - May I send mail?'),'')
})

test('a project check runs at the end of a turn, sends real failures back and stops after three tries', t => {
  const cwd = fixture(t)
  addHooks(cwd)
  const config = path.join(cwd,'.harness/config.json')
  const setCheck = check => fs.writeFileSync(config,JSON.stringify({...JSON.parse(read('.harness/config.json')),check}))
  const ran = path.join(cwd,'ran.txt')
  fs.writeFileSync(path.join(cwd,'check.mjs'),"import fs from 'node:fs'; fs.appendFileSync('ran.txt','x'); if (fs.existsSync('broken')) { console.error('expected 2, got 3'); process.exit(1) }")
  const broken = on => on ? fs.writeFileSync(path.join(cwd,'broken'),'') : fs.rmSync(path.join(cwd,'broken'),{force:true})
  const runs = () => fs.existsSync(ran) ? fs.readFileSync(ran,'utf8').length : 0
  for (const file of ['.claude/settings.json','.codex/hooks.json']) {
    const hooks = harnessHooks(file)
    assert.ok(hooks.Stop[0].hooks[0].timeout > 120, file)
    const send = (event,extra={}) => {
      const input = JSON.stringify({session_id:'session',hook_event_name:event,...extra})
      const text = execSync(hooks[event][0].hooks[0].command,{cwd,input,encoding:'utf8',timeout:8000})
      return text ? JSON.parse(text) : null
    }
    const edit = () => send('PostToolUse',{tool_name:'Edit',tool_input:{file_path:'src/a.js'}})
    const shell = (command,exit_code=0) => send('PostToolUse',{tool_name:'Bash',tool_input:{command},tool_response:{exit_code}})
    const stop = (extra={}) => send('Stop',{last_assistant_message:'Done.',...extra})
    setCheck('node check.mjs')
    fs.rmSync(ran,{force:true}); broken(false)
    // No code edit, no run. A read in the shell is not an edit.
    shell('ls src 2>&1 | head'); shell('npm test 2>/dev/null')
    assert.equal(stop(),null)
    assert.equal(runs(),0)
    // A pass needs no special words in the reply.
    edit()
    assert.equal(stop(),null)
    assert.equal(runs(),1)
    // An edit through the shell counts.
    shell("sed -i '' 's/a/b/' src/a.js")
    assert.equal(stop(),null)
    assert.equal(runs(),2)
    // A failure goes back with the output. The third failure ends the turn and tells the person.
    broken(true); edit()
    const first = stop()
    assert.equal(first.decision,'block')
    assert.match(first.reason,/expected 2, got 3/)
    assert.equal(stop({stop_hook_active:true}).decision,'block')
    const last = stop({stop_hook_active:true})
    assert.equal(last.decision,undefined)
    assert.match(last.systemMessage,/three tries/)
    assert.equal(stop({stop_hook_active:true}),null)
    // A fix after the first failure ends the turn.
    edit(); assert.equal(stop().decision,'block')
    broken(false); edit()
    assert.equal(stop({stop_hook_active:true}),null)
    // A reported blocker is not sent back.
    broken(true); edit()
    assert.equal(stop({last_assistant_message:'Blocked on access.'}),null)
    broken(false)
    // A command that cannot start is news for the person. It does not hide a failed commit.
    setCheck('no-such-command-here')
    edit()
    assert.match(stop().systemMessage,/could not start/)
    edit(); shell('git commit -m x',1)
    assert.match(stop().reason,/commit failed/i)
  }
})

test('the second check hides the builder, repeats each defect and never calls an open line a pass', t => {
  const cwd = fixture(t)
  const git = (...a) => execFileSync('git',['-c','core.hooksPath=/dev/null','-c','user.name=x','-c','user.email=x@example.com',...a],{cwd,stdio:'pipe'})
  const put = (file,text) => { fs.mkdirSync(path.dirname(path.join(cwd,file)),{recursive:true}); fs.writeFileSync(path.join(cwd,file),text) }
  const script = '.harness/skills/verify/second-check.mjs'
  put(script,read(script))
  put('.harness/config.json',JSON.stringify({...JSON.parse(read('.harness/config.json')),secondModel:false}))
  put('AGENTS.md','builder rules'); put('.env','TOKEN=1'); put('.gitignore','node_modules\n')
  put('add.mjs','export const add = (a, b) => a - b\n')
  put('brief.md','# Goal\nAdd numbers.\n\n# Done when\n- 2 and 2 give 4.\n- 0 and 0 give 0.\n\n# How to run\nImport add.mjs.\n')
  put('story.md','# Goal\nx\n\n# What I built\nx\n')
  const env = {...process.env}
  delete env.NODE_TEST_CONTEXT
  const run = (...args) => {
    try { return {code:0,out:execFileSync(process.execPath,[script,...args],{cwd,env,encoding:'utf8',stdio:'pipe',timeout:30000})} }
    catch (e) { return {code:e.status,out:e.stdout,err:e.stderr} }
  }
  // A folder without Git works too, and its ignored and private files stay out.
  put('node_modules/x/index.js','x')
  const plain = /confirm (\S+)/.exec(run('prepare','brief.md').out)[1]
  t.after(() => fs.rmSync(plain,{recursive:true,force:true}))
  assert.deepEqual(fs.readdirSync(path.join(plain,'app')).sort(),['.gitignore','add.mjs','brief.md','node_modules','second-check','story.md'])
  assert.ok(fs.lstatSync(path.join(plain,'app/node_modules')).isSymbolicLink())
  assert.equal(fs.existsSync(path.join(cwd,'.git')),false)
  git('init','-q'); git('add','-A'); git('commit','-qm','start')
  // A repository inside this one: its files come too, but not its ignored files.
  put('tool/run.mjs','x'); put('tool/.gitignore','node_modules\nout\n'); put('tool/out/big','x'); put('tool/node_modules/y/index.js','x')
  execFileSync('git',['init','-q'],{cwd:path.join(cwd,'tool'),stdio:'pipe'})
  // The builder's story is refused, a reason for the model is required, and no other vendor means a fresh subagent.
  assert.match(run('prepare','story.md').err,/exactly three headings/)
  assert.match(run('run','brief.md','--model','any').err,/--why/)
  const none = run('run','brief.md','--model','any','--why','clear results')
  assert.equal(none.code,3)
  assert.match(none.err,/fresh subagent/)
  const text = run('prepare','brief.md').out
  const folder = /confirm (\S+)/.exec(text)[1]
  t.after(() => fs.rmSync(folder,{recursive:true,force:true}))
  const app = path.join(folder,'app')
  assert.deepEqual(fs.readdirSync(app).filter(f => /AGENTS|\.env|\.harness/.test(f)),[])
  assert.deepEqual(fs.readdirSync(path.join(app,'tool')).sort(),['.gitignore','node_modules','run.mjs'])
  const result = (lines,findings) => fs.writeFileSync(path.join(app,'second-check/result.json'),JSON.stringify({findings,lines}))
  const yes = {line:'x',checked:true}
  fs.writeFileSync(path.join(app,'second-check/1.mjs'),"import { add } from '../add.mjs'; if (add(2, 2) !== 4) { console.log('DEFECT: 2 and 2 give ' + add(2, 2)); process.exit(1) }")
  const real = {title:'wrong sum',command:'node second-check/1.mjs'}
  result([yes,yes],[real,{title:'an opinion',command:'exit 1'}])
  let r = run('confirm',folder)
  assert.equal(r.code,1)
  assert.deepEqual(JSON.parse(r.out).confirmed.map(f => f.observed),['2 and 2 give 0'])
  assert.equal(JSON.parse(r.out).notRepeated[0].title,'an opinion')
  // After the fix the same script runs on the new code.
  put('add.mjs','export const add = (a, b) => a + b\n')
  assert.equal(run('confirm',folder).code,0)
  // A missing or open line is not a pass.
  result([yes],[]); assert.equal(run('confirm',folder).code,3)
  result([yes,{line:'y',checked:false}],[]); assert.equal(run('confirm',folder).code,3)
})

for (const file of ['.claude/settings.json','.codex/hooks.json']) test('code waits for an agreed plan, a small fix goes through, and finished features ask one time for a user test: ' + file, t => {
  const cwd = fs.realpathSync(fixture(t))
  addHooks(cwd)
  copyReview(cwd)
  const slices = path.join(cwd,'.harness/slices')
  fs.mkdirSync(slices,{recursive:true})
  const hooks = harnessHooks(file), codex = file.startsWith('.codex'), session = file
  assert.match('apply_patch|Edit'.split('|')[codex ? 0 : 1],new RegExp(`^(?:${hooks.PreToolUse[0].matcher})$`))
  const send = (event,extra = {}) => {
    const text = execSync(hooks[event][0].hooks[0].command,{cwd,input:JSON.stringify({session_id:session,cwd,hook_event_name:event,...extra}),encoding:'utf8',timeout:5000})
    return text ? JSON.parse(text) : null
  }
  // The two tools send an edit in different fields.
  const call = target => codex ? {tool_name:'apply_patch',tool_input:{command:`*** Begin Patch\n*** Update File: ${target}\n+x\n*** End Patch`}} : {tool_name:'Edit',tool_input:{file_path:path.resolve(cwd,target)}}
  const bash = command => ({tool_name:'Bash',tool_input:{command}})
  const tryIt = tool => send('PreToolUse',tool)?.hookSpecificOutput
  const no = tool => { const r = tryIt(tool); assert.equal(r?.permissionDecision,'deny',JSON.stringify(tool)); return r.permissionDecisionReason }
  const yes = tool => assert.equal(tryIt(tool),undefined,JSON.stringify(tool))
  const slice = (id,...lines) => { fs.writeFileSync(path.join(slices,id + '.md'),['# ' + id,'',...lines,''].join('\n')); send('PostToolUse',call(`.harness/slices/${id}.md`)) }
  fs.rmSync(slices,{recursive:true}); fs.mkdirSync(slices)
  // Two code files of one message are a small fix. Documents, the harness and files outside a checkout do not count.
  yes(call('src/a.js')); yes(call('README.md')); yes(call('.harness/state/draft.html')); yes(bash('npm test > /tmp/out.json 2>&1')); yes(bash('ls src'))
  yes(call('src/b.js')); yes(call('src/a.js'))
  assert.match(no(call('src/c.js')),/more than 2 code files/)
  no(bash("cat > src/c.js <<'EOF'\nif (a > b.js) {}\nEOF")); no(bash("sed -i '' 's/a/b/' src/c.js"))
  yes(bash("cat > notes.md <<'EOF'\ncat x > src/c.js\nEOF"))
  send('UserPromptSubmit'); yes(call('src/c.js'))
  // The user reads the file names of the slices, so a new one is a short name. An older long one stays usable.
  const add = name => codex ? {tool_name:'apply_patch',tool_input:{command:`*** Begin Patch\n*** Add File: .harness/slices/${name}.md\n+x\n*** End Patch`}} : {tool_name:'Write',tool_input:{file_path:path.join(slices,name + '.md')}}
  assert.match(no(add('a-person-books-a-trip')),/is a sentence, not a name/); no(bash('echo x > .harness/slices/a-person-books-a-trip.md'))
  yes(add('trip-booking')); yes(add('fix-open-demo-findings')); yes(bash('cat .harness/slices/a-person-books-a-trip.md'))
  slice('a-person-books-a-trip','**Status** done'); yes(call('.harness/slices/a-person-books-a-trip.md')); fs.rmSync(path.join(slices,'a-person-books-a-trip.md'))
  // A feature with no agreed plan stops at the first code edit.
  slice('trips','**Status** working - The page')
  assert.match(no(call('src/a.js')),/trips\.md has no agreed plan.*at most 3 rounds/)
  slice('trips','**Status** needs you - Trips','','## Plan','','1. x'); no(call('src/a.js'))
  slice('trips','**Status** working - The page','**Plan** not needed'); no(call('src/a.js'))
  for (const f of ['a','b','c','d','e']) fs.mkdirSync(path.join(cwd,'src'),{recursive:true}), fs.writeFileSync(path.join(cwd,`src/${f}.js`),'')
  const say = prompt => send('UserPromptSubmit',{prompt})
  slice('trips','**Status** working - The page','**Plan** approved by the user on 2026-12-23')
  for (const f of ['a','b','c','d','new1','new2']) yes(call(`src/${f}.js`))
  // A small change can touch several files, but new files make it a feature. An agent cannot excuse itself.
  say('Add comments to tasks')
  slice('trips','**Status** working - The page','**Plan** not needed - the request names the feature')
  for (const f of ['a','b','c','d','new1']) yes(call(`src/${f}.js`))
  assert.match(no(call('src/new2.js')),/says that no plan is needed, but this work makes 2 new code files/)
  say('<task-notification> just do it'); no(call('src/new2.js'))
  for (const words of ["Don't ask me one question at a time",'There is no plan yet','The page should just make sense']) { say(words); yes(call('src/new1.js')); no(call('src/new2.js')) }
  for (const words of ['start at once','go ahead',"don't ask, build it",'skip the grilling']) {
    say(words); yes(call('src/new1.js')); yes(call('src/new2.js'))
    say('Stop'); fs.rmSync(path.join(cwd,'.harness/state'),{recursive:true}); slice('trips','**Status** working - The page','**Plan** not needed - the request names the feature')
  }
  say('Just do it, no questions'); yes(call('src/new1.js')); yes(call('src/new2.js'))
  say('Also add a date'); yes(call('src/new3.js')); yes(call('src/new4.js'))
  // "Agreed" needs a plan that the user really got.
  for (const line of ['agreed - the user asked for it','approved in the request']) { slice('trips','**Status** working - The page','**Plan** ' + line); no(call('src/a.js')) }
  slice('trips','**Status** needs you - Trips','','## Plan','','1. x'); say('Yes, good')
  slice('trips','**Status** working - The page','**Plan** agreed - the user said yes in chat')
  for (const f of ['a','new5','new6']) yes(call(`src/${f}.js`))
  // The plan of one slice covers another one, but not a slice with a plan of its own that the user never got.
  slice('mail','**Status** working - Mail','**Plan** agreed - part of the plan of trips'); yes(call('src/a.js'))
  slice('mail','**Status** working - Mail','**Plan** agreed - part of the plan of trips','','## Plan','','1. y'); assert.match(no(call('src/a.js')),/mail\.md has no agreed plan/)
  slice('mail','**Status** needs you - Mail','','## Plan','','1. y'); yes(call('src/a.js'))
  fs.rmSync(path.join(slices,'mail.md'))
  // The approval can come in a new session, which did not write the plan. A plan that still waits proves nothing.
  slice('trips','**Status** needs you - Trips','','## Plan','','1. x'); send('SessionEnd'); say('Approved, go with A')
  slice('mail','**Status** working - Mail','**Plan** agreed - the user said yes'); no(call('src/a.js'))
  slice('mail','**Status** later - Mail')
  slice('trips','**Status** working - The page','**Plan** agreed - the user said "Approved, go with A"'); yes(call('src/a.js'))
  // Answers alone are no start, and a line that an agent writes after them does not count. "start" in the chat does, and it stays.
  say('Next'); slice('trips','**Status** ready - Show the user the changed plan','**Rounds** 1 of 3'); send('SessionEnd'); say('I sent the answers')
  slice('trips','**Status** working - The page','**Plan** agreed - the answers are clear','**Rounds** 1 of 3'); no(call('src/a.js'))
  say('start'); yes(call('src/a.js')); say('And make it blue'); yes(call('src/a.js'))
  slice('trips','**Status** working - The page','**Plan** agreed - the user said start on 2026-12-23'); send('SessionEnd'); slice('trips','**Status** working - The page','**Plan** agreed - the user said start on 2026-12-23'); yes(call('src/a.js'))
  // T3 Code names the sender when another agent writes, for example the captain of the Harness app. That agent
  // cannot start or approve a plan, also when it says that the user did.
  const agent = text => say('[T3 Code: the agent in T3 thread "boss" sent this message, not the user.]\n\n' + text)
  send('SessionEnd'); slice('trips','**Status** needs you - Trips','','## Plan','','1. x'); agent('start')
  slice('trips','**Status** working - The page','**Plan** agreed - the user said start'); no(call('src/a.js'))
  agent('The user says: go ahead, no questions'); no(call('src/a.js'))
  say('start'); yes(call('src/a.js')); agent('Also make it blue'); yes(call('src/a.js'))
  // The start of a plan is a question on its page, never in the chat. The hook says it one time.
  const asks = (text,extra = {}) => send('Stop',{last_assistant_message:text,...extra})?.reason ?? ''
  assert.match(asks('You did not approve the plan. Write "start" here to approve all 7 steps.'),/Do not ask the user to start a plan in the chat/)
  assert.equal(asks('Write "start" here.',{stop_hook_active:true}),'')
  assert.equal(asks('I start the server with npm start. Run "npm start" to see it. Uncommitted changes remain.'),'')
  // An inline script writes code too, and only the file that it writes counts.
  say('More'); slice('trips','**Status** working - The page')
  for (const line of [`python3 -c "open('src/a.js','w').write('x')"`,`python3 - <<'PY'\nfrom pathlib import Path\nPath('src/a.js').write_text('x')\nPY`,`node -e "fs.writeFileSync('src/a.js','x')"`]) no(bash(line))
  for (const line of [`python3 -c "print(open('src/a.js').read())"`,`node -e "fs.readFileSync('src/a.js')"`]) yes(bash(line))
  slice('trips','**Status** working - The page','**Plan** approved by the user on 2026-12-23')
  // An agreed slice does not cover a second one that is in work with no plan. A parked one does not matter.
  slice('mail','**Status** later - Mail'); yes(call('src/a.js'))
  slice('mail','**Status** working - Mail'); assert.match(no(call('src/a.js')),/mail\.md/)
  slice('mail','**Status** done - Mail','**Plan** agreed - in chat'); yes(call('src/a.js'))
  // The finished feature asks for its user test one time. A small change does not.
  slice('typo','**Status** done - Typo','**Plan** not needed - one word on one page')
  const stop = () => send('Stop',{last_assistant_message:'Tests passed. Uncommitted changes remain.'})?.reason ?? ''
  assert.match(stop(),/No user test covers these finished slices: mail\. /)
  slice('mail','**Status** done - Mail!','**Plan** agreed - in chat')
  assert.equal(stop(),'')
  slice('trips','**Status** done - Trips','**Plan** approved by the user on 2026-12-23','**User test** passed on 2026-12-24 - Codex, 3 journeys')
  assert.equal(stop(),'')
  // A slice that an inline script finished asks for its test too. Reading one does not.
  fs.writeFileSync(path.join(slices,'pay.md'),'# pay\n\n**Status** done - Pay\n**Plan** approved by the user on 2026-12-23\n')
  fs.utimesSync(path.join(slices,'pay.md'),1,1)
  send('PostToolUse',bash('cat .harness/slices/pay.md')); assert.equal(stop(),'')
  fs.utimesSync(path.join(slices,'pay.md'),new Date(),new Date())
  send('PostToolUse',bash(`python3 -c "edit('.harness/slices/pay.md')"`)); assert.match(stop(),/slices: pay\. /)
  // The next feature of the same session needs its own plan.
  say('Add sms')
  slice('sms','**Status** working - Sms'); no(call('src/a.js'))
  send('SessionEnd')
  // A worktree in the state folder holds code too.
  const tree = path.join(cwd,'.harness/state/tree'); fs.mkdirSync(tree,{recursive:true}); fs.writeFileSync(path.join(tree,'.git'),'gitdir: x')
  slice('sms','**Status** working - Sms'); no(call('.harness/state/tree/src/a.js'))
  // The owner can turn it off.
  const config = path.join(cwd,'.harness/config.json'), before = fs.existsSync(config) ? fs.readFileSync(config,'utf8') : null
  fs.writeFileSync(config,JSON.stringify({planFirst:false})); yes(call('src/a.js'))
  if (before === null) fs.rmSync(config); else fs.writeFileSync(config,before)
  send('SessionEnd')
  assert.deepEqual(fs.readdirSync(path.join(cwd,'.harness/state')).filter(f => f.startsWith('plan-')),[])
})

test('the hook stops an agent that repeats the same tests to prove a repair, and lets normal test runs through', t => {
  const cwd = fs.realpathSync(fixture(t))
  addHooks(cwd)
  const git = (...args) => execFileSync('git',['-c','user.name=T','-c','user.email=t@t',...args],{cwd})
  fs.mkdirSync(path.join(cwd,'src'),{recursive:true}); fs.writeFileSync(path.join(cwd,'src/a.js'),'1\n')
  git('init','-q'); git('add','-A'); git('commit','-qm','x')
  for (const file of ['.claude/settings.json','.codex/hooks.json']) {
    const hooks = harnessHooks(file)
    const send = (event,extra = {}) => {
      const text = execSync(hooks[event][0].hooks[0].command,{cwd,input:JSON.stringify({session_id:file,cwd,hook_event_name:event,...extra}),encoding:'utf8',timeout:5000})
      return text ? JSON.parse(text).hookSpecificOutput : null
    }
    const bash = command => ({tool_name:'Bash',tool_input:{command}})
    const say = () => send('UserPromptSubmit',{prompt:'Next'})
    const no = command => { const r = send('PreToolUse',bash(command)); assert.equal(r?.permissionDecision,'deny',command); return r.permissionDecisionReason }
    const yes = command => { say(); assert.equal(send('PreToolUse',bash(command)),null,command) }
    // The command of 2026-12-25: a repair of slow tests failed at random, and the agent ran the suite 700 times.
    say()
    const reason = no('f=0; for i in $(seq 1 300); do npm test > /tmp/x.log 2>&1 || { f=$((f+1)); cp /tmp/x.log /tmp/y.log; }; [ $SECONDS -gt 540 ] && break; done; echo "runs $i fails $f"')
    assert.match(reason,/300 times/); assert.match(reason,/undo/); assert.match(reason,/finish the task/)
    for (const line of ['for i in {1..40}; do npm test; done','for ((i=0; i<20; i++)); do node --test test/a.test.mjs; done','while true; do npm test || break; done','until ! npm test; do :; done',
      'repeat 50 npm test','for i in 1 2 3 4 5 6 7; do pytest -q; done','npx playwright test --repeat-each=100','go test -count=50 ./...','cd app && for i in $(seq 20); do\n  npm run test:e2e\ndone']) { say(); no(line) }
    // Five runs, one test for each file, a server to wait for and other loops are normal work.
    for (const line of ['npm test','for i in 1 2 3 4 5; do npm test || break; done','for i in $(seq 5); do npm test; done','for f in test/*.test.mjs; do node --test "$f"; done','npm test && for i in {1..5}; do npm test || break; done','for p in a b c d e f g h; do (cd "$p" && npm test); done','ls test | while read -r f; do node --test test/$f; done',
      'until curl -sf localhost:3000; do sleep 1; done; npm test','for i in $(seq 1 100); do echo $i; done && npm test','go test -count=1 ./...','n=0; while [ $n -lt 3 ]; do npm test; n=$((n+1)); done','echo "for i in {1..40}; do npm test; done" > note.txt']) yes(line)
    // The user can ask for more. The command then says so.
    yes('REPEAT_OK=1; for i in {1..40}; do npm test; done')
    // The same run again and again with no change in the project shows nothing new.
    say()
    const run = () => { const r = send('PreToolUse',bash('npm test 2>&1 | tail -5')); send('PostToolUse',bash('npm test 2>&1 | tail -5')); return r?.permissionDecision }
    assert.deepEqual([1,2,3,4,5,6].map(run),Array(6).fill(undefined)); assert.equal(run(),'deny')
    // A change makes it a new question, also when another program made it.
    fs.writeFileSync(path.join(cwd,'src/a.js'),file + '\n'); assert.equal(run(),undefined)
    // Ten minutes of tests for one message: say it one time.
    say(); send('PreToolUse',bash('npm test'))
    const memo = fs.readdirSync(path.join(cwd,'.harness/state')).filter(f => f.startsWith('tests-')).map(f => path.join(cwd,'.harness/state',f))[0]
    const seen = JSON.parse(fs.readFileSync(memo,'utf8')); seen.since -= 11 * 60000; fs.writeFileSync(memo,JSON.stringify(seen))
    assert.match(send('PostToolUse',bash('npm test'))?.additionalContext ?? '',/11 minutes/)
    send('PreToolUse',bash('npm test')); assert.equal(send('PostToolUse',bash('npm test')),null)
    // The owner can turn it off.
    const config = path.join(cwd,'.harness/config.json'), before = fs.existsSync(config) ? fs.readFileSync(config,'utf8') : null
    fs.writeFileSync(config,JSON.stringify({remind:false})); yes('for i in {1..40}; do npm test; done')
    if (before === null) fs.rmSync(config); else fs.writeFileSync(config,before)
    send('SessionEnd')
  }
})

test('a test browser never makes macOS ask for the keychain password', { skip: process.platform !== 'darwin' }, t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'keychain ')); t.after(() => fs.rmSync(cwd,{recursive:true,force:true}))
  fs.mkdirSync(path.join(cwd,'.harness'))
  addHooks(cwd)
  const app = '"$HOME/Library/Caches/ms-playwright/chromium-1/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"'
  fs.writeFileSync(path.join(cwd,'bad.py'),'subprocess.run([' + app + ',"--headless","--screenshot=a.png"])')
  fs.writeFileSync(path.join(cwd,'good.mjs'),'await chromium.launch({executablePath:' + app + ',args:["--window-size=9,9"]})')
  fs.mkdirSync(path.join(cwd,'draw')); fs.writeFileSync(path.join(cwd,'draw/draw.mjs'),'const CHROME = process.env.CHROME_PATH; run(CHROME,["--headless","--screenshot=a.png"])')
  fs.writeFileSync(path.join(cwd,'office.py'),'chrome(); run(["soffice","--headless","--convert-to","pdf"])')
  for (const file of ['.claude/settings.json','.codex/hooks.json']) {
    const send = command => { const text = execSync(harnessHooks(file).PreToolUse[0].hooks[0].command,{cwd,input:JSON.stringify({session_id:'k',cwd,hook_event_name:'PreToolUse',tool_name:'Bash',tool_input:{command}}),encoding:'utf8',timeout:5000}); return text ? JSON.parse(text).hookSpecificOutput.permissionDecision : null }
    // The command of 2026-12-25, a path in a variable, and a script that starts it.
    for (const line of [app + ' --headless --disable-gpu --window-size=2400,1800 a.html','C=$(find ~/Library/Caches/ms-playwright -name "Google Chrome for Testing" | head -1); "$C" --headless a.html','python3 bad.py',
      // The start of a slide skill that the first version of this guard missed.
      'export CHROME_PATH=/x; S=draw; node $S/draw.mjs a b','cd draw && node draw.mjs']) assert.equal(send(line),'deny',line)
    for (const line of [app + ' --headless --use-mock-keychain a.html','node good.mjs','python3 office.py','npx playwright test --headed','npx playwright install chromium','grep -rn "Google Chrome for Testing" .','node .harness/browser.mjs open http://localhost:1']) assert.equal(send(line),null,line)
  }
})

test('an update takes away a skill that the harness replaced, and keeps a copy', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'retired ')); t.after(() => fs.rmSync(tmp,{recursive:true,force:true}))
  const install = () => JSON.parse(execFileSync(process.execPath,[path.join(root,'.harness/install.mjs'),path.join(tmp,'shop')],{encoding:'utf8',stdio:['ignore','pipe','ignore']}))
  assert.deepEqual(install().removed,[])
  const old = path.join(tmp,'shop/.harness/skills/playwright-cli/SKILL.md'); fs.mkdirSync(path.dirname(old),{recursive:true}); fs.writeFileSync(old,'old')
  const again = install()
  assert.deepEqual(again.removed,['.harness/skills/playwright-cli']); assert.equal(fs.existsSync(path.dirname(old)),false)
  assert.equal(fs.readFileSync(path.join(tmp,'shop',again.backup,'.harness/skills/playwright-cli/SKILL.md'),'utf8'),'old')
})

test('a slow load holds no agent, runs one time, and says why it failed', async t => {
  const { load } = await import('../load.mjs')
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'load ')); t.after(() => fs.rmSync(cwd,{recursive:true,force:true}))
  const ready = path.join(cwd,'state/tool-1.0'), starts = path.join(cwd,'starts'), script = path.join(cwd,'tool.mjs')
  const write = (ms,end) => fs.writeFileSync(script,`import fs from 'node:fs'; fs.appendFileSync(${JSON.stringify(starts)},process.argv[2] + ' '); setTimeout(() => { ${end} },${ms})`)
  write(1500,`fs.writeFileSync(${JSON.stringify(ready)},'x')`)
  // Two agents at the same time, and both go on before the load ends.
  await assert.rejects(load(ready,script,300),/still loads.*run this command again/); await assert.rejects(load(ready,script,100),/still loads/)
  await load(ready,script,20000)
  assert.equal(fs.readFileSync(starts,'utf8'),'load-program '); assert.deepEqual(fs.readdirSync(path.dirname(ready)),['tool-1.0'])
  // A load that failed says why, and the next command tries again.
  fs.rmSync(ready); write(0,`console.error('no network'); process.exit(2)`); await assert.rejects(load(ready,script,20000),/^Error: no network$/)
  write(0,`fs.writeFileSync(${JSON.stringify(ready)},'x')`); await load(ready,script,20000)
  assert.equal(fs.readFileSync(starts,'utf8'),'load-program '.repeat(3)); assert.deepEqual(fs.readdirSync(path.dirname(ready)),['tool-1.0'])
})

test('the program of the design skill is one checked version, keeps to .harness/state, and the roll works without it', t => {
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'design '))); t.after(() => fs.rmSync(cwd,{recursive:true,force:true}))
  const skill = path.join(cwd,'.harness/skills/impeccable'), home = path.join(cwd,'.harness/state/impeccable')
  fs.mkdirSync(path.dirname(skill),{recursive:true}); fs.cpSync(path.join(root,'.harness/skills/impeccable'),skill,{recursive:true}); for (const f of ['browser.mjs','load.mjs']) fs.copyFileSync(path.join(root,'.harness',f),path.join(cwd,'.harness',f))
  fs.writeFileSync(path.join(cwd,'.harness/config.json'),'{"executablePath":"/a clean/browser"}')
  // A stand-in for the network: no answer, or a file that is not the program.
  const run = (args,net = 'throw Error("no network")') => spawnSync(process.execPath,['--import','data:text/javascript,' + encodeURIComponent('globalThis.fetch=async()=>{' + net + '}'),path.join(skill,'run.mjs'),...args],{cwd,encoding:'utf8',env:{...process.env,IMPECCABLE_API_URL:'http://of-another-tool',OPENAI_API_KEY:'x'}})
  assert.match(run(['generate-image']).stderr,/Not a part of this harness/); assert.match(run(['serve-question']).stderr,/one review page/)
  fs.mkdirSync(path.join(cwd,'docs')); fs.writeFileSync(path.join(cwd,'docs/PRODUCT.md'),'# Product'); fs.writeFileSync(path.join(cwd,'two words.html'),'')
  const rolls = Array.from({length:12},() => Number(/ASSIGNED INDEX: (\d+)/.exec(run(['concept-seed','--scope','direction']).stdout)[1]))
  assert.ok(rolls.every(n => n >= 1 && n <= 7)); assert.ok(new Set(rolls).size > 1,'The roll gives always the same number.')
  const wrong = run(['detect','a.html'],'return new Response("not the program")'); assert.equal(wrong.status,2); assert.match(wrong.stderr,/different fingerprint/)
  assert.deepEqual(fs.readdirSync(home).filter(n => /^engine/.test(n)),[])
  // A stand-in for the program prints what it was given.
  const version = /const version = '([\d.]+)'/.exec(read('.harness/skills/impeccable/run.mjs'))[1], exe = process.platform === 'win32' ? '.exe' : ''
  fs.writeFileSync(path.join(home,'engine-' + version + exe),'#!/usr/bin/env node\nconsole.log(JSON.stringify({cwd:process.cwd(),args:process.argv.slice(2),env:process.env}));console.log("saved .impeccable/shots/a.png");process.exit(process.argv[2]==="shot"?1:0)\n',{mode:0o755})
  const seen = args => { const r = run(args); return {...JSON.parse(r.stdout.split('\n')[0]),text:r.stdout,status:r.status} }
  const scan = seen(['detect','two words.html']), shot = seen(['shot','two words.html','--out','new.png']), roll = seen(['concept-seed','--mode','read'])
  assert.deepEqual(scan.args,['detect','two words.html']); assert.equal(scan.cwd,cwd); assert.equal(scan.env.IMPECCABLE_BROWSER,'/a clean/browser')
  // What keeps files works in .harness/state, still finds the page, and gives its result and the real place of the file.
  assert.equal(shot.cwd,home); assert.equal(shot.status,1); assert.deepEqual(shot.args.slice(1).map(a => path.isAbsolute(a)),[true,false,true])
  assert.match(shot.text,/saved \.harness\/state\/impeccable\/\.impeccable\/shots\/a\.png/); assert.match(roll.text,/IN THIS HARNESS: there is no decision page/)
  for (const {env} of [scan,shot,roll]) { assert.equal(env.HOME,home); assert.equal(env.DO_NOT_TRACK,'1'); assert.equal(env.IMPECCABLE_NO_KEYCHAIN_PROMPT,'1'); assert.equal(env.IMPECCABLE_API_URL,undefined); assert.equal(env.OPENAI_API_KEY,undefined) }
  assert.deepEqual(fs.readdirSync(cwd).sort(),['.harness','docs','two words.html'])
})

test('the browser tool is one fixed version in this checkout, and each agent has its own browser', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'browser ')); t.after(() => fs.rmSync(cwd,{recursive:true,force:true}))
  fs.mkdirSync(path.join(cwd,'.harness'),{recursive:true}); for (const f of ['browser.mjs','load.mjs']) fs.copyFileSync(path.join(root,'.harness',f),path.join(cwd,'.harness',f))
  const version = /const version = '([\d.]+)'/.exec(read('.harness/browser.mjs'))[1], pack = path.join(cwd,'.harness/state/agent-browser-' + version,'node_modules/agent-browser')
  // A stand-in for the program prints what it was given. No browser and no download.
  fs.mkdirSync(path.join(pack,'scripts'),{recursive:true})
  fs.writeFileSync(path.join(pack,'package.json'),'{"type":"module"}')
  fs.writeFileSync(path.join(pack,'scripts/native.js'),'export const nativeTarget = () => ({}), findNativeBinary = dir => dir + "/tool"')
  fs.writeFileSync(path.join(pack,'tool'),'#!/usr/bin/env node\nconsole.log(JSON.stringify({args:process.argv.slice(2),env:process.env}));process.exit(7)\n')
  const cache = path.join(cwd,'cache')
  for (const [n,file] of [[9,'chrome-linux/chrome'],[1200,'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']]) { const f = path.join(cache,'chromium-' + n,file); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,'') }
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:CLAUDE_CODE_SESSION_ID|CODEX_THREAD_ID|CODEX_SANDBOX|CHECK_BROWSER)$/.test(k)))
  const run = (args,extra = {}) => spawnSync(process.execPath,[path.join(cwd,'.harness/browser.mjs'),...args],{cwd:os.tmpdir(),encoding:'utf8',env:{...clean,PLAYWRIGHT_BROWSERS_PATH:cache,...extra}})
  const a = run(['fill','@e1','two words'],{CLAUDE_CODE_SESSION_ID:'a',AGENT_BROWSER_AUTO_CONNECT:'1',AGENT_BROWSER_SESSION:'of-another-app'}), seen = JSON.parse(a.stdout)
  assert.equal(a.status,7); assert.deepEqual(seen.args,['fill','@e1','two words'])
  assert.match(seen.env.AGENT_BROWSER_EXECUTABLE_PATH,/chromium-1200.*Testing$/); assert.match(seen.env.AGENT_BROWSER_ARGS,/--use-mock-keychain/)
  assert.equal(seen.env.AGENT_BROWSER_AUTO_CONNECT,undefined); assert.equal(seen.env.AGENT_BROWSER_SESSION,undefined); assert.equal(seen.env.AGENT_BROWSER_HEADED,undefined)
  const sockets = extra => JSON.parse(run(['open'],extra).stdout).env.AGENT_BROWSER_SOCKET_DIR
  assert.equal(sockets({CLAUDE_CODE_SESSION_ID:'a'}),seen.env.AGENT_BROWSER_SOCKET_DIR); assert.notEqual(sockets({CODEX_THREAD_ID:'b'}),seen.env.AGENT_BROWSER_SOCKET_DIR)
  assert.equal(JSON.parse(run(['open'],{CHECK_BROWSER:'http://127.0.0.1:1'}).stdout).env.AGENT_BROWSER_CDP,'http://127.0.0.1:1')
  // The box of Codex stops each browser. Say it, so that the agent does not search for the cause. The reviewer of the second check connects to a running one.
  assert.match(run(['open'],{CODEX_SANDBOX:'seatbelt'}).stderr,/outside the box/); assert.equal(run(['open'],{CODEX_SANDBOX:'seatbelt',CHECK_BROWSER:'http://127.0.0.1:1'}).status,7)
  // Never the browser of the user.
  const mine = run(['--auto-connect','open']); assert.equal(mine.status,2); assert.match(mine.stderr,/browser of the user/)
  fs.writeFileSync(path.join(cwd,'.harness/config.json'),JSON.stringify({executablePath:'/Applications/Brave Browser.app/x'})); assert.match(run(['open']).stderr,/never use Brave/)
  fs.writeFileSync(path.join(cwd,'.harness/config.json'),'{}'); assert.match(run(['open'],{PLAYWRIGHT_BROWSERS_PATH:path.join(cwd,'none')}).stderr,/npx -y playwright install chromium/)
})

test('the slice says what the user agreed to, and counts the rounds', async () => {
  const { answerSlice, asksOf, questionsPage } = await import('../skills/interrogator/questions.mjs')
  const q = (text,...more) => [':::question',text,'','- [ ] A. Yes','- [ ] B. No','','Recommended: A. Yes',':::',...more].join('\n')
  const round = `# Trips\n\n**Status** needs you - Trips\n\n## Questions\n\n${q('Phone first?')}\n\n${q('Free trips?')}\n`
  const plan = round.replace('## Questions','## Plan\n\n1. I build it.\n\n## Questions')
  const all = (extra = {}) => [{question:'Phone first?',answer:'A. Yes',...extra},{question:'Free trips?',answer:'B. No',...extra}]
  const lines = body => ['Status','Plan','Rounds'].map(n => new RegExp(`^\\*\\*${n}\\*\\* (.*)$`,'m').exec(body)?.[1] ?? '')
  const day = '2026-12-23'
  // Answers are no start. After a round comes the plan, and after a plan the user sees it with the answers in it.
  const one = lines(answerSlice(round,all(),day,{next:'plan'}).body)
  assert.match(one[0],/^ready - .*For a feature, bring its plan next, before you change code\.$/)
  assert.deepEqual(one.slice(1),['','1 of 3'])
  const again = lines(answerSlice(plan,all(),day,{next:'again'}).body)
  assert.match(again[0],/^ready - .*Show the user the changed plan before you change code\.$/)
  assert.deepEqual(again.slice(1),['','1 of 3'])
  assert.deepEqual(lines(answerSlice(plan,all(),day,{next:'start'}).body),['ready - The user answered on 2026-12-23. Each answer is in this slice.','agreed - the user said start on 2026-12-23','1 of 3'])
  // The user can ask for more than three rounds. An agent cannot.
  const more = answerSlice(plan.replace('- Trips\n','- Trips\n**Rounds** 2 of 3\n'),all(),day,{next:'more'}).body
  assert.equal(lines(more)[2],'3 of 3, and the user asked for more')
  const fourth = plan.replace('- Trips\n','- Trips\n**Rounds** 3 of 3, and the user asked for more\n')
  assert.equal(asksOf('trips',fourth)[0].more,true)
  assert.match(questionsPage('shop',[{id:'trips',body:fourth}]).text,/round 4, as you asked/)
  assert.doesNotMatch(questionsPage('shop',[{id:'trips',body:round}]).text,/What do I do next/)
  // The agent chooses the fields of a question. A bullet with a fact is no choice, and the page keeps every line.
  const free = round.replace('Phone first?\n','Phone first?\n\n- 9 of 10 drivers have a phone\n').replace('- [ ] A. Yes\n','- [ ] A. Yes\n  Pros: fast\n')
  assert.deepEqual(asksOf('trips',free)[0].choices.map(c => c.label),['A. Yes','B. No'])
  assert.match(questionsPage('shop',[{id:'trips',body:free}]).text,/- 9 of 10 drivers have a phone\n\n- \[ \] A\. Yes\n  Pros: fast\n/)
  // One open question is no agreement.
  assert.deepEqual(lines(answerSlice(round,all().slice(0,1),day).body),['needs you - Trips','','1 of 3'])
  assert.deepEqual(lines(answerSlice(round,all().map(a => ({question:a.question,skipped:true})),day).body).slice(1),['',''])
  const second = plan.replace('- Trips\n','- Trips\n**Rounds** 1 of 3\n')
  assert.equal(asksOf('trips',second)[0].round,2)
  assert.match(questionsPage('shop',[{id:'trips',body:second}]).text,/round 2 of 3 at most/)
  assert.doesNotMatch(questionsPage('shop',[{id:'trips',body:plan}]).text,/of 3 at most/)
  assert.match(questionsPage('shop',[{id:'trips',body:plan}]).text,/commit my own changes on this Mac\. I push nothing/)
  const done = lines(answerSlice(second,all({approved:true}),day).body)
  assert.match(done[0],/^ready - The user approved the plan/)
  assert.deepEqual(done.slice(1),['approved by the user on 2026-12-23',''])
})

if (only) assert.ok(found, 'No test has the name: ' + only)
else describe('harness', {concurrency:4}, () => {
  for (const {name,skip} of tests) nodeTest(name, {skip}, async () => {
    const child = spawn(process.execPath,[fileURLToPath(import.meta.url)],{env:{...process.env,HARNESS_TEST:name,NODE_TEST_CONTEXT:undefined}})
    let out = ''
    for (const stream of [child.stdout,child.stderr]) stream.on('data',d => { out += d })
    if (await new Promise(ok => child.on('close',ok)) !== 0) throw Error(out)
  })
})
