// The open questions of a project: read them from its slices, put them on one page, and write each answer back.
// Pure text in and text out. review.mjs reads and writes the files. The Harness app imports this same file.

const STATUS = /^\*\*Status\*\*[ \t]*(.*)$/m
const flat = text => text.replace(/\s+/g,' ').trim()
const quote = text => '"' + flat(text) + '"'

/** The first word of the status line, and the text after it. With no known word, the slice is for later. */
export function sliceStatus(body) {
  const line = STATUS.exec(body)?.[1].trim() ?? ''
  const known = /^(ready|working|needs you|later|done)\b[ \t.:-]*(.*)$/i.exec(line)
  return known ? { word:known[1].toLowerCase(), note:known[2] } : { word:'later', note:line }
}

const LATER = 'The user answers this later.'

/** The question that the user left for later, or null when the slice has none. */
export function laterQuestion(body) {
  const { word, note } = sliceStatus(body)
  if (word !== 'later' || !note.startsWith(LATER)) return null
  const at = note.indexOf('The question: ')
  return note.slice(at < 0 ? LATER.length : at + 'The question: '.length).trim()
}

/** The slice asks the user again. */
export function askAgain(body) {
  const question = laterQuestion(body)
  return question === null ? body : body.replace(STATUS,() => `**Status** needs you - ${question}`.trimEnd())
}

/** The text of a status line: the question, what happens with no answer, and the choice that the writer recommends. */
export function splitQuestion(note) {
  const m = /^(.*?)\s+-\s+default:\s*(.*)$/is.exec(note.trim())
  const parts = { question:m ? m[1].trim() : note.trim(), fallback:m ? m[2].trim() : '', recommended:'' }
  // Agents write "Recommended: A" at the end of either part.
  for (const key of ['fallback','question']) {
    const best = /(?:^|\s)Recommended:\s*(\S.*?)\.?$/is.exec(parts[key])
    if (!best || parts.recommended) continue
    parts.recommended = flat(best[1])
    parts[key] = parts[key].slice(0,best.index).trim()
  }
  return parts
}

const sentencesOf = text => text.match(/[^.?!]+(?:[.?!]+(?!\s|$)[^.?!]+)*(?:[.?!]+(?=\s|$)|$)/g)?.map(s => s.trim()).filter(Boolean) ?? []

/** A long question in parts: the sentence that asks, the facts around it, and the answers that fit. The writer
 *  names choices as "A. ... B. ...". Else a yes or no question gets those two, and a task gets its two results. */
export function questionParts(question) {
  const line = flat(question)
  const marks = [...line.matchAll(/(?:^|\s)([A-F])[.)] (?=\S)/g)]
  const first = marks.findIndex(m => m[1] === 'A')
  const run = first < 0 ? [] : marks.slice(first).filter((m,i) => m[1] === 'ABCDEF'[i])
  const named = run.length > 1 ? run : []
  const choices = named.map((m,i) => {
    const text = line.slice(m.index + m[0].length,named[i + 1]?.index ?? line.length).trim().replace(/[.;]$/,'')
    const cut = /^(.{2,70}?): (.+)$/.exec(text)
    return { label:`${m[1]}. ${cut ? cut[1] : text}`, detail:cut?.[2] ?? '' }
  })
  const rest = sentencesOf(named.length ? line.slice(0,named[0].index) : line)
  const at = Math.max(0,rest.findIndex(s => s.endsWith('?')))
  const title = rest[at] ?? line
  const text = rest.filter((_,i) => i !== at).join(' ')
  return { title, text, choices:choices.length ? choices : quickAnswers(title).map(label => ({ label, detail:'' })) }
}

function quickAnswers(title) {
  // With no question mark it is a step for the user: sign in, open the app, look at a page.
  if (!title.endsWith('?')) return title ? ['Done, it works','It does not work'] : []
  if (/\s\bor\b\s/i.test(title) || /\b(who|whose|what|which|where|when|why|how)\b/i.test(title.split(/[,:]/)[0])) return []
  // "Push main to the live site?" asks for permission too.
  return ['Yes','No']
}

