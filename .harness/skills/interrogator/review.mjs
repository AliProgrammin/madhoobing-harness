// Reviews on a page in Interrogator. A missing or stale review falls back to chat.
// Usage: review.mjs <file.md | page.html | http://localhost:PORT/> [more files] [--title "<title>"]
//        review.mjs questions        every plan and open question of the slices, on one page. Each plan has its own start, and
//                                    each answer goes in its slice.
//        review.mjs feedback [id]    what the user sent last, or in one review
//        review.mjs wait [id]        wait again for the answer, after a wait that stopped
//        review.mjs reopen [id]      the last review again, or an older one
// A project has one open page. When one is open already, the files join it and the user answers everything with one send.
// Options: --project <folder> for another project, --no-open to print the address only.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { answerSlice, asksNext, asksOf, commentsOf, kindOf, mocksOf, NEXT, nextBlock, nextOf, questionPages, readAnswers, sliceStatus, todoOf } from './questions.mjs'

const args = process.argv.slice(2)
const option = name => args.includes(name) ? args.splice(args.indexOf(name),2)[1] : undefined
const flag = name => args.includes(name) && !!args.splice(args.indexOf(name),1)
const project = option('--project'), title = option('--title'), quiet = flag('--no-open')
const root = fs.realpathSync(project ?? home())
const emit = event => {
  // The answer stays with the review, so that an agent finds it when nobody waited for it.
  if (event.event === 'result') save(path.join(path.dirname(event.result),'event.json'),event)
  say(event)
}
const say = event => console.log(JSON.stringify(event))
const read = file => fs.readFileSync(file, 'utf8')
const json = file => JSON.parse(read(file).replace(/^\uFEFF/, ''))
const digestOf = docs => digest(docs.map(d => d.text).join('\0'))
const digest = text => createHash('sha256').update(text).digest('hex')
const state = path.join(root, '.harness/state/reviews')
const today = () => new Date().toLocaleDateString('sv')
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms))
/** The project of this file. A link in the home folder starts it for the project of the current folder. */
function home() {
  const own = fs.realpathSync(fileURLToPath(new URL('../../../', import.meta.url)))
  if ((fs.realpathSync(path.dirname(path.dirname(path.resolve(process.argv[1])))) + path.sep).startsWith(own + path.sep)) return own
  const here = process.cwd()
  for (let dir = here;; dir = path.dirname(dir)) {
    if (['.harness/setup.mjs','.git'].some(name => fs.existsSync(path.join(dir,name)))) return dir
    if (dir === path.dirname(dir)) return here
  }
}
const alive = pid => { try { process.kill(pid,0); return true } catch { return false } }

function executable() {
  let tool = 'interrogator'
  for (const file of [path.join(root,'.harness/config.json'), path.join(root,'.harness/local/config.json')]) {
    if (fs.existsSync(file)) tool = json(file).reviewTool ?? tool
  }
  if (tool !== 'interrogator') throw Error('Review preference is Markdown.')
  if (process.env.INTERROGATOR_BIN) {
    if (!path.isAbsolute(process.env.INTERROGATOR_BIN)) throw Error('INTERROGATOR_BIN must be an absolute path.')
    return process.env.INTERROGATOR_BIN
  }
  const dirs = [...(process.env.PATH || '').split(path.delimiter), path.join(os.homedir(),'.local/bin')]
  for (const name of ['interrogator','plannotator']) for (const dir of dirs.filter(path.isAbsolute)) {
    const file = path.join(dir, name + (process.platform === 'win32' ? '.exe' : ''))
    try {
      fs.accessSync(file, fs.constants.X_OK)
      if (fs.statSync(file).isFile()) return file
    } catch {}
  }
  throw Error('No local Interrogator executable.')
}

