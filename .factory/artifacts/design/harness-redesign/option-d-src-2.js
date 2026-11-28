/* ---------- app state ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = { project: 'lunch', agent: null, home: true, sheet: null, wide: false, pinned: false, w: {}, theme: 'night', pagesIn: 'harness',
  queue: false, qi: 0, palette: false, pi: 0, mock: { board: 'live', review: 'live' }, boardView: 'list', quest: 'all', ticket: null,
  file: {}, fmode: 'diff', dlayout: 'inline', ftab: 'files', art: null, artKind: 'all', later: {}, reviewed: {}, staged: { 'src/pages/Home.tsx': 1, 'src/components/WeekMenu.tsx': 1 },
  commits: ['F011 Order deadline banner', 'F010 Reminder email on Thursday'], reveal: false, seen: {}, console: false, skillScope: 'project', upd: 'ask' };
const SHEETS = [['board', 'Board', 'Tickets and quests of this project'], ['files', 'Files', 'Editor and diffs'], ['review', 'Review', 'The plan an agent wrote for you'], ['browser', 'Browser', 'The running app'], ['artifacts', 'Artifacts', 'Mocks, images and recordings'], ['source', 'Source control', 'Git changes and commits'], ['changes', 'What changed', 'What a person can do now'], ['try', 'Try it', 'Features that are ready for you']];
const WIDTH = { board: 520, files: 700, review: 580, browser: 620, artifacts: 520, source: 480, changes: 480, try: 500 };
const STATUS = { todo: ['To do', 'var(--s-sleeps)'], doing: ['In progress', 'var(--s-works)'], review: ['In review', 'var(--s-asks)'], done: ['Done', 'var(--gem)'] };
const P = id => PROJECTS.find(p => p.id === id), A = id => AGENTS.find(a => a.id === id);
const cur = () => P(S.project), agentsOf = pid => AGENTS.filter(a => a.project === pid);
const needOf = aid => NEEDS.find(n => n.agent === aid);
const ticketOf = (p, id) => p.tickets.find(t => t.id === id);
const stateHTML = (s, extra) => `<span class="state tc" style="--c:var(${STATE[s].v})">${ico(s, 2)}${STATE[s].word}${extra || ''}</span>`;
const segHTML = (act, cur, opts) => `<span class="seg">${opts.map(([v, l]) => `<button type="button" data-a="${act}|${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</span>`;
const kbd = k => `<span class="kbd">${k}</span>`;

function questBar(p, qid, withCount = true) {
  const ts = p.tickets.filter(t => t.quest === qid), pr = ts.filter(t => t.proven).length;
  return `<span class="qbar" role="img" aria-label="${pr} of ${ts.length} tasks done and proven">${ts.map(t => `<i class="${t.status === 'done' ? (t.proven ? 'p' : 'd') : t.status === 'review' ? 'r' : t.status === 'doing' ? 'a' : ''}" title="${t.id} ${esc(t.title)}: ${STATUS[t.status][0]}${t.proven ? ' and proven' : ''}"></i>`).join('')}${withCount ? `<span class="n">${px(pr + " OF " + ts.length)}</span><span class="note" style="margin-left:5px;white-space:nowrap">proven</span>` : ''}</span>`;
}
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.innerHTML = ico('check', 2) + `<span>${esc(msg)}</span>`;
  $('#toasts').append(t); setTimeout(() => t.remove(), 2800);
}

/* ---------- top bar and rail ---------- */
function renderTop() {
  const n = NEEDS.length;
  $('#top').innerHTML = `<div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="brand">${pic('logo', 3)}<span>Harness</span></div>
  <div class="scores" aria-label="Your day, across all projects">
    <span class="score">${pic('gem', 2)}<b>${px(SCORES.done)}</b> tickets done</span>
    <span class="score">${pic('tick', 2)}<b>${px(SCORES.checks)}</b> checks passed</span>
    <span class="score">${pic('coin', 2)}<b>${px('$' + SCORES.cost.toFixed(2))}</b> spent today</span>
    <span class="score">${pic('flame', 2)}<b>${px(SCORES.streak)}</b> day streak</span>
  </div><span class="sp"></span>
  <button class="qbtn ${n ? '' : 'zero'}" data-a="queue" aria-expanded="${S.queue}" title="Step through everything that waits on you, in all projects">Needs you <span class="count ${n ? '' : 'zero'}">${px(n)}</span>${kbd('⌘J')}</button>
  <button class="ib" data-a="settings" aria-label="Settings: theme, and where pages open" title="Settings">${ico('gear', 2)}</button>`;
}
function renderRail() {
  const behind = PROJECTS.filter(p => p.harness < 67).length;
  $('#rail').innerHTML = `<div class="rail-scroll">
    <button class="rhome" data-a="home" aria-current="${S.home}">${ico('home', 2)}<span>Factory floor</span><span class="sp"></span><span class="dim3" style="font-size:13px">all agents</span></button>
    <div class="rlabel"><span>Projects</span><button class="ib" data-a="newmenu" aria-label="New project, or add a folder" title="New project, or add a folder">${ico('plus', 2)}</button></div>
    ${PROJECTS.map(p => {
      const ags = agentsOf(p.id), n = NEEDS.filter(x => x.project === p.id).length, sel = p.id === S.project;
      return `<div class="proj ${sel ? 'sel' : ''}">
        <button class="prow" data-a="project|${p.id}" aria-expanded="${sel}"><span class="pname ell">${esc(p.name)}</span><span class="heads">${ags.map(head).join('')}</span>${n ? `<span class="count" title="${n} thing${n > 1 ? 's' : ''} wait${n > 1 ? '' : 's'} on you">${px(n)}</span>` : ''}</button>
        ${sel ? `<div class="agents">${ags.map(a => `<button class="arow" style="--c:${a.color}" data-a="agent|${a.id}" aria-current="${!S.home && S.agent === a.id}">${head(a)}<span style="min-width:0;flex:1"><span class="nm tc" style="display:block">${px(a.name)}</span><span class="st">${stateHTML(a.state)}<span class="dim3 mono">${a.ticket || ''}</span></span></span></button>`).join('') || '<p class="note" style="padding:4px 8px 6px">No agent yet.</p>'}
          <div style="display:flex;gap:2px"><button class="astart" data-a="startmenu">${ico('plus', 2)}Start an agent</button><button class="ib" data-a="projmenu" aria-label="More for ${esc(p.name)}: skills, backups, update, remove" title="More for this project">${ico('more', 2)}</button></div></div>` : ''}
      </div>`;
    }).join('')}
  </div>
  <div class="rutil">
    <button data-a="dlg|skills">${ico('skills', 2)}Skills</button>
    <button data-a="dlg|backups">${ico('backup', 2)}Backup agents</button>
    <button data-a="dlg|update">${ico('update', 2)}Harness update<span class="sp"></span>${behind ? `<span class="chip c" style="--c:var(--s-thinks)">${behind} behind</span>` : ''}</button>
  </div>`;
}

