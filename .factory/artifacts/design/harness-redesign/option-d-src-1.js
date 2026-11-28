/* ---------- pixel art: every sprite is drawn here, in code ---------- */
const INK = '#07070d';
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
class Grid {
  constructor(w, h) { this.w = w; this.h = h; this.c = new Array(w * h).fill(0); }
  p(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.c[y * this.w + x] = c; return this; }
  r(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c); return this; }
  outline() {
    const o = this.c.slice(), { w, h, c } = this;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (c[y * w + x]) continue;
      if ((x > 0 && c[y * w + x - 1]) || (x < w - 1 && c[y * w + x + 1]) || (y > 0 && c[(y - 1) * w + x]) || (y < h - 1 && c[(y + 1) * w + x])) o[y * w + x] = 'k';
    }
    this.c = o; return this;
  }
  paint(ctx, ox, pal) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const v = this.c[y * this.w + x]; if (!v) continue;
      ctx.fillStyle = pal[v] || v; ctx.fillRect(ox + x, y, 1, 1);
    }
  }
}
function sheetURL(grids, pal, crop) {
  const g0 = grids[0], cv = document.createElement('canvas');
  const cw = crop ? crop[2] : g0.w, chh = crop ? crop[3] : g0.h;
  cv.width = cw * grids.length; cv.height = chh;
  const ctx = cv.getContext('2d');
  if (crop) ctx.translate(-crop[0], -crop[1]);
  grids.forEach((g, i) => g.paint(ctx, i * g.w, pal));
  return cv.toDataURL();
}

/* one character rig, 5 head kinds, 7 poses, 4 frames each: 24 x 28 pixels */
function drawAgent(kind, state, f) {
  const g = new Grid(24, 28);
  let ox = 0, by = 0;
  if (state === 'works' || state === 'walk') by = f % 2;
  else if (state === 'stuck') ox = [0, -1, 0, 1][f];
  else if (state === 'sleeps') by = f < 2 ? 1 : 2;
  else if (state === 'limit') by = 3;
  else if (state === 'asks') by = f === 1 ? -1 : 0;
  const hx = 6 + ox, hy = 9 + by, bt = 18 + by, ay = bt + 1;
  // legs
  if (state === 'limit') g.r(5 + ox, 25, 5, 2, 'd').r(14 + ox, 25, 5, 2, 'd');
  else if (state === 'walk') g.r(8 + ox, 24, 3, f % 2 ? 3 : 2, 'd').r(13 + ox, 24, 3, f % 2 ? 2 : 3, 'd');
  else g.r(8 + ox, 24, 3, 3, 'd').r(13 + ox, 24, 3, 3, 'd');
  if (kind === 'bug') g.r(4 + ox, bt, 3, 4, 'l').r(17 + ox, bt, 3, 4, 'l');
  if (kind === 'cat') g.r(16 + ox, 22, 3, 1, 'd').p(19 + ox, 21, 'd').p(19 + ox, 20, 'd');
  // body with a chest light in the state color
  g.r(8 + ox, bt, 8, 24 - bt, 'b').r(8 + ox, 23, 8, 1, 'd').r(11 + ox, Math.min(bt + 2, 22), 2, 2, 's');
  // arms and props
  const armL = () => g.r(6 + ox, ay, 2, 4, 'd'), armR = () => g.r(16 + ox, ay, 2, 4, 'd');
  if (state === 'works') {
    armL();
    if (f % 2 === 0) { g.r(16, ay - 1, 3, 2, 'd').r(19, 12, 1, 6, 'm').r(18, 10, 4, 3, 'g'); }
    else { g.r(16, ay + 1, 3, 2, 'd').r(18, ay + 1, 4, 1, 'm').r(21, ay - 1, 2, 5, 'g').p(23, ay - 3, 'y').p(20, ay - 2, 'y'); if (f === 3) g.p(22, ay - 4, 'y'); }
  } else if (state === 'asks') {
    armL(); g.r(16 + ox, ay, 2, 2, 'd').r(18 + (f % 2), ay - 6, 2, 7, 'd').r(18 + (f % 2), ay - 7, 2, 1, 'l');
    const bo = f % 2; g.r(0, bo, 5, 7, 's').p(4, bo + 7, 's');
    g.p(1, bo + 1, 'k').p(2, bo + 1, 'k').p(3, bo + 2, 'k').p(2, bo + 3, 'k').p(2, bo + 5, 'k');
  } else if (state === 'stuck') {
    g.r(6 + ox, ay, 2, 2, 'd').r(4 + ox, ay - 5, 2, 6, 'd').r(16 + ox, ay, 2, 2, 'd').r(18 + ox, ay - 5, 2, 6, 'd');
    const o = f % 2;
    g.p(4 - o, 6 - o, 's').p(3 - o, 5 - o, 's').p(2 - o, 4 - o, 's').p(19 + o, 6 - o, 's').p(20 + o, 5 - o, 's').p(21 + o, 4 - o, 's').r(11, 2 - o, 2, 3, 's');
    if (o) g.p(5 + ox, 12, 'w');
  } else { armL(); armR(); }
  if (state === 'thinks') {
    g.r(16, 0, 8, 4, 'w').p(16, 0, 0).p(23, 0, 0).p(16, 3, 0).p(23, 3, 0).r(17, 5, 2, 2, 'w').p(16, 8, 'w');
    for (let i = 0; i < f; i++) g.r(18 + i * 2, 1, 1, 2, 'e');
  }
  if (state === 'sleeps') {
    const z = (x, y) => g.r(x, y, 3, 1, 'z').p(x + 1, y + 1, 'z').r(x, y + 2, 3, 1, 'z');
    z(19, 8 - f); if (f > 1) z(21, 5 - f);
  }
  if (state === 'limit') { g.r(7, 1, 10, 5, 'w').r(8, 2, 8, 3, 'k').r(17, 2, 1, 3, 'w'); if (f < 2) g.r(8, 2, 2, 3, 's'); }
  // head
  g.r(hx, hy, 12, 9, 'b');
  if (kind !== 'box') g.p(hx, hy, 0).p(hx + 11, hy, 0).p(hx, hy + 8, 0).p(hx + 11, hy + 8, 0);
  g.r(hx + 1, hy + 8, 10, 1, 'd').r(hx + 2, hy + 1, 3, 1, 'l');
  if (kind === 'bot') g.r(hx + 5, hy - 2, 2, 2, 'd').r(hx + 5, hy - 4, 2, 2, 'l');
  if (kind === 'bug') g.p(hx + 2, hy - 1, 'd').p(hx + 1, hy - 2, 'd').p(hx + 1, hy - 3, 'l').p(hx + 9, hy - 1, 'd').p(hx + 10, hy - 2, 'd').p(hx + 10, hy - 3, 'l');
  if (kind === 'box') g.r(hx - 1, hy + 3, 1, 3, 'd').r(hx + 12, hy + 3, 1, 3, 'd').r(hx + 1, hy + 2, 10, 5, 'e');
  if (kind === 'cat') g.r(hx, hy - 2, 3, 2, 'b').p(hx, hy - 3, 'b').p(hx + 1, hy - 1, 'l').r(hx + 9, hy - 2, 3, 2, 'b').p(hx + 11, hy - 3, 'b').p(hx + 10, hy - 1, 'l');
  if (kind === 'dome') g.p(hx + 1, hy, 0).p(hx + 10, hy, 0).p(hx, hy + 1, 0).p(hx + 11, hy + 1, 0).r(hx + 2, hy - 1, 8, 1, 'b').r(hx + 5, hy - 1, 2, 2, 'y');
  // eyes
  const ey = hy + 3, white = kind === 'box' ? 'l' : 'w', line = kind === 'box' ? 'l' : 'e';
  for (const ex of [hx + 2, hx + 7]) {
    if (state === 'sleeps') g.r(ex, ey + 2, 3, 1, line);
    else if (state === 'limit') g.r(ex, ey + 1, 3, 1, line);
    else if (state === 'stuck') g.r(ex, ey, 3, 3, white).p(ex, ey, 'e').p(ex + 2, ey, 'e').p(ex + 1, ey + 1, 'e').p(ex, ey + 2, 'e').p(ex + 2, ey + 2, 'e');
    else {
      g.r(ex, ey, 3, 3, white);
      if (state === 'works') g.r(ex + 1, ey + 1, 2, 2, 'e');
      else if (state === 'thinks') g.r(ex + 1, ey, 2, 2, 'e');
      else if (state === 'asks') g.p(ex + 1, ey + 1, 'e');
      else g.r(ex + 1, ey + 1, 1, 2, 'e');
    }
  }
  // mouth
  const mx = hx + 5, my = hy + 7;
  if (state === 'asks') g.r(mx, my - 1, 2, 2, 'e');
  else if (state === 'stuck') g.p(mx - 1, my, 'e').p(mx, my - 1, 'e').p(mx + 1, my, 'e').p(mx + 2, my - 1, 'e');
  else if (state === 'sleeps') { g.p(mx, my, 'e'); if (f > 1) g.p(mx + 1, my, 'e'); }
  else if (state === 'thinks') g.p(mx + 1, my, 'e');
  else g.r(mx, my, 2, 1, 'e');
  return g.outline();
}