// The user looks at the page in their own browser. A test names its own program, so no window opens.
function openPage(url) {
  if (quiet) return
  const [bin, args] = process.env.INTERROGATOR_OPENER ? [process.env.INTERROGATOR_OPENER,[url]] : process.platform === 'darwin' ? ['open',[url]] : process.platform === 'win32' ? ['cmd',['/c','start','',url]] : ['xdg-open',[url]]
  spawn(bin,args,{stdio:'ignore',detached:true}).on('error',() => {}).unref()
}

/** The records of earlier reviews, the newest first. */
function sessions() {
  const all = []
  for (const id of fs.existsSync(state) ? fs.readdirSync(state) : []) {
    try {
      const s = {id,...json(path.join(state,id,'request.json')),sent:fs.existsSync(path.join(state,id,'result.json'))}
      // The address of a page counts only while its process runs.
      s.alive = !!s.pid && alive(s.pid)
      if (!s.alive) delete s.url
      all.push(s)
    } catch {}
  }
  // The files of one request can be on the page of another one, while that page is open.
  for (const s of all) if (s.joined) {
    const host = all.find(h => h.id === s.joined && h.alive && !h.sent)
    if (host) s.page = host.url; else delete s.joined
  }
  return all.sort((a,b) => String(b.started).localeCompare(String(a.started)))
}

function sessionFolder() {
  for (const dir of [path.dirname(path.dirname(state)), path.dirname(state), state]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, {mode:0o700})
    if (!fs.lstatSync(dir).isDirectory()) throw Error('Review state must be a local directory.')
  }
  // Without the harness, this folder holds only pages of the user. Git leaves it out.
  if (!fs.existsSync(path.join(root,'.harness/setup.mjs')) && !fs.existsSync(path.join(root,'.harness/.gitignore'))) fs.writeFileSync(path.join(root,'.harness/.gitignore'),'*\n')
  return fs.mkdtempSync(path.join(state,'session-'))
}

