'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- pixel art: all drawn here, 1 bit plus one mark color ---------- */
function rects(grid) {
  let out = '';
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      if (c === '#' || c === 'o') {
        let w = 1;
        while (row[x + w] === c) w++;
        out += `<rect x="${x}" y="${y}" width="${w}" height="1"${c === 'o' ? ' class="mk"' : ''}/>`;
        x += w;
      } else x++;
    }
  });
  return out;
}
const ICONS = {
  mark: '#...#/#...#/#####/#...#/#...#',
  board: '##.##.##/##.##.##/##.##.##/##.##.##/##.##.../##.##.../##....../##......',
  files: '.#####.../.#...##../.#....##./.#.....#./.#.###.#./.#.....#./.#.###.#./.#.....#./.#######.',
  review: '#########/#.......#/#.....#.#/#....#..#/#.#.#...#/#..#....#/#.......#/#########',
  browser: '#########/#.#.#...#/#########/#.......#/#.......#/#.......#/#.......#/#########',
  artifacts: '#########/#.....#.#/#.......#/#...#...#/#..###..#/#.#####.#/#.......#/#########',
  source: '.##...##./.##...##./..#...#../..#...#../..#..##../..####.../..#....../.##....../.##......',
  changes: '....#..../...#.#.../...#.#.../..#...#../..#...#../.#.....#./.#.....#./#########',
  tryit: '.##....../.####..../.######../.########/.######../.####..../.##......',
  close: '#.....#/.#...#./..#.#../...#.../..#.#../.#...#./#.....#',
  plus: '...#.../...#.../...#.../#######/...#.../...#.../...#...',
  pin: '..#####../..#####../..#####../..#####../.#######./....#..../....#..../....#....',
  wide: '..#...#../.#.....#./#########/.#.....#./..#...#..',
  search: '.####..../#....#.../#....#.../#....#.../.####..../.....#.../......#../.......#.',
  folder: '.###...../#####..../#########/#.......#/#.......#/#.......#/#########',
  bolt: '....###/...###./..###../.######/...###./..###../.###...',
  map: '###...###/#.#...#.#/###...###/.#.....#./.#######./.#.....#./###...###/#.#...#.#/###...###',
  gem: '.#####./#######/#######/.#####./..###../...#...',
  gemo: '.#####./#.....#/#.....#/.#...#./..#.#../...#...',
  check: '.......#/......#./.....#../#...#.../.#.#..../..#.....',
  flame: '...#.../..##.../..###../.####../#####.#/#######/#######/.#####.',
  coin: '..###../.#####./##.#.##/##.#.##/##.#.##/.#####./..###..',
  star: '...#.../..###../#######/.#####./..###../.##.##./.#...#.',
  dots: '##.##.##/##.##.##',
  up: '...#.../..###../.#####./#######/..###../..###../..###..',
  shield: '#######/#######/#######/#######/.#####./..###../...#...',
  trash: '..###../#######/.#####./.#.#.#./.#.#.#./.#.#.#./.#####.',
  back: '...#.../..#..../.#...../#######/.#...../..#..../...#...',
  warn: '...#.../...#.../..#.#../..#.#../.#.#.#./.#...#./#..#..#/#######',
  hammer: '.######../.######../.######../...##..../...##..../...##..../...##..../...##....',
  flask: '..####../...##.../...##.../..#..#../.#....#./.######./########/.######.',
  flag: '.######../.#######/.######../.#......./.#......./.#......./.#......./####.....',
  sun: '....#..../.#.....#./...###.../..#####../#.#####.#/..#####../...###.../.#.....#./....#....',
  globe: '..#####../.#..#..#./#...#...#/#########/#...#...#/#########/#...#...#/.#..#..#./..#####..'
};
function icon(name, s = 2) {
  const g = ICONS[name].split('/');
  const w = Math.max(...g.map(r => r.length));
  return `<svg class="px" width="${w * s}" height="${g.length * s}" viewBox="0 0 ${w} ${g.length}" shape-rendering="crispEdges" aria-hidden="true">${rects(g)}</svg>`;
}
const SPR = {
  kettle: ['.....oo.....', '...######...', '..########..', '.##########.', '.###.##.###.', '.###.##.####', '.#########.#', '.##########.', '..########..', '..########..', '..##....##..', '..##....##..'],
  fern: ['.##......##.', '.###....###.', '..###..###..', '...######...', '.....##.....', '...######...', '..########..', '..#.####.#..', '..###oo###..', '...######...', '...#....#...', '..##....##..'],
  brick: ['............', '.########oo.', '.##########.', '.##########.', '.##......##.', '.##.#..#.##.', '.##......##.', '.##########.', '.##########.', '.##########.', '.###....###.', '.###....###.'],
  wisp: ['......o.....', '.....##.....', '....###.....', '...#####....', '..#######...', '..########..', '.##.###.###.', '.##########.', '.##########.', '..########..', '..##.##.##..', '..#..#..#...'],
  otto: ['.o........o.', '..#......#..', '...#....#...', '...######...', '..########..', '.##########.', '.#..####..#.', '.##########.', '..########..', '...######...', '....#..#....', '...##..##...'],
  pebble: ['............', '............', '............', '....####....', '..########o.', '.##########.', '.#.######.#.', '.##########.', '.##########.', '..########..', '..#......#..', '.##......##.']
};
function sprite(id, scale, state) {
  const g = SPR[id];
  const b = ['............', ...g.slice(0, 10), g[11]];
  return `<svg class="spr st-${state}" width="${12 * scale}" height="${12 * scale}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><g class="fa">${rects(g)}</g><g class="fb">${rects(b)}</g></svg>`;
}
const GLYPH = {
  works: ['...#.../...#.../.#####./...#.../...#...', '.#...#./..#.#../...#.../..#.#../.#...#.'],
  thinks: ['......./......./......./#....../#......', '......./......./......./#..#.../#..#...', '......./......./......./#..#..#/#..#..#'],
  asks: ['.###.../#...#../...#.../..#..../......./..#....', '......./.###.../#...#../...#.../..#..../......./..#....'],
  stuck: ['..#..../..#..../..#..../..#..../......./..#....', '......./..#..../..#..../..#..../......./..#....'],
  sleeps: ['......./......./...###./....#../...###.', '.####../...#.../..#..../.####../.......'],
  limit: ['######./#....##/#....##/######.', '######./##...##/##...##/######.']
};
function glyph(state, s = 2) {
  const f = GLYPH[state];
  return `<svg class="px gl n${f.length} s-${state}" width="${7 * s}" height="${7 * s}" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true">${f.map(x => `<g>${rects(x.split('/'))}</g>`).join('')}</svg>`;
}
const avatar = (a, scale, g = true) => `<span class="av">${sprite(a.spr, scale, a.state)}${g ? glyph(a.state, scale >= 4 ? 3 : 2) : ''}</span>`;

