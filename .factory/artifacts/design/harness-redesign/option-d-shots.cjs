// Headless screenshots and a click pass for option-d-arcade.html.
// Usage: node option-d-shots.cjs [shots|clicks|all] [width] [height]
const path = require('path');
const { chromium } = require('/Users/alihussain/Documents/Projects/Madhoobing-harness/madhoobing-harness-ui/node_modules/playwright');
const dir = __dirname, file = 'file://' + path.join(dir, 'option-d-arcade.html');
const mode = process.argv[2] || 'all', W = +process.argv[3] || 1440, H = +process.argv[4] || 900;
const sfx = W === 1440 ? '' : '-' + W;

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.goto(file); await page.waitForTimeout(700);
    return page;
  };
  const shot = async (page, name) => { await page.waitForTimeout(450); await page.screenshot({ path: path.join(dir, `option-d-${name}${sfx}.png`) }); console.log('shot', name + sfx); };
  const click = (page, sel) => page.click(sel, { timeout: 3000 });

  if (mode !== 'clicks') {
    let p = await open();
    await shot(p, 'world');
    if (W === 1440) {
      await p.evaluate(() => {
        const d = document.createElement('div'); d.id = 'sprsheet';
        d.style.cssText = 'position:fixed;inset:0;z-index:999;background:#141422;padding:28px 36px;display:grid;grid-template-columns:150px repeat(6,1fr);gap:14px 8px;align-items:end;justify-items:center;font:14px Geist,sans-serif;color:#eeedf8';
        d.innerHTML = '<span></span>' + Object.keys(STATE).map(s => `<b style="color:${STATE[s].color}">${STATE[s].word}</b>`).join('') + AGENTS.map(a => `<b style="justify-self:start;color:${a.color}">${a.name}, ${a.tool}</b>` + Object.keys(STATE).map(s => spr(a, 4, s)).join('')).join('');
        document.body.append(d);
      });
      await shot(p, 'sprites');
      await p.evaluate(() => document.getElementById('sprsheet').remove());
    }
    await click(p, '.actor[data-id=pip]'); await shot(p, 'agent-needs-you');
    await p.keyboard.press('Meta+1'); await shot(p, 'board');
    await click(p, '[data-a="mock|board|loading"]'); await shot(p, 'board-loading');
    await click(p, '[data-a="mock|board|empty"]'); await shot(p, 'board-empty');
    await click(p, '[data-a="mock|board|error"]'); await shot(p, 'board-error');
    await click(p, '[data-a="mock|board|live"]'); await click(p, '[data-a="bview|cols"]'); await shot(p, 'board-columns');
    await click(p, '[data-a="bview|list"]'); await click(p, '.trow[data-a="ticket|F014"]'); await shot(p, 'ticket');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    await click(p, '.tlines a[data-a="diff|src/pages/Home.tsx"]'); await shot(p, 'files-diff');
    await click(p, '[data-a="dlayout|side"]'); await shot(p, 'files-side-by-side');
    await click(p, '[data-a="wide"]'); await click(p, '[data-a="fmode|file"]'); await shot(p, 'files-editor');
    await p.keyboard.press('Meta+4'); await shot(p, 'browser');
    await p.keyboard.press('Meta+5'); await click(p, '.art'); await shot(p, 'artifacts');
    await p.keyboard.press('Meta+6'); await shot(p, 'source-control');
    await p.keyboard.press('Meta+7'); await shot(p, 'what-changed');
    await p.keyboard.press('Meta+8'); await shot(p, 'try-it');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Meta+k'); await shot(p, 'command-line');
    await p.keyboard.type('logo'); await shot(p, 'command-line-search');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Meta+j'); await shot(p, 'queue');
    await p.keyboard.press('Meta+j'); await shot(p, 'queue-plan');
    await p.keyboard.press('Meta+j'); await shot(p, 'queue-try');
    await p.keyboard.press('2'); await shot(p, 'quest-complete');
    await p.close();

    p = await open();
    await click(p, '[data-a="project|ledger"]'); await click(p, '.need [data-a="nact|n2|0"]'); await shot(p, 'review');
    await click(p, '[data-a="mock|review|loading"]'); await shot(p, 'review-loading');
    await click(p, '[data-a="mock|review|empty"]'); await shot(p, 'review-empty');
    await click(p, '[data-a="mock|review|error"]'); await shot(p, 'review-error');
    await click(p, '[data-a="mock|review|live"]'); await p.keyboard.press('Escape');
    await click(p, '[data-a="project|hiring"]'); await shot(p, 'agent-usage-limit');
    await click(p, '[data-a="newmenu"]'); await click(p, '[data-a="dlg|new|new"]'); await shot(p, 'new-project');
    await p.keyboard.press('Escape');
    await click(p, '[data-a="dlg|skills"]'); await shot(p, 'skills'); await p.keyboard.press('Escape');
    await click(p, '[data-a="dlg|backups"]'); await shot(p, 'backups'); await p.keyboard.press('Escape');
    await click(p, '[data-a="dlg|update"]'); await click(p, '[data-a="upd|see"]'); await shot(p, 'harness-update'); await p.keyboard.press('Escape');
    await click(p, '[data-a="projmenu"]'); await shot(p, 'project-menu'); await click(p, '[data-a="dlg|remove"]'); await shot(p, 'remove-project'); await p.keyboard.press('Escape');
    await click(p, '[data-a="settings"]'); await shot(p, 'settings');
    await click(p, '[data-a="theme|light"]'); await p.keyboard.press('Escape'); await click(p, '[data-a="project|lunch"]'); await p.keyboard.press('Meta+2'); await shot(p, 'light-theme');
    await p.close();
  }

  if (mode !== 'shots') {
    const p = await open(); let n = 0;
    const step = async (label, fn) => { try { await fn(); n++; await p.waitForTimeout(120); } catch (e) { errors.push(`step "${label}": ${e.message.split('\n')[0]}`); } };
    for (const pr of ['lunch', 'ledger', 'q3', 'hiring']) {
      await step('project ' + pr, () => click(p, `[data-a="project|${pr}"]`));
      for (let i = 1; i <= 8; i++) { await step(`${pr} sheet ${i}`, () => p.keyboard.press('Meta+' + i)); await step(`${pr} sheet ${i} overflow`, async () => { const o = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth); if (o) throw new Error('page scrolls sideways'); }); }
      await step('wide', () => click(p, '[data-a="wide"]')); await step('pin', () => click(p, '[data-a="pin"]')); await step('unpin', () => click(p, '[data-a="pin"]')); await step('unwide', () => click(p, '[data-a="wide"]'));
      await step('esc', () => p.keyboard.press('Escape'));
    }
    await step('place memory', async () => {
      await click(p, '[data-a="project|lunch"]'); await click(p, '[data-a="agent|moth"]'); await p.keyboard.press('Meta+2');
      await click(p, '[data-a="project|q3"]'); await click(p, '[data-a="project|lunch"]');
      const ok = await p.evaluate(() => S.agent === 'moth' && S.sheet === 'files'); if (!ok) throw new Error('project did not restore its agent and sheet');
    });
    await step('esc', () => p.keyboard.press('Escape'));
    for (const d of ['skills', 'backups', 'update']) { await step('dialog ' + d, () => click(p, `.rutil [data-a="dlg|${d}"]`)); await step('close ' + d, () => click(p, '#dlg [data-a="closedlg"]')); }
    for (const m of ['new', 'adopt', 'scan']) { await step('new menu', () => click(p, '[data-a="newmenu"]')); await step('dialog ' + m, () => click(p, `[data-a="dlg|new|${m}"]`)); await step('close', () => click(p, '#dlg .dh [data-a="closedlg"]')); }
    await step('create project', async () => { await click(p, '[data-a="newmenu"]'); await click(p, '[data-a="dlg|new|new"]'); await p.fill('#dlg [name=name]', 'Q4 Plan'); await click(p, '#dlg .df .pri'); await p.waitForSelector('text=No agent in q4-plan yet'); });
    await step('board empty for new project', async () => { await p.keyboard.press('Meta+1'); await p.waitForSelector('#sheet >> text=No tickets yet'); await p.keyboard.press('Escape'); });
    await step('start agent', async () => { await click(p, '[data-a="start|Codex"]'); await p.waitForSelector('.ahead'); });
    await step('remove project', async () => { await click(p, '[data-a="projmenu"]'); await click(p, '[data-a="dlg|remove"]'); await click(p, '[data-a="forget"]'); });
    await step('settings', async () => { await click(p, '[data-a="settings"]'); await click(p, '[data-a="pages|default"]'); await click(p, '[data-a="theme|light"]'); await click(p, '[data-a="theme|night"]'); await click(p, '#pop [data-a="dlg|keys"]'); await click(p, '#dlg [data-a="closedlg"]'); });
    await step('world actor', async () => { await click(p, '[data-a="home"]'); await click(p, '.actor[data-id=moth]'); await p.waitForSelector('.ahead'); });
    await step('mock state', async () => { for (const s of ['works', 'thinks', 'stuck', 'asks', 'sleeps', 'limit']) await p.selectOption('.mock select', s); await p.selectOption('.mock select', 'works'); });
    await step('terminal message', async () => { await p.fill('.tin input', 'run the tests again'); await p.keyboard.press('Enter'); await p.waitForSelector('text=run the tests again'); });
    await step('terminal links', async () => { await click(p, '.tlines a[data-a^="ticket"]'); await p.waitForSelector('#sheet.open'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await click(p, '.tlines a[data-a^="diff"]'); await p.waitForSelector('.code'); await p.keyboard.press('Escape'); });
    await step('files tabs', async () => { await p.keyboard.press('Meta+2'); for (const t of ['search', 'changes', 'files']) await click(p, `[data-a="ftab|${t}"]`); await click(p, '[data-a="filemenu"]'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); });
    await step('source control commit', async () => { await p.keyboard.press('Meta+6'); await click(p, '[data-a="stageall|1"]'); await p.fill('#sheet textarea[name=t]', 'F014 week menu'); await click(p, '#sheet form .pri'); await p.keyboard.press('Escape'); });
    await step('palette run', async () => { await p.keyboard.press('Meta+k'); await p.keyboard.type('byte'); await p.keyboard.press('Enter'); const ok = await p.evaluate(() => S.agent === 'byte'); if (!ok) throw new Error('palette did not open Byte'); });
    await step('plan approve from card', async () => { await p.keyboard.press('1'); await p.waitForSelector('.plan'); await click(p, '[data-a="pick|0|1"]'); await click(p, '[data-a="approveplan"]'); const ok = await p.evaluate(() => PLAN.status === 'ok' && NEEDS.length === 2 && S.sheet === null); if (!ok) throw new Error('plan approve did not finish'); });
    await step('queue to empty', async () => {
      await p.keyboard.press('Meta+j'); await p.keyboard.press('2'); await p.waitForTimeout(200); await p.keyboard.press('2'); await p.waitForSelector('text=The queue is empty');
      const ok = await p.evaluate(() => NEEDS.length === 0 && document.querySelector('.pbanner')); if (!ok) throw new Error('queue did not empty or no celebration');
    });
    await step('esc queue', () => p.keyboard.press('Escape'));
    await step('limit backup', async () => { await click(p, '[data-a="project|hiring"]'); await click(p, '[data-a^="backupnow"]'); await p.waitForSelector('.ahead'); });
    console.log('click pass steps ok:', n);
    await p.close();
  }
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
  await browser.close();
})();
