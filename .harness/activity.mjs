import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const hooks = new Map(Object.entries({
  SessionStart: "session-start", SessionEnd: "session-end", UserPromptSubmit: "prompt", Stop: "turn-end",
  PostToolUse: "tool-complete", PostToolUseFailure: "tool-failed", PostCompact: "compact", PostModelRequest: "usage",
}));
const events = new Set([...hooks.values(), "turn-interrupted", "turn-failed"]);
const tools = new Map();
for (const [category, names] of Object.entries({
  shell: "bash powershell exec_command", edit: "write apply_patch multiedit notebookedit",
  read: "read_file", search: "grep glob find", agent: "task spawn_agent", web: "webfetch websearch web_search",
})) {
  for (const name of [category, ...names.split(" ")]) tools.set(name, category);
}

function category(name) {
  const key = typeof name === "string" ? name.toLowerCase() : "";
  return key === "mcp" || key.startsWith("mcp__") ? "mcp" : tools.get(key) || "other";
}

const skills = new Set(['adopt','architecture-diagrams','frontend-design','impeccable','agent-browser','interrogator','playwright-cli','technical-writing','textboxes','unslop','upkeep','verify','wireframe-rounds'])
// A learned or project skill is a project folder name. Record it only when that folder exists, never a name from a prompt.
const learned = name => typeof name === 'string' && /^(?:learned|project)-[a-z0-9][a-z0-9-]{0,48}$/.test(name)
function accessedSkills(root, tool, args) {
  if (typeof tool !== 'string') return []
  const known = name => skills.has(name) ||
    (learned(name) && fs.existsSync(path.join(root,'.harness/skills',name,'SKILL.md')))
  if (tool.toLowerCase() === 'skill') {
    const name = args?.skill ?? args?.name
    return known(name) ? [name] : []
  }
  const names = new Set()
  let cwd = root
  function note(file) {
    if (typeof file !== 'string') return
    const relative = path.relative(root,path.resolve(cwd,file)).split(path.sep).join('/')
    const name = /^(?:\.harness|\.agents|\.claude)\/skills\/([^/]+)\/SKILL\.md$/.exec(relative)?.[1]
    if (known(name)) names.add(name)
  }
  if (category(tool) === 'read') note(args?.file_path ?? args?.filePath ?? args?.path)
  if (category(tool) === 'shell') {
    // Only recognize simple directory changes and file reads. Never execute or log shell text.
    const command = String(args?.command ?? args?.cmd ?? '')
    for (const part of command.split(/&&|[;\n]/)) {
      const match = /^\s*(cd|cat)\s+(?:"([^"]+)"|'([^']+)'|([^\s"'|&<>]+))\s*$/.exec(part)
      if (!match) continue
      const file = match[2] ?? match[3] ?? match[4]
      if (match[1] === 'cd') cwd = path.resolve(cwd,file)
      else note(file)
    }
  }
  return [...names]
}

// Build a new record from fixed fields only. Never copy the host payload.
export function record(root, input) {
  try {
    const { host, event, session } = input;
    if (!["claude", "codex", "opencode"].includes(host) || !events.has(event) || typeof session !== "string" || !session) return;
    const dir = path.join(root, ".harness", "state");
    if (!fs.lstatSync(path.join(dir, "observe.enabled")).isFile()) return;
    if (!fs.lstatSync(dir).isDirectory() || !fs.lstatSync(path.dirname(dir)).isDirectory()) return;
    const row = { at: new Date().toISOString(), host, session: createHash("sha256").update(session).digest("hex").slice(0, 16), event };
    if (event === "tool-complete" || event === "tool-failed") row.tool = category(input.tool);
    if (event === 'tool-complete') {
      const names = accessedSkills(root, input.tool, input.args)
      if (names.length) {
        if (names.length === 1) row.skill = names[0]
        else row.skills = names
        row.access = row.tool === 'other' ? 'invoked' : 'read'
      }
    }
    for (const key of ["durationMs", "costUsd", "inputTokens", "outputTokens"]) {
      const value = input[key];
      if (Number.isFinite(value) && value >= 0 && (key === "costUsd" || Number.isSafeInteger(value))) row[key] = value;
    }
    const file = path.join(dir, "observe.jsonl");
    const line = JSON.stringify(row) + "\n";
    const prior = fs.lstatSync(file, { throwIfNoEntry: false });
    if (prior && (!prior.isFile() || prior.nlink !== 1)) return;
    if (prior && prior.size + line.length > 5 * 1024 * 1024) {
      fs.renameSync(file, path.join(dir, "observe.1.jsonl"));
    }
    const { O_APPEND, O_CREAT, O_WRONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
    const fd = fs.openSync(file, O_APPEND | O_CREAT | O_WRONLY | O_NOFOLLOW | O_NONBLOCK, 0o600);
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1) return;
      if (process.platform !== "win32" && (stat.mode & 0o777) !== 0o600) fs.fchmodSync(fd, 0o600);
      fs.writeSync(fd, line);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // Observation cannot block work, including on a read-only or full disk.
  }
}

function failedTool(data) {
  const response = data.tool_response
  const code = response?.exit_code ?? response?.exitCode ?? response?.metadata?.exit_code
  return data.hook_event_name === 'PostToolUseFailure' ||
    (data.hook_event_name === 'PostToolUse' && (data.tool_response?.is_error || (code != null && Number(code) !== 0)))
}

function gitReminder(root, reply) {
  if (!fs.existsSync(path.join(root,'.git')) || /\b(uncommitted|not committed|untracked|unstaged|changes remain|dirty|pending changes)\b/i.test(reply)) return
  const result = spawnSync('git',['--no-optional-locks','status','--porcelain=v1','--untracked-files=normal'],
    {cwd:root,encoding:'utf8',timeout:1200,windowsHide:true})
  if (result.status !== 0) return 'Check Git status or report why it is unavailable.'
  if (result.stdout) return 'Report uncommitted changes. Preserve unrelated work.'
}

