// Screenshots and a click pass for option-e-mono.html. Headless only.
import { createRequire } from 'node:module';
const require = createRequire('/Users/alihussain/Documents/Projects/Madhoobing-harness/madhoobing-harness-ui/package.json');
const { chromium } = require('playwright');
const dir = new URL('.', import.meta.url).pathname;
const url = 'file://' + dir + 'option-e-mono.html';
const only = process.argv[2];
const errors = [];
const browser = await chromium.launch({ headless: true });

async function fresh(w = 1440, h = 900, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForTimeout(700);
  return page;
}
const shot = async (page, name) => { await page.waitForTimeout(450); await page.screenshot({ path: `${dir}option-e-${name}.png` }); console.log('shot', name); };
const act = (page, a, arg) => page.click(arg ? `[data-act="${a}"][data-arg="${arg}"]` : `[data-act="${a}"]`);

const scenes = {
  async world() { const p = await fresh(); await shot(p, 'world'); },
  async agent() { const p = await fresh(); await act(p, 'agent', 'kettle'); await shot(p, 'agent-needs-you'); },
  async board() { const p = await fresh(); await act(p, 'agent', 'kettle'); await p.keyboard.press('1'); await shot(p, 'board');
    await act(p, 'ticket', 'F011'); await shot(p, 'ticket');
    await act(p, 'approveTicket', 'F011'); await p.waitForTimeout(500); await shot(p, 'quest-complete');
    for (const m of ['loading', 'empty', 'error']) { await act(p, 'bmock', m); await shot(p, 'board-' + m); }
    await act(p, 'bmock', 'live'); await act(p, 'bview', 'cols'); await shot(p, 'board-columns'); },
  async review() { const p = await fresh(); await act(p, 'agent', 'kettle'); await act(p, 'answer', 'n1:0'); await shot(p, 'plan-card');
    await act(p, 'answer', 'n2:0'); await shot(p, 'review');
    for (const m of ['loading', 'empty', 'error']) { await act(p, 'rmock', m); await shot(p, 'review-' + m); } },
  async files() { const p = await fresh(); await act(p, 'agent', 'kettle'); await p.click('.term [data-act="file"]'); await shot(p, 'files-diff');
    await act(p, 'fmode', 'code'); await shot(p, 'files-editor'); },
  async sheets() { const p = await fresh(); await act(p, 'agent', 'kettle');
    for (const [k, n] of [['4', 'browser'], ['5', 'artifacts'], ['6', 'source'], ['7', 'what-changed'], ['8', 'try-it']]) { await p.keyboard.press(k); await shot(p, n); } },
  async command() { const p = await fresh(); await act(p, 'agent', 'kettle'); await p.keyboard.press('Control+k'); await shot(p, 'command-line');
    await p.keyboard.type('bo'); await shot(p, 'command-line-typed'); },
  async queue() { const p = await fresh(); await act(p, 'agent', 'kettle'); await p.keyboard.press('n'); await shot(p, 'queue');
    await p.keyboard.press('1'); await p.keyboard.press('1'); await p.keyboard.press('2'); await shot(p, 'queue-empty'); },
  async dialogs() { const p = await fresh(); await act(p, 'project', 'ledger');
    for (const d of ['new', 'folder', 'skills', 'backup']) { await act(p, 'dialog', d); if (d === 'folder') await act(p, 'scan'); await shot(p, 'dialog-' + d); await p.keyboard.press('Escape'); }
    await act(p, 'menu'); await shot(p, 'project-menu'); await p.click('.pop [data-arg="update"]'); await shot(p, 'dialog-update'); await p.keyboard.press('Escape');
    await act(p, 'menu'); await p.click('.pop [data-arg="remove"]'); await shot(p, 'dialog-remove'); await p.keyboard.press('Escape'); },
  async small() { const p = await fresh(1100, 700); await shot(p, 'world-1100'); await act(p, 'agent', 'kettle'); await shot(p, 'agent-1100'); await p.keyboard.press('1'); await shot(p, 'board-1100'); await p.keyboard.press('3'); await shot(p, 'review-1100'); },
  async light() { const p = await fresh(); await act(p, 'theme', 'light'); await shot(p, 'light-world'); await act(p, 'agent', 'kettle'); await p.keyboard.press('2'); await shot(p, 'light-agent'); },
  // Click pass: each sheet, each dialog, each project, each agent, the queue, the command line.
  async clicks() {
    const p = await fresh();
    for (const id of ['lunch', 'ledger', 'invoice', 'notes']) await act(p, 'project', id);
    for (const id of ['kettle', 'fern']) { await act(p, 'project', 'lunch'); await act(p, 'agent', id); }
    for (const s of ['board', 'files', 'review', 'browser', 'artifacts', 'source', 'changes', 'tryit']) { await p.click(`#edge [data-arg="${s}"]`); if (!(await p.isVisible('#sheet'))) errors.push('sheet did not open: ' + s); await act(p, 'wide'); await act(p, 'wide'); }
    await act(p, 'pin'); await act(p, 'project', 'ledger'); if (!(await p.isVisible('#sheet'))) errors.push('pinned sheet closed on project switch'); await act(p, 'pin');
    await p.keyboard.press('Escape'); if (await p.isVisible('#sheet')) errors.push('Esc did not close the sheet');
    // memory: lunch remembers Fern and the Files sheet
    await act(p, 'project', 'lunch'); await act(p, 'agent', 'fern'); await p.keyboard.press('2'); await act(p, 'project', 'notes'); await act(p, 'project', 'lunch');
    if (!(await p.isVisible('#sheet[aria-label="Files"]')) || !(await p.isVisible('.agent-row.on:has-text("Fern")'))) errors.push('project did not remember its agent and sheet');
    await p.keyboard.press('Escape');
    for (const d of ['new', 'folder', 'skills', 'backup', 'update', 'remove']) { if (d === 'update' || d === 'remove') { await act(p, 'menu'); await p.click(`.pop [data-arg="${d}"]`); } else await act(p, 'dialog', d); if (!(await p.isVisible('.dlg'))) errors.push('dialog did not open: ' + d); await p.keyboard.press('Escape'); }
    await act(p, 'dialog', 'new'); await p.fill('#np-name', 'q4 plan'); await act(p, 'npCreate'); if (!(await p.isVisible('.proj-name:has-text("q4-plan")'))) errors.push('new project not in rail');
    await act(p, 'startmenu'); await act(p, 'start', 'Codex'); if (!(await p.isVisible('.ahead:has-text("Pebble")'))) errors.push('agent did not start');
    await p.fill('#tin', 'take the next ticket'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
    await act(p, 'theme', 'light'); await act(p, 'theme', 'dark'); await act(p, 'pagesin', 'browser'); await act(p, 'pagesin', 'harness');
    await act(p, 'home'); await p.click('.ch[data-arg="wisp"]'); if (!(await p.isVisible('.ahead:has-text("Wisp")'))) errors.push('map click did not open the agent');
    await p.keyboard.press('Control+k'); await p.keyboard.type('otto'); await p.keyboard.press('Enter'); if (!(await p.isVisible('.ahead:has-text("Otto")'))) errors.push('command line did not open Otto');
    await p.click('.card [data-arg="n5:0"]'); if (!(await p.isVisible('#sheet[aria-label="Try it yourself"]'))) errors.push('try card did not open the sheet');
    await p.click('#sheet [data-arg="n5:1"]'); if ((await p.textContent('#sc-t b')).trim() !== '7') errors.push('It works did not prove the ticket');
    await act(p, 'project', 'lunch'); await act(p, 'agent', 'kettle'); await p.fill('.card .field', 'Stripe hosted, and keep Apple Pay'); await p.keyboard.press('Enter');
    await p.click('.card [data-arg="n2:0"]'); await act(p, 'ropt', 'q1:0'); await act(p, 'ropt', 'q2:1'); await act(p, 'rapprove');
    if (await p.isVisible('.card')) errors.push('card still shows after all answers');
    await p.keyboard.press('n'); await p.keyboard.press('n'); await p.keyboard.press('1'); await p.keyboard.press('1');
    const left = await p.textContent('.qchip .n'); if (left.trim() !== '0') errors.push('queue not empty at the end: ' + left);
    await p.keyboard.press('Escape'); await p.keyboard.press('w');
    console.log('click pass done');
  }
};
for (const [name, fn] of Object.entries(scenes)) if (!only || only.split(',').includes(name)) await fn();
await browser.close();
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
process.exit(errors.length ? 1 : 0);
