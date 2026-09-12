import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/factory.mjs', import.meta.url));
function run(cwd, ...args) {
  const r = spawnSync(process.execPath, [cli, ...args, '--json'], { cwd, encoding: 'utf8' });
  return { code: r.status, ...JSON.parse(r.stdout) };
}
function project(t) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-proof-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const root = path.join(scratch, 'app');
  assert.equal(run(scratch, 'create', root).code, 0);
  assert.equal(run(root, 'ticket', 'new', 'Check proof').code, 0);
  return root;
}

test('review hint keeps normal review separate from blind boundaries', (t) => {
  const root = project(t);
  run(root, 'ticket', 'move', 'F001', 'in-review');
  const next = run(root, 'next', '--peek');
  assert.match(next.hint, /Low risk: check it yourself/);
  assert.match(next.hint, /Normal risk: green checks and one review/);
  assert.match(next.hint, /blind verification only at a milestone end, before a push, or for high risk/);
});

test('legacy checks remain readable and a comma stays inside its command', (t) => {
  const root = project(t);
  const r = run(root, 'ticket', 'checks', 'F001', 'node -e "console.log(1,2)"');
  assert.equal(r.code, 0);
  assert.deepEqual(r.checks, ['node -e "console.log(1,2)"']);
  assert.match(run(root, 'ticket', 'show', 'F001').contents, /green:/);
});

test('a receipt preserves the tested revision, scope, environment and timing without running it', (t) => {
  const root = project(t);
  const receipt = { revision: 'a'.repeat(40), worktree: 'b'.repeat(64), scope: ['src/feature'],
    environment: 'node test fixture', command: 'touch MUST-NOT-EXIST', exitCode: 0,
    startedAt: '2026-09-12T09:00:00.000Z', durationMs: 12 };
  const file = path.join(root, 'receipt.json');
  fs.writeFileSync(file, JSON.stringify(receipt));
  const result = run(root, 'ticket', 'checks', 'F001', '--receipt', file);
  assert.equal(result.code, 0);
  assert.equal(result.attestation, 'caller-reported');
  assert.deepEqual(result.receipt, receipt);
  assert.equal(fs.existsSync(path.join(root, 'MUST-NOT-EXIST')), false);
  assert.match(run(root, 'ticket', 'show', 'F001').contents, /## Check receipts/);
  for (const invalid of [{ ...receipt, exitCode: 1 }, { ...receipt, scope: [] }, { ...receipt, durationMs: -1 }, { ...receipt, worktree: '' }, null]) {
    fs.writeFileSync(file, JSON.stringify(invalid));
    assert.equal(run(root, 'ticket', 'checks', 'F001', '--receipt', file).error.code, 'bad-receipt');
  }
});