// The owner wants one commit for each finished slice, without a question.
function commitNote(root, names) {
  if (!fs.existsSync(path.join(root,'.git'))) return
  const open = names.map(name => '.harness/slices/' + name + '.md').filter(file =>
    spawnSync('git',['--no-optional-locks','status','--porcelain=v1','--',file],{cwd:root,encoding:'utf8',timeout:1200,windowsHide:true}).stdout)
  if (open.length) return 'Finished and not committed: ' + open.join(', ') + '. Commit each one with only the files that you changed for it, or say what is not finished.'
}

// Memory has a size limit. Report a file above it at the end of a turn that edited it.
const memoryFile = /(?:^|[\\/])(?:docs[\\/]MEMORY\.md|\.harness[\\/]local[\\/]USER\.md)$/
// A document of the project has a name in capitals. Its parts are in the folder with the same name.
const documentFile = /(?:^|[\\/])docs[\\/](?!README|CHANGELOG|MEMORY)([A-Z][A-Z0-9_-]*\.md|[a-z][\w-]*[\\/][\w-]+\.md)$/
function documentsIn(root, paths) {
  return paths.map(file => documentFile.exec(file)?.[1].split('\\').join('/')).filter(Boolean)
    .filter(name => !name.includes('/') || fs.existsSync(path.join(root,'docs',name.split('/')[0].toUpperCase() + '.md'))).map(name => 'docs/' + name)
}
function documentNote(root, files) {
  const limit = JSON.parse(fs.readFileSync(path.join(root,'.harness/config.json'),'utf8')).documentLimitChars
  if (!Number.isSafeInteger(limit)) return ''
  return files.map(file => {
    const full = path.join(root,file), size = fs.lstatSync(full,{throwIfNoEntry:false})?.isFile() ? fs.readFileSync(full,'utf8').length : 0
    return size > limit && file + ' has ' + size + ' characters. The limit is ' + limit + '. Cut or split it as .harness/skills/upkeep/SKILL.md shows.'
  }).filter(Boolean).join(' ')
}
function memoryNote(root) {
  const config = JSON.parse(fs.readFileSync(path.join(root,'.harness/config.json'),'utf8'))
  const notes = []
  for (const [file, key] of [['docs/MEMORY.md','memoryLimitChars'],['.harness/local/USER.md','profileLimitChars']]) {
    const full = path.join(root,file)
    if (!Number.isSafeInteger(config[key]) || !fs.lstatSync(full,{throwIfNoEntry:false})?.isFile()) continue
    const size = fs.readFileSync(full,'utf8').length
    if (size > config[key]) notes.push(file + ' has ' + size + ' characters. The limit is ' + config[key] +
      '. Merge two entries or replace one that no longer holds. Change one entry at a time.')
  }
  return notes.join(' ')
}