/** The `:::question` blocks of a text, with their line numbers. A block in a code fence is an example. */
function blocksOf(text) {
  const lines = text.split('\n'), blocks = []
  let fence = null, start = -1
  lines.forEach((line,i) => {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (mark && start < 0) {
      if (!fence) fence = mark[1]
      else if (mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = null
      return
    }
    if (fence) return
    if (start < 0) { if (/^:::question(?:-multi|-text)?\s*$/.test(line)) start = i; return }
    if (!/^:::\s*$/.test(line)) return
    const prompt = lines.slice(start + 1,i).find(l => l.trim() && !/^\s*(?:[-*+]|\d{1,3}[.)])\s|^\s*recommended:/i.test(l))
    // With no prompt it is no question, and Interrogator gives it no number.
    if (prompt) blocks.push({ start, end:i, multi:/^:::question-multi/.test(lines[start]), prompt:flat(prompt), lines:lines.slice(start + 1,i) })
    start = -1
  })
  return blocks
}

/** The text under one heading, for example `## Plan` or `## Questions`, and its lines. */
function sectionOf(body,name) {
  const lines = body.split('\n')
  const from = lines.findIndex(l => l.replace(/^##[ \t]+/,'##').trim().toLowerCase() === '##' + name)
  if (from < 0) return { from, to:from, text:'' }
  let fence = false, to = lines.length
  for (let i = from + 1; i < lines.length; i++) {
    if (/^ {0,3}(?:```|~~~)/.test(lines[i])) fence = !fence
    else if (!fence && /^#{1,2}[ \t]/.test(lines[i])) { to = i; break }
  }
  return { from, to, text:lines.slice(from + 1,to).join('\n').trim() }
}

/** The question blocks of a slice in the order of the page: those in the plan, then those under Questions. */
function openBlocks(body) {
  const all = blocksOf(body)
  return ['plan','questions'].map(name => sectionOf(body,name)).flatMap(s => all.filter(b => b.start > s.from && b.start < s.to))
}

const plain = text => text.replace(/\s*\(recommended\)/i,'').trim()

/** The label of the choice that a text names: "A", "A. Yes" or "Yes, because ...". Else the text itself. */
function named(choices,text) {
  const letter = /^([A-F])(?![A-Za-z0-9])/.exec(text)?.[1]
  const low = text.toLowerCase()
  return (choices.find(c => c.label.toLowerCase() === low) ?? choices.find(c => letter && c.label.startsWith(letter + '. '))
    ?? choices.find(c => low.startsWith(c.label.toLowerCase()) && !/^[\p{L}\p{N}]/u.test(text.slice(c.label.length))))?.label ?? text
}

/** The choices with no "(recommended)" in them, and the one that the writer recommends. */
function withBest(choices,text,multi) {
  const marked = choices.filter(c => /\(recommended\)/i.test(c.label + c.detail)).map(c => plain(c.label))
  const clean = choices.map(c => ({ label:plain(c.label), detail:plain(c.detail) }))
  const list = multi ? text.split(/\s*[,;]\s*(?:and\s+)?|\s+and\s+/).filter(Boolean).map(t => named(clean,t)) : []
  const parts = list.length && list.every(t => clean.some(c => c.label === t)) ? list : [named(clean,text)]
  return { choices:clean, recommended:text ? parts.join('; ') : marked.join('; ') }
}

/** How many pages about this work the user already answered. The user can ask for more than three. */
const roundsOf = body => Number(/^\*\*Rounds\*\*[ \t]+(\d+)/m.exec(body)?.[1] ?? 0)

/** A line of facts below the status line, for example `**Plan** approved ...`. An empty text takes it away. */
function fact(body,name,text) {
  const line = new RegExp(`^\\*\\*${name}\\*\\*.*\\n?`,'m'), clean = body.replace(line,'')
  return text ? clean.replace(STATUS,status => `${status}\n**${name}** ${text}`) : clean
}

/** The answer that starts a plan with no open choice in it. */
export const APPROVE = 'Approve the plan'

// Answers are no permission to start: the user can want to see what they changed. So each plan ends with this
// question, and no agent has to ask it in the chat.
export const NEXT = 'What do I do next?'
const STEPS = [
  ['start','Start','I build all steps with your answers. Where you gave none, I take my recommendation.'],
  ['again','Show me the plan again','I put your answers and comments in it. You see it one more time before I start.'],
  ['more','Ask me more','I bring one more round of questions before I start.'],
]
export const nextBlock = [':::question',NEXT,'',...STEPS.map(([,label,detail]) => `- [ ] ${label} - ${detail}`),'','Recommended: Start',':::'].join('\n')
export const asksNext = text => blocksOf(text).some(b => b.prompt === NEXT)

/** What the agent does now: `start`, `again` or `more`. With no answer to the last question, the user sees the plan again. */
export function nextOf(feedback,approved) {
  if (approved) return 'start'
  const pick = readAnswers(feedback).find(a => a.question === NEXT)?.answer ?? ''
  return STEPS.find(([,label]) => pick === label || pick.startsWith(label + ' - '))?.[0] ?? 'again'
}

/** The same thing as an instruction, at the place where the agent reads the answers. */
export const todoOf = (next,day) => ({
  start:`The user said start. Put their comments in the plan, then build all of it without a stop. If a slice of this plan has no "**Plan**" line, write this below its status line: **Plan** agreed - the user said start on ${day}`,
  again:'Do not start, and do not ask in the chat. Put the answers and comments in the plan, set its slice to "needs you" and open it again. Its last question asks the user if you start.',
  more:'Do not start. The user wants one more round of questions. Look up the facts, put the new questions in the plan, set its slice to "needs you" and open it again.',
  plan:'A small clear change: do it now. A feature: bring its plan on the page next. Its last question asks the user if you start. Do not ask that in the chat.',
})[next]

/** What waits for the user in one slice: its questions, or its plan when the plan has no open choice. The
 *  `question` of each one is its identity, and `plan` is the text of the plan that it belongs to. */
export function asksOf(id,body) {
  const { word, note } = sliceStatus(body)
  if (word !== 'needs you') return []
  const about = /^\*\*(?:Outcome|Goal)\*\*[ \t]*(.+)$/m.exec(body)?.[1].trim() ?? ''
  const plan = sectionOf(body,'plan').text
  const base = { item:id, title:/^#[ \t]+(.+)$/m.exec(body)?.[1].trim() ?? id.replace(/-/g,' '), about, plan, topic:note, round:roundsOf(body) + 1, more:/^\*\*Rounds\*\*.*the user asked for more/m.test(body) }
  const blocks = openBlocks(body)
  if (blocks.length) return blocks.map(b => ({ ...base, question:b.prompt, fallback:'', head:b.prompt, block:true, ...partsOf(b) }))
  const parts = splitQuestion(note || 'A decision of yours. Open the slice.')
  // A status line that asks is a question. The slice can have an older technical plan that the user must not approve by it.
  const asks = parts.fallback || parts.question.includes('?')
  if (plan && !asks) return [{ ...base, question:note, fallback:'', head:note || base.title, text:plan, choices:[{ label:APPROVE, detail:'' }], recommended:APPROVE, whole:true }]
  const { title:head, text, choices } = questionParts(parts.question)
  return [{ ...base, plan:'', ...parts, head, text, ...withBest(choices,parts.recommended) }]
}

/** What the page of these asks is: a `plan` to approve, a `round` of questions, or one `single` question. A
 *  single question is not worth the attention of the user, so an agent must make a plan of it. */
export const kindOf = asks => !asks.length ? 'none' : asks.some(a => a.plan) ? 'plan' : asks.length > 1 ? 'round' : 'single'

/** The context and the choices of a block, for a screen that shows one question at a time. */
function partsOf({ prompt, lines, multi }) {
  const choices = [], text = []
  // With `- [ ]` choices, a plain bullet is a fact of the question and no choice.
  const boxes = lines.some(l => /^\s*[-*+]\s+\[[ xX]\]\s/.test(l))
  let best = ''
  for (const line of lines) {
    const choice = (boxes ? /^\s*[-*+]\s+\[[ xX]\]\s+(.+?)(?:\s+(?:—|–|-)\s+(.+))?$/ : /^\s*[-*+]\s+(.+?)(?:\s+(?:—|–|-)\s+(.+))?$/).exec(line)
    if (choice) choices.push({ label:choice[1], detail:choice[2] ?? '' })
    else if (/^\s*recommended:/i.test(line)) best = flat(line).replace(/^recommended:\s*/i,'')
    else if (line.trim() && flat(line) !== prompt) text.push(line.trim())
  }
  return { text:text.join(' '), ...withBest(choices,best,multi) }
}

/** Links and pictures of a slice keep working on a page in another folder. `move` gives the new path. */
const relink = (text,move) => text.replace(/(\]\()(?![a-z][a-z0-9+.-]*:|[/#])([^)\s]+)/gi,(_,open,target) => open + move(target))

const MOCK = /^[ \t]*!\[([^\]\n]*)\]\((?![a-z][a-z0-9+.-]*:|[/#])([^)\s]+\.html?)\)[ \t]*$/gim

/** The HTML mocks that a document shows: `![A. Map](map.html)` alone on a line. Each one is a full page of the
 *  same review, and its line is the link to it, because only there the user can click one button and comment on it. */
export const mocksOf = text => [...new Set([...text.matchAll(MOCK)].map(m => m[2]))]

/** The files of the review page. A plan that the user can start alone is a file of its own, with its own last
 *  question, so that one plan starts and the others wait. `id` is the slice of that plan, and empty for the file
 *  that has everything else. */
export function questionPages(project,slices,move = target => target) {
  const open = slices.filter(s => asksOf(s.id,s.body).length)
  const plans = open.filter(s => asksOf(s.id,s.body)[0].plan), rest = open.filter(s => !plans.includes(s))
  if (plans.length < 2) return open.length ? [{ id:'', ...questionsPage(project,open,move) }] : []
  return [...plans.map(s => ({ id:s.id, ...questionsPage(project,[s],move,plans.length) })),...(rest.length ? [{ id:'', ...questionsPage(project,rest,move) }] : [])]
}

/** One document with the open questions of these slices. `slices` holds `{ id, body }`. `move` changes a path that is
 *  relative to the slices folder into one that is relative to the page. `asks` has the order of the questions on the
 *  page. `plans` is the number of plans on the page, when this document is one of several. */
export function questionsPage(project,slices,move = target => target,plans = 1) {
  const asks = [], parts = []
  const open = slices.map(({ id, body }) => ({ id, body, own:asksOf(id,body) })).filter(s => s.own.length)
  // A plan comes first: it says what happens next, and the other questions are smaller.
  for (const { id, body, own } of [...open.filter(s => s.own[0].plan),...open.filter(s => !s.own[0].plan)]) {
    asks.push(...own)
    const { title, about, topic, plan, fallback, head, text:facts, choices, recommended } = own[0]
    const link = `[Read the full slice](${move(id + '.md')})`
    // A plan starts with its result and its steps. The slice behind it is for who wants more.
    const text = plan ? [`## ${relink(topic || title,move)}`,relink(plan,move),link] : [`## ${title}`,...(about ? [relink(about,move)] : []),link]
    const questions = sectionOf(body,'questions').text
    if (own[0].block) text.push(...(plan && questions ? ['### What you decide'] : []),relink(questions,move))
    else if (!plan) {
      text.push([':::question',head,'',
        ...(facts ? [facts,''] : []),
        ...(fallback ? [`If you do not answer: ${fallback}`,''] : []),
        ...choices.map(c => `- [ ] ${c.label}${c.detail ? ` - ${c.detail}` : ''}`),
        ...(recommended ? ['',`Recommended: ${recommended}`] : []),
        ':::'].join('\n').replace(/\n{3,}/g,'\n\n'))
    }
    parts.push(text.join('\n\n'))
  }
  const questions = asks.filter(a => !a.whole), best = questions.filter(a => a.recommended).length
  const round = Math.max(1,...questions.map(a => a.round))
  const n = questions.length, isPlan = kindOf(asks) === 'plan'
  const count = n === 1 ? 'One question waits' : `${n} questions wait`
  const mine = best === 1 ? 'my recommendation' : `my ${best} recommendations`
  const accept = !best ? '' : best === n ? mine : `${mine}. The questions with no recommendation stay open`
  const intro = `# ${isPlan ? 'The plan of' : 'Questions of'} ${project}\n\n` + [
    ...(isPlan ? [] : [`${count} for you.`]),
    ...(plans > 1 ? [`This is one of ${plans} plans. ${plans === 2 ? 'The other one is' : 'The others are'} under **Files** on the left. Each plan has its own start, and one that you leave open waits for you. **Approve** (the green check) starts ${plans === 2 ? 'both' : `all ${plans}`} with my recommendations.`]
      : isPlan ? [`**Approve** (the green check) starts this plan${accept && ` with ${accept}`}.`] : accept ? [`**Approve** (the green check) accepts ${accept}.`] : []),
    isPlan ? 'To change something, pick your answers or comment on a line. The last question asks what I do then. Select **Send Feedback** one time.' : 'To decide yourself, pick your answers, then select **Send Feedback** one time.',
    ...(isPlan ? ['After the approval I also commit my own changes on this Mac. I push nothing that the plan does not name.'] : []),
    ...(n ? [isPlan ? '**Skip** keeps a question for later.' : 'A question that you leave open then stays open. **Skip** keeps it for later.'] : []),
    ...(round > 1 ? [round > 3 ? `This is round ${round}, as you asked.` : `This is round ${round} of 3 at most.`] : [])].join(' ')
  const text = [intro,...parts,...(isPlan ? ['## The last question',nextBlock] : [])].join('\n\n') + '\n'
  return { asks, text, mocks:mocksOf(text) }
}

/** The answers in the feedback of Interrogator: `{ number, question, answer, note, skipped }` for each. */
export function readAnswers(feedback) {
  const lines = feedback.split('\n'), answers = []
  let now = null
  const close = () => {
    if (!now) return
    const at = now.lines.findIndex(l => /^Note:/.test(l))
    const words = list => list.map(l => l.replace(/^(?:\s*>\s?|- )/,'').trim()).filter(Boolean)
    const main = at < 0 ? now.lines : now.lines.slice(0,at)
    const skipped = main.some(l => /^Skipped\b/.test(l))
    const picks = []
    for (const line of main.filter(l => l.trim() && !/^Skipped\b/.test(l))) {
      const text = words([line.replace(/^Answer(?: \([^)]*\))?:/,'').replace(/ \((?:your recommendation|already settled in the document)\)$/,'')]).join('')
      // The lines of one quoted text belong together. Each picked choice stands alone.
      if (text && /^\s*>/.test(line) && picks.length) picks.push((picks.pop() + ' ' + text).trim())
      else if (text) picks.push(text)
    }
    const note = at < 0 ? '' : words([now.lines[at].replace(/^Note:/,''),...now.lines.slice(at + 1)]).join(' ')
    answers.push({ number:now.number, question:now.question, answer:picks.join('; '), note, skipped })
    now = null
  }
  for (const line of lines) {
    const head = /^#{3,4} Q(\d+)\. (.*?)(?: \(line \d+\))?$/.exec(line)
    if (head) { close(); now = { number:Number(head[1]), question:head[2], lines:[] } }
    // The page writes this sentence after the last answer when the user also made a comment.
    else if (/^#{2,4} |^---$|^I've reviewed this .{1,80} and have \d+ pieces? of feedback:$/.test(line)) close()
    else now?.lines.push(line)
  }
  close()
  return answers
}

/** Each picked choice with its meaning, because the list of choices leaves the slice. */
const inFull = (block,answer) => answer.split('; ').map(pick => {
  const line = block.map(l => /^\s*(?:[-*+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/.exec(l)?.[1]).find(l => l === pick || /^\s+(?:—|–|-)\s/.test(l?.startsWith(pick) ? l.slice(pick.length) : ''))
  return line ?? pick
}).join('; ')

/** What the user wrote beside the answers: comments on the page, and on the parts of each mock. */
export function commentsOf(feedback) {
  const rest = []
  let level = 0, fence = null
  for (const line of feedback.split('\n')) {
    const mark = /^(`{3,}|~{3,})/.exec(line)?.[1]
    if (mark && !fence) fence = mark
    else if (mark && line.trim() === fence) fence = null
    const head = !fence && /^(#+) (.*)$/.exec(line)
    if (head && head[2] === 'Answers to your questions') level = head[1].length
    else if (level && (line === '---' || (head && head[1].length <= level))) level = 0
    if (!level && line !== '---') rest.push(line)
  }
  const text = rest.join('\n').replace(/^# File Feedback$/m,'').replace(/^The following feedback is on the files under review.*$/m,'').replace(/\n{3,}/g,'\n\n').trim()
  // The headings of files with no comment are no comment.
  return /^(?!#|\s*$).+/m.test(text) ? text : ''
}

/** Put the answers of one slice in its text. `answers` holds `{ question, answer, note, skipped }`. The question
 *  must still be the one that the user saw, so the result names each question that changed. `next` is the answer to
 *  the last question of a plan. Only with `start` does a `**Plan**` line say that the user agreed, and the hook then
 *  lets the agent build. */
export function answerSlice(body,answers,day,{ next = '' } = {}) {
  const missed = [], said = a => quote([a.answer,a.note && (a.answer ? 'Note: ' : '') + a.note].filter(Boolean).join('. ')) + (a.approved ? ' (your recommendation, approved)' : '')
  const status = (text,line) => text.replace(STATUS,() => `**Status** ${line}`)
  const { word, note } = sliceStatus(body)
  const open = asksOf('',body)
  const real = answers.filter(a => a.skipped || a.answer || a.note).filter(a => {
    if (open.some(o => o.question === a.question)) return true
    missed.push(a.question)
    return false
  })
  const wait = next === 'more' ? 'The user wants one more round of questions before you change code.'
    : open[0]?.plan ? 'Show the user the changed plan before you change code.' : 'For a feature, bring its plan next, before you change code.'
  // A plan with no open choice has no answer of its own, only the last question or a comment.
  if (word === 'needs you' && open[0].whole && (next === 'again' || next === 'more')) return { missed, body:status(fact(body,'Plan',''),`ready - ${wait} ${note}`) }
  if (word !== 'needs you' || !real.length) return { body, missed }
  // A note with "Skip" is still for later: the user said why.
  const later = a => a.skipped && !a.answer
  if (!open[0].block) {
    const [a] = real, whole = open[0].whole && a.answer === APPROVE && !a.note
    const text = whole ? fact(fact(body,'Rounds',''),'Plan',`approved by the user on ${day}`) : body
    return { missed, body:status(text,later(a)
      ? `later - ${LATER}${a.note ? ` Note of the user: ${quote(a.note)}.` : ''} The question: ${note}`
      : whole ? `ready - The user approved the plan on ${day}. ${note}`.trim()
      : `ready - The user answered on ${day}: ${said(a)}. The question was: ${open[0].question}`) }
  }
  const lines = body.split('\n')
  const waiting = [], skipped = []
  // From the last block to the first, so that the line numbers stay true.
  for (const b of openBlocks(body).sort((x,y) => y.start - x.start)) {
    const a = real.find(r => r.question === b.prompt)
    if (!a) { if (open.some(o => o.question === b.prompt)) waiting.push(b.prompt) }
    else if (later(a)) skipped.unshift(b.prompt + (a.note ? ` (note of the user: ${flat(a.note)})` : ''))
    else {
      const answer = inFull(lines.slice(b.start,b.end),a.answer ?? '')
      lines.splice(b.start,b.end - b.start + 1,`**${b.prompt}** The user answered on ${day}: ${said({ ...a, answer })}.`)
    }
  }
  let text = lines.join('\n')
  const given = real.filter(a => !later(a))
  if (given.length) text = fact(text,'Rounds',`${open[0].round} of 3${next === 'more' ? ', and the user asked for more' : ''}`)
  if (waiting.length) return { body:text, missed }
  const answered = /^\*\*.+\*\* The user answered on \d{4}-/m.test(text)
  const rest = skipped.length ? ` For later: ${skipped.join(' ')}` : ''
  const approved = open[0].plan && real.every(a => a.approved)
  const starts = open[0].plan && next === 'start'
  if (approved) text = fact(fact(text,'Rounds',''),'Plan',`approved by the user on ${day}`)
  else if (given.length) text = fact(text,'Plan',starts ? `agreed - the user said start on ${day}` : '')
  return { missed, body:status(text,answered
    ? `ready - The user ${approved ? 'approved the plan' : 'answered'} on ${day}. Each answer is in this slice.${approved || starts ? '' : ' ' + wait}${rest}`
    : `later - ${LATER} ${note}`) }
}