/* the 4 stations and the rest bay: 48 x 44 pixels, 4 frames */
function drawMachine(kind, f) {
  const g = new Grid(48, 44);
  const A = '#2a2a48', B = '#3d3d66', C = '#5c5c90', S = '#0c0c18', G = '#3ddc97', R = '#ff5a6a', Y = '#ffc531', CY = '#5ad1ff', W = '#e4e2f5', O = '#ff9447', OFF = '#1c1c33';
  if (kind === 'build') {
    const p = [0, 5, 10, 5][f];
    g.r(4, 37, 40, 7, A).r(6, 39, 36, 1, B).r(7, 3, 34, 6, A).r(9, 5, 30, 1, B);
    g.r(8, 9, 5, 28, B).r(9, 9, 1, 28, C).r(35, 9, 5, 28, B).r(36, 9, 1, 28, C);
    g.r(22, 9, 4, 7 + p, C).r(16, 16 + p, 16, 5, B).r(16, 16 + p, 16, 1, C);
    g.r(18, 33, 12, 4, O).r(19, 33, 10, 1, Y);
    if (f === 2) g.p(15, 31, Y).p(13, 29, Y).p(32, 31, Y).p(34, 28, Y);
    g.r(37, 5, 2, 2, f % 2 ? G : C).r(11, 5, 2, 2, f % 2 ? C : Y);
  }
  if (kind === 'test') {
    const s = [0, 7, 14, 21][f];
    g.r(4, 38, 40, 6, A).r(6, 40, 36, 1, B).r(6, 2, 36, 7, A);
    g.r(6, 9, 6, 29, B).r(7, 9, 1, 29, C).r(36, 9, 6, 29, B).r(37, 9, 1, 29, C);
    [12, 18, 24, 30].forEach((x, i) => g.r(x + 2, 4, 3, 3, i <= f ? G : OFF));
    g.r(18, 27, 12, 11, C).r(18, 27, 12, 1, W).r(20, 30, 8, 1, B).r(20, 33, 5, 1, B);
    g.r(12, 11 + s, 24, 1, CY).p(12, 12 + s, CY).p(35, 12 + s, CY);
  }
  if (kind === 'review') {
    g.r(7, 3, 34, 24, A).r(9, 5, 30, 20, S).r(10, 7 + f * 4, 28, 3, '#1d1d3a');
    [[11, 8, 14, C], [11, 12, 20, G], [11, 16, 10, R], [11, 20, 17, C], [27, 8, 6, B], [23, 16, 8, B]].forEach(([x, y, w, c]) => g.r(x, y, w, 1, c));
    g.r(22, 27, 4, 5, B).r(4, 32, 40, 4, B).r(4, 32, 40, 1, C).r(6, 36, 4, 8, A).r(38, 36, 4, 8, A);
    g.r(23, 0, 2, 2, f % 2 ? Y : B);
  }
  if (kind === 'deploy') {
    g.r(8, 39, 32, 5, A).r(10, 40, 28, 1, B).r(36, 6, 4, 33, B).r(37, 6, 1, 33, C).r(30, 14, 6, 2, B).r(37, 3, 2, 3, f % 2 ? R : A);
    g.r(18, 10, 10, 22, W).r(18, 10, 2, 22, '#ffffff').r(26, 10, 2, 22, '#b9b7d3').r(20, 6, 6, 4, W).r(22, 3, 2, 3, R);
    g.r(21, 14, 4, 4, CY).p(21, 14, W).r(14, 26, 4, 8, R).r(28, 26, 4, 8, R);
    const fl = [2, 4, 3, 5][f]; g.r(20, 32, 6, fl, O).r(22, 32, 2, Math.max(1, fl - 1), Y);
  }
  if (kind === 'bench') {
    g.r(4, 30, 30, 4, B).r(4, 30, 30, 1, C).r(6, 34, 3, 10, A).r(29, 34, 3, 10, A);
    g.r(38, 10, 6, 34, A).r(39, 10, 1, 34, B).r(37, 6, 8, 5, B).r(39, 7, 4, 3, f < 2 ? O : OFF).r(34, 20, 4, 1, C);
  }
  return g.outline();
}
const MACH = {};
['bench', 'build', 'test', 'review', 'deploy'].forEach(k => MACH[k] = sheetURL([0, 1, 2, 3].map(f => drawMachine(k, f)), { k: INK }));