/* ---------- center: the agent, or the factory floor ---------- */
function needCard(n, inQueue) {
  const a = A(n.agent), p = P(n.project);
  const acts = needActions(n);
  const kind = { question: 'asks you', plan: 'has a plan for you', try: 'has a feature for you to try' }[n.kind];
  let mid = '';
  if (n.kind === 'plan' && inQueue) mid = PLAN.q.map((q, qi) => `<div class="mini"><b>${esc(q.prompt)}</b>${q.opts.slice(0, 2).map((o, i) => `<button class="opt" style="padding:6px 10px;font-size:13px" data-a="pick|${qi}|${i}" aria-pressed="${q.pick === i}"><span class="rb"></span><span>${esc(o)}${i === 0 ? ' (recommended)' : ''}</span></button>`).join('')}</div>`).join('');
  return `<div class="nh"><span style="--c:${a.color}">${head(a)}</span><span><b class="pxw tc" style="--c:${a.color};">${px(`${a.name}`)}</b> ${kind}</span><span class="sp"></span><span class="dim3">${esc(p.name)}, <span class="mono">${n.ticket}</span>, ${n.age} ago</span></div>
    <h2>${esc(n.title)}</h2><p>${esc(n.text)}</p>${mid}
    <div class="opts">${acts.map((x, i) => `<button class="btn ${i === 0 ? 'amber' : ''}" data-a="nact|${n.id}|${i}">${kbd(i + 1)}${esc(x[0])}</button>`).join('')}${inQueue ? '' : `<span class="sp"></span><button class="btn ghost" data-a="later|${n.id}">Later</button>`}</div>
    ${n.kind === 'question' ? `<form class="free" data-f="freeanswer|${n.id}"><input class="in" name="t" placeholder="Or type your own answer, then press Enter" aria-label="Your own answer"><button class="btn">Send</button></form>` : ''}`;
}
function needActions(n) {
  if (n.kind === 'question') return n.options.map((o, i) => [o + (i === 0 ? ' (default)' : ''), () => resolve(n, 'Answer sent to ' + A(n.agent).name, o)]);
  if (n.kind === 'plan') return [['Open the plan', () => { S.queue = false; goAgent(n.agent, 'review'); }], ['Approve the plan', () => approvePlan()]];
  return [['Open the page', () => { S.queue = false; goAgent(n.agent, 'browser'); }], ['It works', () => tryVerdict(n, true)], ['It does not work', () => tryVerdict(n, false)]];
}
function termPush(aid, ...lines) { (TERM[aid] = TERM[aid] || []).push(...lines); }
function resolve(n, msg, answer) {
  const a = A(n.agent); NEEDS.splice(NEEDS.indexOf(n), 1);
  if (n.kind === 'question') { a.state = 'works'; a.does = 'Builds the home page with your answer'; termPush(a.id, ['u', '> ' + esc(answer)], ['', 'Edit   <a data-a="diff|src/pages/Home.tsx">src/pages/Home.tsx</a>  +1 -1'], ['d', 'Working ...']); }
  S.qi = Math.min(S.qi, Math.max(0, NEEDS.length - 1)); toast(msg); renderAll();
}
function approvePlan() {
  const n = NEEDS.find(x => x.kind === 'plan'); if (!n) return;
  PLAN.status = 'ok'; const a = A(n.agent); a.state = 'works'; a.does = 'Builds F031 from the approved plan'; ticketOf(P('ledger'), 'F031').status = 'doing';
  termPush(a.id, ['ok', 'Plan approved. ' + PLAN.q.map(q => q.key + ': ' + esc(q.opts[q.pick])).join('. ') + '.'], ['', 'Write  <a data-a="file|src/match/match.ts">src/match/match.ts</a>'], ['d', 'Working ...']);
  if (S.sheet === 'review' && !S.pinned) S.sheet = null;
  resolve(n, 'Plan approved. Byte is notified'); walk(a, 'build');
}
function tryVerdict(n, ok) {
  const a = A(n.agent), p = P(n.project), t = ticketOf(p, n.ticket);
  if (ok) { t.status = 'done'; t.proven = 1; SCORES.done++; termPush(a.id, ['ok', 'You tried F021. It works. The ticket is done and proven.']); resolve(n, 'F021 is done and proven'); const q = p.quests.find(x => x.id === t.quest); if (p.tickets.filter(x => x.quest === t.quest).every(x => x.proven)) party(q.title, p); }
  else { t.status = 'doing'; a.state = 'works'; a.does = 'Fixes F021 after your try'; termPush(a.id, ['er', 'You tried F021. It does not work.'], ['d', 'Working ...']); resolve(n, 'Sol got your verdict and works on F021 again'); walk(a, 'build'); }
}
function party(title, p) {
  const el = $('#party'), n = p.tickets.filter(t => t.proven && p.quests.some(q => q.title === title && q.id === t.quest)).length;
  const cols = ['#ff6fc4', '#25d9c8', '#c8f03a', '#a98bff', '#ffc531', '#35e0b5'];
  el.innerHTML = `<div class="pbanner" role="status"><b>${px('QUEST COMPLETE', 3)}</b><span>${esc(title)} - ${n} of ${n} tasks done and proven in ${esc(p.name)}</span><div class="gems">${pic('gem', 3).repeat(n)}</div></div>` +
    Array.from({ length: 46 }, (_, i) => `<i class="conf" style="left:${(i * 37) % 100}%;background:${cols[i % 6]};animation-delay:${(i % 9) * 0.07}s;animation-duration:${1.8 + (i % 5) * 0.3}s"></i>`).join('');
  clearTimeout(party.t); party.t = setTimeout(() => el.innerHTML = '', 4200);
}
function agentHeader(a) {
  const p = P(a.project), t = a.ticket && ticketOf(p, a.ticket), q = t && p.quests.find(x => x.id === t.quest);
  return `<div class="ahead" style="--c:${a.color}">${spr(a, 2)}
    <div class="who"><div><span class="nm tc">${px(a.name, 3)}</span> <span class="dim3" style="font-size:13px">${a.tool} in ${esc(p.name)}</span></div>
      <div class="l2">${stateHTML(a.state)}<span class="dim ell">${esc(a.does)}</span></div>
      <div class="l2" style="margin-top:3px">${t ? `<button class="tlink" data-a="ticket|${t.id}" title="Open this ticket in the Board sheet"><span class="mono">${t.id}</span><span class="ell">${esc(t.title)}</span></button>` : '<span class="dim3">Holds no ticket</span>'}</div></div>
    ${q ? `<button class="quest" data-a="sheet|board" title="Open the Board sheet"><div class="ql"><span>Quest</span><b class="ell">${esc(q.title)}</b></div>${questBar(p, q.id)}</button>` : ''}
    <label class="mock">Mock only: state <select data-c="mockstate|${a.id}">${Object.keys(STATE).map(s => `<option value="${s}" ${s === a.state ? 'selected' : ''}>${STATE[s].word}</option>`).join('')}</select></label></div>`;
}
function renderCenter() {
  const c = $('#center'); const cmd = `<div class="cmdwrap"><button class="cmd" data-a="palette">${ico('search', 2)}<span>Go anywhere, do anything</span><span class="sp"></span>${kbd('⌘K')}</button></div>`;
  if (S.home) { c.innerHTML = worldHTML() + cmd; return; }
  const a = A(S.agent), p = cur();
  if (!a) { c.innerHTML = `<div class="empty" style="flex:1;align-content:center"><h3>No agent in ${esc(p.name)} yet</h3><p>An agent takes a ticket, writes the code, runs the checks and asks you when it needs a decision.</p><div style="display:flex;gap:8px"><button class="btn pri" data-a="start|Claude Code">Start Claude Code</button><button class="btn" data-a="start|Codex">Start Codex</button><button class="btn" data-a="start|Shell">Open a shell</button></div></div>` + cmd; return; }
  const n = needOf(a.id);
  let card = '';
  if (n && !S.later[n.id]) card = `<div class="need" role="region" aria-label="${a.name} needs you">${needCard(n)}</div>`;
  else if (n) card = `<button class="btn amber needchip" data-a="unlater|${n.id}">${ico('asks', 2)}1 thing waits on you here</button>`;
  else if (a.state === 'limit' && !S.later[a.id]) card = `<div class="need" style="--nc:var(--s-limit)" role="region" aria-label="${a.name} is at its usage limit"><div class="nh"><span>${head(a)}</span><span><b class="pxw tc" style="--c:${a.color};">${px(`${a.name}`)}</b> is at its usage limit</span></div><h2>${a.name} is out of usage until 21:00</h2><p>${a.ticket} waits. The next backup agent in your list is Codex. It can take the ticket now.</p><div class="opts"><button class="btn pri" data-a="backupnow|${a.id}">Start the backup agent (Codex)</button><button class="btn" data-a="later|${a.id}">Wait until 21:00</button><span class="sp"></span><button class="btn ghost" data-a="dlg|backups">Change the backup list</button></div></div>`;
  c.innerHTML = agentHeader(a) + `<div class="term screen" style="--c:${a.color}"><div class="tlines" id="tl" tabindex="0" aria-label="Terminal of ${a.name}">${(TERM[a.id] || []).map(([k, t]) => `<div class="${k}">${t || ' '}</div>`).join('')}</div>${card}
    <form class="tin" data-f="tell|${a.id}"><span class="tc">&gt;</span><input name="t" autocomplete="off" placeholder="Tell ${a.name} what to do, then press Enter" aria-label="Message to ${a.name}"></form></div>` + cmd;
  const tl = $('#tl'); tl.scrollTop = tl.scrollHeight;
}
function worldHTML() {
  const waits = NEEDS.length;
  const slot = {};
  const actors = AGENTS.map(a => {
    const n = needOf(a.id), i = (slot[a.station] = (slot[a.station] || 0) + 1) - 1, p = P(a.project);
    const flag = n ? { question: 'ANSWER', plan: 'READ PLAN', try: 'TRY IT' }[n.kind] : '';
    return `<button class="actor" data-id="${a.id}" data-a="agent|${a.id}" style="left:${STATION[a.station][2]}%;--c:${a.color};margin-left:calc(${17 + i * 20}px*var(--k))" aria-label="${a.name} in ${esc(p.name)}: ${STATE[a.state].word}${n ? ', needs you' : ''}. Open this agent.">
      <span class="flag ${n ? '' : 'none'}">${px(flag || '.')}</span>${spr(a, 0)}
      <span class="cap"><b style="color:${a.color}">${px(a.name)}</b><span>${esc(p.name)}</span><span class="state" style="color:var(${STATE[a.state].v})">${ico(a.state, 2)}${STATE[a.state].word}</span></span></button>`;
  }).join('');
  return `<div class="world"><div class="wh"><h1>Factory floor</h1><span class="dim">${AGENTS.length} agents in ${PROJECTS.length} projects. ${waits ? `<b style="color:color-mix(in oklab,var(--s-asks),#000 var(--tone))">${waits} need you.</b>` : 'No agent needs you.'} Click an agent to open its terminal.</span></div>
    <div class="scene screen"><div class="wall"></div><div class="pipe"></div><div class="floor"></div><div class="belt" style="background-image:url(${BELT})"></div>
      ${Object.entries(STATION).map(([k, [name, sub, x]]) => `<div class="stn" style="left:${x}%"><div class="sign"><b>${px(name)}</b><span>${sub}</span></div><i class="mach pic" style="background-image:url(${MACH[k]})" aria-hidden="true"></i></div>`).join('')}
      ${actors}</div>
    <div class="wgrid"><div class="wbox" id="who">${whoHTML()}</div>
      <div class="wbox"><h2>Quests in progress</h2>${PROJECTS.map(p => p.quests.map(q => `<button class="qrow" style="display:block;width:100%" data-a="projsheet|${p.id}|board"><span class="dim3">${esc(p.name)}</span> <b>${esc(q.title)}</b>${questBar(p, q.id)}</button>`).join('')).join('')}</div></div></div>`;
}
function whoHTML() {
  return `<h2>Who is where</h2><table class="who"><thead><tr><th>Agent</th><th>Station</th><th>State</th><th>Ticket</th><th>Waits on you</th></tr></thead><tbody>${AGENTS.map(a => {
    const p = P(a.project), n = needOf(a.id), t = a.ticket && ticketOf(p, a.ticket);
    const act = n ? `<button class="btn amber sm" data-a="agent|${a.id}">${{ question: 'Answer', plan: 'Read the plan', try: 'Try it' }[n.kind]}</button>` : a.state === 'limit' ? `<button class="btn sm" data-a="agent|${a.id}">Start a backup</button>` : '<span class="dim3">Nothing</span>';
    return `<tr data-a="agent|${a.id}"><td><span class="ag">${head(a)}<span><b style="color:color-mix(in oklab,${a.color},#000 var(--tone))">${px(a.name)}</b><br><span class="dim3">${esc(p.name)}</span></span></span></td><td>${STATION[a.station][0]}</td><td>${stateHTML(a.state)}<span class="dim3 ell" title="${esc(a.does)}">${esc(a.does)}</span></td><td>${t ? `<span class="mono">${t.id}</span><span class="ell" title="${esc(t.title)}">${esc(t.title)}</span>` : '<span class="dim3">None</span>'}</td><td>${act}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function walk(a, to) {
  if (a.station === to) return; a.station = to;
  const el = document.querySelector(`.actor[data-id="${a.id}"]`);
  if (!el || REDUCED) { if (S.home) renderCenter(); return; }
  const s = el.querySelector('.spr'); s.style.backgroundImage = `url(${sprURL(a, 'walk')})`; el.style.left = STATION[to][2] + '%';
  setTimeout(() => { if (S.home && document.contains(el)) renderCenter(); }, 2300);
}
let ambient = 0;
setInterval(() => {
  const m = A('moth'); if (!S.home || REDUCED || m.state !== 'works' || S.palette || S.queue || $('#dlg').open) return;
  ambient++; const to = m.station === 'test' ? 'build' : 'test';
  m.does = to === 'build' ? 'Edits src/pay/card.ts' : 'Runs the card payment tests'; walk(m, to);
}, 9000);

/* ---------- side sheets ---------- */
function renderStrip() {
  $('#strip').innerHTML = SHEETS.map(([id, name, sub], i) => {
    const dot = (id === 'review' && NEEDS.some(n => n.kind === 'plan' && n.project === S.project)) || (id === 'try' && NEEDS.some(n => n.kind === 'try' && n.project === S.project));
    return `<button data-a="sheet|${id}" aria-pressed="${S.sheet === id}" aria-label="${name}: ${sub}. Command ${i + 1}" title="${name} - ${sub}">${ico(id, 2)}<span>⌘${i + 1}</span>${dot ? '<i class="dot" title="Waits on you"></i>' : ''}</button>`;
  }).join('');
}
function renderSheet() {
  const el = $('#sheet'); renderStrip();
  if (!S.sheet) { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); setTimeout(() => { if (!S.sheet) el.innerHTML = ''; }, 260); return; }
  const [id, name] = SHEETS.find(s => s[0] === S.sheet), p = cur();
  const v = VIEW[id](p);
  el.style.setProperty('--w', (S.wide ? 4000 : S.w[id] || WIDTH[id]) + 'px'); el.classList.add('open'); el.removeAttribute('aria-hidden');
  const keep = el.querySelector('.sb') ? el.querySelector('.sb').scrollTop : 0, same = el.dataset.id === id + p.id + (S.ticket || '');
  el.dataset.id = id + p.id + (S.ticket || '');
  el.innerHTML = `<div class="sheet-in"><div class="grip" data-grip title="Drag to change the width"></div>
    <div class="sh">${ico(id, 2)}<h2>${name}</h2><span class="chip">${esc(p.name)}</span><span class="sp"></span>
      <button class="ib ${S.wide ? 'on' : ''}" data-a="wide" aria-pressed="${S.wide}" aria-label="Make this sheet wide" title="Wide">${ico('widen', 2)}</button>
      <button class="ib ${S.pinned ? 'on' : ''}" data-a="pin" aria-pressed="${S.pinned}" aria-label="Pin: keep this sheet open when you switch project or press Escape" title="Pin: keep open on project switch and on Esc">${ico('pin', 2)}</button>
      <button class="btn ghost sm" data-a="closesheet" aria-label="Close this sheet">${kbd('Esc')}${ico('close', 2)}</button></div>
    ${v.tool ? `<div class="tool">${v.tool}</div>` : ''}<div class="sb">${v.body}</div>${v.foot ? `<div class="sf">${v.foot}</div>` : ''}</div>`;
  if (same) el.querySelector('.sb').scrollTop = keep;
}
const mockBar = k => `<span>Mock only: show this sheet as</span>${segHTML('mock|' + k, S.mock[k], [['live', 'Live'], ['loading', 'Loading'], ['empty', 'Empty'], ['error', 'Error']])}`;
const skeleton = n => `<div class="pad" aria-busy="true" aria-label="Loading">${Array.from({ length: n }, (_, i) => `<div style="display:flex;gap:12px;align-items:center;padding:11px 0"><div class="sk" style="width:38px"></div><div class="sk" style="width:${46 + (i * 17) % 40}%"></div><span class="sp"></span><div class="sk" style="width:72px"></div></div>`).join('')}</div>`;
const VIEW = {};
VIEW.board = p => {
  const foot = mockBar('board'), m = S.mock.board;
  if (S.ticket && ticketOf(p, S.ticket)) return { body: ticketHTML(p, ticketOf(p, S.ticket)) };
  if (m === 'loading') return { body: `<p class="note pad" style="padding-bottom:0">Reading the board of ${esc(p.name)} ...</p>` + skeleton(7), foot };
  if (m === 'error') return { body: `<div class="empty"><span style="color:var(--s-stuck)">${ico('stuck', 4)}</span><h3>This project will not read</h3><p><span class="mono">.factory/tickets/F014.md</span> has no status line. Fix the file, or let an agent fix it.</p><div style="display:flex;gap:8px"><button class="btn pri" data-a="mock|board|live">Try again</button><button class="btn" data-a="file|.factory/tickets/F014.md">Open the file</button></div></div>`, foot };
  if (m === 'empty' || !p.tickets.length) return { body: `<div class="empty">${pic('gem0', 5)}<h3>No tickets yet</h3><p>A ticket is one task for an agent. Start an agent and tell it what to build. It writes the tickets and they show here, grouped in quests.</p><button class="btn pri" data-a="startmenu">Start an agent</button></div>`, foot };
  const tool = segHTML('quest', S.quest, [['all', 'All quests'], ...p.quests.map(q => [q.id, q.id + ' ' + q.title]), ['none', 'No quest']]) + '<span class="sp"></span>' + segHTML('bview', S.boardView, [['list', 'List'], ['cols', 'Columns']]);
  const row = t => {
    const a = t.agent && A(t.agent), n = a && needOf(a.id);
    const sub = t.plan && PLAN.status === 'wait' ? 'Its plan waits for your review' : t.waits ? 'Waits on ' + t.waits : a && n && n.ticket === t.id ? a.name + ' needs you' : a ? a.name + ': ' + STATE[a.state].word.toLowerCase() : '';
    return `<div class="trow" role="button" tabindex="0" data-a="ticket|${t.id}"><span style="width:18px;flex:none;display:grid;place-items:center">${t.status === 'done' ? (t.proven ? pic('gem', 2, 'Done and proven') : pic('gem0', 2, 'Done, not proven yet')) : ''}</span><span class="id">${t.id}</span><span class="tt">${esc(t.title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</span>${a ? head(a) : ''}${t.status === 'review' ? `<button class="btn sm" data-a="approve|${t.id}">Approve</button>` : ''}<span class="chip c" style="--c:${STATUS[t.status][1]}">${STATUS[t.status][0]}</span></div>`;
  };
  let body;
  if (S.boardView === 'cols') {
    const ts = p.tickets.filter(t => S.quest === 'all' || (S.quest === 'none' ? !t.quest : t.quest === S.quest));
    body = `<div class="cols">${Object.entries(STATUS).map(([k, [l, c]]) => { const l2 = ts.filter(t => t.status === k); return `<div class="col"><h3><span class="tc" style="--c:${c}">${l}</span><span class="pxw">${px(`${l2.length}`)}</span></h3>${l2.map(t => `<button class="card" data-a="ticket|${t.id}"><span class="r1"><span class="mono">${t.id}</span>${t.quest ? `<span>${t.quest}</span>` : ''}<span class="sp"></span>${t.proven ? pic('gem', 2, 'Done and proven') : ''}${t.agent ? head(A(t.agent)) : ''}</span>${esc(t.title)}</button>`).join('') || '<p class="note">Nothing here</p>'}</div>`; }).join('')}</div>`;
  } else {
    const groups = [...p.quests.map(q => [q, p.tickets.filter(t => t.quest === q.id)]), [null, p.tickets.filter(t => !t.quest)]].filter(([q]) => S.quest === 'all' || (q ? q.id === S.quest : S.quest === 'none'));
    body = groups.map(([q, ts]) => ts.length ? `<section><div class="qh">${q ? `<h3><span class="pxw dim3">${px(`QUEST ${q.id}`)}</span>${esc(q.title)}</h3>${questBar(p, q.id)}<details><summary>About this quest</summary><p style="margin-top:4px">${esc(q.about)}</p></details>` : '<h3>No quest</h3><p class="note">Bugs and small tasks outside a quest.</p>'}</div>${ts.map(row).join('')}</section>` : '').join('');
  }
  return { tool, body: body + `<p class="note pad">${pic('gem', 2)} marks a ticket that is done and proven: the checks passed and a person saw it work. Agents move tickets. You approve here.</p>`, foot };
};
function ticketHTML(p, t) {
  const a = t.agent && A(t.agent), q = p.quests.find(x => x.id === t.quest);
  const next = { todo: 'doing', doing: 'review', review: 'done' }[t.status];
  return `<div class="pad"><button class="btn ghost sm" data-a="ticket|">${ico('back', 2)}All tickets</button>
    <div class="meta" style="margin:14px 0 8px"><span class="mono">${t.id}</span><span class="chip c" style="--c:${STATUS[t.status][1]}">${STATUS[t.status][0]}</span>${t.proven ? `<span class="chip c" style="--c:var(--gem)">${pic('gem', 2)}Proven</span>` : ''}${q ? `<span>Quest ${q.id} ${esc(q.title)}</span>` : '<span>No quest</span>'}</div>
    <h3 style="font-size:19px">${esc(t.title)}</h3>
    <p style="margin-top:10px;font-size:14px;color:var(--tx2);max-width:64ch">${esc(DESC[t.id] || 'This ticket has no body yet.')}</p>
    <dl class="kv"><dt>Agent</dt><dd>${a ? `<button class="tlink" data-a="agent|${a.id}"><b class="pxw" style="color:color-mix(in oklab,${a.color},#000 var(--tone))">${px(`${a.name}`)}</b><span>${STATE[a.state].word}. Show its terminal</span></button>` : 'No agent holds this ticket'}</dd><dt>File</dt><dd class="mono">.factory/tickets/${t.id}.md</dd>${t.waits ? `<dt>Blocked</dt><dd>Waits on <button class="tlink" data-a="ticket|${t.waits}"><span class="mono">${t.waits}</span></button></dd>` : ''}</dl>
    <div class="sec">Done when</div>
    <div class="check"><span class="cb">${t.status === 'done' ? pic('tick', 2, 'Passed') : ''}</span><span>A person saw the feature work from start to end</span></div>
    <div class="check"><span class="cb">${t.status === 'done' || t.status === 'review' ? pic('tick', 2, 'Passed') : ''}</span><span>The checks pass with exit code 0</span></div>
    <div class="sec">Evidence</div>
    ${t.status === 'done' || t.status === 'review' ? `<div class="rowline"><span class="dim3">Today</span><span class="mono ell">.factory/evidence/${t.id}-run.png</span><span class="sp"></span><button class="btn sm" data-a="sheet|artifacts">Open</button></div><div class="rowline"><span class="dim3">Today</span><span class="mono ell">.factory/evidence/${t.id}-checks.log</span><span class="sp"></span><button class="btn sm" data-a="file|.factory/evidence/${t.id}-checks.log">Open in the editor</button></div>` : '<p class="note">No evidence yet. The agent adds a screenshot or a log when it finishes.</p>'}
    <div class="opts" style="margin-top:22px">${t.status === 'review' ? `<button class="btn pri" data-a="approve|${t.id}">Approve</button>` : ''}${next ? `<button class="btn" data-a="move|${t.id}|${next}">Move to ${STATUS[next][0]}</button>` : ''}<button class="btn" data-a="file|.factory/tickets/${t.id}.md">Open in the editor</button><button class="btn" data-a="say|Path copied">Copy path</button></div></div>`;
}
function hl(src) {
  let out = '', last = 0; const re = /(\/\/.*$|\{\/\*.*?\*\/\})|('[^']*'|"[^"]*")|\b(import|from|export|function|const|return|if|await|async|type|test|expect)\b|\b(\d+)\b|(<\/?[A-Za-z][\w.]*)/g; let m;
  while ((m = re.exec(src))) { out += esc(src.slice(last, m.index)) + `<span class="${m[1] ? 'tm' : m[2] ? 'ts' : m[3] ? 'tk' : m[4] ? 'tn' : 'tf'}">${esc(m[0])}</span>`; last = re.lastIndex; }
  return out + esc(src.slice(last));
}
const line = (cls, ln, sg, txt) => `<div class="cl ${cls}"><span class="ln">${ln}</span><span class="sg">${sg}</span><pre>${txt === null ? '' : hl(txt) || ' '}</pre></div>`;
function codeHTML(f, mode) {
  let o = 0, n = 0, html = '', inChange = false, ch = 0;
  const total = f.diff.reduce((c, [k], i) => c + ((k === '+' || k === '-') && (i === 0 || !'+-'.includes(f.diff[i - 1][0])) ? 1 : 0), 0);
  if (mode === 'file') return f.diff.filter(([k]) => k !== '-').map(([k, t]) => k === '~' ? ((n += t), `<div class="fold">${t} lines are not in this mock</div>`) : line('', ++n, '', t)).join('');
  if (S.dlayout === 'side' && total) {
    let L = '', R = ''; const dels = [], adds = [];
    const flush = () => { const m = Math.max(dels.length, adds.length); for (let i = 0; i < m; i++) { L += dels[i] != null ? line('del', ++o, '-', dels[i]) : line('', '', '', null); R += adds[i] != null ? line('add', ++n, '+', adds[i]) : line('', '', '', null); } dels.length = adds.length = 0; };
    f.diff.forEach(([k, t]) => { if (k === '-') dels.push(t); else if (k === '+') adds.push(t); else { flush(); if (k === '~') { o += t; n += t; const fo = `<div class="fold">${t} unchanged lines</div>`; L += fo; R += fo; } else { L += line('', ++o, '', t); R += line('', ++n, '', t); } } }); flush();
    return `<div class="sbs"><div>${L}</div><div>${R}</div></div>`;
  }
  f.diff.forEach(([k, t]) => {
    const isC = k === '+' || k === '-';
    if (isC && !inChange) { ch++; html += `<div class="hunk"><span>Change ${ch} of ${total}</span><span class="sp"></span><button class="btn ghost sm" data-a="say|Mock only: this reverts change ${ch}">Revert this change</button></div>`; }
    inChange = isC;
    if (k === '~') { o += t; n += t; html += `<div class="fold">${t} unchanged lines</div>`; }
    else if (k === '+') html += line('add', ++n, '+', t); else if (k === '-') html += line('del', ++o, '-', t); else { o++; html += line('', ++n, '', t); }
  });
  return html;
}
VIEW.files = p => {
  const fs = FILES[p.id] || [], path = S.file[p.id] || (fs.find(f => f.st) || fs[0] || {}).path, f = fs.find(x => x.path === path);
  const changed = fs.filter(x => x.st), mark = x => x.st ? `<span class="fmark" style="color:${x.st === 'A' ? 'var(--s-works)' : 'var(--s-asks)'}" title="${x.st === 'A' ? 'New file' : 'Changed file'}">${x.st === 'A' ? 'NEW' : 'CHG'}</span>` : '';
  const frow = x => `<button class="frow" data-a="file|${x.path}" aria-current="${x.path === path}" title="${x.path}">${ico('file', 2)}<span class="ell">${x.path.split('/').pop()}</span>${mark(x)}</button>`;
  let side;
  if (S.ftab === 'files') { const dirs = {}; fs.forEach(x => { const d = x.path.includes('/') ? x.path.slice(0, x.path.lastIndexOf('/')) : '.'; (dirs[d] = dirs[d] || []).push(x); }); side = Object.entries(dirs).map(([d, l]) => `<div class="fdir mono">${d === '.' ? esc(p.name) : d}/</div>` + l.map(frow).join('')).join(''); }
  else if (S.ftab === 'changes') {
    const by = {}; changed.forEach(x => (by[x.ticket || ''] = by[x.ticket || ''] || []).push(x));
    side = `<p class="note" style="padding:4px 8px">${changed.length} changed files, ${changed.filter(x => !S.reviewed[x.path]).length} not reviewed</p>` + Object.entries(by).map(([t, l]) => `<div class="fgroup">${t ? `${head(A(l[0].agent))}<span><b class="mono">${t}</b> by ${A(l[0].agent).name}</span>` : '<span>Not from a ticket: your own edits</span>'}</div>` + l.map(frow).join('')).join('') || '<p class="note" style="padding:8px">No changes.</p>';
  } else side = `<div style="padding:2px 4px 8px"><input class="in" placeholder="Search in all files" aria-label="Search in all files" value="logo"></div><p class="note" style="padding:0 8px 6px">2 results in 1 file</p>${fs.slice(0, 1).map(frow).join('')}<p class="note mono" style="padding:2px 8px 2px 28px">17: the logo waits for an answer</p><p class="note mono" style="padding:2px 8px 2px 28px">18: &lt;Logo variant="old" /&gt;</p>`;
  if (!f) return { body: `<div class="empty"><h3>No file open</h3><p>Pick a file in the tree, or press ${kbd('⌘K')} and type its name.</p></div>` };
  const a = f.agent && A(f.agent), isChanged = !!f.st, mode = isChanged ? S.fmode : 'file';
  const body = `<div class="files"><div class="ftree"><div class="ftabs">${[['files', 'Files'], ['search', 'Search'], ['changes', 'Changes']].map(([k, l]) => `<button data-a="ftab|${k}" aria-pressed="${S.ftab === k}">${l}${k === 'changes' ? ` <span class="pxw">${px(`${changed.length}`)}</span>` : ''}</button>`).join('')}</div><div class="flist">${side}</div></div>
    <div class="fed"><div class="etabs">${[f, ...fs.filter(x => x !== f && x.st).slice(0, 2)].map(x => `<button data-a="file|${x.path}" aria-pressed="${x === f}">${x.path.split('/').pop()}${mark(x)}</button>`).join('')}</div>
      <div class="ebar"><span class="mono dim ell" style="flex:1">${esc(p.name)} / ${f.path.split('/').join(' / ')}</span>${isChanged ? segHTML('fmode', mode, [['diff', 'Diff'], ['file', 'File']]) + (mode === 'diff' ? segHTML('dlayout', S.dlayout, [['inline', 'Inline'], ['side', 'Side by side']]) : '') : ''}<button class="ib" data-a="filemenu" aria-label="More actions for this file" title="More actions">${ico('more', 2)}</button></div>
      ${a && a.state !== 'sleeps' && mode === 'file' ? `<div class="banner" style="--c:${a.color}">${head(a)}<span>${a.name} writes this file. Your edits can collide.</span><span class="sp"></span><button class="btn sm" data-a="fmode|diff">Open diff</button></div>` : ''}
      ${isChanged && mode === 'diff' ? `<div class="banner" style="--c:${a ? a.color : '#9c9abb'}">${a ? head(a) : ''}<span>${a ? `${a.name} ${f.st === 'A' ? 'created' : 'changed'} this file for <button class="tlink" data-a="ticket|${f.ticket}"><span class="mono">${f.ticket}</span></button>` : 'You changed this file. It is not from a ticket.'}</span><span class="sp"></span><button class="btn sm" data-a="say|Mock only: this reverts the file">${f.st === 'A' ? 'Delete file' : 'Revert file'}</button><button class="btn sm ${S.reviewed[f.path] ? '' : 'pri'}" data-a="reviewed|${f.path}">${S.reviewed[f.path] ? ico('check', 2) + 'Reviewed' : 'Mark reviewed'}</button></div>` : ''}
      <div class="code" tabindex="0" aria-label="${mode === 'diff' ? 'Diff' : 'Content'} of ${f.path}">${codeHTML(f, mode)}</div>
      <div class="estat"><span>${p.branch}</span><span>0 errors, 0 warnings</span><span class="sp"></span><span>Ln 12, Col 7</span><span>UTF-8</span><span>${f.path.split('.').pop().toUpperCase()}</span></div></div></div>`;
  return { body };
};
VIEW.review = p => {
  const foot0 = mockBar('review'), m = S.mock.review, has = PLAN.project === p.id;
  if (m === 'loading') return { body: `<p class="note pad" style="padding-bottom:0">Loading plan ...</p>` + skeleton(6), foot: foot0 };
  if (m === 'error') return { body: `<div class="empty"><span style="color:var(--s-stuck)">${ico('stuck', 4)}</span><h3>Could not read plan</h3><p><span class="mono">${PLAN.file}</span> is not valid markdown after line 31. The agent can write it again.</p><div style="display:flex;gap:8px"><button class="btn pri" data-a="mock|review|live">Try again</button><button class="btn" data-a="file|${PLAN.file}">Edit source</button></div></div>`, foot: foot0 };
  if (m === 'empty' || !has) return { body: `<div class="empty"><span class="dim3">${ico('review', 4)}</span><h3>No plans to review yet</h3><p>Before a large or risky ticket, an agent writes a plan and stops. The plan shows here and in your Needs you queue. You answer its questions and approve it.</p>${!has && NEEDS.some(n => n.kind === 'plan') ? `<button class="btn" data-a="agent|byte|review">Go to the plan in ledger-sync</button>` : ''}</div>`, foot: foot0 };
  const ok = PLAN.status === 'ok', a = A('byte');
  const qc = (q, qi) => `<div class="qcard ${ok ? 'done' : ''}"><h3><span class="chip c" style="--c:var(--s-asks)">Question ${qi + 1} of 2</span>${esc(q.prompt)}</h3>${q.opts.map((o, i) => `<button class="opt" data-a="pick|${qi}|${i}" aria-pressed="${q.pick === i}"><span class="rb"></span><span>${esc(o)}</span>${i === 0 ? '<span class="sp"></span><span class="chip">Recommended</span>' : ''}</button>`).join('')}${q.pick === 2 ? '<textarea class="in" rows="2" style="margin-top:8px" placeholder="Write your own answer" aria-label="Your own answer"></textarea>' : ''}</div>`;
  const body = `<article class="plan">
    <div class="meta" style="margin-bottom:12px"><span class="chip c" style="--c:${ok ? 'var(--gem)' : 'var(--s-asks)'}">${ok ? 'Approved' : 'Waiting for review'}</span><span>${head(a)}</span><span>By <b class="pxw" style="color:color-mix(in oklab,${a.color},#000 var(--tone))">${px(`${a.name}`)}</b> for <button class="tlink" data-a="ticket|F031"><span class="mono">F031</span></button></span><span>${PLAN.age}</span></div>
    <h1>${PLAN.title}</h1>
    <div class="meta"><span class="mono">${PLAN.file}</span><span>4 sections, 2 questions, ${PLAN.comments.length} comment${PLAN.comments.length === 1 ? '' : 's'}</span><button class="btn ghost sm" data-a="file|${PLAN.file}">Edit source</button><button class="btn ghost sm" data-a="planmenu">Plans (2)</button></div>
    <h2>Goal</h2><p>Each line of the bank export finds its invoice. A line with no invoice does not get lost: the owner sees it in a list and decides.</p>
    <h2>How it works</h2><ol><li>Read each bank line from the import of <code>F029</code>.</li><li>Find the open invoices of the same customer.</li><li>Compare the line with each invoice, by the rule of question 1.</li><li>Mark a match on the two records, in one transaction.</li></ol>
    ${qc(PLAN.q[0], 0)}
    <h2>Lines with no match</h2><p>Some lines are bank fees, refunds, or payments with a wrong reference. The tool must not guess.</p>
    ${qc(PLAN.q[1], 1)}
    <h2>Risks</h2><ul><li>Two invoices with the same amount: the tool takes none and puts the line in the list.</li><li>A closed invoice does not change.</li></ul>
    <h2>Done when</h2><ul><li>The 40 lines of the test export give 36 matches and 4 list lines.</li><li>A second run changes nothing.</li></ul>
    <h2>Comments</h2>${PLAN.comments.map(c => `<div class="cmt"><div class="by">${esc(c.by)}</div>${esc(c.text)}</div>`).join('')}
    <form class="free" style="display:flex;gap:8px;margin-top:10px" data-f="comment"><input class="in" name="t" placeholder="Add a comment for the agent" aria-label="Add a comment"><button class="btn">Add comment</button></form></article>`;
  return { body, foot: (ok ? `<span>${pic('tick', 2)} Approved. Byte is notified and builds from this plan.</span><span class="sp"></span>` : `<span>Your picks: ${PLAN.q.map(q => q.key + ' ' + (q.pick + 1)).join(', ')}</span><span class="sp"></span><button class="btn" data-a="planback">Request changes</button><button class="btn amber" data-a="approveplan">Approve the plan</button>`) + `<div style="flex-basis:100%;display:flex;gap:10px;align-items:center">${foot0}</div>` };
};
VIEW.browser = p => {
  const page = p.id === 'lunch' ? `<header><span class="logo"></span>Lunch<span style="margin-left:auto;font-weight:400;font-size:13px">Order before Thursday 16:00</span></header><h1 style="font-size:22px;padding:20px 22px 0">This week's menu</h1><div class="wk">${[['Monday', 'Lentil soup, flatbread'], ['Tuesday', 'Chicken rice, salad'], ['Wednesday', 'Vegetable curry'], ['Thursday', 'Grilled fish, potatoes'], ['Friday', 'Pasta with tomato']].map(([d, f]) => `<div class="day"><b>${d}</b>${f}</div>`).join('')}</div><span class="cta">Order for the week</span>`
    : `<header><span class="logo" style="background:#3355dd"></span>${esc(p.name)}</header><h1 style="font-size:22px;padding:20px 22px 8px">${p.id === 'q3' ? 'Pick a plan' : p.id === 'ledger' ? 'Bank lines with no invoice' : 'Upload a CV'}</h1><div class="wk">${(p.id === 'q3' ? [['Starter', '$9 per month'], ['Team', '$29 per month'], ['Company', '$99 per month']] : [['Line 1', 'Bank fee, 4.50'], ['Line 2', 'Refund, 120.00'], ['Line 3', 'No reference, 310.00']]).map(([d, f]) => `<div class="day"><b>${d}</b>${f}</div>`).join('')}</div>`;
  return { tool: `<button class="ib" aria-label="Back" title="Back" data-a="say|Mock only: back">${ico('back', 2)}</button><button class="ib" aria-label="Reload" title="Reload" data-a="say|Page reloaded">${ico('reload', 2)}</button><input class="in mono" style="flex:1;min-width:120px" value="${p.url}" aria-label="Address. Type a url, or let an agent hand one over"><span class="seg"><button data-a="say|Zoom 90%" aria-label="Zoom out">-</button><button aria-pressed="true">100%</button><button data-a="say|Zoom 110%" aria-label="Zoom in">+</button></span><button class="btn sm" data-a="say|Opened in your default browser">Open in default browser</button>`,
    body: `<div style="display:flex;flex-direction:column;height:100%"><div class="page">${page}</div>${S.console ? `<div class="console"><div style="color:var(--s-stuck)">GET /assets/wordmark.svg 404 (Not Found)</div><div class="dim3">[vite] page reload src/pages/Home.tsx</div></div>` : ''}</div>`,
    foot: `<button class="btn sm" data-a="console">${S.console ? 'Hide console' : 'Show console'}</button><span style="color:color-mix(in oklab,var(--s-stuck),#000 var(--tone))">1 error</span><span>0 warnings</span><span class="sp"></span><button class="btn sm" data-a="say|1 line copied for the agent">Send errors to the agent</button><button class="btn sm" data-a="say|Mock only: this opens Devtools">Devtools</button>` };
};
VIEW.artifacts = p => {
  const all = ARTIFACTS[p.id] || [], list = all.filter(x => S.artKind === 'all' || x[2] === S.artKind), sel = all.find(x => x[0] === S.art);
  const kinds = [['all', 'All'], ['page', 'Pages'], ['image', 'Images'], ['video', 'Video'], ['doc', 'Docs']].map(([k, l]) => [k, `${l} <span class="pxw">${px(`${k === 'all' ? all.length : all.filter(x => x[2] === k).length}`)}</span>`]);
  const groups = {}; list.forEach(x => (groups[x[5]] = groups[x[5]] || []).push(x));
  return { tool: `<input class="in" style="flex:1;min-width:140px" placeholder="Search all artifacts" aria-label="Search all artifacts"><select class="in" style="width:auto" aria-label="Sort"><option>Newest first</option><option>Oldest first</option><option>Name A-Z</option><option>Largest first</option></select><div style="flex-basis:100%">${segHTML('artkind', S.artKind, kinds)}</div>`,
    body: (sel ? `<div class="viewer"><div class="vh"><b class="mono ell" style="flex:1">${sel[0]}</b><button class="btn sm" data-a="sheet|browser">Open in browser</button><button class="btn sm" data-a="say|Opened in the editor">Open in the editor</button><button class="btn sm" data-a="say|Opened in its own app">Open elsewhere</button><button class="ib" data-a="art|" aria-label="Close the viewer">${ico('close', 2)}</button></div><div class="vb">${sel[1]} - ${sel[3]} - a preview shows here</div></div>` : '') +
      (list.length ? Object.entries(groups).map(([t, l]) => `<div class="fgroup" style="padding:14px 16px 6px"><button class="tlink" data-a="ticket|${t}"><span class="mono">${t}</span><span>${esc((ticketOf(p, t) || {}).title || '')}</span></button></div>` + l.map(x => `<button class="art" data-a="art|${x[0]}" aria-current="${x[0] === S.art}"><span class="thumb">${ico({ page: 'browser', image: 'artifacts', video: 'try', doc: 'files' }[x[2]], 2)}</span><span style="min-width:0;flex:1"><span class="mono ell" style="display:block;font-size:13px">${x[0]}</span><span class="note">${x[1]} - ${x[3]}</span></span><span class="note">${x[4]}</span></button>`).join('')).join('') : `<div class="empty"><h3>${all.length ? 'Nothing matches' : 'No artifacts yet'}</h3><p>Agents save mocks, screenshots and recordings here as proof of their work.</p></div>`) };
};
VIEW.source = p => {
  const ch = (FILES[p.id] || []).filter(f => f.st), st = ch.filter(f => S.staged[f.path]), un = ch.filter(f => !S.staged[f.path]);
  const row = (f, staged) => `<div class="rowline" style="padding:7px 16px"><span class="fmark" style="margin:0;color:${f.st === 'A' ? 'var(--s-works)' : 'var(--s-asks)'}">${f.st === 'A' ? 'NEW' : 'CHG'}</span><button class="tlink mono" style="flex:1" data-a="diff|${f.path}" title="Open the diff"><span class="ell">${f.path}</span></button><span class="mono note">+${f.diff.filter(d => d[0] === '+').length} -${f.diff.filter(d => d[0] === '-').length}</span><button class="btn sm" data-a="stage|${f.path}" aria-label="${staged ? 'Unstage' : 'Stage'} ${f.path}">${staged ? 'Unstage' : 'Stage'}</button></div>`;
  return { body: `<div class="pad"><div class="meta"><span>Branch <b class="mono" style="color:var(--tx)">${p.branch}</b></span><span>${S.commits.length} ahead, 0 behind</span><span class="mono">${p.path}</span></div>
      <form data-f="commit" style="margin-top:14px;display:grid;gap:8px"><textarea class="in" name="t" rows="2" placeholder="Message for ${p.branch}" aria-label="Commit message"></textarea><div style="display:flex;gap:8px"><button class="btn pri" ${st.length ? '' : 'disabled'}>Commit staged (${st.length})</button><button type="button" class="btn" data-a="say|Pushed ${S.commits.length} commits to origin">Push ${S.commits.length} commits</button></div></form></div>
    ${ch.length ? `<div class="fgroup" style="padding:8px 16px"><b>Staged changes</b><span class="pxw">${px(`${st.length}`)}</span><span class="sp"></span><button class="btn ghost sm" data-a="stageall|0">Unstage all</button></div>${st.map(f => row(f, 1)).join('') || '<p class="note" style="padding:0 16px 8px">Nothing staged.</p>'}
    <div class="fgroup" style="padding:14px 16px 8px"><b>Changes</b><span class="pxw">${px(`${un.length}`)}</span><span class="sp"></span><button class="btn ghost sm" data-a="stageall|1">Stage all</button></div>${un.map(f => row(f, 0)).join('') || '<p class="note" style="padding:0 16px 8px">All changes are staged.</p>'}` : '<div class="empty"><h3>Working tree clean</h3><p>No file differs from the last commit.</p></div>'}
    <div class="fgroup" style="padding:18px 16px 8px"><b>Outgoing commits</b></div>${S.commits.map(c => `<div class="rowline" style="padding:7px 16px"><span class="dim3">${ico('source', 1)}</span><span class="ell">${esc(c)}</span></div>`).join('')}` };
};
VIEW.changes = p => {
  const l = CHANGES[p.id] || [], col = { Live: 'var(--s-works)', Built: 'var(--s-thinks)', Blocked: 'var(--s-stuck)' };
  return { body: l.length ? `<div class="pad" style="padding-bottom:0"><p class="note">Each line is something a person can do now, in plain words, and where to try it.</p></div>` + l.map(([k, t, d, desc, where]) => `<div style="padding:14px 16px;border-top:1px solid var(--line);margin-top:12px"><div class="meta"><span class="chip c" style="--c:${col[k]}">${k === 'Live' ? 'Live' : k === 'Built' ? 'Built, not live' : 'Blocked'}</span><span>${d}</span>${S.seen[p.id] ? '' : '<span class="chip c" style="--c:var(--s-asks)">New</span>'}</div><h3 style="font-size:15px;margin:8px 0 4px">${esc(t)}</h3><p style="font-size:14px;color:var(--tx2)">${esc(desc)}</p><button class="tlink" style="margin-top:6px;font-size:13px" data-a="sheet|${where === 'staging' || where === 'local' ? 'browser' : 'board'}"><span>Where: ${where}</span></button></div>`).join('') : `<div class="empty"><h3>No recorded changes yet</h3><p>When an agent finishes a ticket, it writes here what a person can do now.</p></div>`,
    foot: `<span>${l.length} changes</span><span class="sp"></span><button class="btn sm" data-a="seen" ${S.seen[p.id] ? 'disabled' : ''}>Mark all seen</button>` };
};
VIEW.try = p => {
  const n = NEEDS.find(x => x.kind === 'try' && x.project === p.id);
  return { body: `<div class="pad"><p class="note">Steps that a person can do by hand to see each feature work. Source: <button class="tlink mono" data-a="file|.factory/verify.md"><span>.factory/verify.md</span></button></p></div>
    ${(TRY[p.id] || []).map(([t, s, u], i) => `<div style="padding:14px 16px;border-top:1px solid var(--line)"><h3 style="font-size:15px">${esc(t)}${n && i === 0 ? ` <span class="chip c" style="--c:var(--s-asks)">Waits on you</span>` : ''}</h3><p style="font-size:14px;color:var(--tx2);margin:4px 0 8px">${esc(s)}</p><div class="opts" style="margin:0"><span class="mono note ell" style="max-width:100%">${u}</span><span class="sp"></span><button class="btn sm" data-a="sheet|browser">Open</button><button class="btn sm" data-a="say|Address copied">Copy</button>${n && i === 0 ? `<button class="btn sm amber" data-a="nact|${n.id}|1">It works</button><button class="btn sm" data-a="nact|${n.id}|2">It does not work</button>` : ''}</div></div>`).join('')}
    <div style="padding:14px 16px;border-top:1px solid var(--line)"><div class="meta"><h3 style="font-size:15px;color:var(--tx)">Credentials</h3><span class="mono">.factory/credentials.md, local only</span></div>
      <dl class="kv"><dt>Test user</dt><dd class="mono">owner@example.test</dd><dt>Password</dt><dd class="mono">${S.reveal ? 'correct-horse-42' : '****************'}</dd></dl>
      <div class="opts" style="margin:0"><button class="btn sm" data-a="reveal">${S.reveal ? 'Mask' : 'Reveal'}</button><button class="btn sm" data-a="file|.factory/credentials.md">Edit</button></div></div>` };
};