/* ---------- test data ---------- */
const STATE = { works: 'Works', thinks: 'Thinks', stuck: 'Stuck', asks: 'Asks you', sleeps: 'Sleeps', limit: 'At usage limit' };
const P = [
  { id: 'lunch', name: 'lunch-app', ver: 67, branch: 'm2-pay-by-card', url: 'localhost:5173/checkout' },
  { id: 'ledger', name: 'ledger-sync', ver: 66, branch: 'main', url: 'localhost:4000/match' },
  { id: 'invoice', name: 'invoice-bot', ver: 67, branch: 'pdf-total', url: 'localhost:8080/inbox' },
  { id: 'notes', name: 'field-notes', ver: 67, branch: 'offline', url: 'localhost:3000/notes' }
];
const A = [
  { id: 'kettle', spr: 'kettle', name: 'Kettle', run: 'Claude Code', p: 'lunch', state: 'asks', ticket: 'F014', since: '4 min', station: 'Build' },
  { id: 'fern', spr: 'fern', name: 'Fern', run: 'Codex', p: 'lunch', state: 'works', ticket: 'F012', since: '22 min', station: 'Build to Test' },
  { id: 'brick', spr: 'brick', name: 'Brick', run: 'Claude Code', p: 'ledger', state: 'limit', ticket: 'B031', since: '31 min', station: 'Build' },
  { id: 'wisp', spr: 'wisp', name: 'Wisp', run: 'Codex', p: 'invoice', state: 'stuck', ticket: 'F031', since: '9 min', station: 'Test' },
  { id: 'otto', spr: 'otto', name: 'Otto', run: 'Claude Code', p: 'notes', state: 'sleeps', ticket: 'F021', since: '38 min', station: 'Review' }
];
const Q = {
  lunch: [{ id: 'M1', name: 'Order by Friday' }, { id: 'M2', name: 'Pay by card' }],
  ledger: [{ id: 'M3', name: 'Match bank lines' }],
  invoice: [{ id: 'M1', name: 'Read PDF invoices' }],
  notes: [{ id: 'M2', name: 'Work offline' }]
};
const T = [
  { id: 'F008', p: 'lunch', q: 'M1', title: 'Pick dishes for each day', s: 'done', proven: 1 },
  { id: 'F009', p: 'lunch', q: 'M1', title: 'Team order list for the cook', s: 'done', proven: 1 },
  { id: 'F010', p: 'lunch', q: 'M1', title: 'Remind people who did not order', s: 'done', proven: 1 },
  { id: 'B007', p: 'lunch', q: 'M1', title: 'Login link expires too soon', s: 'done', proven: 1 },
  { id: 'F011', p: 'lunch', q: 'M1', title: 'Order deadline: Thursday 16:00', s: 'review', note: '18 checks passed' },
  { id: 'F012', p: 'lunch', q: 'M2', title: 'Checkout by card', s: 'doing', agent: 'fern' },
  { id: 'F014', p: 'lunch', q: 'M2', title: 'Pay with a saved card', s: 'doing', agent: 'kettle',
    when: ['A person with a saved card pays in 1 click', 'A declined card shows the reason and keeps the order'] },
  { id: 'F015', p: 'lunch', q: 'M2', title: 'Save the card for the next order', s: 'review', note: 'plan waits for you', plan: 1 },
  { id: 'F013', p: 'lunch', q: 'M2', title: 'Order total with tax', s: 'done', proven: 1 },
  { id: 'B009', p: 'lunch', q: 'M2', title: 'Total shows NaN for an empty order', s: 'done', proven: 0, note: 'proof is missing' },
  { id: 'F016', p: 'lunch', q: 'M2', title: 'Send a receipt by email', s: 'todo' },
  { id: 'F017', p: 'lunch', q: 'M2', title: 'Refund an order from the admin page', s: 'todo' },
  { id: 'C007', p: 'ledger', q: 'M3', title: 'Import CSV files from 2 banks', s: 'done', proven: 1 },
  { id: 'B031', p: 'ledger', q: 'M3', title: 'A bank line matches 2 invoices', s: 'doing', agent: 'brick', note: 'agent at usage limit' },
  { id: 'F040', p: 'ledger', q: 'M3', title: 'Monthly close report', s: 'todo' },
  { id: 'F030', p: 'invoice', q: 'M1', title: 'Read the supplier name from a PDF', s: 'done', proven: 1 },
  { id: 'F031', p: 'invoice', q: 'M1', title: 'Read the total from a PDF', s: 'doing', agent: 'wisp', note: 'agent is stuck' },
  { id: 'F032', p: 'invoice', q: 'M1', title: 'Flag an invoice that came twice', s: 'todo' },
  { id: 'F020', p: 'notes', q: 'M2', title: 'Save a note with no connection', s: 'done', proven: 1 },
  { id: 'F021', p: 'notes', q: 'M2', title: 'Notes sync after an offline edit', s: 'review', agent: 'otto', note: 'try it yourself' },
  { id: 'F022', p: 'notes', q: 'M2', title: 'Add a photo to a note', s: 'todo' }
];
const NEEDS = [
  { id: 'n1', agent: 'kettle', title: 'Which card form do we use at checkout?', ctx: 'Kettle asks, on F014 Pay with a saved card. 4 minutes ago.', free: 1,
    opts: [{ l: 'Stripe hosted page (default)', pri: 1, d: 'answer' }, { l: 'Our own form with Stripe Elements', d: 'answer' }] },
  { id: 'n2', agent: 'kettle', title: 'The plan for F015 is ready for your approval', ctx: 'Save the card for the next order. 2 questions are inside the plan.',
    opts: [{ l: 'Open the plan', pri: 1, d: 'plan' }, { l: 'Approve as written', d: 'approve' }] },
  { id: 'n3', agent: 'brick', title: 'Brick reached its usage limit on B031', ctx: 'The limit resets at 14:00. Until then the ticket waits.',
    opts: [{ l: 'Start the backup agent (Codex)', pri: 1, d: 'backup' }, { l: 'Wait until 14:00', d: 'wait' }] },
  { id: 'n4', agent: 'wisp', title: 'Wisp is stuck: the PDF total test failed 3 times', ctx: 'On F031 Read the total from a PDF. 2 fix rounds did not help.',
    opts: [{ l: 'Let it try a different design', pri: 1, d: 'redesign' }, { l: 'Stop it. I look myself.', d: 'stop' }] },
  { id: 'n5', agent: 'otto', title: 'Try it: notes sync after an offline edit', ctx: 'Otto finished F021 and 12 checks passed. A person must try it before it counts.',
    opts: [{ l: 'Open the page and the steps', d: 'try' }, { l: 'It works', pri: 1, d: 'works' }, { l: 'It fails', d: 'fails' }] }
];
const fl = (path, label) => `<button class="tlink" data-act="file" data-arg="${path}">${label || path}</button>`;
const tl = id => `<button class="tlink" data-act="ticket" data-arg="${id}">${id}</button>`;
const TERM = {
  kettle: [
    `<span class="c">$ ./factory start F014</span>`,
    `${tl('F014')} Pay with a saved card is yours. Quest M2 Pay by card.`,
    `  Read  ${fl('src/checkout/pay.ts')}`,
    `  Read  ${fl('src/checkout/cards.ts')}`,
    ``,
    `<span class="c">I add a "saved card" row above the card form. The row shows the brand and the last 4 digits.</span>`,
    ``,
    `  Edit  ${fl('src/checkout/pay.ts')}  +18 -4`,
    `  Write ${fl('test/checkout/saved-card.test.ts')}  +42`,
    `  Run   npm test -- checkout`,
    `        <span class="ok">41 passed</span>`,
    ``,
    `<span class="c">The save step belongs to ${tl('F015')}. I wrote a plan for it: <button class="tlink" data-act="plan">plans/save-the-card.md</button></span>`,
    ``,
    `<span class="q">Question: which card form do we use at checkout?</span>`,
    `<span class="q">  1) Stripe hosted page (default)   2) Our own form with Stripe Elements</span>`,
    `Waiting for you. No other action is needed.`
  ],
  fern: [
    `<span class="c">$ ./factory start F012</span>`,
    `${tl('F012')} Checkout by card is yours. Quest M2 Pay by card.`,
    `  Read  ${fl('src/checkout/pay.ts')}`,
    `  Edit  ${fl('src/checkout/cards.ts')}  +9 -2`,
    `  Run   npm test -- checkout`,
    `        <span class="ok">39 passed</span>, 2 to go`,
    `<span class="c">I move the tax step before the card step. Then the total on the button is final.</span>`,
    `  Edit  ${fl('src/checkout/pay.ts')}  +6 -6`,
    `  Run   npm test -- checkout   (running, 14 s)`
  ],
  brick: [
    `<span class="c">$ ./factory start B031</span>`,
    `${tl('B031')} A bank line matches 2 invoices is yours.`,
    `  Read  ${fl('src/match/rules.ts')}`,
    `  Edit  ${fl('src/match/rules.ts')}  +12 -3`,
    `<span class="e">Usage limit reached for this account. It resets at 14:00.</span>`,
    `The ticket waits for another session or for the backup agent.`
  ],
  wisp: [
    `<span class="c">$ ./factory start F031</span>`,
    `${tl('F031')} Read the total from a PDF is yours.`,
    `  Edit  ${fl('src/parse/total.ts')}  +31 -8`,
    `  Run   npm test -- total`,
    `<span class="e">        1 failed: expected 1,204.50 and got 120,450</span>`,
    `  Edit  ${fl('src/parse/total.ts')}  +4 -4   (fix round 1)`,
    `<span class="e">        1 failed: expected 1,204.50 and got 1,204,50</span>`,
    `  Edit  ${fl('src/parse/total.ts')}  +7 -2   (fix round 2)`,
    `<span class="e">        1 failed: expected 1,204.50 and got 1204.5</span>`,
    `<span class="q">2 fix rounds failed on the same problem. I stop and ask.</span>`
  ],
  otto: [
    `<span class="c">$ ./factory done F021 --behavior "notes sync after an offline edit" --where staging</span>`,
    `${tl('F021')} moved to review. <span class="ok">12 checks passed.</span>`,
    `A person must try it: <button class="tlink" data-act="sheet" data-arg="tryit">open the steps</button>`,
    `Session idle for 38 minutes.`
  ]
};
const TREE = {
  lunch: [['src/checkout', [['pay.ts', 'M'], ['cards.ts', 'M'], ['total.ts', '']]], ['test/checkout', [['saved-card.test.ts', 'A']]], ['plans', [['save-the-card.md', 'A']]]],
  ledger: [['src/match', [['rules.ts', 'M']]]],
  invoice: [['src/parse', [['total.ts', 'M']]]],
  notes: [['src/sync', [['queue.ts', 'M']]]]
};
const CODE = {
  'src/checkout/pay.ts': [
    `import { stripe } from "../lib/stripe"`, `import { savedCard } from "./cards"`, `import { totalWithTax } from "./total"`, ``,
    `// One order, one payment. A person with a saved card pays in 1 click.`,
    `export async function pay(order: Order, user: User) {`, `  const amount = totalWithTax(order)`, `  const card = await savedCard(user.id)`, ``,
    `  if (card) {`, `    return stripe.charge({ amount, customer: user.stripeId, card: card.id })`, `  }`, ``,
    `  const session = await stripe.checkout({ amount, customer: user.stripeId })`, `  return { redirect: session.url }`, `}`
  ],
  'src/checkout/cards.ts': [
    `import { stripe } from "../lib/stripe"`, ``, `export type Card = { id: string; brand: string; last4: string }`, ``,
    `export async function savedCard(userId: string): Promise<Card | null> {`, `  const list = await stripe.cards(userId)`, `  return list[0] ?? null`, `}`
  ],
  'test/checkout/saved-card.test.ts': [
    `import { pay } from "../../src/checkout/pay"`, ``, `test("a saved card pays in 1 click", async () => {`, `  const result = await pay(order(2), userWithCard())`, `  expect(result.paid).toBe(true)`, `})`, ``,
    `test("a declined card keeps the order", async () => {`, `  const result = await pay(order(2), userWithDeclinedCard())`, `  expect(result.reason).toBe("card_declined")`, `})`
  ]
};
const DIFF = [
  ['hunk', '', '', '@@ pay(order, user)  lines 5 to 16'],
  ['', 5, 5, `// One order, one payment. A person with a saved card pays in 1 click.`],
  ['', 6, 6, `export async function pay(order: Order, user: User) {`],
  ['del', 7, '', `  const amount = order.total`],
  ['add', '', 7, `  const amount = totalWithTax(order)`],
  ['add', '', 8, `  const card = await savedCard(user.id)`],
  ['add', '', 9, ``],
  ['add', '', 10, `  if (card) {`],
  ['add', '', 11, `    return stripe.charge({ amount, customer: user.stripeId, card: card.id })`],
  ['add', '', 12, `  }`],
  ['', 8, 13, ``],
  ['del', 9, '', `  const session = await stripe.checkout({ amount })`],
  ['add', '', 14, `  const session = await stripe.checkout({ amount, customer: user.stripeId })`],
  ['', 10, 15, `  return { redirect: session.url }`],
  ['', 11, 16, `}`]
];
const ARTS = [
  { n: 'saved-card-checkout.png', k: 'Image', a: '12 min ago', by: 'Kettle', i: 'artifacts' },
  { n: 'checkout-mobile.png', k: 'Image', a: '40 min ago', by: 'Fern', i: 'artifacts' },
  { n: 'pay-by-card-mock.html', k: 'Page', a: '2 h ago', by: 'Kettle', i: 'browser' },
  { n: 'stripe-webhook-log.json', k: 'Data', a: '2 h ago', by: 'Fern', i: 'files' },
  { n: 'order-deadline-proof.png', k: 'Image', a: 'yesterday', by: 'Fern', i: 'artifacts' },
  { n: 'tax-table.json', k: 'Data', a: 'yesterday', by: 'Kettle', i: 'files' }
];
const GIT = [
  { f: 'src/checkout/pay.ts', m: 'M', d: '+18 -4', st: 1 }, { f: 'test/checkout/saved-card.test.ts', m: 'A', d: '+42', st: 1 },
  { f: 'src/checkout/cards.ts', m: 'M', d: '+9 -2', st: 0 }, { f: 'plans/save-the-card.md', m: 'A', d: '+38', st: 0 }
];
const CHANGES = [
  { t: 'F013', b: 'The order total now includes tax', d: 'A person sees the tax line and the final total before payment.', w: 'live on staging', a: 'today 10:05' },
  { t: 'B009', b: 'An empty order shows 0.00, not NaN', d: 'The total reads 0.00 when the order has no dish.', w: 'not live yet', a: 'today 09:40' },
  { t: 'B007', b: 'The login link works for 24 hours', d: 'A person can open the email link the next morning and still sign in.', w: 'live on staging', a: 'yesterday' }
];
const SKILLS = [
  ['simple-english', 'Write each word a person reads in Simplified Technical English', 1], ['verify', 'A second agent checks the work against the request', 1],
  ['browser-qa', 'Drive the app in a hidden browser and keep a screenshot', 1], ['grilling', 'Ask hard questions about a plan before work starts', 1],
  ['security-check', 'The 7 checks that catch most leaks before a release', 1], ['parallel-agents', 'Run agents side by side with no collision', 0],
  ['unslop', 'Remove machine tone from copy that an audience reads', 0]
];

