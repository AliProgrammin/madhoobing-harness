#!/usr/bin/env node
// Put this harness into another folder. It never deletes: each file that it replaces goes to .harness/state/install-backup/.
// Usage: node .harness/install.mjs <folder> [--dry-run]
//   new     the folder is missing or empty
//   add     a project without a harness
//   update  a project with this harness: its memory, slices, settings, own skills and project rules stay
//   move    a project with the old harness in .factory/: open tickets become slices, and the project keeps one harness folder
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const source = fs.realpathSync(fileURLToPath(new URL('../', import.meta.url)))
const TITLE = '# Build one user outcome at a time'
const RULES = '# Project rules'
const IMPORTS = ['@AGENTS.md','@docs/MEMORY.md','@.harness/local/USER.md']
const OLD_IMPORTS = ['@.harness/MEMORY.md']
const SECRETS = '.harness/local/credentials.md'
// Earlier versions wrote these lines in the project rules.
const OLD_RULES = /^- `\.factory\/` is the archive of the old harness\..*$|^- `\.factory\/credentials\.md` holds secret values\..*$/gm
const GUARD = `#!/usr/bin/env bash
# Refuses a commit that holds a file of .harness/local/: the passwords and the private notes of one person.
# .gitignore keeps them out of a normal "git add". This also stops "git add -f". A secret in the Git history is a leak
# that a later commit cannot undo. A deletion passes, because "git rm --cached <file>" is the repair.
staged=$(git diff --cached --name-only --diff-filter=ACMR | grep -E '^\\.harness/local/')
[ -z "$staged" ] && exit 0
printf 'Refused: %s is private and never goes into Git. Run: git rm --cached %s\\n' "$staged" "$staged" >&2
exit 1
`
const OWN_SKILL = /^(?:learned|project)-/
// An npm package leaves out each .gitignore, so the text of this one is here. A test compares it with the file.
const PRIVATE = `# Private to this checkout
/state/
/local/

# Share only feature notes, never their local attachments.
/slices/*
!/slices/*.md

# Optional diagram tool
/skills/architecture-diagrams/.venv/
/skills/architecture-diagrams/**/__pycache__/
`
const args = process.argv.slice(2), dry = args.includes('--dry-run')
const names = args.filter(a => a !== '--dry-run')
const done = { mode:null, folder:null, dryRun:dry, written:[], backup:null, slices:[], skills:[], next:[] }

try {
  if (names.length !== 1 || names[0].startsWith('-')) throw Error('Usage: node .harness/install.mjs <folder> [--dry-run]')
  install(path.resolve(names[0]))
  console.log(process.stdout.isTTY ? words() : JSON.stringify(done, null, 2))
} catch (error) {
  console.log(process.stdout.isTTY ? error.message : JSON.stringify({ error:{ message:error.message } }))
  process.exitCode = 1
}

// A program reads JSON. A person in a terminal reads this.
function words() {
  const name = path.basename(done.folder), git = fs.existsSync(path.join(done.folder,'.git'))
  const what = { new:'made with the harness', add:'has the harness now', update:'has the current harness now', move:'moved from the old harness to the new one' }[done.mode]
  if (dry) return done.written.length + ' files would change in ' + name + ':\n  ' + done.written.join('\n  ')
  return [name + ' ' + what + '.',...done.next.map(line => '- ' + line),
    ...(done.mode === 'new' ? ['','Next:','  cd ' + JSON.stringify(done.folder) + (git ? '' : ' && git init'),'  Start your agent there, for example with "claude" or "codex", and say what you want to build.'] : [])].join('\n')
}

