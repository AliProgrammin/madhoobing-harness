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

// verify run is the one place the CLI runs a check. The receipt it writes is what the
// reminder anchors on, so the fields the reminder validates are the ones asserted here.
function repo(t) {
  const root = project(t);
  const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('add', '-A');
  git('commit', '-qm', 'initial');
  return { root, git };
}

test('verify run executes the checks and writes a passing repository receipt', (t) => {
  const { root, git } = repo(t);
  const r = run(root, 'verify', 'run', '--label', 'M1', 'node -e 0', 'node -e "console.log(7)"');
  assert.equal(r.code, 0);
  assert.equal(r.status, 'ok');
  assert.equal(r.path, path.join('.factory', 'artifacts', 'verify-M1.json'));
  const receipt = JSON.parse(fs.readFileSync(path.join(root, r.path), 'utf8'));
  assert.equal(receipt.scope, 'repository');
  assert.equal(receipt.result, 'pass');
  assert.equal(receipt.revision, git('rev-parse', 'HEAD').stdout.trim());
  assert.equal(receipt.worktree, 'clean');
  assert.equal(receipt.attestation, 'executed');
  assert.match(receipt.environment, /node v/);
  assert.equal(receipt.checks.length, 2);
  assert.deepEqual(receipt.checks.map((c) => c.exitCode), [0, 0]);
  assert.match(receipt.checks[1].tail, /7/);
  assert.ok(Number.isFinite(Date.parse(receipt.startedAt)) && receipt.durationMs >= 0);
  assert.match(r.next, /git add .factory\/artifacts\/verify-M1.json/);
});

test('verify run records a failing check, exits 1 and names the command', (t) => {
  const { root } = repo(t);
  const r = run(root, 'verify', 'run', '--label', 'bad', 'node -e "process.exit(3)"', 'node -e 0');
  assert.equal(r.code, 1);
  assert.equal(r.status, 'fail');
  assert.deepEqual(r.failed, ['node -e "process.exit(3)"']);
  const receipt = JSON.parse(fs.readFileSync(path.join(root, '.factory/artifacts/verify-bad.json'), 'utf8'));
  assert.equal(receipt.result, 'fail');
  assert.deepEqual(receipt.checks.map((c) => c.exitCode), [3, 0]);
});

test('B054: ticket checks accepts the receipt that verify run writes, and refuses a failed one', (t) => {
  const { root } = repo(t);
  for (const scope of [['--scope', 'x'], []]) {
    const v = run(root, 'verify', 'run', ...scope, '--label', 'F001', 'node -e 0', 'node -e 1');
    assert.equal(v.code, 0);
    const r = run(root, 'ticket', 'checks', 'F001', '--receipt', v.path);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.deepEqual(r.checks, ['node -e 0', 'node -e 1']);
    assert.equal(r.receipt.exitCode, 0);
    assert.ok(Array.isArray(r.receipt.scope) && r.receipt.scope.length);
  }
  const bad = run(root, 'verify', 'run', '--label', 'F001', 'node -e "process.exit(2)"');
  assert.equal(bad.code, 1);
  assert.equal(run(root, 'ticket', 'checks', 'F001', '--receipt', '.factory/artifacts/verify-F001.json').error.code, 'bad-receipt');
});

test('verify run hashes a dirty worktree and keeps a scoped receipt scoped', (t) => {
  const { root } = repo(t);
  fs.writeFileSync(path.join(root, 'dirty.txt'), 'x\n');
  const r = run(root, 'verify', 'run', '--label', 'dirty', '--scope', 'src, test', 'node -e 0');
  assert.equal(r.code, 0);
  assert.match(r.receipt.worktree, /^[a-f0-9]{64}$/);
  assert.deepEqual(r.receipt.scope, ['src', 'test']);
  assert.match(r.next, /never moves the repository anchor/);
});

test('verify run refuses without a check and outside a repository', (t) => {
  const { root } = repo(t);
  assert.equal(run(root, 'verify', 'run').error.code, 'bad-args');
  assert.equal(run(root, 'verify', 'run', '--label', 'a b', 'node -e 0').error.code, 'bad-args');
  const bare = project(t);
  assert.equal(run(bare, 'verify', 'run', 'node -e 0').error.code, 'not-a-repository');
  assert.equal(fs.existsSync(path.join(bare, '.factory/artifacts')) && fs.readdirSync(path.join(bare, '.factory/artifacts')).some((f) => f.startsWith('verify-')), false);
});