const STATE = {
  works: { word: 'Works', color: '#3ddc97', v: '--s-works' },
  thinks: { word: 'Thinks', color: '#6aa8ff', v: '--s-thinks' },
  stuck: { word: 'Stuck', color: '#ff5a6a', v: '--s-stuck' },
  asks: { word: 'Asks you', color: '#ffc531', v: '--s-asks' },
  sleeps: { word: 'Sleeps', color: '#9c9abb', v: '--s-sleeps' },
  limit: { word: 'At usage limit', color: '#ff9447', v: '--s-limit' },
};
const SPR = {};
function agentPal(color, state) {
  const b = state === 'limit' ? mix(color, '#6f6d88', .72) : color;
  return { b, d: mix(b, '#000000', .36), l: mix(b, '#ffffff', .5), w: '#f4f3ff', e: '#14132a', k: INK, s: (STATE[state] || STATE.works).color, g: '#8e8ca8', m: '#b9b7d3', y: '#ffe066', z: '#9db2ff' };
}
function sprURL(a, state) {
  const key = a.id + state;
  return SPR[key] || (SPR[key] = sheetURL([0, 1, 2, 3].map(f => drawAgent(a.kind, state, f)), agentPal(a.color, state)));
}
function headURL(a, state) {
  const key = a.id + state + 'h';
  return SPR[key] || (SPR[key] = sheetURL([drawAgent(a.kind, state === 'asks' ? 'idle' : state, 0)], agentPal(a.color, state), [5, 6, 14, 13]));
}
const spr = (a, k, state) => { const s = state || a.state; return `<i class="spr ${s === 'sleeps' || s === 'limit' ? 'slow' : s === 'stuck' ? 'fast' : ''}" style="${k ? `--k:${k};` : ''}background-image:url(${sprURL(a, s)})" role="img" aria-label="${a.name}, ${STATE[s] ? STATE[s].word : s}"></i>`; };
const head = a => `<i class="hd" style="background-image:url(${headURL(a, a.state)})" title="${a.name}: ${STATE[a.state].word}"></i>`;