/* ---------- state ---------- */
const S = { project: 'lunch', agent: null, sheet: null, wide: false, pinned: false, enter: false, pal: false, palQ: '', palI: 0, queue: false, qi: 0, dlg: null, pop: null,
  bFilter: 'all', bView: 'list', bMock: 'live', rMock: 'live', rAns: {}, rDone: false, fMode: 'code', aKind: 'All', aView: 'grid', art: null,
  pagesIn: 'harness', theme: 'dark', score: { t: 6, c: 214, usd: 4.18, streak: 12 }, backups: [['Codex', 'work account'], ['Claude Code', 'personal account']], zoom: 100 };
const M = {}; P.forEach(p => M[p.id] = { agent: null, sheet: null, ticket: null, file: null });
const proj = id => P.find(p => p.id === (id || S.project));
const agent = id => A.find(a => a.id === id);
const ticket = id => T.find(t => t.id === id);
const openNeeds = () => NEEDS.filter(n => !n.done);
const needOf = aid => openNeeds().find(n => n.agent === aid);
const waits = pid => openNeeds().filter(n => agent(n.agent).p === pid).length;
const queueItems = () => openNeeds().filter(n => !(S.agent && agent(n.agent).p === S.project));
function progress(pid, qid) { const ts = T.filter(t => t.p === pid && t.q === qid); return [ts.filter(t => t.s === 'done' && t.proven).length, ts.length]; }
function qbar(pid, qid) { const [d, n] = progress(pid, qid); return `<span class="qbar" role="img" aria-label="${d} of ${n} tasks proven">${Array.from({ length: n }, (_, i) => `<i class="${i < d ? 'f' : ''}"></i>`).join('')}</span><span class="qn num">${d}/${n}</span>`; }
const stateTag = a => `<span class="state s-${a.state}"><i></i>${STATE[a.state]}</span>`;
let toastT;
function say(msg) { clearTimeout(toastT); $('#toast')?.remove(); document.body.insertAdjacentHTML('beforeend', `<div class="toast" id="toast" role="status">${esc(msg)}</div>`); toastT = setTimeout(() => $('#toast')?.remove(), 2800); }
function remember() { const m = M[S.project]; if (!m) return; if (S.agent) m.agent = S.agent; m.sheet = S.sheet; }