function install(folder) {
  if (fs.existsSync(folder)) {
    if (!fs.statSync(folder).isDirectory()) throw Error('That path is a file, not a folder.')
    folder = fs.realpathSync(folder)
  }
  if (folder === source) throw Error('This is the source of the harness. Choose another folder.')
  const at = name => path.join(folder,name)
  const has = name => fs.existsSync(at(name))
  const text = name => has(name) ? fs.readFileSync(at(name),'utf8') : ''
  const from = name => fs.readFileSync(path.join(source,name),'utf8')
  const files = fs.existsSync(folder) ? fs.readdirSync(folder).filter(f => f !== '.git' && f !== '.DS_Store') : []
  const mode = !files.length ? 'new' : has('.harness/setup.mjs') ? 'update' : has('.factory') ? 'move' : 'add'
  Object.assign(done,{ mode, folder })
  const backup = '.harness/state/install-backup/' + new Date().toISOString().replace(/[:.]/g,'-')

  // A folder with the same name but no board is another tool, for example a video studio or a recorder.
  if (mode === 'move' && !['tickets','slices','memory.md','cli.mjs'].some(name => has('.factory/' + name)))
    throw Error('The .factory folder here is not the old harness: it has no board and no memory. Nothing was changed.')
  const old = ['tickets','slices','memory.md','cli.mjs'].some(name => has('.factory/' + name))
  if (old && has('.factory/credentials.md') && has(SECRETS) && text('.factory/credentials.md') !== text(SECRETS))
    throw Error('.factory/credentials.md and ' + SECRETS + ' are different. Put what you need in ' + SECRETS + ' and remove the other one. Nothing was changed.')
  if (old && worktrees().length) throw Error('Git worktrees are in .factory: ' + worktrees().join(', ') + '. Finish and remove them first. Nothing was changed.')

  // Read and check everything first, so that a broken file stops the work before the first write.
  const settings = merged('.claude/settings.json'), codex = merged('.codex/hooks.json')
  settings.autoMemoryEnabled = false
  settings.outputStyle ??= 'action-first'
  const config = { ...JSON.parse(from('.harness/config.json')), check:null }
  for (const [key,value] of Object.entries(object('.harness/config.json'))) if (Object.hasOwn(config,key)) config[key] = value
  const guide = text('AGENTS.md'), rules = projectRules()

  function object(name) {
    if (!has(name)) return {}
    try {
      const value = JSON.parse(text(name).replace(/^\uFEFF/,''))
      if (value && typeof value === 'object' && !Array.isArray(value)) return value
    } catch {}
    throw Error(name + ' is not a JSON object. Correct it first. Nothing was changed.')
  }

  // Keep the project's own hooks. Take out ours and those of the old harness, then add the current ones.
  function merged(name) {
    const own = object(name), ours = JSON.parse(from(name)), hooks = {}
    for (const [event,groups] of Object.entries(own.hooks ?? {})) {
      const kept = groups.map(g => ({ ...g, hooks:(g.hooks ?? []).filter(h => !/activity\.mjs|\.factory/.test(h.command ?? '')) })).filter(g => g.hooks.length)
      if (kept.length) hooks[event] = kept
    }
    for (const [event,groups] of Object.entries(ours.hooks)) {
      // The source can be a project with its own hooks: those stay there.
      const shared = groups.filter(g => g.hooks.some(h => h.command.includes('activity.mjs')))
      if (shared.length) hooks[event] = [...(hooks[event] ?? []),...shared]
    }
    return { ...own, hooks }
  }

  function projectRules() {
    const parts = []
    const begin = guide.search(/^<!-- harness:begin\b/m), end = /^<!-- harness:end\b[^\n]*-->[ \t]*$/m.exec(guide)
    if (begin >= 0 && end) parts.push(guide.slice(0,begin),guide.slice(end.index + end[0].length))
    else if (guide.startsWith(TITLE)) parts.push(guide.split(/^# Project rules[ \t]*$/m).slice(1).join(RULES))
    else if (!guide.startsWith('# Working Agreement')) parts.push(guide)
    // Before version 109 the old AGENTS.md was all harness text, and the project wrote in .factory/project.md.
    else if (has('.factory/project.md')) parts.push('Read `.factory/project.md`. It holds the rules of this project from the old harness.')
    // CLAUDE.md only loads files. Move the project's own lines to the guide that every agent reads.
    const claude = has('CLAUDE.md') && fs.realpathSync(at('CLAUDE.md')) !== (has('AGENTS.md') ? fs.realpathSync(at('AGENTS.md')) : '') ? text('CLAUDE.md') : ''
    parts.push(claude.replace(/<!--[\s\S]*?-->/g,'').split(/\r?\n/).filter(line => ![...IMPORTS,...OLD_IMPORTS].includes(line.trim())).join('\n'))
    return parts.map(p => p.replace(OLD_RULES,'').replace(/\n{3,}/g,'\n\n').trim().replace(/^# Project rules\s*/,'')).filter(Boolean).join('\n\n') || 'Write the rules that only this project needs below this line. An update of the harness keeps them.'
  }

  const keep = name => {
    if (!fs.lstatSync(at(name),{ throwIfNoEntry:false })) return
    done.backup = backup
    if (dry) return
    fs.mkdirSync(path.dirname(at(backup + '/' + name)),{ recursive:true })
    fs.renameSync(at(name),at(backup + '/' + name))
  }
  const put = (name,content) => {
    const link = fs.lstatSync(at(name),{ throwIfNoEntry:false })?.isSymbolicLink()
    if (!link && has(name) && fs.readFileSync(at(name)).equals(Buffer.from(content))) return
    keep(name)
    done.written.push(name)
    if (dry) return
    fs.mkdirSync(path.dirname(at(name)),{ recursive:true })
    fs.writeFileSync(at(name),content)
  }
  const copy = name => {
    for (const entry of fs.readdirSync(path.join(source,name),{ withFileTypes:true })) {
      if (['.venv','__pycache__','.DS_Store'].includes(entry.name)) continue
      if (entry.isDirectory()) copy(name + '/' + entry.name)
      else if (entry.isFile()) put(name + '/' + entry.name,fs.readFileSync(path.join(source,name,entry.name)))
    }
  }

  put('.harness/.gitignore',PRIVATE)
  for (const name of ['LICENSE','README.md','.gitattributes','activity.mjs','install.mjs','maintenance.mjs','setup.mjs','slices/README.md']) put('.harness/' + name,fs.readFileSync(path.join(source,'.harness',name)))
  copy('.harness/test')
  const shipped = fs.readdirSync(path.join(source,'.harness/skills')).filter(name => !name.startsWith('.') && !OWN_SKILL.test(name))
  for (const name of shipped) copy('.harness/skills/' + name)
  put('.harness/config.json',JSON.stringify(config,null,2) + '\n')
  // The memory was in .harness before 2026-12-24.
  if (!has('docs/MEMORY.md')) put('docs/MEMORY.md',has('.harness/MEMORY.md') ? text('.harness/MEMORY.md') : from('docs/MEMORY.md').split(/^- /m)[0].trimEnd() + '\n')
  if (has('.harness/MEMORY.md')) {
    if (text('docs/MEMORY.md') === text('.harness/MEMORY.md') || dry) keep('.harness/MEMORY.md')
    else done.next.push('Two memory files are here. Put the lines of .harness/MEMORY.md in docs/MEMORY.md and delete the first one.')
  }
  if (mode === 'new') put('docs/PRODUCT.md',from('.harness/skills/upkeep/forms/PRODUCT.md'))
  if (mode === 'move') moveOld()
  put('AGENTS.md',from('AGENTS.md').split(/^# Project rules[ \t]*$/m)[0].trimEnd() + '\n\n' + RULES + '\n\n' + rules + '\n')
  put('CLAUDE.md',IMPORTS.join('\n') + '\n')
  put('.claude/settings.json',JSON.stringify(settings,null,2) + '\n')
  put('.codex/hooks.json',JSON.stringify(codex,null,2) + '\n')
  put('.opencode/plugins/activity.js',from('.opencode/plugins/activity.js'))
  put('.claude/output-styles/action-first.md',from('.claude/output-styles/action-first.md'))
  // The two skill links are in Git, so that a clone works before setup runs. Earlier versions ignored them.
  for (const name of ['.claude/.gitignore','.agents/.gitignore']) if (/^# A shortcut to \.harness\/skills that setup makes\.\s+\/skills\s*$/.test(text(name))) keep(name)
  if (old) retireOld()
  const missing = from('.ignore').split('\n').filter(line => line && !text('.ignore').split(/\r?\n/).includes(line))
  if (missing.length) put('.ignore',(text('.ignore').trimEnd() + '\n' + missing.join('\n')).trimStart() + '\n')
  if (mode === 'new') {
    put('README.md','# ' + path.basename(folder) + '\n\nWrite here what this project does, in one sentence.\n\n## Commands\n\nWrite here how to run and test it.\n')
    put('.gitignore','node_modules/\n.DS_Store\n.env\n.env.*\n!.env.example\n')
  }
  // Tests never use Brave, and setup refuses it. An older personal setting can still name it.
  const personal = object('.harness/local/config.json')
  if (/brave/i.test(personal.executablePath ?? '')) {
    put('.harness/local/config.json',JSON.stringify({ ...personal, executablePath:null },null,2) + '\n')
    done.next.push('Tests used Brave here. They now use the browser that Playwright installs.')
  }
  if (!dry) try {
    execFileSync(process.execPath,[at('.harness/setup.mjs')],{ cwd:folder, stdio:'pipe' })
  } catch (error) {
    throw Error('The files are in place, but setup failed: ' + (/^Error: (.*)$/m.exec(String(error.stderr))?.[1] ?? error.message))
  }

  const unclear = has('.harness/slices') ? fs.readdirSync(at('.harness/slices')).filter(f => f.endsWith('.md') && f !== 'README.md' && !/^\*\*Status\*\* (?:ready|working|needs you|later|done)\b/m.test(text('.harness/slices/' + f))) : []
  if (unclear.length) done.next.push('Start the status line of these slices with ready, working, needs you, later or done: ' + unclear.join(', ') + '.')
  if (config.check == null) done.next.push('Set "check" in .harness/config.json to one fast test command when the project has one.')
  if (mode === 'move') done.next.push('Ask an agent to finish .harness/slices/old-harness.md. It chooses the decisions that still matter.')
  if (done.backup) done.next.push('Look at the changes in Git. The replaced files are in ' + done.backup + '.')

  function moveOld() {
    // The old guide lists the skills that the project wrote. The others came from the old harness or from a skill pack.
    const listed = [...(/^## Skills this project learned[ \t]*$([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/m.exec(guide)?.[1] ?? '').matchAll(/^- `([a-z0-9][a-z0-9-]*)`/gm)].map(m => m[1])
    const line = guide.split('\n').find(l => l.startsWith("This project's agents wrote these skills")) ?? ''
    listed.push(...[...line.matchAll(/`([a-z0-9][a-z0-9-]*)`/g)].map(m => m[1]))
    const other = []
    if (fs.lstatSync(at('.claude/skills'),{ throwIfNoEntry:false })?.isDirectory()) for (const name of fs.readdirSync(at('.claude/skills'))) {
      const file = '.claude/skills/' + name + '/SKILL.md', target = name.startsWith('project-') ? name : 'project-' + name
      if (!has(file)) continue
      if (!listed.includes(name)) { if (!shipped.includes(name)) other.push(name); continue }
      done.skills.push(target)
      if (dry || has('.harness/skills/' + target)) continue
      fs.cpSync(at('.claude/skills/' + name),at('.harness/skills/' + target),{ recursive:true })
      fs.writeFileSync(at('.harness/skills/' + target + '/SKILL.md'),text(file).replace(/^name:.*$/m,'name: ' + target))
    }
    // Setup makes both skill folders again, as links to .harness/skills.
    for (const name of ['.claude/skills','.agents/skills']) keep(name)
    // These files call the old harness.
    for (const dir of ['.claude/agents','.opencode/plugins']) if (has(dir)) for (const name of fs.readdirSync(at(dir)))
      if (/\.factory|\.\/factory|red-team-review/.test(text(dir + '/' + name))) keep(dir + '/' + name)

    // OpenCode loads each file of its plugin folder by itself. A list that names a removed file stops it.
    const opencode = object('.opencode/opencode.json')
    if (Array.isArray(opencode.plugin)) {
      const plugin = opencode.plugin.filter(name => !/^\.\/\.opencode\/plugins\/(?:keep-going|factory[\w-]*)\.js$/.test(name))
      if (plugin.length !== opencode.plugin.length) put('.opencode/opencode.json',JSON.stringify({ ...opencode, plugin:plugin.length ? plugin : undefined },null,2) + '\n')
    }

    const open = []
    for (const dir of ['tickets/todo','tickets/in-progress','tickets/in-review','tickets/blocked','slices/backlog','slices/todo','slices/building'])
      if (has('.factory/' + dir)) for (const name of fs.readdirSync(at('.factory/' + dir)).filter(f => f.endsWith('.md')).sort()) open.push(read('.factory/' + dir + '/' + name,dir))
    const ids = new Set(open.map(o => o.id)), used = new Set()
    for (const item of open) {
      // An old title is a sentence. Three words of it are a start, and the agent gives the real name in old-harness.md.
      let name = item.title.toLowerCase().split(/[^a-z0-9]+/).filter(word => word && !/^(?:an?|the|and|or|of|to|in|on|at|by|for|from|with|as|is|are|its?|that|this|one|each|every)$/.test(word)).slice(0,3).join('-') || item.id.toLowerCase()
      if (used.has(name) || has('.harness/slices/' + name + '.md')) name += '-' + item.id.toLowerCase()
      used.add(name)
      done.slices.push(name)
      put('.harness/slices/' + name + '.md','# ' + item.title + '\n\n**Status** ' + status(item,ids) + '\n\n**From** ' + item.id + ' on the old board.\n\n' + item.body + '\n')
    }
    put('.harness/slices/old-harness.md',`# Finish the move from the old harness

**Status** ready - The installer moved the files. The choices below need an agent.

**Outcome** The project works with the new harness, and the older decisions that still matter are in the new memory.

## Steps

The old folder is in \`${backup}/.factory/\`. Git ignores it, and nothing reads it.

1. Read its \`memory.md\`. Put the decisions that change future work in \`docs/MEMORY.md\`, one line each with the reason. Stay below 4,000 characters.
2. Read \`# Project rules\` in \`AGENTS.md\`. If it names \`.factory/project.md\`, copy the rules that still hold from the old folder and remove the ones that describe the old harness. Correct each path and command that is now wrong, also in \`README.md\`.
3. Search the project for \`.factory\`, \`./factory\` and \`bin/factory.mjs\`. Correct each path. A file that the code still uses comes back from the old folder to a normal folder of the project, for example \`data/\`, never to \`.harness/\`. Passwords are now in \`.harness/local/credentials.md\`. Remove the lines about \`.factory\` from \`.gitignore\`.
4. If a linter or a container build reads all files, exclude \`.harness/\` from it.
5. Set \`check\` in \`.harness/config.json\` to one fast test command, and run it.
6. Read each open slice. Rename its file to 1 to 3 words for the thing, as the user would say it, and correct the links to it. Correct a status that is wrong. A slice that is already done in the code gets \`done\`. Check the slices that wait for the user yourself where you can, and give the user the rest as one short list.
7. Look for parked findings in \`milestones/\` of the old folder. Write one slice for the ones that still matter.
8. Write \`docs/PRODUCT.md\` as the upkeep skill shows, or move the project's own one there.
9. Run \`node --test .harness/test/harness.test.mjs\` and the tests of the project. Then ask the user on a review page if you may delete the old folder.
${other.length ? '\nThese skills did not move, because the old guide does not name them as skills that this project wrote: ' + other.join(', ') + '. If the project needs one, copy it from \`' + backup + '/.claude/skills/\` to \`.harness/skills/project-<name>/\`.\n' : ''}`)
  }

  function worktrees() {
    try {
      return execFileSync('git',['worktree','list','--porcelain'],{ cwd:folder, encoding:'utf8', stdio:['ignore','pipe','ignore'] }).split('\n')
        .filter(line => line.startsWith('worktree ' + at('.factory') + path.sep)).map(line => line.slice(9))
    } catch { return [] }
  }

  // One harness folder: the passwords move, and the rest leaves the project in one rename. Nothing is deleted.
  function retireOld() {
    if (has('.factory/credentials.md') && !has(SECRETS)) {
      done.written.push(SECRETS)
      if (!dry) {
        fs.mkdirSync(at('.harness/local'),{ recursive:true })
        fs.copyFileSync(at('.factory/credentials.md'),at(SECRETS),fs.constants.COPYFILE_EXCL)
        fs.chmodSync(at(SECRETS),0o600)
      }
    }
    if (/\.factory|bin\/factory/.test(text('factory').slice(0,4000))) keep('factory')
    keep('.factory')
    // The pre-commit hook stays, because it guards the passwords.
    for (const name of ['.githooks/commit-msg','.githooks/pre-push','.cursor/hooks.json']) if (/\.factory|\.\/factory|bin\/factory/.test(text(name))) keep(name)
    // The old harness wrote these three, and they point at the old folder.
    if (text('.githooks/pre-commit').includes('^\\.factory/credentials\\.md$')) {
      put('.githooks/pre-commit',GUARD)
      if (!dry) fs.chmodSync(at('.githooks/pre-commit'),0o755)
    }
    const ignore = text('.gitignore')
    const clean = ignore.replace(/^# The board's text is this project's history[^\n]*\n(?:#[^\n]*\n)*/gm,'').split('\n').filter(line => !/^!?\/?\.factory(?:\/|$)|^#.*\.factory\b/.test(line)).join('\n').replace(/\n{3,}/g,'\n\n').trimStart()
    if (clean !== ignore) put('.gitignore',clean)
    if (has('.harness/slices')) for (const name of fs.readdirSync(at('.harness/slices')).filter(f => f.endsWith('.md'))) {
      const slice = text('.harness/slices/' + name), plain = slice.replace(/^(\*\*From\*\* [A-Z]+\d+ on the old board), `\.factory\/[^`]*`\.$/m,'$1.')
      if (plain !== slice) put('.harness/slices/' + name,plain)
    }
    let named = []
    try {
      named = execFileSync('git',['grep','-lIE','--untracked','\\.factory|\\./factory|bin/factory','--',':!.factory',':!.harness/state',':!.harness/install.mjs',':!.harness/test',':!.harness/slices/old-harness.md',':!.harness/README.md',':!.harness/skills/verify'],{ cwd:folder, encoding:'utf8', stdio:['ignore','pipe','ignore'], maxBuffer:1e8 }).split('\n').filter(Boolean)
    } catch {}
    if (named.length) done.next.push('These files still name .factory, so correct them before you run them: ' + named.slice(0,20).join(', ') + (named.length > 20 ? ' and ' + (named.length - 20) + ' more' : '') + '.')
  }

  // The header of an old ticket is not always strict YAML, so read it line by line.
  function read(file,dir) {
    const raw = text(file).replace(/\r\n/g,'\n'), head = /^---\n([\s\S]*?)\n---\n?/.exec(raw), data = {}
    for (const line of head?.[1].split('\n') ?? []) {
      const field = /^([A-Za-z][\w-]*):[ \t]*(.*)$/.exec(line)
      if (field) data[field[1]] = field[2].trim().replace(/^(['"])(.*)\1$/,'$2')
    }
    const body = (head ? raw.slice(head[0].length) : raw).split(/^(?=## )/m).filter(part => !/^## (?:Hand-off|Commits)\b/.test(part)).join('').trim()
    const base = path.basename(file,'.md')
    return { file, dir, data, body, id:data.id || base.split('-')[0], title:data.title || base.replace(/^[A-Z]+\d+-/,'').replace(/-/g,' ') }
  }

  function status({ data, dir, id },ids) {
    const blockers = (data['blocked-by'] ?? '').match(/[A-Z]+\d+/g)?.filter(b => b !== id && ids.has(b)) ?? []
    if (data.later) return 'later - ' + (data['later-why'] || 'It was moved to later on the old board.')
    if (data['waiting-on']) return 'needs you - ' + data['waiting-on']
    // Only a recorded question asks for the user now. A look or a step of the user can wait, with its reason.
    const looks = data['review-why'] || (dir === 'tickets/in-review' || (dir === 'slices/building' && (data.review ?? '').toLowerCase() === 'user') ? 'Try it and say if it is right.' : '')
    if (looks && (data.owner === 'user' || (data['review-waits'] ?? data.review ?? '').toLowerCase() === 'user')) return 'later - Waits for the user, not urgent: ' + looks
    if (data.owner === 'user') return 'later - The user took this item on the old board. Ask before you start it.'
    if (dir === 'slices/backlog') return 'later - It was in the backlog of the old board.'
    if (dir === 'tickets/blocked' || data.blocked) return 'later - ' + (data.blocked || 'It was blocked on the old board.')
    if (blockers.length) return 'later - Set it to ready when ' + blockers.join(' and ') + ' of the old board is done.'
    return /in-progress|in-review|building/.test(dir) ? 'ready - Started in the old harness. Compare it with the code first.' : 'ready'
  }
}