/* ---------- queue, command line, menus, dialogs ---------- */
function renderQueue() {
  const el = $('#queue'); el.classList.toggle('open', S.queue); if (!S.queue) { el.innerHTML = ''; return; }
  const n = NEEDS[S.qi];
  el.innerHTML = `<div class="qp" role="dialog" aria-label="Needs you"><div class="qph"><b>Needs you</b>${n ? `<span class="pxw dim">${px(`${S.qi + 1} of ${NEEDS.length}`)}</span>` : ''}<span class="sp"></span><button class="btn ghost sm" data-a="queue">${kbd('Esc')}${ico('close', 2)}</button></div>
    ${n ? `<div class="qpb">${needCard(n, true)}</div><div class="qpf"><span>${kbd('1')} ${kbd('2')} answer</span><span>${kbd('⌘J')} next item</span><span class="sp"></span><button class="tlink" data-a="agent|${n.agent}"><span>Go to ${A(n.agent).name}</span></button></div>`
      : `<div class="empty" style="padding:36px 24px">${pic('gem', 5)}<h3>The queue is empty</h3><p>Every agent has what it needs. Nothing waits on you in any project.</p></div>`}</div>`;
}
function stepQueue() { if (!S.queue) { S.queue = true; S.qi = 0; } else if (NEEDS.length > 1) S.qi = (S.qi + 1) % NEEDS.length; else S.queue = false; renderTop(); renderQueue(); }
function paletteItems() {
  const p = cur();
  return [
    ...NEEDS.map(n => ['Needs you', n.title, P(n.project).name, () => goAgent(n.agent)]),
    ...AGENTS.map(a => ['Agents', `${a.name} - ${STATE[a.state].word}`, P(a.project).name, () => goAgent(a.id), head(a)]),
    ...PROJECTS.map(pr => ['Projects', pr.name, 'project', () => selectProject(pr.id)]),
    ...SHEETS.map(([id, name, sub], i) => ['Open a sheet', name, '⌘' + (i + 1), () => openSheet(id), ico(id, 1)]),
    ['Go', 'Factory floor: all agents', '⌘0', () => act.home()],
    ['Do', 'Start an agent: Claude Code', p.name, () => startAgent('Claude Code')], ['Do', 'Start an agent: Codex', p.name, () => startAgent('Codex')], ['Do', 'Open a shell', p.name, () => startAgent('Shell')],
    ['Do', 'New project ...', '', () => dlg('new')], ['Do', 'Add a folder as a project ...', '', () => dlg('new', 'adopt')], ['Do', 'Scan a folder for projects ...', '', () => dlg('new', 'scan')],
    ['Do', 'Skills ...', '', () => dlg('skills')], ['Do', 'Harness update ...', '', () => dlg('update')], ['Do', 'Backup agents ...', '', () => dlg('backups')],
    ['Do', 'Switch theme: ' + (S.theme === 'night' ? 'light' : 'night'), '', () => setTheme(S.theme === 'night' ? 'light' : 'night')],
    ['Do', 'Open pages in ' + (S.pagesIn === 'harness' ? 'the default browser' : 'Harness'), '', () => setPages(S.pagesIn === 'harness' ? 'default' : 'harness')],
    ['Do', `Remove ${p.name} ...`, '', () => dlg('remove')], ['Do', 'Show all keys', '', () => dlg('keys')],
    ['Mock only', 'Play the quest celebration', '', () => party('Pricing page', P('q3'))],
    ...p.tickets.map(t => ['Tickets in ' + p.name, `${t.id} ${t.title}`, STATUS[t.status][0], () => { S.ticket = t.id; openSheet('board'); }]),
    ...(FILES[p.id] || []).map(f => ['Files in ' + p.name, f.path, f.st ? 'changed' : '', () => openFile(f.path)]),
  ];
}
let PAL = [], EL = null;
function renderPalette(keepInput) {
  const el = $('#palette'); el.classList.toggle('open', S.palette); if (!S.palette) { el.innerHTML = ''; return; }
  const r = $('#center').getBoundingClientRect(), w = Math.min(640, r.width - 24); el.style.left = (r.left + (r.width - w) / 2) + 'px'; el.style.width = w + 'px';
  if (!keepInput) el.innerHTML = `<div class="pal" role="dialog" aria-label="Command line"><div class="res" id="pres" role="listbox"></div><div class="pin">${ico('search', 2)}<input id="pin" placeholder="Go anywhere, do anything: a project, an agent, a sheet, a ticket, a file" aria-label="Command" autocomplete="off">${kbd('Esc')}</div></div>`;
  const q = $('#pin').value.trim().toLowerCase();
  PAL = paletteItems().filter(x => !q || (x[1] + ' ' + x[0] + ' ' + x[2]).toLowerCase().includes(q));
  if (!q) PAL = PAL.filter(x => !/^(Tickets|Files)/.test(x[0]));
  S.pi = Math.min(S.pi, Math.max(0, PAL.length - 1));
  let g = '';
  $('#pres').innerHTML = PAL.length ? PAL.map((x, i) => (x[0] !== g ? `<div class="grp">${g = x[0]}</div>` : '') + `<button class="it" role="option" data-a="pal|${i}" aria-selected="${i === S.pi}">${x[4] || ''}<span class="ell">${esc(x[1])}</span><small>${esc(x[2])}</small></button>`).join('') : `<p class="note" style="padding:14px 12px">Nothing matches "${esc(q)}".</p>`;
  const cur2 = $('#pres [aria-selected=true]'); if (cur2) cur2.scrollIntoView({ block: 'nearest' });
  if (!keepInput) $('#pin').focus();
}
function pop(anchor, html) {
  const el = $('#pop'); el.innerHTML = html; el.classList.add('open');
  const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  el.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
}
const closePop = () => $('#pop').classList.remove('open');
const mi = (a, icon, label, cls) => `<button class="mi ${cls || ''}" data-a="${a}">${icon ? ico(icon, 2) : ''}${label}</button>`;
function dlg(kind, arg) {
  const d = $('#dlg'), p = cur(); S.dlg = kind; if (arg) S.newMode = arg; else if (kind === 'new' && !S.newMode) S.newMode = 'new';
  const head2 = t => `<div class="dh"><h2>${t}</h2><span class="sp"></span><button class="ib" data-a="closedlg" aria-label="Close">${ico('close', 2)}</button></div>`;
  let h = '';
  if (kind === 'new') {
    const m = S.newMode;
    h = head2('Add a project') + `<form data-f="newproject"><div class="db">${segHTML('newmode', m, [['new', 'Start something new'], ['adopt', 'Take over an existing folder'], ['scan', 'Scan a folder for projects']])}
      <label class="fld"><span>${m === 'new' ? 'Where it lives' : m === 'adopt' ? 'The project folder' : 'The folder to scan'}</span><span style="display:flex;gap:8px"><input class="in mono" name="dir" value="${m === 'new' ? '~/Projects' : m === 'adopt' ? '~/Projects/field-notes' : '~/Projects'}"><button type="button" class="btn" data-a="say|Mock only: this opens the folder picker">Browse</button></span></label>
      ${m === 'scan' ? '<p style="margin-top:12px">Harness looks for folders that already have a <span class="mono">.factory</span> folder and adds each one to the rail.</p>' : `<label class="fld"><span>Name</span><input class="in mono" name="name" required placeholder="q4-plan" value="${m === 'adopt' ? 'field-notes' : ''}"><span class="note" id="lands">Lands at ~/Projects/${m === 'adopt' ? 'field-notes' : '...'}</span></label>
      <div class="fld"><span>Harness: the kind of work</span>${segHTML('nh', S.nh || 'Develop', ['Develop', 'Market', 'Finance', 'People'].map(x => [x, x]))}</div>
      <div class="fld"><span>Extras</span><label class="ckrow" style="border:0;padding:2px 0"><input type="checkbox" checked><span>Set up git<small>A first commit on the main branch</small></span></label><label class="ckrow" style="border:0;padding:2px 0"><input type="checkbox"><span>Browser checks<small>The agent tries each feature in a real browser</small></span></label></div>`}</div>
      <div class="df"><button type="button" class="btn" data-a="closedlg">Cancel</button><button class="btn pri">${m === 'new' ? 'Create project' : m === 'adopt' ? 'Add the harness' : 'Scan the folder'}</button></div></form>`;
  }
  if (kind === 'skills') h = head2('Skills') + `<div class="db">${segHTML('skillscope', S.skillScope, [['project', 'In ' + p.name], ['new', 'For new projects']])}<p style="margin:12px 0 6px">A skill is a set of working rules that an agent opens before a kind of work.</p>${SKILLS.map((s, i) => `<label class="ckrow"><input type="checkbox" ${s[2] ? 'checked' : ''} ${s[3] ? 'disabled' : ''} data-c="skill|${i}"><span><span class="mono">${s[0]}</span>${s[3] ? ' <span class="chip">Always on</span>' : ''}<small>${s[1]}</small></span></label>`).join('')}</div><div class="df"><button class="btn pri" data-a="closedlg">Done</button></div>`;
  if (kind === 'backups') h = head2('Backup agents') + `<div class="db"><p>When an agent reaches its usage limit, the next agent in this list takes its ticket. The order is yours.</p><div style="margin-top:10px">${BACKUPS.map((b, i) => `<div class="rowline"><span class="pxw" style="width:18px">${px(`${i + 1}`)}</span><b>${b[0]}</b><span class="mono note ell" style="flex:1">${b[1]}</span><button class="btn sm" data-a="bup|${i}" ${i ? '' : 'disabled'}>Move up</button><button class="btn sm" data-a="bdel|${i}" aria-label="Remove ${b[0]}">Remove</button></div>`).join('')}</div><button class="btn" style="margin-top:12px" data-a="badd">${ico('plus', 2)}Add a backup agent</button></div><div class="df"><button class="btn pri" data-a="closedlg">Done</button></div>`;
  if (kind === 'update') {
    const old = PROJECTS.find(x => x.harness < 67), s = S.upd;
    h = head2('Harness update') + (!old ? `<div class="db"><p>${pic('tick', 2)} All ${PROJECTS.length} projects are on harness v67.</p></div><div class="df"><button class="btn pri" data-a="closedlg">Done</button></div>`
      : `<div class="db"><p><b style="color:var(--tx)">${old.name}</b> is on harness v${old.harness}. Version v67 is ready. The other projects are up to date.</p>
        ${s !== 'ask' ? `<div class="sec">Update would write</div><div class="flist2">AGENTS.md<br>factory<br>.claude/skills/verify/SKILL.md<br>.githooks/pre-commit</div><div class="sec">Kept as yours</div><div class="flist2">.factory/project.md<br>.factory/memory.md</div>` : '<div class="sec">What arrives with the update</div><p>The review page says when the app opened it. 3 or more open questions go to a plan.</p>'}
        <p style="margin-top:12px;color:color-mix(in oklab,var(--s-asks),#000 var(--tone))">${old.name} has 5 uncommitted changes. The update does not touch them.</p></div>
        <div class="df"><button class="btn" data-a="closedlg">Not now</button>${s === 'ask' ? '<button class="btn" data-a="upd|see">See what changes first</button>' : ''}<button class="btn pri" data-a="upd|go">Update now</button></div>`);
  }
  if (kind === 'remove') h = head2('Remove ' + p.name) + `<div class="db"><p>Pick how much to remove. Your code stays in both cases.</p>
      <div class="qcard done" style="margin:12px 0 8px"><h3>Forget it here</h3><p>The project leaves the rail. The folder and the harness files stay.</p><button class="btn" style="margin-top:10px" data-a="forget">Forget</button></div>
      <div class="qcard done" style="margin:8px 0"><h3>Remove the harness</h3><p>What removing takes (3):</p><div class="flist2">.factory/ <span class="dim3">tickets, memory, plans</span><br>AGENTS.md<br>factory</div><p style="margin-top:6px">Kept: .factory/credentials.md</p><button class="btn danger" style="margin-top:10px" data-a="forget|1">Remove</button></div></div><div class="df"><button class="btn" data-a="closedlg">Cancel</button></div>`;
  if (kind === 'keys') h = head2('Keys') + `<div class="db"><dl class="kv" style="grid-template-columns:150px 1fr">${[['⌘K', 'Command line: go anywhere, do anything'], ['⌘J', 'Step to the next thing that needs you'], ['1 2 3', 'Answer the card in view'], ['⌘1 to ⌘8', 'Open or close a side sheet'], ['⌘0', 'Factory floor'], ['Esc', 'Close the queue, the command line, or the sheet']].map(([k, t]) => `<dt>${kbd(k)}</dt><dd>${t}</dd>`).join('')}</dl></div><div class="df"><button class="btn pri" data-a="closedlg">Done</button></div>`;
  d.innerHTML = h; if (!d.open) d.showModal();
}