async function review(targets) {
  const docs = targets.map(arg => {
    const app = /^http:\/\/(?:localhost|127\.0\.0\.1):\d+(?:\/|$)/.test(arg)
    const kind = app ? 'app' : {'.md':'md','.html':'html','.htm':'html'}[path.extname(arg).toLowerCase()]
    if (!kind) throw Error('Choose a Markdown file, an HTML file or a local address such as http://localhost:3000/.')
    const file = app ? arg : fs.realpathSync(path.resolve(arg))
    if (!app && (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile())) throw Error('Choose a file inside this project.')
    let text = app ? arg : read(file)
    if (!text.trim()) throw Error('The review document is empty.')
    // A plan ends with the question what to do next. Only a draft gets it, never a document of the project.
    if (kind === 'md' && file.startsWith(path.join(root,'.harness/state') + path.sep) && /\bplan\b/i.test([title,/^#[ \t]+(.+)$/m.exec(text)?.[1]].join(' ')) && !asksNext(text)) {
      text = text.trimEnd() + '\n\n## The last question\n\n' + nextBlock + '\n'
      fs.writeFileSync(file,text)
    }
    return {kind,file,text}
  })
  for (const d of docs.filter(d => d.kind === 'md')) docs.push(...mocks(d,docs))
  if (!docs.length) throw Error('Choose a Markdown file, an HTML file or a local address such as http://localhost:3000/.')
  if (docs.length > 1 && docs.some(d => d.kind === 'app')) throw Error('Open a running app alone, not with other files.')
  const bin = executable(), folder = sessionFolder()
  const {answer,result,code,changed} = await show(bin,folder,docs,{title})
  const expected = {approved:0, annotated:1, dismissed:1}
  if (!Object.hasOwn(expected,answer.decision) || code !== expected[answer.decision])
    throw Error('Review did not return a valid decision.')
  // Comments stay useful after an edit. An approval of an older version does not.
  if (changed && answer.decision === 'approved') throw Error('The document changed during the review, so the approval is for an older version. Ask again.')
  const todo = answer.decision !== 'dismissed' && docs.some(d => d.kind === 'md' && asksNext(d.text)) && todoOf(nextOf(answer.feedback || '',answer.decision === 'approved'),today())
  emit({event:'result',decision:answer.decision,...(todo ? {todo} : {}),feedback:answer.feedback || '',result,...(changed ? {changed:true} : {})})
  process.exitCode = code
}

/** The mocks in a document, as files of the same review. */
function mocks({file,text},known) {
  return mocksOf(text).flatMap(target => {
    try {
      const mock = fs.realpathSync(path.resolve(path.dirname(file),decodeURI(target)))
      if (!mock.startsWith(root + path.sep) || known.some(d => d.file === mock)) return []
      return [{kind:'html',file:mock,text:read(mock)}]
    } catch { return [] }
  }).filter((d,i,all) => d.text.trim() && all.findIndex(a => a.file === d.file) === i)
}

/** Every open question of the project on one page. The answers go in the slices, also when nobody reads the output. */
async function questions() {
  const slices = path.join(root,'.harness/slices')
  const file = item => path.join(slices,item + '.md')
  const names = fs.existsSync(slices) ? fs.readdirSync(slices).filter(f => f.endsWith('.md') && f !== 'README.md').sort() : []
  const name = path.basename(root)
  const pages = questionPages(name,names.map(f => ({id:f.slice(0,-3),body:read(path.join(slices,f))})),
    target => path.posix.join('../slices',target))
  const asks = pages.flatMap(p => p.asks), kinds = pages.map(p => kindOf(p.asks))
  if (!asks.length) return emit({event:'none',reason:'No slice asks the user something now.'})
  // Always the same path, because Interrogator finds an unsent answer again by the path.
  const bin = executable()
  const docs = pages.map(p => ({kind:'md',file:path.join(root,'.harness/state',p.id ? `plan-${p.id}.md` : 'questions.md'),text:p.text}))
  for (const [i,p] of pages.entries()) {
    p.files = [docs[i].file]
    for (const mock of mocks(docs[i],docs)) { docs.push(mock); p.files.push(mock.file) }
  }
  let before
  for (const s of sessions().filter(s => s.kind === 'questions' && !s.sent && (s.url || s.page))) {
    const url = s.url ?? s.page, open = await pageOf(url)
    if (!open) continue
    if (s.sha256 === digestOf(docs)) {
      if (!open.openTabs) openPage(url)
      return emit({event:'open',url,reason:'This page is open already. Its answers go in the slices.'})
    }
    // This process takes the place of the older one, at the same address. The page brings the started answers along.
    fs.writeFileSync(path.join(state,s.id,'replaced'),'')
    process.kill(s.pid)
    for (let i = 0; i < 50 && alive(s.pid); i++) await sleep(100)
    if (s.url) before = {url,openTabs:open.openTabs}
  }
  const folder = sessionFolder()
  for (const doc of docs.slice(0,pages.length)) fs.writeFileSync(doc.file,doc.text,{mode:0o600})
  const {answer,result} = await show(bin,folder,docs,{title:title ?? titleOf(asks,kinds,name),kind:'questions',before})
  const done = {answered:[],later:[],changed:[],open:[]}, todo = [], day = today()
  for (const [i,p] of pages.entries()) {
    const own = pages.length > 1 ? {...answer,feedback:part(answer.feedback || '',p.files,files(docs))} : answer
    const next = settle(p.asks,kinds[i] === 'plan',own,done,day,file)
    if (next) todo.push(p.id ? `The plan .harness/slices/${p.id}.md: ${next}` : next)
  }
  const waits = pages.length > 1 && answer.decision !== 'dismissed' ? names.filter(f => sliceStatus(read(path.join(slices,f))).word === 'needs you') : []
  if (waits.length) todo.push(`The user left these open, so do not start them: ${waits.map(f => '.harness/slices/' + f).join(', ')}. Run "review.mjs questions" one more time in the background, so that they wait on the page, and go on with your work.`)
  emit({event:'result',kind:'questions',decision:answer.decision,...(todo.length ? {todo:todo.join('\n')} : {}),...done,comments:commentsOf(answer.feedback || ''),feedback:answer.feedback || '',result})
}

/** What the page is about, for its tab and for the list of a page of another project: the result of the plan, or how many
 *  things wait. */
function titleOf(asks,kinds,name) {
  const plans = kinds.filter(k => k === 'plan').length, plan = asks.find(a => a.plan)
  const topic = plan && (plan.topic || plan.title).replace(/\s+/g,' ').trim()
  if (plans === 1) return topic.length > 90 ? topic.slice(0,89).trimEnd() + '\u2026' : topic
  return plans ? `${plans} plans of ${name}` : `${asks.length === 1 ? 'One question' : asks.length + ' questions'} of ${name}`
}

/** Put the answers of one document in its slices, and give the instruction for the agent. Nothing when the user said
 *  nothing about it. `done` collects what happened with each question. */
function settle(asks,isPlan,answer,done,day,file) {
  const given = answer.decision === 'dismissed' ? [] : readAnswers(answer.feedback || '')
  const plain = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')
  // The page says that Approve accepts every recommendation. Nothing else gives a question an answer of its own.
  const approved = answer.decision === 'approved', comments = commentsOf(answer.feedback || '')
  const said = given.some(g => g.question === NEXT && g.answer)
  let heard = (approved && isPlan) || said || !!comments
  // A comment or an answer with no answer to the last question: the user sees the plan again.
  const next = isPlan ? nextOf(answer.decision === 'dismissed' ? '' : answer.feedback || '',approved) : 'plan'
  const start = approved || (isPlan && next === 'start')
  asks.filter(a => !a.whole).forEach((ask,i) => {
    const a = given.find(g => g.number === i + 1 && plain(g.question) === plain(ask.head))
    if (a) Object.assign(ask,{answer:a.answer,note:a.note,skipped:a.skipped})
  })
  if (start) for (const ask of asks) if (!ask.answer && !ask.note && !ask.skipped && ask.recommended) Object.assign(ask,{answer:ask.recommended,approved:true})
  for (const item of new Set(asks.map(a => a.item))) {
    const own = asks.filter(a => a.item === item)
    let missed = own.map(a => a.question)
    try {
      const body = read(file(item))
      // An approval is for the plan that the user read, not for a newer one.
      if (start && asksOf(item,body)[0]?.plan !== own[0].plan) throw Error()
      const out = answerSlice(body,own,day,{next:own[0].whole && !said && !comments && !approved ? '' : next})
      missed = out.missed
      const fresh = path.join(path.dirname(file(item)),`.${item}.${process.pid}.tmp`)
      fs.writeFileSync(fresh,out.body)
      fs.renameSync(fresh,file(item))
    } catch {}
    for (const a of own) {
      const list = !a.answer && !a.note && !a.skipped ? done.open : missed.includes(a.question) ? done.changed : a.skipped && !a.answer ? done.later : done.answered
      if (list === done.answered || list === done.changed) heard = true
      list.push({slice:`.harness/slices/${item}.md`,title:a.title,question:a.head,...(a.answer ? {answer:a.answer} : {}),...(a.note ? {note:a.note} : {})})
    }
  }
  return heard ? todoOf(next,day) : ''
}

/** What the user sent, or the address of the page that still waits. An answer that no agent read comes first. */
function feedback(id) {
  const all = sessions(), has = (s,file) => fs.existsSync(path.join(state,s.id,file))
  const s = all.find(s => id ? s.id === id : has(s,'event.json') && !has(s,'read')) ?? (id ? null : all.find(s => s.sent || s.url || s.page))
  if (!s) throw Error(id ? 'No review has this id.' : 'No review is saved yet.')
  const about = {session:s.id,file:s.file,files:s.files,title:s.title,started:s.started}
  if (!s.sent) return say({event:'waiting',...about,url:s.url ?? s.page})
  const {decision,feedback} = json(path.join(state,s.id,'result.json'))
  say({event:'result',...about,decision,feedback:feedback || '',...(has(s,'event.json') ? json(path.join(state,s.id,'event.json')) : {})})
  seen(path.join(state,s.id))
}

/** An agent has this answer now. */
const seen = folder => fs.writeFileSync(path.join(folder,'read'),'')

/** Wait again for a page that is open. The first wait can stop at a time limit or with its chat. */
async function wait(id) {
  const s = sessions().find(s => id ? s.id === id : s.url || s.page || s.sent)
  if (!s) throw Error(id ? 'No review has this id.' : 'No review is saved yet.')
  while (alive(s.pid) && !fs.existsSync(path.join(state,s.id,'event.json'))) await sleep(500)
  if (!fs.existsSync(path.join(state,s.id,'result.json'))) throw Error(STOPPED)
  feedback(s.id)
}

function reopen(id) {
  const s = sessions().find(s => !id || s.id === id)
  if (!s) throw Error(id ? 'No review has this id.' : 'No review is saved yet.')
  return s.kind === 'questions' ? questions() : review((s.files ?? [s.file]).map(f => /^http:/.test(f) ? f : path.join(root,f)))
}

/** What the page at this address shows, and how many tabs have it open. */
async function pageOf(url) {
  try { return await (await fetch(url + '/api/plan',{signal:AbortSignal.timeout(3500)})).json() } catch { return null }
}

const save = (file,value) => {
  fs.writeFileSync(file + '.tmp',JSON.stringify(value),{mode:0o600})
  fs.renameSync(file + '.tmp',file)
}
const changed = docs => docs.some(d => d.kind !== 'app' && (!fs.existsSync(d.file) || read(d.file) !== d.text))
const files = docs => docs.map(d => d.file)

/** Show the documents and give what the user sent about them. A project has one page: when one is open, the documents
 *  join it at its address. So the user finds everything in one tab and sends one time. */
async function show(bin,folder,docs,{title,kind,before}) {
  const app = docs[0].kind === 'app', id = path.basename(folder), skip = new Set()
  const name = d => app ? d.file : path.relative(root,d.file)
  const record = {file:name(docs[0]),...(docs.length > 1 ? {files:docs.map(name)} : {}),...(kind ? {kind} : {}),title,sha256:digestOf(docs),started:new Date().toISOString(),pid:process.pid}
  const note = more => save(path.join(folder,'request.json'),{...record,...more})
  note()
  // The version that the user sees. A document can change after the review.
  if (!app) docs.forEach((d,i) => fs.writeFileSync(path.join(folder,`seen-${i + 1}-${path.basename(d.file)}`),d.text,{mode:0o600}))
  while (!app) {
    const page = await openPageOf(id,record.started,skip)
    if (!page) break
    const sent = await join(page,folder,docs,note)
    if (sent) return sent
    // The process of that page ended or does not know this step. Its address is free only when it ended.
    note()
    if (alive(page.pid)) skip.add(page.id); else before = {url:page.url,openTabs:page.openTabs}
  }
  return own(bin,folder,docs,{title,kind,before,note})
}

/** The open page of this project, or null. A running app has its own page, because it cannot be one file of several. */
async function openPageOf(id,started,skip) {
  for (;;) {
    // Two requests can start in the same moment: the older one gets the page and the other one waits for it.
    const s = sessions().filter(s => s.alive && !s.sent && !s.joined && s.id !== id && !skip.has(s.id) && !/^http:/.test(s.file)
      && (s.url || (s.started + s.id < started + id && Date.now() - Date.parse(s.started) < 20000))).at(-1)
    if (!s) return null
    if (s.url) {
      const open = await pageOf(s.url)
      if (open) return {...s,openTabs:open.openTabs}
      skip.add(s.id)
    } else await sleep(300)
  }
}

/** Put the documents on a page that another process owns, and wait for the part of the answer that is about them. */
async function join(page,folder,docs,note) {
  const id = path.basename(folder), ask = path.join(state,page.id,`join-${id}.json`), result = path.join(folder,'result.json')
  const stop = () => {
    fs.rmSync(ask,{force:true})
    if (fs.existsSync(path.join(folder,'replaced'))) replaced()
    process.exit(2)
  }
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
  try {
    save(ask,{folder:id,files:files(docs)})
    // The owner removes the note when the page shows the documents.
    for (let i = 0; fs.existsSync(ask); i++) {
      if (i > 80 || !alive(page.pid)) { fs.rmSync(ask,{force:true}); return null }
      await sleep(500)
    }
    note({joined:page.id})
    emit({event:'ready',url:page.url,joined:true,result,reason:'The open page of this project has these files now. Do not open another page.'})
    for (let last = false; !fs.existsSync(result); ) {
      if (last) return null
      last = !alive(page.pid)
      await sleep(500)
    }
    const answer = json(result)
    return {answer,result,code:answer.decision === 'approved' ? 0 : 1,changed:changed(docs)}
  } finally {
    process.off('SIGINT',stop)
    process.off('SIGTERM',stop)
  }
}

/** What the user said about these files. Interrogator gives one section for each file, below `## <its path>`. */
function part(feedback,mine,all) {
  const heads = new Map(all.map(file => ['## ' + file,file]))
  let at = null, found = false
  const lines = feedback.split('\n').filter(line => {
    at = heads.get(line) ?? at
    if (at !== null && mine.includes(at)) found = true
    return at === null || mine.includes(at)
  })
  return found || at === null ? lines.join('\n') : ''
}

function replaced() {
  emit({event:'replaced',reason:'A newer page has every open question. Its answers go in the slices. Continue your other work.'})
  process.exit()
}

/** Own the page of the project: show the documents, take the files of other requests, and give each one its answers. */
async function own(bin,folder,docs,{title,kind,before,note}) {
  const guests = [], result = path.join(folder,'result.json')
  // A note that is gone tells the other request that the page shows its files.
  const admit = more => { guests.push(...more); for (const g of guests) fs.rmSync(g.ask,{force:true}) }
  let all = docs, sent, port = before && new URL(before.url).port, tabs = before?.openTabs
  for (;;) {
    const topics = guests.length + 1
    try {
      sent = await serve(bin,folder,all,{title:topics > 1 ? `${topics} topics for you` : title,kind,port,tabs,note,
        shown:() => admit([]),admit})
    } catch (error) {
      // The old address can be taken. The saved comments also come to a new address.
      if (!port || error.final) throw error
      port = tabs = undefined
      continue
    }
    if (!sent.more) break
    ;({all,port,tabs} = sent.more)
    guests.push(...sent.more.guests)
  }
  const answer = json(result)
  for (const g of guests) if (!fs.existsSync(path.join(state,g.folder,'replaced')) && !fs.existsSync(g.ask))
    save(path.join(state,g.folder,'result.json'),{...answer,feedback:part(answer.feedback || '',g.files,files(all))})
  if (guests.length) answer.feedback = part(answer.feedback || '',files(docs),files(all))
  return {answer,result,code:sent.code,changed:changed(docs)}
}

/** Files that other requests want on this page: what the page shows then, or null when nobody asks. */
function asked(folder,docs) {
  const all = [...docs], guests = []
  for (const name of fs.readdirSync(folder).filter(f => /^join-[\w-]+\.json$/.test(f)).sort()) {
    const ask = path.join(folder,name)
    try {
      const {folder:from,files} = json(ask)
      for (const file of files) {
        const kind = path.extname(file).toLowerCase() === '.md' ? 'md' : 'html', at = all.findIndex(d => d.file === file)
        if (!file.startsWith(root + path.sep)) throw Error()
        const doc = {kind,file,text:read(file)}
        if (at < 0) all.push(doc); else if (all[at].text !== doc.text) all[at] = doc
      }
      guests.push({ask,folder:from,files})
    } catch { fs.rmSync(ask,{force:true}) }
  }
  return guests.length ? {all,guests,same:all.length === docs.length && all.every((d,i) => d === docs[i])} : null
}

/** Run Interrogator until the user sends, or until another request brings more files. */
async function serve(bin,folder,docs,{title,kind,port:address,tabs,note,shown,admit}) {
  const [{file,text}] = docs, app = docs[0].kind === 'app', several = docs.length > 1
  const result = path.join(folder,'result.json')
  const env = {...process.env}
  for (const prefix of ['INTERROGATOR_', 'PLANNOTATOR_']) {
    delete env[prefix+'PORT']
    if (address) env[prefix+'PORT']=address
    env[prefix+'REMOTE']='0'
    env[prefix+'SHARE']='disabled'
    // A browser puts an old tab to sleep. The page must still wait when the user comes back.
    env[prefix+'NO_DISMISS']='1'
    env[prefix+'BROWSER']='none'
  }
  // On the page of questions there is nothing to approve: each answer stands alone.
  const child = spawn(bin, ['annotate',...files(docs),...(title ? ['--title',title] : []),'--gate','--json',...(kind ? [] : ['--require-approval']),'--result-file',result],
    {cwd:app || kind || several ? root : path.dirname(file),env,stdio:['ignore','pipe','pipe']})
  let url, session, failure, more, checking = false, missed = 0, output = ''
  const fail = message => {
    if (failure || child.exitCode !== null || child.signalCode !== null) return
    failure = message
    child.kill()
    setTimeout(() => { if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL') },2000).unref()
  }
  let interrupted = false
  const stop = () => { interrupted = true; fail('The review was interrupted.') }
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
  const startup = setTimeout(() => fail('The review did not start.'),15000)
  const check = async () => {
    if (!url || checking || failure) return
    checking = true
    try {
      const get = async route => {
        const res = await fetch(url+route,{redirect:'error',signal:AbortSignal.timeout(3500)})
        if (!res.ok) throw Error()
        return res
      }
      const data = await (await get('/api/plan')).json()
      if (!data.gate || data.sharingEnabled !== false || !data.serverSession || (session && session !== data.serverSession)) throw Error()
      missed = 0
      if (!session) {
        // Interrogator adds the mocks of a document itself, so the page can have more files than this list.
        const right = app ? data.mode === 'annotate-app' && new URL(data.targetUrl).href === new URL(file).href
          : several || data.bundle ? data.mode === 'annotate-bundle' && docs.every((d,i) => data.bundle[i] && fs.realpathSync(data.bundle[i].path) === d.file)
          : data.mode === 'annotate' && fs.realpathSync(data.filePath) === file && (docs[0].kind === 'html' ? data.renderAs === 'html' : data.plan === text)
        if (!right || changed(docs)) throw Error()
        const page = await get('/')
        if (!page.headers.get('content-type')?.includes('text/html') || !(await page.text()).includes('<html')) throw Error()
        if (failure || child.exitCode !== null || child.signalCode !== null) return
        session = data.serverSession
        clearTimeout(startup)
        // The Harness app reads this record to show that a page waits for the user.
        note({title,url})
        shown()
        emit({event:'ready',url,result})
        // A tab that has the page open goes on by itself. A second tab would only divide the attention of the user.
        if (!tabs) openPage(url)
      }
    } catch {
      // One missed answer can be a sleeping computer. The user can have comments on the page, so do not close it at once.
      if (!fs.existsSync(result) && (!session || ++missed > 5)) fail('The page is unavailable.')
    } finally { checking = false }
  }
  const watch = setInterval(check,5000)
  // Another request of this project can bring files for this page.
  const visit = app ? undefined : setInterval(async () => {
    if (!session || more || failure || fs.existsSync(result)) return
    const next = asked(folder,docs)
    if (!next) return
    const tabs = (await pageOf(url))?.openTabs
    if (next.same) {
      admit(next.guests)
      if (!tabs) openPage(url)
      return
    }
    more = {...next,tabs,port:new URL(url).port}
    child.kill()
  },1000)
  const listen = chunk => {
    if (url) return
    output = (output + chunk).slice(-4096)
    const port = output.match(/session ready:\s*http:\/\/(?:localhost|127\.0\.0\.1):(\d+)(?=[/\s])/i)?.[1]
    if (port) { url = 'http://127.0.0.1:' + port; void check() }
  }
  child.stderr.on('data',listen)
  child.stdout.on('data',listen)
  const code = await new Promise(resolve => {
    child.once('error',()=>{failure='Could not run Interrogator.'})
    child.once('close',resolve)
  })
  clearTimeout(startup)
  clearInterval(watch)
  clearInterval(visit)
  process.off('SIGINT',stop)
  process.off('SIGTERM',stop)
  if (fs.existsSync(path.join(folder,'replaced'))) replaced()
  if (more && !failure && !fs.existsSync(result)) return {more}
  if (failure || !session || !fs.existsSync(result)) throw Object.assign(Error(failure || !session && output.trim().split('\n').at(-1) || 'No verified response for this document.'),{final:interrupted || !!session})
  return {code}
}

const STOPPED = 'The page stopped before the user sent it. Their comments are saved. Open the same page again.'

/** Keep the page in a process of its own, and repeat here what it says.
 *  Claude Code, Codex and Orca end every process of a chat when the chat ends or a time limit comes. On 2026-12-25 a
 *  page ended like this while the user wrote on it. So the page belongs to no chat: a helper starts it and ends at once,
 *  which takes it out of the family of this process, and it does not get the mark that Orca puts on a chat. */
async function keep() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(),'review-')), out = path.join(folder,'out'), end = path.join(folder,'end')
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('ORCA_')))
  const start = `const {spawn} = require('node:child_process'), out = require('node:fs').openSync(process.argv[1],'a')
const page = spawn(process.execPath,process.argv.slice(2),{detached:true,stdio:['ignore',out,out]})
console.log(page.pid)
page.unref()`
  const helper = spawnSync(process.execPath,['-e',start,out,...process.argv.slice(1)],{env:{...env,HARNESS_REVIEW_END:end},encoding:'utf8',windowsHide:true})
  const pid = Number(helper.stdout)
  if (!pid) throw Error('The review did not start.')
  let done = false, rest = ''
  while (!done) {
    // Look at the process first, so that its last lines are not lost.
    done = fs.existsSync(end) || !alive(pid)
    const text = read(out), lines = text.slice(rest.length).split('\n').slice(0,-1)
    for (const line of lines) {
      console.log(line)
      rest += line + '\n'
      try { const e = JSON.parse(line); if (e.event === 'result') seen(path.dirname(e.result)) } catch {}
    }
    if (!done) await sleep(200)
  }
  const code = fs.existsSync(end) ? Number(read(end)) : 2
  if (!fs.existsSync(end)) say({event:'chat',reason:STOPPED})
  fs.rmSync(folder,{recursive:true,force:true})
  process.exitCode = code
}

const [command,...rest] = args, end = process.env.HARNESS_REVIEW_END
delete process.env.HARNESS_REVIEW_END
if (end) process.on('exit',code => fs.writeFileSync(end,String(code)))
const commands = {questions,feedback:() => feedback(rest[0]),wait:() => wait(rest[0]),reopen:() => reopen(rest[0])}
const page = !['feedback','wait'].includes(command)
Promise.resolve().then(() => page && !end ? keep() : Object.hasOwn(commands,command ?? '') ? commands[command]() : review(args)).catch(error => {
  say({event:'chat',reason:error.message})
  process.exitCode = 2
})