/* ---------- render ---------- */
function rTop() {
  const a = agent(S.agent), n = queueItems().length, s = S.score;
  $('#top').innerHTML = `<div class="brand"><i>${icon('mark')}</i>Harness</div>
  <div class="crumb">${a ? `<b>${proj().name}</b><span>/</span><span>${a.name}</span>` : `<b>World</b><span>all projects</span>`}</div>
  <div class="scores" aria-label="Today">
    <span class="score" id="sc-t" title="Tickets done and proven today">${icon('gem')}<b class="num">${s.t}</b><span class="lbl">tickets done</span></span>
    <span class="score" title="Checks passed today">${icon('check')}<b class="num">${s.c}</b><span class="lbl">checks passed</span></span>
    <span class="score" title="Cost of all agents today">${icon('coin')}<b class="num">$${s.usd.toFixed(2)}</b><span class="lbl">today</span></span>
    <span class="score" title="Days in a row with a proven ticket">${icon('flame')}<b class="num">${s.streak}</b><span class="lbl">day streak</span></span>
  </div>
  <button class="qchip ${n ? '' : 'zero'}" data-act="queue" aria-expanded="${S.queue}" title="${a ? 'Things that wait on you in other projects' : 'Things that wait on you in all projects'}"><span class="n num">${n}</span>Needs you<kbd>N</kbd></button>`;
}
function rRail() {
  const rows = P.map(p => {
    const on = p.id === S.project, as = A.filter(a => a.p === p.id), w = waits(p.id);
    return `<div class="proj ${on ? 'on' : ''}"><div class="row" style="gap:2px;flex-wrap:nowrap">
      <button class="proj-row" data-act="project" data-arg="${p.id}" aria-expanded="${on}"><span class="proj-name">${p.name}</span><span class="proj-sprites">${as.map(a => sprite(a.spr, 1.5, a.state)).join('')}</span>${w ? `<span class="badge num" title="${w} wait on you">${w}</span>` : ''}</button>
      ${on ? `<button class="ib" data-act="menu" data-arg="${p.id}" title="Project options" aria-label="Project options">${icon('dots')}</button>` : ''}</div>
      ${on ? `<div class="agents">${as.map(a => `<button class="agent-row ${a.id === S.agent ? 'on' : ''}" data-act="agent" data-arg="${a.id}">${avatar(a, 2)}<span><span class="nm">${a.name}</span><span class="st s-${a.state}" style="display:block">${STATE[a.state]}${needOf(a.id) && a.state !== 'asks' ? ', needs you' : ''}</span></span><span class="tid">${a.ticket || ''}</span></button>`).join('') || `<div class="setrow">No agent runs here.</div>`}
        <button class="rail-btn" data-act="startmenu">${icon('plus')}Start an agent</button>
        ${p.ver < 67 ? `<button class="rail-btn" data-act="dialog" data-arg="update">${icon('up')}Update harness<span class="tag">v${p.ver} to v67</span></button>` : ''}
      </div>` : ''}</div>`;
  }).join('');
  $('#rail').innerHTML = `<div class="rail-scroll"><div class="rail-h"><span>Projects</span><span class="num">${P.length}</span></div>${rows}
    <div style="margin-top:10px"><button class="rail-btn" data-act="dialog" data-arg="new">${icon('plus')}New project</button>
    <button class="rail-btn" data-act="dialog" data-arg="folder">${icon('folder')}Add a folder</button></div></div>
  <div class="rail-foot">
    <button class="rail-btn ${S.agent ? '' : 'on'}" data-act="home" title="Key W">${icon('map')}World map<kbd style="margin-left:auto">W</kbd></button>
    <button class="rail-btn" data-act="dialog" data-arg="skills">${icon('bolt')}Skills</button>
    <button class="rail-btn" data-act="dialog" data-arg="backup">${icon('shield')}Backup agents</button>
    <div class="setrow"><span>Theme</span><span class="seg"><button data-act="theme" data-arg="dark" aria-pressed="${S.theme === 'dark'}">Dark</button><button data-act="theme" data-arg="light" aria-pressed="${S.theme === 'light'}">Light</button></span></div>
    <div class="setrow"><span>Pages open in</span><span class="seg"><button data-act="pagesin" data-arg="harness" aria-pressed="${S.pagesIn === 'harness'}">Harness</button><button data-act="pagesin" data-arg="browser" aria-pressed="${S.pagesIn === 'browser'}">Browser</button></span></div>
  </div>`;
}
const SHEETS = [['board', 'Board', 'Board'], ['files', 'Files', 'Files'], ['review', 'Review', 'Review a plan'], ['browser', 'Browser', 'Browser'], ['artifacts', 'Artifacts', 'Artifacts'], ['source', 'Source', 'Source control'], ['changes', 'Changes', 'What changed'], ['tryit', 'Try it', 'Try it yourself']];
function rEdge() {
  const plan = !S.rDone && S.project === 'lunch';
  $('#edge').innerHTML = SHEETS.map(([id, short, long], i) => `<button data-act="sheet" data-arg="${id}" class="${S.sheet === id ? 'on' : ''}" aria-pressed="${S.sheet === id}" title="${long} (key ${i + 1})">${icon(id)}<span>${short}</span><span class="k">${i + 1}</span>${(id === 'review' && plan) || (id === 'tryit' && S.project === 'notes' && needOf('otto')) ? '<span class="dot" title="Waits on you"></span>' : ''}</button>`).join('');
}
function rBottom() {
  $('#bottom').innerHTML = `<div class="l"><span>Terminal server runs</span><span class="opt2">${A.length} agent sessions</span><span class="opt2 mono">${proj().name}:${proj().branch}</span></div>
  <button class="cmd" data-act="palette" aria-label="Open the command line">${icon('search')}<span>Go anywhere, do anything</span><kbd>Cmd K</kbd></button>
  <div class="r"><span><kbd>N</kbd> next that needs you</span><span class="opt2"><kbd>1</kbd> to <kbd>8</kbd> side sheets</span><span><kbd>Esc</kbd> close</span></div>`;
}
function needCard(n, inQueue) {
  const a = agent(n.agent);
  const btns = n.opts.map((o, i) => `<button class="btn ${o.pri ? 'pri' : ''}" data-act="answer" data-arg="${n.id}:${i}">${o.l}${inQueue ? `<kbd>${i + 1}</kbd>` : ''}</button>`).join('');
  const free = n.free ? `<input class="field" data-free="${n.id}" placeholder="or type an answer, then press Enter" aria-label="Type an answer">` : '';
  if (inQueue) return `<div class="q-b">${avatar(a, 3)}<h3>${n.title}</h3><p class="ctx">${n.ctx}</p><div class="acts">${btns}${free}</div></div>`;
  const more = openNeeds().filter(x => x.agent === a.id).length;
  return `<section class="card" aria-label="Needs you">${sprite(a.spr, 3, 'asks')}<h3>${n.title}</h3><p class="ctx">${n.ctx}</p><div class="acts">${btns}${free}${more > 1 ? `<span class="more">1 of ${more} from ${a.name}</span>` : ''}</div></section>`;
}
function rCenter() {
  const a = agent(S.agent);
  if (!a) return rHome();
  const t = ticket(a.ticket), q = t && Q[a.p].find(x => x.id === t.q), n = needOf(a.id);
  $('#center').innerHTML = `<div class="ahead">${avatar(a, 3)}
    <div class="who"><b>${a.name}</b><span>${a.run} in ${proj(a.p).name}</span></div>
    <div class="who">${stateTag(a)}<span>for ${a.since}</span></div>
    ${t ? `<button class="chip" data-act="ticket" data-arg="${t.id}" title="Open this ticket on the Board"><code>${t.id}</code><span>${t.title}</span></button>` : `<span class="chip"><span>No ticket yet</span></span>`}
    ${q ? `<div class="quest" title="Quest ${q.id}: ${q.name}"><span class="ql">Quest: ${q.name}</span>${qbar(a.p, q.id)}</div>` : ''}
  </div>
  <div class="term" id="term" tabindex="0" aria-label="Terminal of ${a.name}">${TERM[a.id].map(l => `<div class="l">${l || ' '}</div>`).join('')}</div>
  ${n ? needCard(n) : ''}
  <label class="tin"><span>&gt;</span><input id="tin" placeholder="Tell ${a.name} what to do, then press Enter" autocomplete="off"></label>`;
  const term = $('#term'); term.scrollTop = term.scrollHeight;
}
const MAPC = { kettle: [9.5, 37], brick: [20.5, 71], wisp: [54, 27], otto: [59, 79], fern: [27, 30.2] };
function rHome() {
  const all = openNeeds().length;
  const chars = A.map((a, i) => {
    const c = MAPC[a.id] || [80 + (i % 3) * 6, 50 + (i % 2) * 20], need = needOf(a.id);
    const cls = a.id === 'fern' && a.state === 'works' ? 'walk' : a.state === 'works' || a.state === 'thinks' ? 'roam' : '';
    return `<button class="ch ${cls} ${need ? 'need' : ''}" style="left:${c[0]}%;top:${c[1]}%" data-act="agent" data-arg="${a.id}" aria-label="${a.name}, ${proj(a.p).name}, ${STATE[a.state]}${need ? ', needs you' : ''}. Open this agent.">
      ${avatar(a, 4)}<span class="plate"><b>${a.name}</b><span>${proj(a.p).name}${a.ticket ? ' · ' + a.ticket : ''}</span>${stateTag(a)}</span></button>`;
  }).join('');
  const room = (x, y, name, ic, n) => `<span class="rl" style="left:${x / 10}%;top:${y / 4.3}%">${icon(ic)}${name}<em>${n}</em></span>`;
  const cnt = st => { const n = A.filter(a => a.station.startsWith(st)).length; return n === 1 ? '1 agent' : n + ' agents'; };
  $('#center').innerHTML = `<div class="home">
    <div class="home-h"><h1>World</h1><p>${A.length} agents work in ${P.length} projects. ${all ? `<button data-act="queue">${all} ${all === 1 ? 'thing waits' : 'things wait'} on you.</button>` : 'Nothing waits on you.'}</p></div>
    <div class="map" role="group" aria-label="Map of the 4 stations and the agents in them">
      <svg viewBox="0 0 1000 430" preserveAspectRatio="none" aria-hidden="true">
        <path class="path" d="M290 130H360M290 320H400M500 200V250M610 130H740M660 330H740"/>
        <rect class="room" x="20" y="40" width="270" height="350" rx="6"/><rect class="room" x="360" y="30" width="250" height="170" rx="6"/>
        <rect class="room" x="400" y="250" width="260" height="160" rx="6"/><rect class="room" x="740" y="90" width="240" height="290" rx="6"/>
        <path class="door" d="M290 116V144M290 306V334M360 116V144M400 306V334M486 200H514M486 250H514M610 116V144M740 116V144M660 316V344M740 316V344"/>
      </svg>
      ${room(20, 40, 'Build', 'hammer', cnt('Build'))}${room(360, 30, 'Test', 'flask', cnt('Test'))}${room(400, 250, 'Review', 'search', cnt('Review'))}${room(740, 90, 'Deploy', 'flag', cnt('Deploy'))}
      <p class="rnote" style="left:76.5%;top:42%">No agent is here now. Last deploy: lunch-app to staging, today 09:12.</p>
      ${chars}
    </div>
    <div class="legend" aria-label="What each state looks like">${Object.keys(STATE).map(k => `<span>${glyph(k)}${STATE[k]}</span>`).join('')}</div>
    <table class="tbl"><caption>Who is where</caption><thead><tr><th>Agent</th><th>Project</th><th>Station</th><th>State</th><th>Ticket</th><th>Quest</th></tr></thead><tbody>
    ${A.map(a => { const t = ticket(a.ticket), q = t && Q[a.p].find(x => x.id === t.q); return `<tr data-act="agent" data-arg="${a.id}"><td><span class="who">${sprite(a.spr, 2, a.state)}${a.name}</span></td><td>${proj(a.p).name}</td><td>${a.station}</td><td>${stateTag(a)}${needOf(a.id) && a.state !== 'asks' ? ` <span class="s-asks">· needs you</span>` : ''}</td><td>${t ? `<span class="mono">${t.id}</span> ${t.title}` : 'No ticket yet'}</td><td>${q ? `<span class="row" style="flex-wrap:nowrap">${qbar(a.p, q.id)}</span>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}

/* ---------- sheets ---------- */
function hl(s) {
  s = esc(s);
  if (/^\s*\/\//.test(s)) return `<span class="cm">${s}</span>`;
  return s.replace(/(&quot;.*?&quot;)/g, '<span class="str">$1</span>')
    .replace(/\b(import|from|export|async|function|const|return|if|await|type|test)\b/g, '<span class="kw">$1</span>')
    .replace(/\b([a-zA-Z]+)(?=\()/g, '<span class="fn">$1</span>');
}
const mockBar = (key, val) => `<div class="sh-f"><span>Mock only. Show this sheet as</span><span class="seg">${['live', 'loading', 'empty', 'error'].map(m => `<button data-act="${key}" data-arg="${m}" aria-pressed="${val === m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</span></div>`;
const GROUPS = [['review', 'Waits for your review'], ['doing', 'In progress'], ['todo', 'To do'], ['done', 'Done']];
function tkRow(t) {
  const a = agent(t.agent);
  const mark = t.s === 'done' ? (t.proven ? `<span class="gem" title="Done and proven">${icon('gem')}</span>` : `<span class="nogem" title="Done. The proof is missing.">${icon('gemo')}</span>`) : '<span></span>';
  return `<button class="tk" data-act="ticket" data-arg="${t.id}">${mark}<code>${t.id}</code><span class="tt">${t.title}</span><span class="meta">${t.note ? `<span class="${t.s === 'review' || /stuck|limit|missing/.test(t.note) ? 's-asks' : ''}">${t.note}</span>` : ''}${a ? sprite(a.spr, 1.5, a.state) + a.name : ''}</span></button>`;
}
function shBoard() {
  const p = S.project, tid = M[p].ticket;
  if (S.bMock === 'loading') return `<div class="sh-b pad" aria-busy="true">${[60, 90, 75, 40, 85, 70, 55].map(w => `<div class="skel" style="width:${w}%"></div>`).join('')}</div>` + mockBar('bmock', S.bMock);
  if (S.bMock === 'empty') return `<div class="sh-b"><div class="blank">${icon('board', 4)}<h3>No tickets yet</h3><p>A ticket is one task for an agent. Tell an agent what you want, and it writes the first tickets and a quest here.</p><button class="btn pri" data-act="startmenu">Start an agent</button></div></div>` + mockBar('bmock', S.bMock);
  if (S.bMock === 'error') return `<div class="sh-b"><div class="blank err">${icon('warn', 4)}<h3>This board will not read</h3><p>The file <span class="mono">.factory/board.json</span> has a syntax error on line 41. The agents continue. The board shows again when the file is correct.</p><div class="row"><button class="btn pri" data-act="bmock" data-arg="live">Try again</button><button class="btn" data-act="file" data-arg=".factory/board.json">Open the file</button></div></div></div>` + mockBar('bmock', S.bMock);
  if (tid) {
    const t = ticket(tid), a = agent(t.agent), q = Q[p].find(x => x.id === t.q);
    return `<div class="sh-b pad detail"><button class="btn sm" data-act="tback">${icon('back', 1.5)}All tickets</button>
      <h3><span class="mono" style="color:var(--fg2);font-size:14px">${t.id}</span><br>${t.title}</h3>
      <p>${GROUPS.find(g => g[0] === t.s)[1]}${t.s === 'done' ? (t.proven ? ', and proven by checks' : '. The proof is missing.') : ''}. Quest ${q.id}: ${q.name}.</p>
      ${a ? `<h4>Agent</h4><button class="li" data-act="agent" data-arg="${a.id}" style="margin:0 -8px">${sprite(a.spr, 2, a.state)}<b style="font-weight:500">${a.name}</b>${stateTag(a)}<span class="r">Show its terminal</span></button>` : ''}
      <h4>Done when</h4><ul>${(t.when || ['The behavior works end to end on staging', 'A check proves it and the log is kept']).map(w => `<li>${w}</li>`).join('')}</ul>
      <h4>Evidence</h4>${t.s === 'done' || t.s === 'review' ? `<button class="li" data-act="sheet" data-arg="artifacts" style="margin:0 -8px">${icon('artifacts')}<code>${t.id.toLowerCase()}-proof.png</code><span class="r">Open in Artifacts</span></button>` : `<p>No evidence yet. The agent adds it when the ticket is done.</p>`}
      <h4>Actions</h4><div class="row">${t.s === 'review' && !t.plan ? `<button class="btn pri" data-act="approveTicket" data-arg="${t.id}">Approve: it is done</button>` : ''}${t.plan && !S.rDone ? `<button class="btn pri" data-act="plan">Open the plan</button>` : ''}<button class="btn" data-act="file" data-arg=".factory/tickets/${t.id}.md">Open the ticket file</button><button class="btn" data-act="copy" data-arg=".factory/tickets/${t.id}.md">Copy path</button></div>
      <p style="margin-top:18px;font-size:13px">Agents move tickets with the factory command. You approve here.</p></div>`;
  }
  const qs = Q[p].filter(q => S.bFilter === 'all' || S.bFilter === q.id);
  const bar = `<div class="bar"><button class="fchip" data-act="bfilter" data-arg="all" aria-pressed="${S.bFilter === 'all'}">All quests</button>${Q[p].map(q => `<button class="fchip" data-act="bfilter" data-arg="${q.id}" aria-pressed="${S.bFilter === q.id}">${q.id} ${q.name}</button>`).join('')}<span style="flex:1"></span><span class="seg"><button data-act="bview" data-arg="list" aria-pressed="${S.bView === 'list'}">List</button><button data-act="bview" data-arg="cols" aria-pressed="${S.bView === 'cols'}">Columns</button></span></div>`;
  let body;
  if (S.bView === 'cols') {
    const ts = T.filter(t => t.p === p && qs.some(q => q.id === t.q));
    body = `<div class="cols">${[['todo', 'To do'], ['doing', 'In progress'], ['review', 'Waits for your review'], ['done', 'Done']].map(([s, l]) => `<div><h4>${l} · ${ts.filter(t => t.s === s).length}</h4>${ts.filter(t => t.s === s).map(tkRow).join('')}</div>`).join('')}</div>`;
  } else body = qs.map(q => {
    const [d, n] = progress(p, q.id), ts = T.filter(t => t.p === p && t.q === q.id);
    return `<section class="qblock"><h3>Quest ${q.id}: ${q.name}${qbar(p, q.id)}</h3><p class="sub">${d === n ? 'Quest complete. Each task is done and proven.' : `${d} of ${n} tasks are done and proven.`}</p>
      ${GROUPS.map(([s, l]) => { const g = ts.filter(t => t.s === s); return g.length ? `<div class="grp">${l}</div>${g.map(tkRow).join('')}` : ''; }).join('')}</section>`;
  }).join('');
  return bar + `<div class="sh-b">${body}<p class="pad" style="color:var(--fg3);font-size:12px;display:flex;gap:16px;align-items:center"><span class="row">${icon('gem', 1.5)} done and proven</span><span class="row">${icon('gemo', 1.5)} done, proof is missing</span></p></div>` + mockBar('bmock', S.bMock);
}
function fileLines(path) {
  if (CODE[path]) return CODE[path];
  if (path.endsWith('.md')) { const id = path.split('/').pop().replace('.md', ''), t = ticket(id); return t ? [`# ${t.id} ${t.title}`, ``, `Quest: ${t.q}`, `State: ${t.s}`, ``, `## Done when`, ...(t.when || ['The behavior works end to end on staging']).map(w => `- ${w}`)] : [`# Save the card for the next order`, ``, `Open the Review sheet to read and approve this plan.`]; }
  if (path.endsWith('.json')) return [`{`, `  "tickets": [`, `    { "id": "F014", "state": "in-progress" },`, `    { "id": "F015" "state": "review" }`, `  ]`, `}`];
  return [`// ${path}`, `export function run(input: Input) {`, `  const rows = read(input)`, `  return rows.filter(valid)`, `}`];
}
function shFiles() {
  const p = S.project, path = M[p].file;
  const tree = `<div class="tree"><input class="field" placeholder="Search in all files" aria-label="Search in all files">${TREE[p].map(([dir, fs]) => `<div class="dir mono">${dir}</div>${fs.map(([f, m]) => `<button class="${path === dir + '/' + f ? 'on' : ''}" data-act="file" data-arg="${dir}/${f}"><span class="mono">${f}</span>${m ? `<span class="ch1" title="${m === 'A' ? 'New file' : 'Changed'}">${m}</span>` : ''}</button>`).join('')}`).join('')}</div>`;
  if (!path) return `<div class="sh-b files">${tree}<div class="blank">${icon('files', 4)}<h3>No file open</h3><p>Pick a file from the tree, or click a file name in the terminal. The file opens here at the right line.</p></div></div>`;
  const hasDiff = path === 'src/checkout/pay.ts', mode = hasDiff ? S.fMode : 'code';
  const lines = mode === 'diff' ? DIFF.map(([t, o, n, s]) => t === 'hunk' ? `<div class="cl hunk"><span class="ln"></span><span class="ln"></span><span>${s}</span></div>` : `<div class="cl ${t}"><span class="ln">${o}</span><span class="ln">${n}</span><span>${t === 'add' ? '+ ' : t === 'del' ? '- ' : '  '}${hl(s)}</span></div>`).join('')
    : fileLines(path).map((s, i) => `<div class="cl one"><span class="ln">${i + 1}</span><span>${hl(s)}</span></div>`).join('');
  return `<div class="sh-b files">${tree}<div class="ed"><div class="bar" style="padding:8px 12px"><span class="mono" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${path}</span><span style="flex:1"></span>
    ${hasDiff ? `<span class="seg"><button data-act="fmode" data-arg="code" aria-pressed="${mode === 'code'}">Editor</button><button data-act="fmode" data-arg="diff" aria-pressed="${mode === 'diff'}">Changes +18 -4</button></span>` : `<span style="color:var(--fg3);font-size:12px">${path.startsWith('.factory') ? 'Read only' : 'No changes since the last commit'}</span>`}</div>
    <div class="code" tabindex="0" aria-label="${mode === 'diff' ? 'Diff' : 'Editor'}">${lines}</div></div></div>`;
}
const RQ = [
  { id: 'q1', h: 'Where do we keep the card?', o: ['Stripe keeps the card. We store only the customer id.', 'We store the card token in our database.'] },
  { id: 'q2', h: 'When do we ask to save the card?', o: ['A checkbox at checkout, off by default.', 'We always save it, with a remove link in the profile.'] }
];
function shReview() {
  if (S.rMock === 'loading') return `<div class="sh-b pad" aria-busy="true"><div class="skel" style="width:55%;height:24px"></div>${[95, 88, 92, 60, 0, 90, 84, 70].map(w => `<div class="skel" style="width:${w}%"></div>`).join('')}</div>` + mockBar('rmock', S.rMock);
  if (S.rMock === 'error') return `<div class="sh-b"><div class="blank err">${icon('warn', 4)}<h3>Could not read the plan</h3><p>The file <span class="mono">plans/save-the-card.md</span> moved or was deleted. Ask the agent to write it again, or try again.</p><div class="row"><button class="btn pri" data-act="rmock" data-arg="live">Try again</button><button class="btn" data-act="agent" data-arg="kettle">Show the agent</button></div></div></div>` + mockBar('rmock', S.rMock);
  if (S.rMock === 'empty' || S.project !== 'lunch') return `<div class="sh-b"><div class="blank">${icon('review', 4)}<h3>No plans to review yet</h3><p>Before large work, an agent writes a plan and waits. The plan shows here, and a card shows in Needs you. You answer its questions and approve it.</p></div></div>` + (S.project === 'lunch' ? mockBar('rmock', S.rMock) : '');
  const n = RQ.filter(q => S.rAns[q.id] != null).length;
  return `<div class="bar"><span class="row" style="flex-wrap:nowrap;min-width:0">${sprite('kettle', 1.5, 'works')}<span>Plan by Kettle for <button class="tlink" data-act="ticket" data-arg="F015">F015</button></span></span><span style="flex:1"></span><span style="color:${S.rDone ? 'var(--accent-ink)' : 'var(--fg2)'}">${S.rDone ? 'Approved today' : `${n} of 2 questions answered`}</span></div>
  <div class="sh-b"><article class="plan"><h3>Save the card for the next order</h3>
    <p>After the first payment, a person can keep the card. The next order then takes 1 click. This plan covers the save step only. The payment itself is F014.</p>
    <h4>What changes</h4><ol><li>The checkout page gets a "Save this card" choice.</li><li>The server asks Stripe for a customer and attaches the card.</li><li>The profile page lists the saved card with a "Remove" link.</li></ol>
    <h4>Your decisions</h4>
    ${RQ.map(q => `<div class="qcard ${S.rAns[q.id] != null ? 'ans' : ''}"><h5>${q.h}</h5>${q.o.map((o, i) => `<button class="opt" data-act="ropt" data-arg="${q.id}:${i}" aria-pressed="${S.rAns[q.id] === i}" ${S.rDone ? 'disabled' : ''}><i></i><span>${o}${i === 0 ? '<span class="rec">Recommended</span>' : ''}</span></button>`).join('')}<input class="field" placeholder="Write your preferred option..." aria-label="Your own answer to: ${q.h}" ${S.rDone ? 'disabled' : ''}></div>`).join('')}
    <h4>How we prove it</h4><p>A test pays with a saved card. A second test removes the card and checks that Stripe has none. You try both on staging with the test card <code>4242 4242 4242 4242</code>.</p>
    <h4>General comments</h4><textarea placeholder="Explain what should change before approval..." aria-label="General comments for the agent" ${S.rDone ? 'disabled' : ''}></textarea>
  </article></div>
  <div class="sh-f" style="justify-content:flex-end;padding:10px 18px">${S.rDone ? `<span>Kettle works on the plan now.</span>` : `<span style="margin-right:auto">${n < 2 ? 'An open question takes the recommended option.' : 'Each question has an answer.'}</span><button class="btn" data-act="rsend">Send back with comments</button><button class="btn pri" data-act="rapprove">Approve the plan</button>`}</div>` + mockBar('rmock', S.rMock);
}
const fakePage = () => `<div class="page" style="zoom:${S.zoom / 100}"><header><span>Lunch this week</span><span>Thursday</span></header><section><div class="dish"><span>Lentil soup with bread</span><b>4.50</b></div><div class="dish"><span>Chicken rice bowl</span><b>7.90</b></div><div class="dish"><span>Tax</span><b>0.62</b></div><div class="pay">Pay 13.02 with Visa ending 4242</div></section></div>`;
function shBrowser() {
  const p = proj();
  return `<div class="bar"><button class="ib" title="Back" aria-label="Back">${icon('back')}</button><button class="btn sm" data-act="toast" data-arg="Page reloaded">Reload</button><input class="field url mono" value="${p.url}" aria-label="Address" placeholder="Type a url, or let an agent hand one over">
    <span class="seg"><button data-act="zoom" data-arg="-10" aria-label="Zoom out">-</button><button data-act="zoom" data-arg="0" title="Reset to 100%">${S.zoom}%</button><button data-act="zoom" data-arg="10" aria-label="Zoom in">+</button></span></div>
  <div class="sh-b">${S.pagesIn === 'browser' ? `<p class="pad" style="color:var(--fg2);padding-bottom:0">New pages open in your default browser now. This sheet shows the last page.</p>` : ''}${fakePage()}</div>
  <div class="cons"><div class="row" style="justify-content:space-between;font-family:var(--sans)"><b style="font-weight:600;color:var(--fg)">Console</b><button class="btn sm" data-act="toast" data-arg="Console sent to the agent of this project">Hand the console to the agent</button></div>
    <div>[vite] connected.</div><div class="s-asks">Warning: card brand icon missing for "visa-debit"</div></div>`;
}
function shArtifacts() {
  if (S.art) { const a = ARTS.find(x => x.n === S.art); return `<div class="sh-b pad detail"><button class="btn sm" data-act="art" data-arg="">${icon('back', 1.5)}All artifacts</button><h3 class="mono" style="font-size:16px">${a.n}</h3><p>${a.k}, made by ${a.by}, ${a.a}.</p>${a.k === 'Data' ? `<div class="code" style="margin-top:14px;border:1px solid var(--line);border-radius:8px">${fileLines('x.json').map((s, i) => `<div class="cl one"><span class="ln">${i + 1}</span><span>${hl(s)}</span></div>`).join('')}</div>` : `<div style="margin:0 -16px">${fakePage()}</div>`}<div class="row"><button class="btn" data-act="sheet" data-arg="browser">Open in the Browser sheet</button><button class="btn" data-act="copy" data-arg=".factory/artifacts/${a.n}">Copy path</button></div></div>`; }
  const list = ARTS.filter(a => S.aKind === 'All' || a.k === S.aKind);
  return `<div class="bar"><input class="field" style="flex:1;min-width:120px" placeholder="Search by name" aria-label="Search artifacts"><span class="seg">${['All', 'Image', 'Page', 'Data'].map(k => `<button data-act="akind" data-arg="${k}" aria-pressed="${S.aKind === k}">${k === 'All' ? 'All' : k + 's'}</button>`).join('')}</span><span class="seg"><button data-act="aview" data-arg="grid" aria-pressed="${S.aView === 'grid'}">Grid</button><button data-act="aview" data-arg="list" aria-pressed="${S.aView === 'list'}">List</button></span></div>
  <div class="sh-b">${S.aView === 'grid' ? `<div class="arts">${list.map(a => `<button class="art" data-act="art" data-arg="${a.n}"><span class="th">${icon(a.i, 4)}</span><b class="mono">${a.n}</b><span>${a.k} · ${a.by} · ${a.a}</span></button>`).join('')}</div>` : `<div class="list">${list.map(a => `<button class="li" data-act="art" data-arg="${a.n}">${icon(a.i)}<code>${a.n}</code><span class="r">${a.by} · ${a.a}</span></button>`).join('')}</div>`}</div>`;
}
function shSource() {
  const row = g => `<button class="li" data-act="gitfile" data-arg="${g.f}" title="Open this file at its first change"><span class="m">${g.m}</span><code>${g.f}</code><span class="r">${g.d}</span></button>`;
  return `<div class="bar"><span class="mono">${proj().branch}</span><span style="color:var(--fg2)">4 changed files, 2 commits to push</span><span style="flex:1"></span><button class="btn sm" data-act="toast" data-arg="Source control is up to date">Refresh</button></div>
  <div class="sh-b"><div class="sec">Staged for the next commit</div><div class="list" style="padding-bottom:0">${GIT.filter(g => g.st).map(row).join('')}</div>
    <div class="sec">Not staged</div><div class="list" style="padding-bottom:0">${GIT.filter(g => !g.st).map(row).join('')}</div>
    <div class="pad"><textarea aria-label="Commit message" placeholder="Commit message">F014 Pay with a saved card</textarea><div class="row" style="margin-top:10px"><button class="btn pri" data-act="toast" data-arg="Committed 2 files to m2-pay-by-card">Commit 2 staged files</button><button class="btn" data-act="toast" data-arg="Diff review opens in the Browser sheet">Review all changes in Plannotator</button></div>
    <p style="color:var(--fg3);font-size:12px;margin-top:10px">Plannotator is the tool for comments on a diff or a plan. Commit hooks of the repository run as usual.</p></div>
    <div class="sec">Commits to push</div><div class="list"><div class="li"><code>a41f9c2</code><span>F013 Order total with tax</span></div><div class="li"><code>7be0d15</code><span>B009 Empty order shows 0.00</span></div></div></div>`;
}
function shChanges() {
  return `<div class="sh-b"><p class="pad" style="color:var(--fg2);padding-bottom:4px;font-size:14px">What a person can do now that was not possible before, newest first.</p>${CHANGES.map(c => `<div class="change"><b>${c.b}</b><p>${c.d}</p><small><button class="tlink mono" data-act="ticket" data-arg="${c.t}">${c.t}</button> · ${c.w} · ${c.a}</small></div>`).join('')}</div>`;
}
function shTry() {
  const p = proj(), n = openNeeds().find(x => x.id === 'n5' && S.project === 'notes');
  return `<div class="sh-b pad detail"><h3 style="margin-top:0">${n ? 'Try: notes sync after an offline edit' : `Try ${p.name} yourself`}</h3><p>${n ? 'Otto says F021 is done. Follow the steps. Then give your verdict.' : 'All that you need to open this project and try a feature by hand.'}</p>
    <h4>Where</h4><button class="li" data-act="sheet" data-arg="browser" style="margin:0 -8px">${icon('browser')}<code>${p.url}</code><span class="r">Open in the Browser sheet</span></button>
    <h4>Test account</h4><div class="li" style="padding-left:0"><code>tester@${p.name}.test</code><button class="btn sm" data-act="copy" data-arg="the email">Copy email</button><button class="btn sm" data-act="copy" data-arg="the password">Copy password</button></div>
    <h4>Steps</h4><ol class="steps">${(n ? ['Open a note and turn off the network.', 'Change the text. A "Saved on this device" mark shows.', 'Turn the network on. The mark changes to "Synced" in 5 seconds.', 'Open the same note on a second device. The new text is there.'] : ['Sign in with the test account.', 'Add 2 dishes to the order for Thursday.', 'Pay with the test card 4242 4242 4242 4242.', 'Check that the order shows in "My orders".']).map(s => `<li><span>${s}</span></li>`).join('')}</ol>
    ${n ? `<h4>Your verdict</h4><div class="row"><button class="btn pri" data-act="answer" data-arg="n5:1">It works</button><button class="btn" data-act="answer" data-arg="n5:2">It fails</button></div>` : `<h4>Feature map</h4><ul><li>Order a lunch: /order</li><li>Pay by card: /checkout</li><li>The list for the cook: /admin/orders</li></ul>`}</div>`;
}
const SH = { board: shBoard, files: shFiles, review: shReview, browser: shBrowser, artifacts: shArtifacts, source: shSource, changes: shChanges, tryit: shTry };
function rSheet() {
  const el = $('#sheet');
  if (!S.sheet) { el.hidden = true; el.innerHTML = ''; return; }
  const def = SHEETS.find(s => s[0] === S.sheet);
  el.hidden = false;
  el.className = `sheet ${S.wide ? 'wide' : ''} ${S.enter ? 'enter' : ''}`;
  el.setAttribute('aria-label', def[2]);
  el.innerHTML = `<div class="sh-h">${icon(S.sheet)}<h2>${def[2]}</h2><span class="of">${proj().name}</span><span class="sp"></span>
    <button class="ib" data-act="wide" aria-pressed="${S.wide}" title="${S.wide ? 'Make the sheet narrow' : 'Make the sheet wide'}" aria-label="Widen the sheet">${icon('wide')}</button>
    <button class="ib" data-act="pin" aria-pressed="${S.pinned}" title="${S.pinned ? 'Pinned: this sheet stays open in each project. Click to release it.' : 'Pin: keep this sheet open when you change project'}" aria-label="Pin the sheet">${icon('pin')}</button>
    <button class="ib" data-act="closeSheet" title="Close (Esc)" aria-label="Close the sheet">${icon('close')}</button></div>${SH[S.sheet]()}`;
  S.enter = false;
}

/* ---------- overlays ---------- */
function rOver() {
  let h = '';
  if (S.queue) {
    const q = queueItems(); S.qi = Math.min(S.qi, Math.max(0, q.length - 1)); const n = q[S.qi];
    h += `<section class="queue" role="dialog" aria-label="Needs you">` + (n ? `<div class="q-h"><b>Needs you</b><span class="num">${S.qi + 1} of ${q.length}</span><span style="margin-left:auto">${proj(agent(n.agent).p).name}</span></div>${needCard(n, true)}
      <div class="q-f"><span><kbd>N</kbd> next</span><button data-act="gotoNeed" data-arg="${n.agent}">Show ${agent(n.agent).name}</button><span style="margin-left:auto"><kbd>Esc</kbd> close</span></div>`
      : `<div class="q-done">${icon('star', 5)}<h3 style="font-size:15px">The queue is empty</h3><p>Nothing waits on you${S.agent ? ' in the other projects' : ''}. The agents continue.</p><button class="btn" data-act="queue">Close</button></div>`) + `</section>`;
  }
  if (S.pop) h += `<div class="pop" style="left:${S.pop.x}px;top:${S.pop.y}px" role="menu">${S.pop.html}</div>`;
  if (S.pal) h += `<div class="pal" role="dialog" aria-label="Command line"><div class="pal-list" id="pal-list"></div><div class="pal-in">${icon('search')}<input id="pal-in" placeholder="Type a project, an agent, a sheet or an action" autocomplete="off" aria-label="Command"><kbd>Esc</kbd></div></div>`;
  if (S.dlg) h += `<div class="scrim" data-act="dclose" data-self="1"><div class="dlg" role="dialog" aria-modal="true">${DLG[S.dlg]()}</div></div>`;
  $('#over').innerHTML = h;
  if (S.pal) { const i = $('#pal-in'); i.value = S.palQ; rPal(); i.focus(); }
}
function palItems() {
  const it = [], q = queueItems().length;
  if (q) it.push({ g: 'Needs you', l: `Step through the ${q} ${q === 1 ? 'thing that waits' : 'things that wait'} on you`, i: glyph('asks'), r: 'N', run: () => ACT.queue() });
  A.forEach(a => it.push({ g: 'Agents', l: `${a.name}, ${proj(a.p).name}`, i: sprite(a.spr, 1.5, a.state), r: STATE[a.state], run: () => ACT.agent(a.id) }));
  SHEETS.forEach(([id, , long], i) => it.push({ g: 'Side sheets', l: `Open ${long}`, i: icon(id), r: String(i + 1), run: () => openSheet(id) }));
  P.forEach(p => it.push({ g: 'Projects', l: `Go to ${p.name}`, i: icon('folder'), r: waits(p.id) ? waits(p.id) + ' wait on you' : '', run: () => ACT.project(p.id) }));
  [['World map', 'map', () => ACT.home()], [`Start an agent in ${proj().name}`, 'plus', () => ACT.start('Claude Code')], ['New project', 'plus', () => ACT.dialog('new')], ['Add a folder of projects', 'folder', () => ACT.dialog('folder')],
    ['Skills for new projects', 'bolt', () => ACT.dialog('skills')], ['Update the harness of a project', 'up', () => ACT.dialog('update')], ['Backup agents', 'shield', () => ACT.dialog('backup')],
    [`Theme: change to ${S.theme === 'dark' ? 'light' : 'dark'}`, 'sun', () => ACT.theme(S.theme === 'dark' ? 'light' : 'dark')], [`Pages open in: change to ${S.pagesIn === 'harness' ? 'the default browser' : 'Harness'}`, 'globe', () => ACT.pagesin(S.pagesIn === 'harness' ? 'browser' : 'harness')],
    [`Remove ${proj().name}`, 'trash', () => ACT.dialog('remove')]].forEach(([l, i, run]) => it.push({ g: 'Actions', l, i: icon(i), r: '', run }));
  const f = S.palQ.trim().toLowerCase();
  return f ? it.filter(x => (x.l + ' ' + x.g + ' ' + x.r).toLowerCase().includes(f)) : it;
}
function rPal() {
  const it = palItems(); S.palI = Math.max(0, Math.min(S.palI, it.length - 1));
  let g = '';
  $('#pal-list').innerHTML = it.length ? it.map((x, i) => `${x.g !== g ? `<div class="pal-g">${g = x.g}</div>` : ''}<button class="pal-i ${i === S.palI ? 'sel' : ''}" data-act="palrun" data-arg="${i}">${x.i}<span>${x.l}</span><span class="r">${x.r}</span></button>`).join('') : `<div class="pal-g" style="padding:16px 10px">No match. Try a project name, an agent name or "board".</div>`;
  $('#pal-list .sel')?.scrollIntoView({ block: 'nearest' });
}
const foot = (label, act, arg = '', cls = 'pri') => `<div class="foot"><button class="btn" data-act="dclose">Cancel</button><button class="btn ${cls}" data-act="${act}" data-arg="${arg}">${label}</button></div>`;
const DLG = {
  new: () => `<h2>New project</h2><p>Harness makes the folder, adds its work board and its agent rules, and shows the project in the left rail.</p>
    <label for="np-name">Name</label><input class="field" id="np-name" placeholder="q3-launch" autocomplete="off">
    <label>Where the code comes from</label><span class="seg"><button aria-pressed="true">A new folder</button><button aria-pressed="false">A Git URL</button></span>
    <label for="np-path">Folder</label><input class="field mono" id="np-path" value="~/Documents/Projects/">
    <label>Extras</label><button class="sw" role="switch" aria-checked="true" data-act="sw"><span>Agent rules file<small>AGENTS.md, the working agreement for each agent</small></span><i></i></button><button class="sw" role="switch" aria-checked="true" data-act="sw"><span>Starter skills<small>The skills that are on in Skills</small></span><i></i></button>
    ${foot('Create the project', 'npCreate')}`,
  folder: () => `<h2>Add a folder</h2><p>Pick a folder that holds your projects. Harness adds each project in it that has a harness.</p>
    <label for="fd-path">Folder</label><div class="row" style="flex-wrap:nowrap"><input class="field mono" id="fd-path" value="~/Documents/Projects"><button class="btn" data-act="scan">Scan</button></div>
    <div id="fd-out"></div><div class="foot"><button class="btn" data-act="dclose">Close</button></div>`,
  skills: () => `<h2>Skills</h2><p>A skill is a set of instructions that an agent opens before a kind of work. A skill that is on here starts in each new project. You can turn it off inside a project.</p>
    ${SKILLS.map((s, i) => `<button class="sw" role="switch" aria-checked="${!!s[2]}" data-act="skill" data-arg="${i}"><span class="mono">${s[0]}<small style="font-family:var(--sans)">${s[1]}</small></span><i></i></button>`).join('')}<div class="foot"><button class="btn pri" data-act="dclose">Done</button></div>`,
  update: () => { const p = P.find(x => x.ver < 67); return p ? `<h2>Update the harness of ${p.name}</h2><p>This project runs harness v${p.ver}. This app ships v67.</p>
    <label>What arrives with the update</label><ul><li>The review page tells you when the app opened it.</li><li>An agent with 3 or more open questions writes a plan.</li><li>2 new checks before a release.</li></ul>
    <div class="note">${icon('warn')}<span>The update replaces AGENTS.md. Your project rules in .factory/project.md stay. If the update fails, the project keeps working as before.</span></div>${foot('Update to v67', 'doUpdate', p.id)}`
    : `<h2>The harness is up to date</h2><p>Each project runs harness v67, the version of this app.</p><div class="foot"><button class="btn pri" data-act="dclose">Done</button></div>`; },
  backup: () => `<h2>Backup agents</h2><p>When an agent reaches its usage limit, the first agent in this list takes its ticket. The order is the order of use.</p>
    ${S.backups.map((b, i) => `<div class="sw"><span class="pix" style="flex:none;color:var(--fg3)">${i + 1}</span><span>${b[0]}<small>${b[1]}</small></span>${i ? `<button class="btn sm" data-act="bkUp" data-arg="${i}">Move up</button>` : ''}<button class="btn sm" data-act="bkDel" data-arg="${i}">Remove</button></div>`).join('') || `<p style="color:var(--fg2)">The list is empty. A ticket then waits until the limit resets.</p>`}
    <div class="row" style="margin-top:14px"><button class="btn" data-act="bkAdd" data-arg="Codex">Add Codex</button><button class="btn" data-act="bkAdd" data-arg="Claude Code">Add Claude Code</button></div><div class="foot"><button class="btn pri" data-act="dclose">Done</button></div>`,
  remove: () => `<h2>Remove ${proj().name}</h2><p>Choose how far the removal goes. Your code stays in both cases.</p>
    <button class="choice" data-act="doRemove" data-arg="forget"><b>Forget it here</b><span>The project leaves this app. The folder stays as it is. You can add it again.</span></button>
    <button class="choice" data-act="doRemove" data-arg="harness"><b style="color:var(--stuck)">Remove the harness</b><span>Also deletes the .factory folder and AGENTS.md from the project. The board and the memory of the project are lost.</span></button>
    <div class="foot"><button class="btn" data-act="dclose">Cancel</button></div>`
};
function render() { rTop(); rRail(); rCenter(); rSheet(); rEdge(); rBottom(); rOver(); }

/* ---------- actions ---------- */
function openSheet(id, keep) {
  if (S.sheet === id && !keep) { S.sheet = null; } else { if (S.sheet !== id) S.enter = true; S.sheet = id; }
  remember(); rSheet(); rEdge();
}
function goAgent(id) {
  const a = agent(id);
  if (a.p !== S.project) { S.project = a.p; if (!S.pinned) { S.sheet = M[a.p].sheet; S.enter = !!S.sheet; } }
  S.agent = id; remember(); render();
}
function party(text, sub) {
  $('.party')?.remove();
  const conf = Array.from({ length: 22 }, (_, i) => `<i class="conf" style="--dx:${Math.round((i - 11) * 16 + (i % 3) * 9)}px;--dy:${90 + (i * 37) % 130}px;animation-delay:${(i % 5) * 40}ms;${i % 3 === 0 ? 'background:var(--fg)' : ''}"></i>`).join('');
  $('#center').insertAdjacentHTML('beforeend', `<div class="party" role="status">${conf}${icon('gem', 5)}<div><b>Quest complete</b><span>${text}</span></div><div><b class="num">${sub}</b><span>tasks proven</span></div></div>`);
  setTimeout(() => $('.party')?.remove(), 4200);
}
function proveTicket(id) {
  const t = ticket(id); t.s = 'done'; t.proven = 1; t.note = '';
  S.score.t++; S.score.c += 18;
  const [d, n] = progress(t.p, t.q), q = Q[t.p].find(x => x.id === t.q);
  render(); $('#sc-t')?.classList.add('bump');
  if (d === n) party(`${q.id} ${q.name}, ${proj(t.p).name}`, `${d}/${n}`); else say(`${id} is done and proven`);
}
function answer(nid, i, text) {
  const n = NEEDS.find(x => x.id === nid), o = n.opts[i] || {}, a = agent(n.agent), log = s => TERM[a.id].push(s);
  const d = text ? 'answer' : o.d;
  if (d === 'plan') { S.queue = false; goAgent(a.id); openSheet('review', true); return; }
  if (d === 'try') { S.queue = false; goAgent(a.id); openSheet('tryit', true); return; }
  n.done = 1;
  if (d === 'answer') { log(`<span class="me">&gt; ${esc(text || o.l)}</span>`); log(`Thank you. I continue with that.`); say(`Answer sent to ${a.name}`); }
  if (d === 'approve') { S.rDone = true; ticket('F015').s = 'doing'; ticket('F015').note = 'plan approved'; ticket('F015').agent = 'kettle'; log(`<span class="ok">Plan approved as written. I start F015 after F014.</span>`); say('Plan approved'); }
  if (d === 'backup') { a.state = 'works'; a.run = 'Codex, backup agent'; a.since = '0 min'; ticket('B031').note = ''; log(`<span class="ok">Backup agent Codex took B031.</span>`); say('The backup agent took B031'); }
  if (d === 'wait') { log(`B031 waits until 14:00.`); say('B031 waits until 14:00'); }
  if (d === 'redesign') { a.state = 'thinks'; a.since = '0 min'; ticket('F031').note = ''; log(`<span class="c">I drop the regex and read the total from the PDF text layer.</span>`); say('Wisp tries a different design'); }
  if (d === 'stop') { a.state = 'sleeps'; log(`Stopped by you.`); say('Wisp stopped'); }
  if (d === 'fails') { a.state = 'works'; a.since = '0 min'; ticket('F021').s = 'doing'; ticket('F021').note = 'failed your test'; log(`<span class="e">The person says it fails. I read the sync log.</span>`); say('Otto got your verdict'); }
  if (!openNeeds().some(x => x.agent === a.id) && a.state === 'asks') { a.state = 'works'; a.since = '0 min'; }
  if (d === 'works') { if (S.sheet === 'tryit' && !S.pinned) S.sheet = null; proveTicket('F021'); return; }
  render();
}
const ACT = {
  home() { S.agent = null; render(); },
  project(id) {
    if (id === S.project && S.agent) return;
    S.project = id; const m = M[id], as = A.filter(a => a.p === id);
    S.agent = (m.agent && agent(m.agent) ? m.agent : as[0]?.id) || null;
    if (!S.pinned) { S.sheet = m.sheet; S.enter = !!S.sheet; }
    remember(); render();
  },
  agent(id) { goAgent(id); },
  gotoNeed(id) { S.queue = false; goAgent(id); },
  sheet(id) { openSheet(id); },
  closeSheet() { S.sheet = null; remember(); rSheet(); rEdge(); },
  wide() { S.wide = !S.wide; rSheet(); },
  pin() { S.pinned = !S.pinned; rSheet(); say(S.pinned ? 'Pinned. The sheet stays open in each project.' : 'Pin released. Each project shows its own last sheet.'); },
  palette() { S.pal = !S.pal; S.palQ = ''; S.palI = 0; rOver(); },
  palrun(i) { const it = palItems()[+i]; S.pal = false; rOver(); it?.run(); },
  queue() { S.queue = !S.queue; S.qi = 0; rOver(); rTop(); },
  answer(arg) { const [nid, i] = arg.split(':'); answer(nid, +i); },
  ticket(id) { const t = ticket(id); if (!t) return; if (t.p !== S.project) return; M[t.p].ticket = id; S.bMock = 'live'; openSheet('board', true); rSheet(); },
  tback() { M[S.project].ticket = null; rSheet(); },
  file(path) { M[S.project].file = path; S.fMode = path === 'src/checkout/pay.ts' && S.sheet !== 'files' ? 'diff' : S.fMode; openSheet('files', true); rSheet(); },
  gitfile(path) { M[S.project].file = path; S.fMode = 'diff'; openSheet('files', true); rSheet(); },
  plan() { S.rMock = 'live'; openSheet('review', true); rSheet(); },
  bfilter(v) { S.bFilter = v; rSheet(); }, bmock(v) { S.bMock = v; rSheet(); }, rmock(v) { S.rMock = v; rSheet(); },
  bview(v) { S.bView = v; if (v === 'cols') S.wide = true; rSheet(); },
  fmode(v) { S.fMode = v; rSheet(); },
  approveTicket(id) { M[S.project].ticket = null; proveTicket(id); },
  ropt(arg) { const [q, i] = arg.split(':'); S.rAns[q] = +i; const sc = $('#sheet .sh-b').scrollTop; rSheet(); $('#sheet .sh-b').scrollTop = sc; },
  rapprove() { S.rDone = true; const n = NEEDS.find(x => x.id === 'n2'); n.done = 1; const t = ticket('F015'); t.s = 'doing'; t.note = 'plan approved'; t.agent = 'kettle';
    TERM.kettle.push(`<span class="ok">Plan approved with your answers. I start F015 after F014.</span>`);
    if (!needOf('kettle')) { agent('kettle').state = 'works'; agent('kettle').since = '0 min'; }
    if (!S.pinned) S.sheet = null; remember(); render(); say('Plan approved. Kettle continues.'); },
  rsend() { TERM.kettle.push(`The person sent the plan back with comments. I change the plan.`); if (!S.pinned) S.sheet = null; remember(); render(); say('Plan sent back to Kettle with your comments'); },
  akind(v) { S.aKind = v; rSheet(); }, aview(v) { S.aView = v; rSheet(); }, art(v) { S.art = v || null; rSheet(); },
  zoom(v) { S.zoom = +v ? Math.max(50, Math.min(150, S.zoom + +v)) : 100; rSheet(); },
  toast(m) { say(m); }, copy(m) { say(`Copied ${m}`); },
  theme(v) { S.theme = v; document.documentElement.dataset.theme = v; rRail(); },
  pagesin(v) { S.pagesIn = v; rRail(); if (S.sheet === 'browser') rSheet(); say(v === 'browser' ? 'Pages now open in your default browser' : 'Pages now open in the Harness browser'); },
  dialog(t) { S.dlg = t; S.pop = null; rOver(); $('.dlg input')?.focus(); },
  dclose(_, el, e) { if (el?.dataset.self && e.target !== el) return; S.dlg = null; rOver(); },
  sw(_, el) { el.setAttribute('aria-checked', el.getAttribute('aria-checked') !== 'true'); },
  skill(i, el) { SKILLS[i][2] = !SKILLS[i][2]; el.setAttribute('aria-checked', !!SKILLS[i][2]); say(`${SKILLS[i][0]} is ${SKILLS[i][2] ? 'on' : 'off'} for new projects`); },
  npCreate() { const name = ($('#np-name').value.trim() || 'q3-launch').toLowerCase().replace(/[^a-z0-9-]+/g, '-'); if (P.some(p => p.name === name)) return say(`A project with the name ${name} exists`);
    const id = 'p' + Date.now(); P.push({ id, name, ver: 67, branch: 'main', url: 'localhost:5173' }); Q[id] = []; TREE[id] = []; M[id] = { agent: null, sheet: null, ticket: null, file: null };
    S.dlg = null; S.project = id; S.agent = null; S.sheet = null; render(); say(`Created ${name}. Start an agent to begin.`); },
  scan() { $('#fd-out').innerHTML = `<label>Found 2 projects</label><div class="sw"><span class="mono">hiring-loop<small style="font-family:var(--sans)">harness v67, 3 open tickets</small></span></div><div class="sw"><span class="mono">q3-launch<small style="font-family:var(--sans)">harness v65, update ready</small></span></div><div class="row" style="margin-top:14px"><button class="btn pri" data-act="addFound">Add both projects</button></div>`; },
  addFound() { [['hiring-loop', 67], ['q3-launch', 65]].forEach(([name, ver]) => { if (P.some(p => p.name === name)) return; const id = name; P.push({ id, name, ver, branch: 'main', url: 'localhost:5173' }); Q[id] = []; TREE[id] = []; M[id] = { agent: null, sheet: null, ticket: null, file: null }; }); S.dlg = null; render(); say('Added 2 projects'); },
  doUpdate(id) { proj(id).ver = 67; S.dlg = null; render(); say(`${proj(id).name} now runs harness v67`); },
  bkUp(i) { i = +i; const b = S.backups; [b[i - 1], b[i]] = [b[i], b[i - 1]]; rOver(); }, bkDel(i) { S.backups.splice(+i, 1); rOver(); }, bkAdd(n) { S.backups.push([n, 'new account']); rOver(); },
  doRemove(how) { const p = proj(); if (P.length < 2) return say('The last project stays'); P.splice(P.indexOf(p), 1); for (let i = A.length - 1; i >= 0; i--) if (A[i].p === p.id) { NEEDS.forEach(n => { if (n.agent === A[i].id) n.done = 1; }); A.splice(i, 1); }
    S.dlg = null; S.project = P[0].id; S.agent = null; S.sheet = null; render(); say(how === 'forget' ? `Forgot ${p.name}. The folder stays.` : `Harness removed from ${p.name}`); },
  menu(id, el) { const r = el.getBoundingClientRect(), p = proj(id);
    S.pop = { x: r.left, y: r.bottom + 4, html: `<button data-act="dialog" data-arg="update">${icon('up')}${p.ver < 67 ? `Update harness, v${p.ver} to v67` : 'Harness v67, up to date'}</button><button data-act="dialog" data-arg="backup">${icon('shield')}Backup agents</button><button data-act="copy" data-arg="the project path">${icon('files')}Copy the folder path</button><button data-act="toast" data-arg="Shown in Finder">${icon('folder')}Show in Finder</button><button class="danger" data-act="dialog" data-arg="remove">${icon('trash')}Remove project</button>` }; rOver(); },
  startmenu(_, el) { const r = el.getBoundingClientRect();
    S.pop = { x: Math.min(r.left, innerWidth - 250), y: Math.min(r.bottom + 4, innerHeight - 150), html: ['Claude Code', 'Codex', 'Shell'].map(n => `<button data-act="start" data-arg="${n}">${icon('plus')}${n === 'Shell' ? 'Shell, your own prompt' : n}</button>`).join('') }; rOver(); },
  start(run) { const k = A.filter(a => a.spr === 'pebble').length, id = 'pebble' + (k + 1);
    A.push({ id, spr: 'pebble', name: k ? `Pebble ${k + 1}` : 'Pebble', run, p: S.project, state: 'thinks', ticket: null, since: '0 min', station: 'Build' });
    TERM[id] = [`<span class="c">$ ${run === 'Shell' ? 'zsh' : run === 'Codex' ? 'codex' : 'claude'}</span>`, `New session in ${proj().name}. Tell me what to do, or I take the next ticket.`];
    S.pop = null; S.bMock = 'live'; goAgent(id); say(`${run} started in ${proj().name}`); }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (S.pop && !e.target.closest('.pop') && !(el && /menu$/.test(el.dataset.act))) { S.pop = null; rOver(); }
  if (S.pal && !e.target.closest('.pal') && !(el && el.dataset.act === 'palette')) { S.pal = false; rOver(); }
  if (!el) return;
  const wasPop = !!e.target.closest('.pop');
  ACT[el.dataset.act]?.(el.dataset.arg, el, e);
  if (wasPop && S.pop) { S.pop = null; rOver(); }
});
document.addEventListener('input', e => { if (e.target.id === 'pal-in') { S.palQ = e.target.value; S.palI = 0; rPal(); } });
document.addEventListener('keydown', e => {
  const t = e.target, typing = /INPUT|TEXTAREA/.test(t.tagName), mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); ACT.palette(); return; }
  if (S.pal) {
    if (e.key === 'Escape') { S.pal = false; rOver(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); S.palI++; rPal(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); S.palI--; rPal(); }
    else if (e.key === 'Enter') { e.preventDefault(); ACT.palrun(S.palI); }
    return;
  }
  if (e.key === 'Escape') {
    if (S.pop) { S.pop = null; rOver(); } else if (S.dlg) { S.dlg = null; rOver(); } else if (S.queue) { S.queue = false; rOver(); rTop(); }
    else if (typing) t.blur(); else if (S.sheet) ACT.closeSheet();
    return;
  }
  if (e.key === 'Enter' && t.id === 'tin' && t.value.trim()) { TERM[S.agent].push(`<span class="me">&gt; ${esc(t.value)}</span>`); rCenter(); $('#tin').focus(); return; }
  if (e.key === 'Enter' && t.dataset.free && t.value.trim()) { answer(t.dataset.free, -1, t.value.trim()); return; }
  if (mod && /^[1-8]$/.test(e.key)) { e.preventDefault(); openSheet(SHEETS[+e.key - 1][0]); return; }
  if (typing || mod || e.altKey || S.dlg) return;
  const k = e.key.toLowerCase();
  if (S.queue && /^[1-3]$/.test(k)) { const n = queueItems()[S.qi]; if (n && n.opts[+k - 1]) answer(n.id, +k - 1); return; }
  if (/^[1-8]$/.test(k)) openSheet(SHEETS[+k - 1][0]);
  else if (k === 'n') { if (!S.queue) { S.queue = true; S.qi = 0; } else { const l = queueItems().length; S.qi = l ? (S.qi + 1) % l : 0; } rOver(); rTop(); }
  else if (k === 'w') ACT.home();
});
render();