/* one-color pixel icons, drawn as SVG rects in the text color */
const ICON = {
  board: ['............', '.###.###.###', '.###.###.###', '.###.###.###', '.###.###.###', '.###.###.###', '.###.###....', '.###.###....', '.###........', '.###........', '............', '............'],
  files: ['..######....', '..#....##...', '..#....#.#..', '..#....####.', '..#.......#.', '..#.####..#.', '..#.......#.', '..#.####..#.', '..#.......#.', '..#.......#.', '..#########.', '............'],
  review: ['.##########.', '.#........#.', '.#......#.#.', '.#.....##.#.', '.#.#..##..#.', '.#.####...#.', '.#..##....#.', '.#........#.', '.#####.####.', '.....#.#....', '.....##.....', '............'],
  browser: ['############', '#.#.#......#', '############', '#..........#', '#.####.....#', '#..........#', '#.######...#', '#..........#', '#.###......#', '#..........#', '############', '............'],
  artifacts: ['############', '#..........#', '#.......##.#', '#.......##.#', '#...#......#', '#..###...#.#', '#.#####.####', '############', '############', '............', '............', '............'],
  source: ['..##........', '..##........', '..##....##..', '..##....##..', '..##....##..', '..##...##...', '..######....', '..##........', '..##........', '..##........', '..##........', '............'],
  changes: ['...######...', '..#......#..', '.#...#....#.', '.#...#....#.', '.#...#....#.', '.#...####.#.', '.#........#.', '.#........#.', '..#......#..', '...######...', '............', '............'],
  try: ['............', '..##........', '..####......', '..######....', '..########..', '..##########', '..########..', '..######....', '..####......', '..##........', '............', '............'],
  close: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  pin: ['..###..', '..###..', '..###..', '.#####.', '...#...', '...#...', '...#...'],
  widen: ['.......', '.#...#.', '##...##', '#######', '##...##', '.#...#.', '.......'],
  plus: ['...#...', '...#...', '...#...', '#######', '...#...', '...#...', '...#...'],
  gear: ['.#.#.#.', '#######', '.##.##.', '###.###', '.##.##.', '#######', '.#.#.#.'],
  chev: ['.#.....', '..#....', '...#...', '....#..', '...#...', '..#....', '.#.....'],
  search: ['.###...', '#...#..', '#...#..', '#...#..', '.###...', '....#..', '.....#.'],
  home: ['...#...', '..###..', '.#####.', '#######', '.#...#.', '.#.#.#.', '.#####.'],
  back: ['...#...', '..#....', '.#.....', '#######', '.#.....', '..#....', '...#...'],
  check: ['.......', '......#', '.....#.', '#...#..', '.#.#...', '..#....', '.......'],
  more: ['.......', '.......', '.......', '#..#..#', '.......', '.......', '.......'],
  reload: ['.####..', '#....#.', '#......', '#...###', '#....#.', '.####..', '.......'],
  skills: ['...#...', '..###..', '#######', '.#####.', '.##.##.', '##...##', '.......'],
  backup: ['.#####.', '#.....#', '#..#..#', '#.###.#', '#..#..#', '#.....#', '.#####.'],
  update: ['...#...', '..###..', '.#####.', '...#...', '...#...', '.......', '#######'],
  folder: ['.......', '###....', '#######', '#.....#', '#.....#', '#######', '.......'],
  file: ['.####..', '.#..##.', '.#...#.', '.#...#.', '.#...#.', '.#####.', '.......'],
  works: ['#####..', '#####..', '..#....', '..#....', '..#....', '..#....', '..#....'],
  thinks: ['.......', '.......', '.......', '#..#..#', '#..#..#', '.......', '.......'],
  stuck: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  asks: ['.###...', '#...#..', '....#..', '...#...', '..#....', '.......', '..#....'],
  sleeps: ['#####..', '....#..', '...#...', '..#....', '.#.....', '#####..', '.......'],
  limit: ['.......', '######.', '#.#..##', '#.#..##', '#.#..##', '######.', '.......'],
};
function ico(name, s = 2) {
  const m = ICON[name], w = m[0].length; let d = '';
  m.forEach((row, y) => { let x = 0; while (x < w) { if (row[x] === '#') { let e = x; while (row[e + 1] === '#') e++; d += `M${x} ${y}h${e - x + 1}v1h-${e - x + 1}z`; x = e + 1; } else x++; } });
  return `<svg class="ico" width="${w * s}" height="${m.length * s}" viewBox="0 0 ${w} ${m.length}" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
}
/* pixel lettering: a 5 x 7 capital alphabet, drawn as SVG in the text color. No web font. */
const GLYPH = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#', B: '####./#...#/#...#/####./#...#/#...#/####.', C: '.###./#...#/#..../#..../#..../#...#/.###.',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.', E: '#####/#..../#..../####./#..../#..../#####', F: '#####/#..../#..../####./#..../#..../#....',
  G: '.###./#...#/#..../#.###/#...#/#...#/.###.', H: '#...#/#...#/#...#/#####/#...#/#...#/#...#', I: '###/.#./.#./.#./.#./.#./###',
  J: '..###/...#./...#./...#./...#./#..#./.##..', K: '#...#/#..#./#.#../##.../#.#../#..#./#...#', L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#', N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#', O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....', Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#', R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.', T: '#####/..#../..#../..#../..#../..#../..#..', U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..', W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#', X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..', Z: '#####/....#/...#./..#../.#.../#..../#####',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.', 1: '.#./##./.#./.#./.#./.#./###', 2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '####./....#/....#/.###./....#/....#/####.', 4: '...#./..##./.#.#./#..#./#####/...#./...#.', 5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '.###./#..../#..../####./#...#/#...#/.###.', 7: '#####/....#/...#./..#../..#../..#../..#..', 8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/....#/.###.', $: '..#../.####/#.#../.###./..#.#/####./..#..', '.': '../../../../../##/##',
  '/': '....#/....#/...#./..#../.#.../#..../#....', '-': '..../..../..../####/..../..../....', '!': '#/#/#/#/#/./#', '?': '.###./#...#/....#/...#./..#../...../..#..', ' ': '.../.../.../.../.../.../...',
};
function px(text, s = 2) {
  const str = String(text).toUpperCase(); let x = 0, d = '';
  for (const ch of str) {
    const rows = (GLYPH[ch] || GLYPH[' ']).split('/');
    rows.forEach((row, y) => { let i = 0; while (i < row.length) { if (row[i] === '#') { let e = i; while (row[e + 1] === '#') e++; d += `M${x + i} ${y}h${e - i + 1}v1h-${e - i + 1}z`; i = e + 1; } else i++; } });
    x += rows[0].length + 1;
  }
  const w = Math.max(1, x - 1);
  return `<svg class="ptx" width="${w * s}" height="${7 * s}" viewBox="0 0 ${w} 7" shape-rendering="crispEdges" fill="currentColor" role="img" aria-label="${String(text).replace(/"/g, '')}"><path d="${d}"/></svg>`;
}
/* small marks in color */
const PICDEF = {
  gem: { p: { K: INK, L: '#c9fff0', B: '#35e0b5', D: '#149a82' }, m: ['..KKKKK..', '.KLLBBBK.', 'KLLBBBBDK', 'KBBBBBDDK', '.KBBBDDK.', '..KBDDK..', '...KDK...', '....K....'] },
  gem0: { p: { K: '#6f6d92' }, m: ['..KKKKK..', '.K.....K.', 'K.......K', 'K.......K', '.K.....K.', '..K...K..', '...K.K...', '....K....'] },
  flame: { p: { O: '#ff9447', Y: '#ffe066', R: '#ff5a6a' }, m: ['...R...', '..RO...', '..OOR..', '.ROOO..', '.OOYOR.', 'ROYYOO.', 'OOYYYOR', 'OYYYYYO', '.OYYYO.'] },
  coin: { p: { K: INK, Y: '#ffc531', L: '#fff0a8', D: '#c98a12' }, m: ['..KKKK..', '.KLLYYK.', 'KLYDDYYK', 'KLYDYYDK', 'KYYDYYDK', 'KYYDDYDK', '.KYYDDK.', '..KKKK..'] },
  tick: { p: { G: '#3ddc97' }, m: ['.......G', '......GG', 'G....GG.', 'GG..GG..', '.GGGG...', '..GG....'] },
  logo: { p: { A: '#ff6fc4', B: '#25d9c8', C: '#c8f03a', D: '#a98bff' }, m: ['AA..BB', 'AA..BB', 'AACCBB', 'DDCCBB', 'DD..BB', 'DD..BB'] },
};
const PICURL = {};
function pic(name, s = 2, title) {
  const d = PICDEF[name];
  if (!PICURL[name]) { const g = new Grid(d.m[0].length, d.m.length); d.m.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') g.p(x, y, d.p[ch]); })); PICURL[name] = sheetURL([g], {}); }
  return `<i class="pic" style="width:${d.m[0].length * s}px;height:${d.m.length * s}px;background-image:url(${PICURL[name]})"${title ? ` title="${title}" role="img" aria-label="${title}"` : ' aria-hidden="true"'}></i>`;
}

/* ---------- test data (invented for this mock) ---------- */
const STATION = { bench: ['Rest bay', 'asleep or out of usage', 12], build: ['Build', 'writes the code', 31], test: ['Test', 'runs the checks', 50], review: ['Review', 'waits for your eyes', 69], deploy: ['Deploy', 'ships to staging', 88] };
const AGENTS = [
  { id: 'pip', name: 'Pip', kind: 'bot', color: '#ff6fc4', tool: 'Claude Code', project: 'lunch', state: 'asks', station: 'build', ticket: 'F014', does: 'Waits for your answer about the logo' },
  { id: 'moth', name: 'Moth', kind: 'bug', color: '#25d9c8', tool: 'Codex', project: 'lunch', state: 'works', station: 'test', ticket: 'F012', does: 'Runs the card payment tests' },
  { id: 'byte', name: 'Byte', kind: 'box', color: '#a98bff', tool: 'Claude Code', project: 'ledger', state: 'thinks', station: 'review', ticket: 'F031', does: 'Reads the bank export while its plan waits for you' },
  { id: 'sol', name: 'Sol', kind: 'dome', color: '#c8f03a', tool: 'Codex', project: 'q3', state: 'sleeps', station: 'deploy', ticket: 'F021', does: 'Put F021 on staging. Sleeps until you try it' },
  { id: 'nox', name: 'Nox', kind: 'cat', color: '#ffcf99', tool: 'Claude Code', project: 'hiring', state: 'limit', station: 'bench', ticket: 'F005', does: 'Out of usage until 21:00' },
];
const T = (id, title, quest, status, extra) => Object.assign({ id, title, quest, status }, extra);
const PROJECTS = [
  { id: 'lunch', name: 'lunch-app', path: '~/Projects/lunch-app', branch: 'main', harness: 66, lastAgent: 'pip', lastSheet: null, url: 'localhost:5173/',
    quests: [{ id: 'M1', title: 'Take an order', about: 'A person picks dishes for each day of the week and sends one order before Thursday 16:00.' }, { id: 'M2', title: 'Pay by card', about: 'A person pays the weekly order by card and gets a receipt.' }],
    tickets: [
      T('F008', 'Pick dishes for each day', 'M1', 'done', { proven: 1 }), T('F009', 'Team order list for the cook', 'M1', 'done', { proven: 1 }), T('F010', 'Remind people who did not order', 'M1', 'done', { proven: 1 }),
      T('F011', 'Order deadline: Thursday 16:00', 'M1', 'review'), T('F012', 'Checkout by card', 'M1', 'doing', { agent: 'moth' }), T('F014', 'New home page with this week\'s menu', 'M1', 'doing', { agent: 'pip' }),
      T('F015', 'Save the card for the next order', 'M2', 'todo'), T('F016', 'Send a receipt by email after payment', 'M2', 'todo'), T('F017', 'Refund an order from the admin page', 'M2', 'todo', { waits: 'F012' }),
      T('B007', 'Login link expires too soon', null, 'done', { proven: 1 }), T('B008', 'Total is wrong with 2 discounts', null, 'review'), T('B009', 'Menu photo is stretched on small screens', null, 'todo'),
    ] },
  { id: 'ledger', name: 'ledger-sync', path: '~/Projects/ledger-sync', branch: 'main', harness: 67, lastAgent: 'byte', lastSheet: null, url: 'localhost:4000/lines',
    quests: [{ id: 'M3', title: 'Match the bank', about: 'Each line of the bank export finds its invoice, or goes to a list for the owner.' }],
    tickets: [T('F029', 'Import the bank export', 'M3', 'done', { proven: 1 }), T('F030', 'Show lines with no invoice', 'M3', 'done'), T('F031', 'Match bank lines to invoices', 'M3', 'todo', { agent: 'byte', plan: 1 }), T('B013', 'Totals drift by 1 cent', null, 'todo')] },
  { id: 'q3', name: 'q3-launch', path: '~/Projects/q3-launch', branch: 'pricing', harness: 67, lastAgent: 'sol', lastSheet: null, url: 'staging.q3-launch.test/pricing',
    quests: [{ id: 'M2', title: 'Pricing page', about: 'A visitor compares 3 plans and picks one.' }],
    tickets: [T('F018', 'Three plans side by side', 'M2', 'done', { proven: 1 }), T('F019', 'Switch between monthly and yearly', 'M2', 'done', { proven: 1 }), T('F020', 'Questions and answers under the plans', 'M2', 'done', { proven: 1 }), T('F021', 'New pricing page on staging', 'M2', 'review', { agent: 'sol' })] },
  { id: 'hiring', name: 'hiring-loop', path: '~/Projects/hiring-loop', branch: 'main', harness: 67, lastAgent: 'nox', lastSheet: null, url: 'localhost:3000/',
    quests: [{ id: 'M1', title: 'Score a candidate', about: 'A recruiter uploads a CV and gets a score against the job.' }],
    tickets: [T('F004', 'Upload a CV', 'M1', 'done', { proven: 1 }), T('F005', 'Score a CV against the job', 'M1', 'doing', { agent: 'nox' }), T('F006', 'Send the shortlist by email', 'M1', 'todo')] },
];
const NEEDS = [
  { id: 'n1', project: 'lunch', agent: 'pip', kind: 'question', ticket: 'F014', title: 'Which logo goes on the home page?', text: 'The new wordmark is in assets/. The order page of F011 still uses the old logo.', options: ['Keep the old logo', 'Use the new wordmark'], age: '4 min' },
  { id: 'n2', project: 'ledger', agent: 'byte', kind: 'plan', ticket: 'F031', title: 'Plan ready: Match bank lines to invoices', text: 'Byte wrote a plan before it starts to build. The plan has 2 questions for you.', age: '12 min' },
  { id: 'n3', project: 'q3', agent: 'sol', kind: 'try', ticket: 'F021', title: 'Ready to try: the new pricing page', text: 'Open the page, switch to yearly, and check that the 3 prices change.', age: '31 min' },
];
const PLAN = {
  project: 'ledger', title: 'Match bank lines to invoices', file: '.factory/plans/match-bank-lines.md', status: 'wait', age: '12 min ago',
  q: [
    { key: 'Q1', prompt: 'What counts as a match?', opts: ['Same amount and same reference', 'Same amount, date within 3 days', 'Something else (write your own)'], pick: 0 },
    { key: 'Q2', prompt: 'What happens to a bank line with no match?', opts: ['Put it in a list for you', 'Make a draft invoice', 'Something else (write your own)'], pick: 0 },
  ],
  comments: [{ by: 'You, 9 min ago, on "How it works"', text: 'Step 3 must not change an invoice that is already closed.' }],
};
const DESC = {
  F014: 'The home page shows the menu of the full week, not only today. Each day lists its dishes. The order deadline shows above the menu.',
  F012: 'A person pays the weekly order by card. A declined card keeps the order open and shows the reason.',
  F011: 'After Thursday 16:00 the order form closes and a banner says when the next week opens.',
  F031: 'Each line of the bank export finds its invoice. A line with no invoice goes to a list for the owner.',
  F021: 'The pricing page with 3 plans and a switch for monthly and yearly is on staging.',
  F005: 'A recruiter gets a score from 0 to 100 for a CV against the skills of the job.',
};
const SCORES = { done: 7, checks: 212, cost: 18.4, streak: 6 };

const TERM = {
  pip: [['d', 'claude code - session 1 - lunch-app'], ['u', '> ./factory start F014'], ['', '<a data-a="ticket|F014">F014</a> New home page with this week\'s menu is yours.'], ['', 'Read   <a data-a="file|src/pages/Home.tsx">src/pages/Home.tsx</a>'], ['', 'Read   <a data-a="file|src/components/MenuCard.tsx">src/components/MenuCard.tsx</a>'], ['u', 'I add the week menu to the home page. Each day shows its dishes and the order deadline.'], ['', 'Edit   <a data-a="diff|src/pages/Home.tsx">src/pages/Home.tsx</a>  +9 -3'], ['', 'Write  <a data-a="diff|src/components/WeekMenu.tsx">src/components/WeekMenu.tsx</a>  +14'], ['', 'Run    npm test -- home'], ['ok', '       41 passed'], ['u', 'The header still shows the old logo. The new wordmark is in assets/, but the order page of <a data-a="ticket|F011">F011</a> uses the old one.'], ['q', '? Which logo goes on the home page?'], ['q', '  1  Keep the old logo (default)'], ['q', '  2  Use the new wordmark'], ['d', 'Waiting for you. No other action is needed.']],
  moth: [['d', 'codex - session 2 - lunch-app'], ['u', '> ./factory start F012'], ['', '<a data-a="ticket|F012">F012</a> Checkout by card is yours.'], ['', 'Edit   <a data-a="diff|src/pay/card.ts">src/pay/card.ts</a>  +7 -2'], ['', 'Write  <a data-a="diff|test/card.test.ts">test/card.test.ts</a>  +11'], ['', 'Run    npm test -- card'], ['ok', '       17 passed'], ['er', '       1 failed  a declined card must keep the order open'], ['u', 'The declined card closes the order. I keep the order open and show the reason.'], ['', 'Edit   <a data-a="diff|src/pay/card.ts">src/pay/card.ts</a>  +4 -1'], ['', 'Run    npm test -- card'], ['d', '       running 18 tests ...']],
  byte: [['d', 'claude code - session 1 - ledger-sync'], ['u', '> ./factory start F031'], ['', '<a data-a="ticket|F031">F031</a> Match bank lines to invoices is yours.'], ['u', 'This ticket changes money data. I write a plan first.'], ['', 'Write  <a data-a="plan">.factory/plans/match-bank-lines.md</a>'], ['q', 'The plan waits for your review. It has 2 questions.'], ['u', 'While it waits, I read the bank export format.'], ['', 'Read   <a data-a="file|src/bank/import.ts">src/bank/import.ts</a>'], ['d', 'Thinking ...']],
  sol: [['d', 'codex - session 1 - q3-launch'], ['u', '> ./factory start F021'], ['', '<a data-a="ticket|F021">F021</a> New pricing page on staging is yours.'], ['', 'Edit   <a data-a="diff|src/pages/Pricing.tsx">src/pages/Pricing.tsx</a>  +6 -2'], ['', 'Run    npm test'], ['ok', '       58 passed'], ['', 'Run    ./deploy staging'], ['ok', '       live on staging.q3-launch.test/pricing'], ['q', 'Ready to try: the new pricing page. <a data-a="sheet|try">Open Try it</a>'], ['d', 'No ticket is ready for me. I sleep.']],
  nox: [['d', 'claude code - session 1 - hiring-loop'], ['u', '> ./factory start F005'], ['', '<a data-a="ticket|F005">F005</a> Score a CV against the job is yours.'], ['', 'Edit   <a data-a="diff|src/score/score.ts">src/score/score.ts</a>  +5 -1'], ['er', 'Usage limit reached. The limit resets at 21:00.'], ['d', 'F005 waits. A backup agent can take it now.']],
};

const F = (path, o) => Object.assign({ path }, o);
const FILES = {
  lunch: [
    F('src/pages/Home.tsx', { st: 'M', agent: 'pip', ticket: 'F014', diff: [[' ', "import { MenuCard } from '../components/MenuCard'"], ['+', "import { WeekMenu } from '../components/WeekMenu'"], [' ', "import { useWeek } from '../data/week'"], [' ', ''], [' ', 'export function Home() {'], ['-', '  const { today } = useWeek()'], ['+', '  const { days, deadline } = useWeek()'], [' ', '  return ('], [' ', '    <main className="home">'], ['-', '      <h1>Lunch today</h1>'], ['-', '      <MenuCard day={today} />'], ['+', "      <h1>This week's menu</h1>"], ['+', '      <p className="deadline">Order before {deadline}</p>'], ['+', '      <WeekMenu days={days} />'], ['~', 14], [' ', '      <footer>'], ['+', '        {/* the logo waits for an answer from the owner */}'], ['+', '        <Logo variant="old" />'], [' ', '      </footer>'], [' ', '    </main>'], [' ', '  )'], [' ', '}']] }),
    F('src/components/WeekMenu.tsx', { st: 'A', agent: 'pip', ticket: 'F014', diff: [['+', "import { MenuCard } from './MenuCard'"], ['+', "import type { Day } from '../data/week'"], ['+', ''], ['+', 'export function WeekMenu({ days }: { days: Day[] }) {'], ['+', '  return ('], ['+', '    <ol className="week">'], ['+', '      {days.map(day => ('], ['+', '        <li key={day.date}>'], ['+', '          <MenuCard day={day} />'], ['+', '        </li>'], ['+', '      ))}'], ['+', '    </ol>'], ['+', '  )'], ['+', '}']] }),
    F('src/components/MenuCard.tsx', { diff: [[' ', "import type { Day } from '../data/week'"], [' ', ''], [' ', 'export function MenuCard({ day }: { day: Day }) {'], [' ', '  return ('], [' ', '    <article className="menu-card">'], [' ', '      <h2>{day.name}</h2>'], [' ', '      <ul>{day.dishes.map(d => <li key={d}>{d}</li>)}</ul>'], [' ', '    </article>'], [' ', '  )'], [' ', '}']] }),
    F('src/pay/card.ts', { st: 'M', agent: 'moth', ticket: 'F012', diff: [[' ', 'export async function payByCard(order: Order, card: Card) {'], [' ', '  const result = await gateway.charge(card, order.total)'], ['-', '  order.status = "closed"'], ['+', '  if (result.declined) {'], ['+', '    // a declined card keeps the order open'], ['+', '    return { ok: false, reason: result.reason }'], ['+', '  }'], ['+', '  order.status = "paid"'], [' ', '  await save(order)'], ['+', '  return { ok: true, receipt: result.id }'], [' ', '}']] }),
    F('test/card.test.ts', { st: 'A', agent: 'moth', ticket: 'F012', diff: [['+', "import { payByCard } from '../src/pay/card'"], ['+', ''], ['+', "test('a declined card keeps the order open', async () => {"], ['+', '  const order = makeOrder({ total: 1250 })'], ['+', '  const result = await payByCard(order, declinedCard)'], ['+', '  expect(result.ok).toBe(false)'], ['+', "  expect(order.status).toBe('open')"], ['+', '})']] }),
    F('README.md', { st: 'M', diff: [[' ', '# lunch-app'], [' ', ''], ['-', 'Order lunch for the team.'], ['+', 'Order lunch for the team, one week at a time.'], [' ', ''], [' ', '## Run it'], [' ', 'npm install && npm run dev']] }),
    F('package.json', { diff: [[' ', '{'], [' ', '  "name": "lunch-app",'], [' ', '  "scripts": { "dev": "vite", "test": "vitest run" }'], [' ', '}']] }),
  ],
  ledger: [F('src/bank/import.ts', { diff: [[' ', 'export function readExport(csv: string): BankLine[] {'], [' ', "  return csv.split('\\n').slice(1).map(parseLine)"], [' ', '}']] }), F('.factory/plans/match-bank-lines.md', { st: 'A', agent: 'byte', ticket: 'F031', diff: [['+', '# Match bank lines to invoices'], ['+', ''], ['+', 'Each bank line finds its invoice, or goes to a list for the owner.']] })],
  q3: [F('src/pages/Pricing.tsx', { st: 'M', agent: 'sol', ticket: 'F021', diff: [[' ', 'export function Pricing() {'], ['-', '  const period = "monthly"'], ['+', '  const [period, setPeriod] = useState<Period>("monthly")'], [' ', '  return ('], [' ', '    <main>'], ['+', '      <PeriodSwitch value={period} onChange={setPeriod} />'], [' ', '      <Plans period={period} />'], [' ', '    </main>'], [' ', '  )'], [' ', '}']] })],
  hiring: [F('src/score/score.ts', { st: 'M', agent: 'nox', ticket: 'F005', diff: [[' ', 'export function score(cv: Cv, job: Job): number {'], ['-', '  return 0'], ['+', '  const hits = job.skills.filter(s => cv.text.includes(s))'], ['+', '  return Math.round((hits.length / job.skills.length) * 100)'], [' ', '}']] })],
};
const ARTIFACTS = {
  lunch: [['home-week-menu.html', 'Design mock', 'page', '48 KB', '6 min ago', 'F014'], ['home-1440.png', 'Image', 'image', '212 KB', '6 min ago', 'F014'], ['checkout-declined.webm', 'Recording', 'video', '1.4 MB', '22 min ago', 'F012'], ['card-test-log.txt', 'Doc', 'doc', '6 KB', '22 min ago', 'F012'], ['deadline-banner.png', 'Image', 'image', '96 KB', 'Yesterday', 'F011'], ['order-flow.md', 'Doc', 'doc', '3 KB', '3 days ago', 'F008']],
  ledger: [['match-bank-lines.html', 'Design mock', 'page', '31 KB', '12 min ago', 'F031'], ['lines-no-invoice.png', 'Image', 'image', '140 KB', 'Yesterday', 'F030']],
  q3: [['pricing-yearly.png', 'Image', 'image', '188 KB', '31 min ago', 'F021'], ['pricing-walkthrough.webm', 'Recording', 'video', '2.1 MB', '31 min ago', 'F021']],
  hiring: [['score-sample.png', 'Image', 'image', '77 KB', '2 hours ago', 'F005']],
};
const CHANGES = {
  lunch: [['Live', 'People get a reminder on Thursday at 10:00', 'Today 09:12', 'A person with no order gets one email. No second email follows.', 'staging'], ['Built', 'The home page shows the menu of the full week', 'Today 14:31', 'Not live yet. Pip waits for your answer about the logo.', 'local'], ['Blocked', 'Refunds from the admin page', 'Today 11:05', 'Waits on F012 Checkout by card.', 'not live yet']],
  ledger: [['Live', 'The bank export imports in one step', 'Yesterday 17:40', 'Drop the CSV file on the import page.', 'staging'], ['Built', 'Lines with no invoice show in a list', 'Today 10:02', 'Not proven yet: no person tried it.', 'local']],
  q3: [['Live', 'The new pricing page is on staging', 'Today 13:58', 'Three plans, with a switch for monthly and yearly.', 'staging']],
  hiring: [['Built', 'A CV upload stores the file', 'Yesterday 16:20', 'The score is not ready. Nox is out of usage.', 'local']],
};
const TRY = {
  lunch: [['The reminder email', 'Send a test reminder to your own address.', 'localhost:5173/admin/reminders'], ['The order deadline banner', 'Open the home page after Thursday 16:00 (use the clock switch in the admin page).', 'localhost:5173/']],
  ledger: [['Lines with no invoice', 'Open the list and check that the 3 test lines are there.', 'localhost:4000/lines']],
  q3: [['The new pricing page', 'Switch to yearly and check that the 3 prices change.', 'staging.q3-launch.test/pricing']],
  hiring: [['Upload a CV', 'Upload the sample CV from test/fixtures.', 'localhost:3000/upload']],
};
const SKILLS = [['grilling', 'The agent asks hard questions before it builds', 1, 1], ['verify', 'A second agent checks the work without seeing how it was made', 1, 1], ['simple-english', 'All text for people is in simple English', 1, 1], ['browser-qa', 'The agent tries the feature in a real browser', 1, 0], ['security-check', '7 checks for leaks before anything goes live', 1, 0], ['parallel-agents', 'Several agents work side by side without collisions', 0, 0], ['unslop', 'Removes machine-sounding text from pages and posts', 0, 0]];
const BACKUPS = [['Claude Code', '~/.claude-work'], ['Codex', '~/.codex'], ['OpenCode', '~/.opencode']];
const BELT = sheetURL([new Grid(12, 2).r(0, 0, 6, 2, '#4a4a78')], {});