// One question alone costs the user a full stop for a small answer. Send it back one time, so that it becomes a
// plan, a full round or a choice that the agent makes itself.
const sliceFile = /(?:^|[\\/\s"'])\.harness[\\/]slices[\\/]([\w.-]+)\.md\b/g
const slicesIn = text => [...String(text).matchAll(sliceFile)].map(m => m[1]).filter(name => name !== 'README')
async function askNote(root, edited) {
  const { asksOf, kindOf } = await import('./skills/interrogator/questions.mjs')
  const dir = path.join(root,'.harness/slices')
  const asks = fs.readdirSync(dir).filter(f => f.endsWith('.md') && f !== 'README.md')
    .flatMap(f => asksOf(f.slice(0,-3),fs.readFileSync(path.join(dir,f),'utf8')))
  const over = asks.find(a => a.round > 3 && !a.whole && !a.more && edited.includes(a.item))
  if (over) return 'The user already answered 3 rounds about .harness/slices/' + over.item + '.md. Take your recommendation for what is open and write it in the plan ' +
    'under "Decided without you". Show the plan with no other question: its page asks the user if you start. Ask again only for money, access or something that cannot be undone.'
  if (kindOf(asks) !== 'single' || !edited.includes(asks[0].item)) return ''
  return '.harness/slices/' + asks[0].item + '.md stops the user for one question. If the choice can be undone, take your recommendation, ' +
    'write it in the slice and continue. If only the user can decide, add a "## Plan" of the next work to the slice, with every decision ' +
    'that it needs, as .harness/skills/interrogator/SKILL.md shows.'
}

// The files that a tool call changes. Codex sends its patch as `command`.
const editTools = ['edit','write','multiedit','notebookedit','apply_patch']
function editedPaths(tool, input) {
  if (tool !== 'apply_patch') return [input?.file_path || input?.notebook_path || input?.path || '']
  return [...String(input?.command ?? input?.patch ?? input?.input ?? input)
    .matchAll(/^\*\*\* (?:Add|Update|Delete|Move to) (?:File)?:?\s*(.+)$/gm)].map(m => m[1].trim())
}
const codeName = /\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|css|scss|html?|vue|svelte|sql|sh|json|ya?ml|toml|tf)$/i
function shellPaths(line) {
  // The text of a heredoc is content, not a command.
  const text = line.replace(/(<<-?\s*(["']?)(\w+)\2[^\n]*)\n[\s\S]*?\n\s*\3(?=\s|$)/g,'$1')
  const found = [...text.matchAll(/(?:(?:^|[^0-9&>=-])>>?|\btee(?:\s+-a)?)\s*(["']?)([\w.~\/-][^\s"';|&()]*)\1/g)].map(m => m[2])
  for (const part of text.split(/&&|[;|\n]/)) if (/^\s*(?:sed|perl)\s+(?:-\S+\s+)*-\w*i/.test(part)) found.push(part.trim().split(/\s+/).pop().replace(/^["']|["']$/g,''))
  // An inline script of Python or Node can write a file too.
  if (/\b(?:python3?|node)\b/.test(line)) for (const call of [/\bopen\(\s*["']([^"']+)["']\s*,\s*(?:mode\s*=\s*)?["'][wax]/g,/\bPath\(\s*["']([^"']+)["']\s*\)\.write_/g,/\b(?:write|append)File(?:Sync)?\(\s*["'`]([^"'`$]+)["'`]/g])
    found.push(...[...line.matchAll(call)].map(m => m[1]))
  return found.filter(file => codeName.test(file))
}

// Code is a file of this project outside the harness, or a file of another Git checkout, for example a worktree.
function codeFile(root, cwd, file) {
  if (!file || /\.(md|mdx|txt|rst)$/i.test(file)) return
  let dir = path.dirname(path.resolve(cwd,file.replace(/^~(?=\/)/,os.homedir())))
  const rest = [path.basename(file)]
  while (!fs.existsSync(dir)) { rest.unshift(path.basename(dir)); dir = path.dirname(dir) }
  const full = path.join(fs.realpathSync(dir),...rest), own = path.relative(root,full).split(path.sep).join('/')
  if (!own.startsWith('../') && !path.isAbsolute(own) && !/^\.(?:harness|claude|codex|agents|opencode)\//.test(own)) return full
  for (let d = path.dirname(full); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d,'.git'))) return d === root ? undefined : full
    if (d === path.dirname(d)) return
  }
}

// What the user agreed to before the work started. review.mjs writes this line when the user approves or answers.
const planLine = /^\*\*Plan\*\*[ \t]+(approved\b|agreed\b|not needed\b[ \t]*[-:][ \t]*\S.{7,})/im
// In a real trial an agent wrote "not needed" for a complete feature. So only small work passes with that line, unless
// the user said to start. And "agreed" counts only after a plan was really brought to the user.
const toolLine = /^\*\*Plan\*\*[ \t]+(?:approved by the user on|agreed - the user (?:answered every question|said start) on) \d{4}-/m
const goWords = /^\s*(?:(?:ok(?:ay)?|yes)[, ]+)?(?:start|go)(?: it)?[\s.!]*$|\b(?:start (?:it |this |them )?(?:now|at once|right away|immediately)|just (?:do|build|make|start|fix|implement) (?:it|this|that|them|all)|just go|go ahead|(?:no|without) (?:any )?(?:questions|grilling)|(?:without|skip) (?:a |the |any )?(?:plan|grilling|questions)|(?:don'?t|do not) (?:ask|grill)(?: me)?(?: any(?:thing| questions?))?(?=\s*(?:[.,;!]|$|and\b|just\b)))/i
const startInChat = /\b(?:write|say|type|reply|answer|send)(?: with| me)?[ \t]+(?:the word )?["'`*\u201c\u2018]+(?:start|go|go ahead|approved?|yes|ok)\b/i
const testLine = /^\*\*User test\*\*[ \t]+\S/im
function sliceFacts(root, name) {
  try {
    const body = fs.readFileSync(path.join(root,'.harness/slices',name + '.md'),'utf8')
    return { name, word:/^\*\*Status\*\*[ \t]*(ready|working|needs you|later|done)\b/im.exec(body)?.[1].toLowerCase() ?? '', plan:planLine.exec(body)?.[1].toLowerCase() ?? '', tool:toolLine.test(body), own:/^##[ \t]+Plan[ \t]*$/m.test(body), rounds:/^\*\*Rounds\*\*/m.test(body), tested:testLine.test(body) }
  } catch { return null }
}

// The user reads the file name in a list. Refuse a new slice whose name is a sentence.
const nameWords = 4
function longName(root, data) {
  const tool = String(data.tool_name || '').toLowerCase(), line = String(data.tool_input?.command ?? data.tool_input?.cmd ?? '')
  const paths = editTools.includes(tool) ? editedPaths(tool,data.tool_input)
    : category(tool) === 'shell' ? [...line.matchAll(/>>?\s*(["']?)([^\s"';|&()]+)\1/g)].map(m => m[2]) : []
  const name = paths.flatMap(slicesIn).find(name => name.split(/[-_.]+/).length > nameWords && !fs.existsSync(path.join(root,'.harness/slices',name + '.md')))
  return name && '"' + name + '" is a sentence, not a name. Name the slice file in 1 to 3 words for the thing, as the user would say it, for example lesson-links.md. Put the sentence in its title.'
}

// A wrong guess found at the end costs the user more than an answer before the work. So code waits for an agreed plan.
// Two code files for one message are free, because a small fix needs no slice.
const freeFiles = 2, smallFiles = 8, smallNew = 1
function planGate(root, data, seen) {
  const tool = String(data.tool_name || '').toLowerCase(), cwd = data.cwd || root
  const paths = editTools.includes(tool) ? editedPaths(tool,data.tool_input)
    : category(tool) === 'shell' ? shellPaths(String(data.tool_input?.command ?? data.tool_input?.cmd ?? '')) : []
  const full = [...new Set(paths.map(file => codeFile(root,cwd,file)).filter(Boolean))]
  if (!full.length) return
  const mark = file => createHash('sha256').update(file).digest('hex').slice(0,16)
  const code = full.map(mark), files = new Set([...seen.files,...code])
  const made = new Set([...seen.made,...full.filter(file => !fs.existsSync(file)).map(mark)])
  const keep = () => { seen.files = [...files]; seen.made = [...made] }
  const open = seen.slices.map(name => sliceFacts(root,name)).filter(s => s && ['ready','working','needs you'].includes(s.word))
  // One plan can cover several slices, so an answered plan also counts for the others. A slice with a plan of its own
  // counts only when the user got that plan.
  const answered = seen.brought.some(name => { const s = sliceFacts(root,name); return s?.plan && s.word !== 'needs you' })
  // Answers on a page are no start. "start" in the chat is one, and then it stays.
  if (seen.go) seen.brought = [...new Set([...seen.brought,...open.filter(s => /^a/.test(s.plan)).map(s => s.name)])]
  for (const s of open) if (/^a/.test(s.plan) && !s.tool && !(answered && (!s.own || seen.brought.includes(s.name))) && !seen.go) s.plan = ''
  const bare = open.find(s => s.word === 'working' && !s.plan)
  const ruling = open.filter(s => s.plan && s.word !== 'needs you')
  if (!bare && ruling.length) {
    if (seen.go) seen.free = [...new Set([...seen.free,...ruling.map(s => s.name)])]
    if (ruling.some(s => /^a/.test(s.plan) || seen.free.includes(s.name)) || (files.size <= smallFiles && made.size <= smallNew)) return keep()
    return '.harness/slices/' + ruling[0].name + '.md says that no plan is needed, but this work makes ' + (made.size > smallNew ? made.size + ' new code files' : 'changes in ' + files.size + ' code files') +
      '. That is a feature. Agree on it with the user first: one page for all of it, at most 3 rounds, as "Agree before you build" in .harness/skills/interrogator/SKILL.md shows. ' +
      'Set the slice to "needs you" with the plan, and stop there if the user is not in the chat. Only the user can skip this, by a message such as "start at once".'
  }
  const how = ' Is it a new feature, or several slices? Then agree on it with the user first: one page for all of it, at most 3 rounds, as "Agree before you build" in ' +
    '.harness/skills/interrogator/SKILL.md shows. Is it a small clear change (at most ' + smallNew + ' new code file), or did the user say to start at once? Then write "**Plan** not needed - <the reason>" below the status line of its slice, and continue. ' +
    'Did the user agree in chat to a plan that you brought as "needs you"? Then write "**Plan** agreed - <what the user said>". Never write that the user agreed when they did not.'
  const waits = bare ?? open[0]
  if (waits) return '.harness/slices/' + waits.name + '.md has no agreed plan, so do not change code yet.' + how
  if (files.size <= freeFiles) return keep()
  if (code.every(file => seen.files.includes(file))) return
  return 'This is more than a small fix: it changes more than ' + freeFiles + ' code files, and you did not write or update a slice in .harness/slices/ in this session. Do that first.' + how
}

// Features work alone and break together. Ask one time for one test of all finished features, as a real user.
function userTestNote(root, seen) {
  const open = seen.slices.map(name => sliceFacts(root,name)).filter(s => s?.word === 'done' && /^a/.test(s.plan) && !s.tested && !seen.asked.includes(s.name)).map(s => s.name)
  if (!open.length) return ''
  seen.asked.push(...open)
  return 'No user test covers these finished slices: ' + open.join(', ') + '. Use the app one time like a real user, for all of them together, as "Use the app like a real user" in ' +
    '.harness/skills/verify/SKILL.md shows, and write the result as a "**User test**" line in each slice. If no person can see the change, write "**User test** not needed - <the reason>". Then do the clean-up step of the plan, and note what else you saw in .harness/slices/upkeep.md, as the upkeep skill shows.'
}

// Run the check that the project owner set in .harness/config.json. A result is better than a guess from command names.
const checkSeconds = 120
function runCheck(root, command) {
  return new Promise(resolve => {
    const child = spawn(command,{cwd:root,shell:true,detached:process.platform !== 'win32',stdio:['ignore','pipe','pipe'],windowsHide:true})
    let output = '', late = false
    for (const stream of [child.stdout,child.stderr]) {
      stream.setEncoding('utf8')
      stream.on('data',text => { output = (output + text).slice(-3000) })
    }
    const timer = setTimeout(() => {
      late = true
      try { process.kill(-child.pid,'SIGKILL') } catch { child.kill('SIGKILL') }
    },checkSeconds * 1000)
    child.on('error',() => { clearTimeout(timer); resolve({code:127,output}) })
    child.on('close',code => { clearTimeout(timer); resolve({code,output,late}) })
  })
}

// Edits made through the shell count too when the project has a check. A wrong match costs one extra check run.
const shellEdit = /\bsed\s+(?:-\w+\s+)*-\w*i|\bperl\s+-\w*i|\btee\s|\bgit\s+apply\b|(?:^|[^0-9&>=-])>>?\s*(?!\/dev\/|&)[\w."'\/~$]/

// A review page lives longer than the chat that opened it. The next agent hears that the user answered there.
function unreadNote(root) {
  const reviews = path.join(root,'.harness/state/reviews')
  const found = (fs.existsSync(reviews) ? fs.readdirSync(reviews) : []).flatMap(id => {
    try {
      if (fs.existsSync(path.join(reviews,id,'read'))) return []
      const {decision} = JSON.parse(fs.readFileSync(path.join(reviews,id,'event.json'),'utf8'))
      const {title,file} = JSON.parse(fs.readFileSync(path.join(reviews,id,'request.json'),'utf8'))
      return decision === 'dismissed' ? [] : ['"' + (title || file) + '": node .harness/skills/interrogator/review.mjs feedback ' + id]
    } catch { return [] }
  })
  return found.length ? 'The user sent answers on a review page, and no agent read them yet. Read them before you continue:\n' + found.join('\n') : ''
}

// An agent starts for a feature and does not look for what is left over. Tell it one time in a session.
function cleanNote(root, seen) {
  const file = path.join(root,'.harness/slices/upkeep.md')
  if (seen.cleaned || !fs.lstatSync(file,{throwIfNoEntry:false})?.isFile()) return ''
  seen.cleaned = true
  const count = fs.readFileSync(file,'utf8').match(/^- \d{4}-\d\d-\d\d /gm)?.length
  return count ? 'Left over in this project: ' + count + (count === 1 ? ' note' : ' notes') + ' in .harness/slices/upkeep.md, for example dead code. When you write a plan, give it a clean-up step, as .harness/skills/upkeep/SKILL.md shows. For a small change or a question, do only that.' : ''
}

// Independent of recording. Keep only a time-limited signal per host and session.
async function remind(root, host, data) {
  if (typeof data.session_id !== 'string' || !data.session_id) return
  const event = data.hook_event_name
  if (!['UserPromptSubmit','SessionEnd','PreToolUse','PostToolUse','PostToolUseFailure','Stop'].includes(event)) return
  const state = path.join(root,'.harness/state')
  const stat = file => fs.lstatSync(file,{throwIfNoEntry:false})
  if (!stat(path.dirname(state))?.isDirectory() || (stat(state) && !stat(state).isDirectory())) return
  const id = createHash('sha256').update(host+'\0'+data.session_id).digest('hex')
  const flag = path.join(state,'turn-'+id)
  const s = stat(flag)
  if (s && (!s.isFile() || s.nlink !== 1)) return
  const clear = () => { if (s) fs.rmSync(flag,{force:true}) }
  // The slices of this session stay known after a turn. The count of code files starts again with each message.
  const memo = path.join(state,'plan-'+id), m = stat(memo)
  if (m && (!m.isFile() || m.nlink !== 1)) return
  const seen = {files:[],made:[],slices:[],asked:[],brought:[],free:[],go:false,...(m ? JSON.parse(fs.readFileSync(memo,'utf8')) : {})}
  const write = (file,value) => {
    fs.mkdirSync(state,{recursive:true,mode:0o700})
    fs.writeFileSync(file,JSON.stringify(value),{mode:0o600,flag:fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_TRUNC|fs.constants.O_NOFOLLOW})
  }
  if (event === 'SessionEnd') { fs.rmSync(memo,{force:true}); return clear() }
  if (event === 'UserPromptSubmit') {
    const dir = path.join(root,'.harness/slices'), before = JSON.stringify(seen), prompt = String(data.prompt ?? '')
    // The end of a background task is no message of the user. Another agent can give work, and it can never start a plan.
    const agent = /^\s*\[T3 Code: [^\]]*not (?:the|from the) user\b/.test(prompt)
    if (!/^\s*(?:\[SYSTEM|<task-notification)/.test(prompt)) {
      const waiting = !agent && stat(dir)?.isDirectory() ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).map(f => f.slice(0,-3)).filter(name => sliceFacts(root,name)?.word === 'needs you') : []
      Object.assign(seen,{files:[],made:[],go:!agent && goWords.test(prompt),brought:[...new Set([...seen.brought,...waiting])]})
    }
    const note = [unreadNote(root),cleanNote(root,seen)].filter(Boolean).join('\n\n')
    if (JSON.stringify(seen) !== before) write(memo,seen)
    clear()
    return note ? {hookSpecificOutput:{hookEventName:event,additionalContext:note}} : undefined
  }
  const config = path.join(root,'.harness/config.json')
  const settings = stat(config) ? JSON.parse(fs.readFileSync(config,'utf8')) : {}
  if (event === 'PreToolUse') {
    const deny = reason => reason ? {hookSpecificOutput:{hookEventName:event,permissionDecision:'deny',permissionDecisionReason:reason}} : undefined
    const long = longName(root,data)
    if (long || settings.planFirst === false) return deny(long)
    const before = JSON.stringify(seen), reason = planGate(fs.realpathSync(root),data,seen)
    if (JSON.stringify(seen) !== before) write(memo,seen)
    return deny(reason)
  }
  let fresh = () => false
  if (event === 'PostToolUse' && !failedTool(data)) {
    const tool = String(data.tool_name || '').toLowerCase(), line = String(data.tool_input?.command ?? data.tool_input?.cmd ?? '')
    fresh = name => { const f = stat(path.join(root,'.harness/slices',name + '.md')); return f && Date.now()-f.mtimeMs < 15000 }
    const names = editTools.includes(tool) ? editedPaths(tool,data.tool_input).flatMap(slicesIn) : category(tool) === 'shell' ? slicesIn(line).filter(fresh) : []
    if (names.some(name => !seen.slices.includes(name))) { seen.slices = [...new Set([...seen.slices,...names])]; write(memo,seen) }
  }
  if (settings.remind === false) return clear()
  const command = typeof settings.check === 'string' ? settings.check.trim() : ''
  const current = s && Date.now()-s.mtimeMs < 24*3600000
  let turn = {}
  if (current) {
    const raw = fs.readFileSync(flag,'utf8')
    turn = raw.startsWith('{') ? JSON.parse(raw) : {check:'edited'}
  }
  const save = () => write(flag,turn)
  if (event === 'Stop') {
    // The user reads a plan on its page, and the last question there starts it.
    if (settings.planFirst !== false && !data.stop_hook_active && startInChat.test(data.last_assistant_message || '')) return {decision:'block',reason:'Do not ask the user to start a plan in the chat. ' +
      'Put the current plan, with the answers that you have, in its slice as "needs you" and open it with "node .harness/skills/interrogator/review.mjs questions". Its last question is: start, show the plan again, or ask more. ' +
      'If that page cannot open, say so and give the plan in the chat.'}
    if (command && data.background_tasks?.length) return
    if (!current || data.background_tasks?.length || (data.stop_hook_active && !command)) return clear()
    clear()
    const reply = data.last_assistant_message || ''
    const single = turn.slices && !data.stop_hook_active && await askNote(root,turn.slices).catch(() => '')
    const again = ' Then give the user your complete answer again, not only this check.'
    if (/\b(blocked|awaiting your|need your|cannot verify|could not verify|unable to verify|stopping as requested)\b/i.test(reply))
      return single ? {decision:'block',reason:single + again} : undefined
    const notes = [single]
    let tell = ''
    if (command && turn.check) {
      const {code,output,late} = await runCheck(root,command)
      if (late || code === 126 || code === 127) tell = 'The project check "' + command + '" ' +
        (late ? 'did not finish in ' + checkSeconds + ' seconds' : 'could not start') + '. Its result is unknown.'
      else if (code !== 0) {
        turn.tries = (turn.tries || 0) + 1
        if (turn.tries >= 3) return {systemMessage:'The project check "' + command + '" still fails after three tries.'}
        save()
        return {decision:'block',reason:'The project check "' + command + '" failed:\n' + output.trim() +
          '\nFix the cause. If the check is wrong or something is out of reach, do not work around it. Say what blocks you.'}
      }
      if (data.stop_hook_active) return
    }
    if (turn.commitFailed && !/\b(commit failed|failed to commit|could not commit|commit was rejected)\b/i.test(reply))
      notes.push('Git commit failed. Verify the requested commit or report the failure.')
    const result = /\b(pass(?:es|ed|ing)?|green|succeed(?:s|ed)?|verified|confirmed|observed|exit (?:code )?0)\b|proof\.md/i.test(reply)
    if (!command && turn.check && (turn.check !== 'passed' || !result))
      notes.push('Check the changed behavior after the last edit and report the result or gap.')
    const commit = commitNote(root,(turn.slices ?? []).filter(name => sliceFacts(root,name)?.word === 'done'))
    notes.push(commit)
    const git = turn.check && !commit && gitReminder(root,reply)
    if (!command) notes.push(git)
    if (turn.documents) notes.push(documentNote(root,turn.documents))
    if (turn.memory) notes.push(memoryNote(root))
    if (turn.slices && settings.userTest !== false) {
      const note = userTestNote(root,seen)
      if (note) { notes.push(note); write(memo,seen) }
    }
    const reason = notes.filter(Boolean).join(' ')
    // The next message replaces the answer on the user's screen, so ask for the whole answer again.
    if (reason) return {decision:'block',reason:reason + again}
    // After a real check the Git state is news for the person. It does not need another agent turn.
    if (command && git) tell = (tell + ' Uncommitted changes remain.').trim()
    if (tell) return {systemMessage:tell}
    return
  }
  const tool = String(data.tool_name || '').toLowerCase()
  const input = data.tool_input
  if (!failedTool(data) && editTools.includes(tool)) {
    const paths = editedPaths(tool,input)
    if (paths.length && paths.every(file => /\.(md|mdx|txt|rst)$/i.test(file))) {
      const slices = paths.flatMap(slicesIn)
      if (slices.length) turn.slices = [...new Set([...turn.slices ?? [],...slices])]
      if (paths.some(file => memoryFile.test(file))) turn.memory = true
      const documents = documentsIn(root,paths)
      if (documents.length) turn.documents = [...new Set([...turn.documents ?? [],...documents])]
      return turn.slices || turn.memory || turn.documents ? save() : undefined
    }
    turn.check = 'edited'
    return save()
  }
  if (category(tool) !== 'shell') return
  const line = String(input?.command ?? input?.cmd ?? '').trim()
  const failed = failedTool(data)
  if (command && shellEdit.test(line)) turn.check = 'edited'
  const changed = shellEdit.test(line) ? slicesIn(line) : /\b(?:python3?|node|mv|cp)\b/.test(line) ? slicesIn(line).filter(fresh) : []
  if (changed.length) {
    turn.slices = [...new Set([...turn.slices ?? [],...changed])]
    save()
  }
  if (/(?:^|&&|;|\n)\s*git\s+(?:(?:-C|-c)\s+\S+\s+)*commit(?:\s|$)/.test(line)) {
    if (failed) turn.commitFailed = true
    else delete turn.commitFailed
    return turn.check || turn.commitFailed ? save() : clear()
  }
  if (!turn.check) return
  if (command) return save()
  // The project has no check. Find a test run at the start of any part of the command, for example "cd app && npm test 2>&1 | tail".
  // Echoing a command, a lint, a build or opening a browser proves no behavior. A pipe hides the exit code,
  // so the reply must also state the result.
  const runner = line.split(/&&|\|\||[;|\n]/).map(part => part.trim())
    .filter(part => !/\bproof(?:\.mjs)?\s+(?:--\s+)?--check\b/.test(part))
    .map(part => testCommand.exec(part)?.[1]).find(Boolean)
  if (!runner) return
  if (failed) turn.failed = runner
  else if (turn.failed === runner) delete turn.failed
  turn.check = turn.failed ? 'failed' : 'passed'
  save()
}

// An agent that proves its own repair can repeat the same tests for an hour, and it does not see that it is stuck. On
// 2026-12-25 one ran a suite 700 times after the feature was ready. So the hook counts the runs and watches the clock.
const testCommand = /^(?:\w+=\S+\s+)*(?:(?:nice|time|npx|uv run)\s+)*((?:npm|pnpm|yarn|bun) (?:run )?(?:test|proof|e2e)(?::\S+)?|(?:python3? -m )?(?:pytest|unittest)|vitest|jest|playwright test|go test|cargo test|make test|(?:bash|sh) \S*(?:test|e2e|smoke)\S*|node --test|node \.harness\/skills\/verify\/proof\.mjs)(?:\s|$)/i
// One run to see the result, and five to prove it.
const mostRuns = 6, testMinutes = 10

/** How many times a command runs the same tests. A loop over files or folders runs each test one time, and a loop
 *  with no readable end counts as endless. */
function testRuns(line) {
  const loops = [], runs = new Map()
  const listed = list => {
    const seq = /^(?:\$\(|`)\s*seq\s+(\d+)(?:\s+(\d+))?(?:\s+(\d+))?\s*[)`]$/.exec(list), braces = /^\{(\d+)\.\.(\d+)\}$/.exec(list)
    if (seq) { const [a,b,c] = seq.slice(1).map(n => n && Number(n)); return b === undefined ? a : c === undefined ? b - a + 1 : Math.floor((c - a) / (b || 1)) + 1 }
    if (braces) return Math.abs(braces[2] - braces[1]) + 1
    return /^[\d\s]+$/.test(list) ? list.split(/\s+/).length : 1
  }
  const text = line.replace(/(<<-?\s*(["']?)(\w+)\2[^\n]*)\n[\s\S]*?\n\s*\3(?=\s|$)/g,'$1')
    .replace(/\bfor\s*\(\((.*?)\)\)/g,(_,head) => 'repeat ' + (/<=?\s*(\d+)/.exec(head)?.[1] ?? Infinity) + ' ')
  for (let part of text.split(/&&|\|\||[;|\n]/)) {
    let once = 1
    for (let rest; ; part = rest) {
      part = part.trim()
      const each = /^for\s+(\w+)\s+in\s+(.+)$/.exec(part), many = /^repeat\s+(\d+|Infinity)\b\s*(.*)$/.exec(part), until = /^(?:while|until)\s+(.+)$/.exec(part)
      if (each) loops.push({times:listed(each[2].trim()),name:each[1]})
      else if (many && many[2]) { once = Number(many[1]); rest = many[2]; continue }
      else if (many) loops.push({times:Number(many[1])})
      else if (until) {
        const end = /-l[te]\s+(\d+)|<=?\s*(\d+)/.exec(until[1])
        loops.push({times:/^(?:IFS=\S*\s+)?read\b/.test(until[1]) ? 1 : end ? Number(end[1] ?? end[2]) : Infinity})
        rest = until[1]; continue
      } else if (/^done\b/.test(part)) loops.pop()
      rest = part.replace(/^(?:(?:do|then|else|elif|if|!|\{|\()\s+|(?:ba|z)?sh\s+-\w*c\s+["'])/,'')
      if (rest === part || each || many) break
    }
    if (!testCommand.test(part)) continue
    const name = part.replace(/\d?>{1,2}\s*&?\S+/g,'').replace(/["')}\s]+$/,'').replace(/\s+/g,' ')
    const flag = Number(/\s--?(?:repeat-each|rerun-each|count)[= ](\d+)/.exec(part)?.[1] ?? 1)
    const times = loops.filter(l => !l.name || !new RegExp('\\$\\{?' + l.name + '\\b').test(part)).reduce((n,l) => n * l.times,flag * once)
    runs.set(name,(runs.get(name) ?? 0) + times)
  }
  return runs
}

/** A file of the project or its Git history changed after this moment. Without an answer from Git, say yes. */
function changedSince(root, at) {
  const git = (...args) => spawnSync('git',['--no-optional-locks',...args],{cwd:root,encoding:'utf8',timeout:1500,maxBuffer:32 * 1024 * 1024,windowsHide:true})
  const files = git('ls-files','-m','-o','--exclude-standard','-z'), log = git('rev-parse','--git-path','logs/HEAD')
  if (files.status !== 0 || log.status !== 0) return true
  return [...files.stdout.split('\0').filter(f => f && !f.startsWith('.harness/')),log.stdout.trim()]
    .some(file => (fs.lstatSync(path.resolve(root,file),{throwIfNoEntry:false})?.mtimeMs ?? 0) > at)
}

function watchTests(root, host, data) {
  const event = data.hook_event_name, state = path.join(root,'.harness/state')
  if (typeof data.session_id !== 'string' || !data.session_id || !fs.lstatSync(path.dirname(state),{throwIfNoEntry:false})?.isDirectory()) return
  const file = path.join(state,'tests-' + createHash('sha256').update(host + '\0' + data.session_id).digest('hex'))
  const s = fs.lstatSync(file,{throwIfNoEntry:false})
  if (s && (!s.isFile() || s.nlink !== 1)) return
  // Each message of the user starts the count again. The end of a background task is no message.
  if (event === 'SessionEnd' || (event === 'UserPromptSubmit' && !/^\s*(?:\[SYSTEM|<task-notification)/.test(String(data.prompt ?? '')))) return s && fs.rmSync(file,{force:true})
  const line = String(data.tool_input?.command ?? data.tool_input?.cmd ?? '')
  if (!['PreToolUse','PostToolUse','PostToolUseFailure'].includes(event) || category(String(data.tool_name || '')) !== 'shell' || /\bREPEAT_OK=1\b/.test(line)) return
  const runs = testRuns(line)
  if (!runs.size) return
  const config = path.join(root,'.harness/config.json')
  if (fs.existsSync(config) && JSON.parse(fs.readFileSync(config,'utf8')).remind === false) return
  const seen = {since:0,ms:0,total:0,said:false,runs:{},...(s ? JSON.parse(fs.readFileSync(file,'utf8')) : {})}
  const save = () => {
    fs.mkdirSync(state,{recursive:true,mode:0o700})
    fs.writeFileSync(file,JSON.stringify(seen),{mode:0o600,flag:fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_TRUNC|fs.constants.O_NOFOLLOW})
  }
  if (event !== 'PreToolUse') {
    if (seen.since) { seen.ms += Date.now() - seen.since; seen.since = 0 }
    const late = !seen.said && seen.ms > testMinutes * 60000
    if (late) seen.said = true
    save()
    if (late) return {hookSpecificOutput:{hookEventName:event,additionalContext:'Tests took ' + Math.round(seen.ms / 60000) + ' minutes since the last message of the user, in ' + seen.total + ' runs. ' +
      'Do you prove or repair speed, and not the task of the user? Then undo the part that does not hold, keep the rest, and finish the task. ' +
      'Is the suite slow? Run only the tests of your change until the end, and repair the slow part if it is small, as "Slow work" in .harness/skills/upkeep/SKILL.md shows.'}}
    return
  }
  const now = Date.now()
  for (const [name,times] of runs) {
    const id = createHash('sha256').update(name).digest('hex').slice(0,16)
    let had = seen.runs[id] ?? {n:0,at:now}
    if (had.n && had.n + times > mostRuns && changedSince(root,had.at)) had = {n:0,at:now}
    if (had.n + times > mostRuns) return {hookSpecificOutput:{hookEventName:event,permissionDecision:'deny',permissionDecisionReason:
      'This runs the same tests ' + (times === Infinity ? 'with no end' : had.n + times + ' times' + (had.n ? ' with no change in the project' : '')) + '. Five runs show that a change holds. ' +
      'Does a test fail at random? Read one failure: who answered on the port, which file, which order. If that does not give you the cause, undo the part that made it fail, keep the rest, and finish the task of the user. Do not wait for the user. ' +
      'Did the user ask for more runs? Only then put REPEAT_OK=1 in front of the command.'}}
    seen.runs[id] = {...had,n:had.n + times}; seen.total += times
  }
  seen.since = now
  save()
}

// A test browser of Playwright has no fixed signature. Without this option macOS asks the user for the keychain password,
// again for each new version. Playwright, Puppeteer and .harness/browser.mjs add the option themselves.
const testBrowser = /Google Chrome for Testing|ms-playwright|Chromium(?:\.app)?|headless[-_]shell/, browserStart = /--(?:headless|screenshot|dump-dom|print-to-pdf|remote-debugging-p|virtual-time-budget|user-data-dir|window-size)\b/
// A script can take the browser from a setting such as CHROME_PATH, so there each Chrome counts. LibreOffice also has --headless.
const scriptStart = /--(?:screenshot|dump-dom|print-to-pdf|remote-debugging-p|virtual-time-budget|user-data-dir|window-size)\b/
const asksKeychain = (text,browser = testBrowser,start = browserStart) => browser.test(text) && start.test(text) && !text.includes('--use-mock-keychain') && !/\.\s*launch(?:PersistentContext|_persistent_context)?\s*\(/.test(text)

function keepKeychainQuiet(data) {
  if (process.platform !== 'darwin' || data.hook_event_name !== 'PreToolUse' || category(String(data.tool_name || '')) !== 'shell') return
  const line = String(data.tool_input?.command ?? data.tool_input?.cmd ?? '')
  if (line.includes('--use-mock-keychain')) return
  // The values that the command sets itself, for example S=~/skills; node $S/draw.mjs, and the folder that it goes to.
  const names = Object.fromEntries([...line.matchAll(/(?:^|[\s;&|])([A-Za-z_]\w*)=["']?([^\s;&|"']+)/g)].map(m => [m[1],m[2]]))
  const text = line.replace(/\$\{?(\w+)\}?/g,(all,name) => names[name] ?? process.env[name] ?? all), home = name => name.replace(/^~(?=\/)/,os.homedir())
  const folders = ['',...[...text.matchAll(/(?:^|[\s;&|(])cd\s+["']?([^\s;&|"']+)/g)].map(m => home(m[1]))]
  const script = name => folders.map(folder => path.resolve(data.cwd || '.',folder,home(name))).filter(file => fs.statSync(file,{throwIfNoEntry:false})?.size < 400000)
    .some(file => asksKeychain(fs.readFileSync(file,'utf8'),/chrom(?:e|ium)/i,scriptStart))
  if (asksKeychain(line) || (text.match(/[^\s'"=;|&()<>]+\.(?:py|sh|bash|zsh|[cm]?js|ts|rb)\b/g) ?? []).slice(0,8).some(script)) return {hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:
    'This starts a test browser without --use-mock-keychain, so macOS asks the user for the keychain password. Use the agent-browser skill, or add --use-mock-keychain --password-store=basic to the start of that browser.'}}
}

// Claude Code and Codex pass one JSON object on stdin. Drain oversized input without retaining it.
export async function receive(host) {
  try {
    let text = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) if (text.length <= 1024 * 1024) text += chunk;
    if (text.length <= 1024 * 1024) {
      const data = JSON.parse(text);
      const root = fileURLToPath(new URL("../",import.meta.url))
      let output
      try { output = keepKeychainQuiet(data) } catch {}
      try { output ||= watchTests(root,host,data) } catch {}
      output ||= await remind(root,host,data)
      if (output) console.log(JSON.stringify(output))
      const event = failedTool(data) ? 'tool-failed' : hooks.get(data.hook_event_name);
      const usage = event === "usage" ? data.token_usage : null;
      record(fileURLToPath(new URL("../", import.meta.url)), {
        host, session: data.session_id, event, tool: data.tool_name, args: data.tool_input,
        durationMs: data.duration_ms, inputTokens: usage?.input_tokens, outputTokens: usage?.output_tokens,
      });
    }
  } catch {}
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL('./state/', import.meta.url))
  const marker = dir + 'observe.enabled'
  const action = process.argv[2]
  if (action === 'on') {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    fs.closeSync(fs.openSync(marker, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_NOFOLLOW, 0o600))
  }
  if (action === 'off') fs.rmSync(marker, { force: true })
  const enabled = fs.existsSync(marker)
  const sessions = new Map()
  let skipped = 0
  for (const name of ['observe.1.jsonl', 'observe.jsonl']) {
    const file = dir + name
    if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) continue
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!line) continue
      try {
        const e = JSON.parse(line)
        if (!['claude','codex','opencode'].includes(e.host) ||
            !/^[a-f0-9]{16}$/.test(e.session) || !Number.isFinite(Date.parse(e.at)) ||
            !events.has(e.event)) {
          skipped++
          continue
        }
        const key = e.host + '/' + e.session
        const s = sessions.get(key) ?? {host:e.host, session:e.session, first:e.at,
          events:0, turns:0, tools:0, failures:0, reportedUsd:null, inputTokens:null, outputTokens:null, durationMs:null}
        s.events++
        if (['invoked','read'].includes(e.access)) {
          for (const name of Array.isArray(e.skills) ? e.skills : [e.skill]) {
            if (!skills.has(name) && !learned(name)) continue
            const names = s[e.access] ??= []
            if (!names.includes(name)) names.push(name)
          }
        }
        if (e.event.startsWith('turn-')) s.turns++
        if (e.event.startsWith('tool-')) s.tools++
        if (e.event.endsWith('-failed')) s.failures++
        if (Number.isFinite(e.costUsd)) s.reportedUsd = (s.reportedUsd ?? 0) + e.costUsd
        for (const key of ['inputTokens','outputTokens','durationMs']) {
          if (Number.isSafeInteger(e[key]) && e[key] >= 0) s[key] = (s[key] ?? 0) + e[key]
        }
        s.last = e.at
        s.lastEvent = e.event
        sessions.set(key,s)
      } catch { skipped++ }
    }
  }
  const list = [...sessions.values()].sort((a,b)=>b.last.localeCompare(a.last))
  if (process.argv.includes('--json')) console.log(JSON.stringify({enabled,skipped,sessions:list},null,2))
  else {
    console.log('Local activity recording ' + (enabled ? 'on' : 'off') + ' · ' + list.length + ' sessions · ' + skipped + ' unreadable events')
    if (list.length) console.table(list.slice(0,20).map(({first,...s})=>({...s,reportedUsd:s.reportedUsd ?? 'unknown'})))
    else console.log('No sessions recorded. Check project hook permissions and start a new session.')
  }
}