/* ---------- navigation ---------- */
function savePlace() { const p = cur(); if (!p) return; if (!S.home && S.agent) p.lastAgent = S.agent; if (!S.pinned) p.lastSheet = S.sheet; }
function selectProject(id, agent, sheet) {
  savePlace(); const p = P(id); S.project = id; S.home = false; S.ticket = null;
  S.agent = agent || (A(p.lastAgent) && A(p.lastAgent).project === id ? p.lastAgent : (agentsOf(id)[0] || {}).id || null);
  if (sheet) S.sheet = sheet; else if (!S.pinned) S.sheet = p.lastSheet;
  renderAll();
}
function goAgent(id, sheet) { const a = A(id); selectProject(a.project, id, sheet); }
function openSheet(id) { S.sheet = id; if (id !== 'board') S.ticket = null; renderSheet(); }
function openFile(path, mode) { const p = cur(); if (!(FILES[p.id] || []).some(f => f.path === path)) (FILES[p.id] = FILES[p.id] || []).push({ path, diff: [[' ', path.endsWith('.md') ? '# ' + path.split('/').pop() : path.split('/').pop()], [' ', ''], [' ', 'The content of this file is not part of the mock.']] }); S.file[p.id] = path; if (mode) S.fmode = mode; S.ftab = mode === 'diff' ? 'changes' : S.ftab; openSheet('files'); }
function startAgent(tool, takeFrom) {
  const p = cur(), pool = [['Tick', 'bot', '#7fd4ff'], ['Rue', 'cat', '#ff8f6b'], ['Dot', 'dome', '#e6e3ff'], ['Ash', 'bug', '#ffe066']], pk = pool[(AGENTS.length - 5) % pool.length];
  const from = takeFrom && A(takeFrom), t = from ? ticketOf(p, from.ticket) : p.tickets.find(x => x.status === 'todo' && !x.agent && !x.waits);
  const a = { id: 'a' + AGENTS.length, name: pk[0], kind: pk[1], color: pk[2], tool, project: p.id, state: t ? 'works' : 'thinks', station: 'build', ticket: t ? t.id : null, does: t ? 'Starts ' + t.id : 'Waits for your first message' };
  AGENTS.push(a); if (t) { t.agent = a.id; t.status = 'doing'; } if (from) { from.ticket = null; from.does = 'Out of usage until 21:00. ' + a.name + ' took its ticket'; }
  TERM[a.id] = [['d', `${tool.toLowerCase()} - new session - ${p.name}`], ...(t ? [['u', '> ./factory start ' + t.id], ['', `<a data-a="ticket|${t.id}">${t.id}</a> ${esc(t.title)} is yours.`], ['d', 'Working ...']] : [['d', 'Ready. Tell me what to do.']])];
  toast(`${a.name} (${tool}) started in ${p.name}`); selectProject(p.id, a.id);
}
function setTheme(t) { S.theme = t; if (t === 'light') document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme; toast('Theme: ' + t); }
function setPages(v) { S.pagesIn = v; toast(v === 'harness' ? 'Pages now open in the Harness browser' : 'Pages now open in your default browser'); }
function renderAll() { renderTop(); renderRail(); renderCenter(); renderSheet(); renderQueue(); }

