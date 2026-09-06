const fs = require('node:fs');
const cp = require('node:child_process');
const { chromium } = require('/Users/alihussain/Documents/Projects/Madhoobing-harness/madhoobing-harness-ui/node_modules/playwright');
(async () => {
  const checks = [];
  for (const p of ['AGENTS.md', '.factory/hooks/engine.mjs', '.factory/hooks/verify-reminder.mjs', '.claude/skills/impeccable/scripts/hook.mjs']) {
    fs.readFileSync(p); checks.push('read ' + p);
  }
  const probe = fs.mkdtempSync('.factory/state/B015-');
  try { fs.writeFileSync(probe + '/probe.txt', 'probe'); if (fs.readFileSync(probe + '/probe.txt', 'utf8') !== 'probe') throw Error('write read-back'); }
  finally { fs.rmSync(probe, { recursive: true }); }
  checks.push('project write and read-back');
  for (const p of ['.factory/hooks/cloud-guard.mjs', 'scripts/sst-guard.mjs']) {
    const r = cp.spawnSync(process.execPath, [p], {input: JSON.stringify({cwd:process.cwd(),tool_name:'Bash',tool_input:{command:'pwd'}}),encoding:'utf8', env:{...process.env,CLAUDE_PROJECT_DIR:process.cwd()}});
    if (r.status !== 0 || r.stdout.trim() || r.stderr.trim()) throw Error('hook failed ' + p + ' ' + r.stderr);
    checks.push('execute ' + p);
  }
  const b = await chromium.launch({headless:true});
  try { const p = await b.newPage(); await p.goto('data:text/html,<title>B015</title>'); if(await p.title() !== 'B015') throw Error('browser title'); }
  finally { await b.close(); }
  checks.push('Chromium launch, page, close');
  fs.writeFileSync('/tmp/B015-probe-result.json', JSON.stringify({passed:true,checks},null,2));
  console.log('B015_PASS');
})().catch(e => {fs.writeFileSync('/tmp/B015-probe-result.json',JSON.stringify({passed:false,error:e.message}));console.error('B015_FAIL',e.message);process.exitCode=1;});