const act = {
  home() { savePlace(); S.home = true; renderRail(); renderCenter(); },
  project: id => selectProject(id),
  agent: (id, sheet) => { S.queue = false; goAgent(id, typeof sheet === 'string' ? sheet : undefined); },
  projsheet: (id, sheet) => selectProject(id, null, sheet),
  sheet(id) { if (S.sheet === id && !S.ticket) S.sheet = null; else { S.sheet = id; S.ticket = null; } renderSheet(); },
  closesheet() { S.sheet = null; S.ticket = null; renderSheet(); },
  wide() { S.wide = !S.wide; renderSheet(); },
  pin() { S.pinned = !S.pinned; renderSheet(); toast(S.pinned ? 'Pinned. The sheet stays open on Esc and on a project switch' : 'Unpinned'); },
  ticket(id) { const p = cur(); if (id && !ticketOf(p, id)) return toast(id + ' is in another project'); S.ticket = id || null; S.mock.board = 'live'; S.sheet = 'board'; renderSheet(); },
  file: path => openFile(path, 'file'), diff: path => openFile(path, 'diff'),
  plan() { S.mock.review = 'live'; openSheet('review'); },
  queue() { S.queue = !S.queue; S.qi = 0; renderTop(); renderQueue(); },
  palette() { S.palette = !S.palette; S.pi = 0; renderPalette(); },
  pal(i) { const it = PAL[+i]; S.palette = false; renderPalette(); if (it) it[3](); },
  nact(id, i) { const n = NEEDS.find(x => x.id === id); if (n) { const a = needActions(n)[+i]; if (a) a[1](); } },
  later(id) { S.later[id] = 1; renderCenter(); }, unlater(id) { delete S.later[id]; renderCenter(); },
  backupnow(id) { S.later[id] = 1; startAgent('Codex', id); },
  start: tool => { closePop(); startAgent(tool); },
  approveplan: () => approvePlan(),
  planback() { toast('Changes requested. Byte is notified'); },
  pick(qi, i) { PLAN.q[+qi].pick = +i; renderSheet(); renderQueue(); },
  approve(id) { const n0 = NEEDS.find(x => x.ticket === id && x.kind === 'try'); if (n0) return tryVerdict(n0, true); const t = ticketOf(cur(), id); t.status = 'done'; t.proven = 1; SCORES.done++; toast(id + ' approved: done and proven'); const n = NEEDS.find(x => x.ticket === id && x.kind === 'try'); if (n) return tryVerdict(n, true); renderAll(); },
  move(id, to) { ticketOf(cur(), id).status = to; toast(`${id} moved to ${STATUS[to][0]}`); renderAll(); },
  mock(k, v) { S.mock[k] = v; renderSheet(); },
  quest(v) { S.quest = v; renderSheet(); }, bview(v) { S.boardView = v; S.wide = v === 'cols'; renderSheet(); },
  ftab(v) { S.ftab = v; renderSheet(); }, fmode(v) { S.fmode = v; renderSheet(); }, dlayout(v) { S.dlayout = v; if (v === 'side') S.wide = true; renderSheet(); },
  reviewed(path) { S.reviewed[path] = !S.reviewed[path]; renderSheet(); },
  art(id) { S.art = id || null; renderSheet(); }, artkind(v) { S.artKind = v; renderSheet(); },
  stage(path) { S.staged[path] = !S.staged[path]; renderSheet(); }, stageall(v) { (FILES[S.project] || []).forEach(f => { if (f.st) S.staged[f.path] = v === '1'; }); renderSheet(); },
  seen() { S.seen[S.project] = 1; renderSheet(); }, reveal() { S.reveal = !S.reveal; renderSheet(); }, console() { S.console = !S.console; renderSheet(); },
  say: m => { closePop(); toast(m); },
  settings() { pop(EL, `<div class="ml">Theme</div><div class="mr">${segHTML('theme', S.theme, [['night', 'Arcade night'], ['light', 'Light']])}</div><div class="ml">Pages from agents open in</div><div class="mr">${segHTML('pages', S.pagesIn, [['harness', 'Harness'], ['default', 'Default browser']])}</div><hr>${mi('dlg|keys', '', 'Show all keys')}`); },
  theme(v) { setTheme(v); EL = $('[data-a=settings]'); act.settings(); }, pages(v) { setPages(v); EL = $('[data-a=settings]'); act.settings(); },
  newmenu() { pop(EL, mi('dlg|new|new', 'plus', 'New project') + mi('dlg|new|adopt', 'folder', 'Add a folder as a project') + mi('dlg|new|scan', 'search', 'Scan a folder for projects')); },
  startmenu() { pop(EL, `<div class="ml">Start in ${esc(cur().name)}</div>` + mi('start|Claude Code', 'plus', 'Claude Code') + mi('start|Codex', 'plus', 'Codex') + mi('start|OpenCode', 'plus', 'OpenCode') + mi('start|Shell', 'plus', 'A plain shell') + '<hr>' + mi('dlg|backups', 'backup', 'Backup agents ...')); },
  projmenu() { const p = cur(); pop(EL, `<div class="ml mono">${p.path}</div>` + mi('say|Path copied', '', 'Copy path') + mi('say|Shown in Finder', 'folder', 'Reveal in Finder') + mi('dlg|skills', 'skills', 'Skills in this project') + mi('dlg|backups', 'backup', 'Backup agents') + mi('dlg|update', 'update', p.harness < 67 ? 'Update harness (v' + p.harness + ' to v67)' : 'Harness is up to date') + '<hr>' + mi('dlg|remove', 'close', 'Remove project ...', 'danger')); },
  filemenu() { pop(EL, ['Save', 'Find in file', 'Go to line', 'Go to the next change', 'Line history', 'File history', 'Outline of this file', 'Problems and output', 'Split editor', 'Word wrap: on', 'Open in Plannotator', 'Reveal in Finder', 'Copy path'].map(l => mi('say|Mock only: ' + l, '', l)).join('')); },
  planmenu() { pop(EL, `<div class="ml">Plans in ledger-sync</div>` + mi('say|This plan is open', '', 'Match bank lines to invoices - waiting for review') + mi('say|Mock only: this opens the older plan', '', 'Import the bank export - approved 2 days ago')); },
  dlg: (k, arg) => { closePop(); dlg(k, typeof arg === 'string' ? arg : undefined); }, closedlg() { $('#dlg').close(); },
  newmode(v) { S.newMode = v; dlg('new'); }, nh(v) { S.nh = v; dlg('new'); }, skillscope(v) { S.skillScope = v; dlg('skills'); },
  upd(v) { if (v === 'see') { S.upd = 'see'; return dlg('update'); } const old = PROJECTS.find(x => x.harness < 67); old.harness = 67; S.upd = 'ask'; toast(old.name + ' is on harness v67'); renderRail(); dlg('update'); },
  bup(i) { i = +i; [BACKUPS[i - 1], BACKUPS[i]] = [BACKUPS[i], BACKUPS[i - 1]]; dlg('backups'); }, bdel(i) { BACKUPS.splice(+i, 1); dlg('backups'); }, badd() { BACKUPS.push(['Claude Code', '~/.claude-second']); dlg('backups'); },
  forget(hard) { hard = hard === '1'; const p = cur(); if (PROJECTS.length < 2) return; PROJECTS.splice(PROJECTS.indexOf(p), 1); for (let i = AGENTS.length - 1; i >= 0; i--) if (AGENTS[i].project === p.id) AGENTS.splice(i, 1); for (let i = NEEDS.length - 1; i >= 0; i--) if (NEEDS[i].project === p.id) NEEDS.splice(i, 1); $('#dlg').close(); S.project = PROJECTS[0].id; S.home = true; S.sheet = null; toast(hard ? 'Harness removed from ' + p.name : 'Forgot ' + p.name); renderAll(); },
};
const forms = {
  tell(aid, v) { const a = A(aid), n = needOf(aid); if (n && n.kind === 'question') { resolve(n, 'Answer sent to ' + a.name, v); return; } termPush(aid, ['u', '> ' + esc(v)], ['d', a.state === 'limit' ? 'Usage limit reached. The message waits until 21:00.' : 'Got it.']); renderCenter(); },
  freeanswer(id, v) { const n = NEEDS.find(x => x.id === id); if (n) resolve(n, 'Answer sent to ' + A(n.agent).name, v); },
  comment(_, v) { PLAN.comments.push({ by: 'You, now', text: v }); renderSheet(); toast('Comment added'); },
  commit(_, v) { const fs = (FILES[S.project] || []).filter(f => f.st && S.staged[f.path]); fs.forEach(f => { f.st = null; f.diff = f.diff.filter(d => d[0] !== '-').map(d => d[0] === '+' ? [' ', d[1]] : d); }); S.commits.unshift(v); toast(`Committed ${fs.length} files to ${cur().branch}`); renderSheet(); },
  newproject(_, v, form) {
    if (S.newMode === 'scan') { $('#dlg').close(); return toast('Found 0 new projects in that folder'); }
    const name = form.name.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (!name) return;
    PROJECTS.push({ id: 'p' + PROJECTS.length, name, path: '~/Projects/' + name, branch: 'main', harness: 67, lastAgent: null, lastSheet: null, url: 'localhost:3000/', quests: [], tickets: [] });
    $('#dlg').close(); toast('Added ' + name); selectProject(PROJECTS[PROJECTS.length - 1].id);
  },
};

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!e.target.closest('#pop') && !(el && /menu$|^settings$/.test(el.dataset.a.split('|')[0]))) closePop();
  if (S.queue && !e.target.closest('#queue') && !e.target.closest('[data-a=queue]') && !$('#dlg').open) { S.queue = false; renderTop(); renderQueue(); }
  if (S.palette && !e.target.closest('#palette') && !e.target.closest('[data-a=palette]')) { S.palette = false; renderPalette(); }
  if (!el) return;
  const [fn, ...args] = el.dataset.a.split('|');
  if (act[fn]) { EL = el; act[fn](...args); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-f]'); if (!f) return; e.preventDefault();
  const [fn, arg] = f.dataset.f.split('|'), v = f.t ? f.t.value.trim() : ''; if (f.t && !v) return;
  forms[fn](arg, v, f);
});
document.addEventListener('change', e => {
  const c = e.target.dataset.c; if (!c) return; const [fn, arg] = c.split('|');
  if (fn === 'mockstate') { const a = A(arg); a.state = e.target.value; a.does = 'Mock: shown as ' + STATE[a.state].word.toLowerCase(); renderRail(); renderCenter(); }
  if (fn === 'skill') SKILLS[+arg][2] = e.target.checked ? 1 : 0;
});
document.addEventListener('input', e => {
  if (e.target.id === 'pin') { S.pi = 0; renderPalette(true); }
  if (e.target.name === 'name' && $('#lands')) $('#lands').textContent = 'Lands at ~/Projects/' + (e.target.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || '...');
});
document.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName), modal = $('#dlg').open;
  if (mod && k === 'k') { e.preventDefault(); if (!modal) act.palette(); return; }
  if (S.palette) {
    if (k === 'escape') { S.palette = false; renderPalette(); }
    else if (k === 'arrowdown' || k === 'arrowup') { e.preventDefault(); S.pi = (S.pi + (k === 'arrowdown' ? 1 : PAL.length - 1)) % Math.max(1, PAL.length); renderPalette(true); }
    else if (k === 'enter') { e.preventDefault(); act.pal(S.pi); }
    return;
  }
  if (modal) return;
  if (mod && k === 'j') { e.preventDefault(); stepQueue(); return; }
  if (mod && /^[1-8]$/.test(k)) { e.preventDefault(); act.sheet(SHEETS[+k - 1][0]); return; }
  if (mod && k === '0') { e.preventDefault(); act.home(); return; }
  if (k === 'escape') {
    if ($('#pop').classList.contains('open')) closePop();
    else if (S.queue) { S.queue = false; renderTop(); renderQueue(); }
    else if (S.sheet && S.ticket) { S.ticket = null; renderSheet(); }
    else if (S.sheet && !S.pinned) act.closesheet();
    else if (typing) e.target.blur();
    return;
  }
  if (k === 'enter' && e.target.getAttribute('role') === 'button') { e.target.click(); return; }
  if (!typing && !mod && /^[1-9]$/.test(k)) {
    const n = S.queue ? NEEDS[S.qi] : (!S.home && needOf(S.agent) && !S.later[needOf(S.agent).id] ? needOf(S.agent) : null);
    if (n) { const a = needActions(n)[+k - 1]; if (a) { e.preventDefault(); a[1](); } }
  }
});
/* drag the left edge of a sheet to change its width */
document.addEventListener('pointerdown', e => {
  if (!e.target.matches('[data-grip]')) return; e.preventDefault();
  const el = $('#sheet'), right = el.getBoundingClientRect().right; el.classList.add('drag'); S.wide = false;
  const mv = ev => { S.w[S.sheet] = Math.max(340, right - ev.clientX); el.style.setProperty('--w', S.w[S.sheet] + 'px'); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); el.classList.remove('drag'); renderSheet(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
addEventListener('resize', () => { if (S.palette) renderPalette(true); });
renderAll();
