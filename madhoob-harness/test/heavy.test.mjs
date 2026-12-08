// M16: one heavy check at a time on one machine (F067), and the numbers that show what slows
// the agents down in factory status (F068).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, "../bin/factory.mjs");

// Each test gets its own system temp folder and its own heavy lock through the documented
// override, so a real session on this machine never waits on a test (B058).
function env(tmp, extra = {}) {
  const e = { ...process.env, TMPDIR: tmp, FACTORY_HEAVY_LOCK_FILE: path.join(tmp, "factory-heavy.lock"), ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION", "FACTORY_HEAVY_LOCK"]) if (!(k in extra)) delete e[k];
  return e;
}

function project(target = null) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "heavy-test-"));
  const tmp = path.join(base, "tmp");
  fs.mkdirSync(tmp);
  const dir = path.join(base, "app");
  const run = (args, extra) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: env(tmp, extra) });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const json = (args, extra) => {
    const r = run([...args, "--json"], extra);
    return { code: r.code, data: JSON.parse(r.stdout) };
  };
  assert.equal(spawnSync(process.execPath, [CLI, "create", dir, "--json"], { encoding: "utf8", env: env(tmp) }).status, 0);
  if (target) {
    const rel = json(["milestone", "new", "Climb"]).data.path;
    const file = path.join(dir, rel);
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: []\n", `requires: []\ntarget:\n${target}`));
    fs.writeFileSync(path.join(dir, "score.mjs"), 'import fs from "node:fs";\nconsole.log(fs.readFileSync("score.json", "utf8").trim());\n');
  }
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", "-A");
  git("commit", "-qm", "F000 initial");
  const lock = path.join(tmp, "factory-heavy.lock");
  return { dir, tmp, lock, run, json };
}

// Runs the CLI without blocking the test, so two calls can overlap.
function start(p, args, extra) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args, "--json"], { cwd: p.dir, env: env(p.tmp, extra) });
    let stdout = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.on("close", (code) => resolve({ code, data: JSON.parse(stdout) }));
  });
}

const receipt = (p, label) => JSON.parse(fs.readFileSync(path.join(p.dir, ".factory/artifacts", `verify-${label}.json`), "utf8"));

// A pid that no process has now: a child that already exited.
function deadPid() {
  const r = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
  return Number(r.stdout);
}

// ─────────────────────────────────────────── F067: one heavy check at a time

test("F067: a heavy check started inside a heavy check does not wait for its own parent", () => {
  const p = project();
  // The full test suite runs under verify run --heavy and starts target run and verify run
  // --heavy itself. Waiting for the parent's lock would hang it for ever.
  const inner = `node ${JSON.stringify(CLI)} verify run --heavy --label inner --json "true"`;
  const began = Date.now();
  const r = spawnSync(process.execPath, [CLI, "verify", "run", "--heavy", "--label", "outer", "--json", inner], { cwd: p.dir, encoding: "utf8", env: env(p.tmp), timeout: 20_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(Date.now() - began < 15_000, "the nested run waited for its parent");
  assert.equal(receipt(p, "inner").lockWaitMs, 0);
  assert.equal(fs.existsSync(p.lock), false, "the lock is gone after the outer run");
});

test("F067: two parallel verify run --heavy calls run one after the other and the second records its wait", async () => {
  const p = project();
  const began = Date.now();
  const [a, b] = await Promise.all([
    start(p, ["verify", "run", "--heavy", "--label", "a", "sleep 2"]),
    start(p, ["verify", "run", "--heavy", "--label", "b", "sleep 2"]),
  ]);
  const took = Date.now() - began;
  assert.equal(a.code, 0);
  assert.equal(b.code, 0);
  assert.ok(took >= 3800, `two heavy checks of 2 s took ${took} ms, so they overlapped`);
  const waits = [receipt(p, "a"), receipt(p, "b")].map((r) => r.lockWaitMs).sort((x, y) => x - y);
  assert.ok(waits[0] < 1000, `the first caller did not wait: ${waits[0]} ms`);
  assert.ok(waits[1] >= 1500 && waits[1] < 4000, `the second caller waited about 2 s: ${waits[1]} ms`);
  assert.equal(receipt(p, "a").heavy, true);
  assert.ok(!fs.existsSync(p.lock), "the lock is gone after both runs");
});

test("F073: heavy: 2 in .factory/config lets two heavy checks run at one time, and a third waits", async () => {
  const p = project();
  fs.appendFileSync(path.join(p.dir, ".factory/config"), "heavy: 2\n");
  const began = Date.now();
  const [a, b, c] = await Promise.all(["a", "b", "c"].map((l) => start(p, ["verify", "run", "--heavy", "--label", l, "sleep 2"])));
  const took = Date.now() - began;
  assert.deepEqual([a.code, b.code, c.code], [0, 0, 0]);
  const waits = ["a", "b", "c"].map((l) => receipt(p, l).lockWaitMs).sort((x, y) => x - y);
  assert.ok(waits[1] < 1000, `two callers ran at once: ${waits} ms`);
  assert.ok(waits[2] >= 1500, `the third caller waited: ${waits[2]} ms`);
  assert.ok(took < 5800, `three checks of 2 s with 2 places took ${took} ms`);
  assert.ok(!fs.existsSync(p.lock) && !fs.existsSync(p.lock.replace(/\.lock$/, "-2.lock")), "both locks are gone");
});

test("F073: FACTORY_HEAVY overrides the config on one machine, and a bad value is refused", async () => {
  const p = project();
  fs.appendFileSync(path.join(p.dir, ".factory/config"), "heavy: 3\n");
  const [a, b] = await Promise.all(["a", "b"].map((l) => start(p, ["verify", "run", "--heavy", "--label", l, "sleep 2"], { FACTORY_HEAVY: "1" })));
  assert.deepEqual([a.code, b.code], [0, 0]);
  assert.ok(Math.max(receipt(p, "a").lockWaitMs, receipt(p, "b").lockWaitMs) >= 1500, "FACTORY_HEAVY=1 kept one place");
  const bad = p.run(["verify", "run", "--heavy", "--label", "bad", "--json", "true"], { FACTORY_HEAVY: "two" });
  assert.notEqual(bad.code, 0);
  assert.match(bad.stdout, /bad-config/);
});

test("F067: without --heavy, verify run never waits for the lock", () => {
  const p = project();
  // A live holder: this test process.
  fs.writeFileSync(p.lock, JSON.stringify({ pid: process.pid, nonce: "other" }));
  const began = Date.now();
  const r = p.json(["verify", "run", "--label", "light", "true"]);
  assert.equal(r.code, 0);
  assert.ok(Date.now() - began < 3000);
  assert.equal(receipt(p, "light").lockWaitMs, 0);
  assert.equal(receipt(p, "light").heavy, false);
  assert.ok(fs.existsSync(p.lock), "a light run leaves another holder's lock alone");
});

test("F067: a lock left by a dead process is freed", () => {
  const p = project();
  fs.writeFileSync(p.lock, JSON.stringify({ pid: deadPid(), nonce: "dead" }));
  const began = Date.now();
  const r = p.json(["verify", "run", "--heavy", "--label", "after-crash", "true"]);
  assert.equal(r.code, 0);
  assert.ok(Date.now() - began < 3000, "it did not wait for a dead holder");
  assert.ok(!fs.existsSync(p.lock));
});

test("F067: a heavy run releases the lock only while it still owns it (D036)", () => {
  const p = project();
  // The check replaces the lock with one a live process holds.
  const foreign = JSON.stringify({ pid: process.pid, nonce: "foreign" });
  fs.writeFileSync(path.join(p.dir, "steal.mjs"), `import fs from "node:fs";\nfs.writeFileSync(${JSON.stringify(p.lock)}, ${JSON.stringify(foreign)});\n`);
  const r = p.json(["verify", "run", "--heavy", "--label", "stolen", "node steal.mjs"]);
  assert.equal(r.code, 0);
  assert.equal(fs.readFileSync(p.lock, "utf8"), foreign, "the other holder's lock stays");
});

test("F067: target run takes the same lock and its ledger line records the wait", async () => {
  const p = project("  command: node score.mjs\n  threshold: 0.9\n");
  fs.writeFileSync(path.join(p.dir, "score.json"), JSON.stringify({ score: 0.5 }));
  const heavy = start(p, ["verify", "run", "--heavy", "--label", "first", "sleep 2"]);
  // Let the heavy run take the lock first.
  for (let i = 0; i < 100 && !fs.existsSync(p.lock); i++) await new Promise((r) => setTimeout(r, 20));
  assert.ok(fs.existsSync(p.lock));
  const climb = await start(p, ["target", "run", "M1"]);
  assert.equal(climb.code, 0);
  assert.equal((await heavy).code, 0);
  const line = JSON.parse(fs.readFileSync(path.join(p.dir, ".factory/targets/M1.jsonl"), "utf8").trim());
  assert.ok(line.lockWaitMs >= 1000, `the target run waited for the heavy check: ${line.lockWaitMs} ms`);
});

// ─────────────────────────────────────────── B058: one lock per machine, whatever TMPDIR says

test("B058: two verify run --heavy calls with different TMPDIR values run one after the other", async () => {
  const p = project();
  const other = path.join(path.dirname(p.tmp), "other-tmp");
  fs.mkdirSync(other);
  const began = Date.now();
  const [a, b] = await Promise.all([
    start(p, ["verify", "run", "--heavy", "--label", "ta", "sleep 2"]),
    start(p, ["verify", "run", "--heavy", "--label", "tb", "sleep 2"], { TMPDIR: other }),
  ]);
  const took = Date.now() - began;
  assert.equal(a.code, 0);
  assert.equal(b.code, 0);
  assert.ok(took >= 3800, `two heavy checks of 2 s with two TMPDIR values took ${took} ms, so they overlapped`);
  const waits = [receipt(p, "ta"), receipt(p, "tb")].map((r) => r.lockWaitMs).sort((x, y) => x - y);
  assert.ok(waits[1] >= 1500, `the second caller waited: ${waits[1]} ms`);
  assert.ok(!fs.existsSync(path.join(other, "factory-heavy.lock")), "no lock in the second TMPDIR");
});

test("B058: without the override the lock is one file for the user, outside TMPDIR", (t) => {
  if (process.platform === "win32") return t.skip("the fixed path is for macOS and Linux");
  const fixed = `/tmp/factory-heavy-${process.getuid()}.lock`;
  // The suite can run inside a heavy check that holds the real lock: the child then sees its
  // parent's lock through FACTORY_HEAVY_LOCK. A real session that holds it is not waited for.
  // Only then: outside a heavy check this test would take the real lock, and a real session
  // would wait on a test (B070, the test audit).
  if (!process.env.FACTORY_HEAVY_LOCK) return t.skip("runs only inside verify run --heavy, which holds the real lock");
  const p = project();
  const e = env(p.tmp, { FACTORY_HEAVY_LOCK: process.env.FACTORY_HEAVY_LOCK || "" });
  delete e.FACTORY_HEAVY_LOCK_FILE;
  if (!e.FACTORY_HEAVY_LOCK) delete e.FACTORY_HEAVY_LOCK;
  const check = `test -f ${fixed} && test ! -e "$TMPDIR/factory-heavy.lock"`;
  const r = spawnSync(process.execPath, [CLI, "verify", "run", "--heavy", "--label", "fixed", "--json", check], { cwd: p.dir, encoding: "utf8", env: e, timeout: 60_000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(receipt(p, "fixed").result, "pass");
});

test("B058: help names the lock location and the override", () => {
  const r = spawnSync(process.execPath, [CLI, "help", "verify"], { encoding: "utf8" });
  assert.match(r.stdout, /\/tmp\/factory-heavy-<uid>\.lock/);
  assert.match(r.stdout, /FACTORY_HEAVY_LOCK_FILE/);
});

// ─────────────────────────────────────────── F068: blocker numbers in status

test("F068: status --json sums the lock wait and check time, names the slowest and the red repeats", () => {
  const p = project("  command: node score.mjs\n  threshold: 0.9\n  plateau: 1\n");
  const art = path.join(p.dir, ".factory/artifacts");
  fs.mkdirSync(art, { recursive: true });
  const write = (label, lockWaitMs, checks) =>
    fs.writeFileSync(path.join(art, `verify-${label}.json`), JSON.stringify({
      scope: "repository", result: checks.some((c) => c.exitCode) ? "fail" : "pass", heavy: lockWaitMs > 0, lockWaitMs,
      durationMs: checks.reduce((s, c) => s + c.durationMs, 0), checks: checks.map((c) => ({ ...c, tail: "" })), attestation: "executed",
    }));
  write("one", 1000, [{ command: "npm test", exitCode: 1, durationMs: 5000 }, { command: "npm run lint", exitCode: 0, durationMs: 1000 }]);
  write("two", 2500, [{ command: "npm test", exitCode: 1, durationMs: 7000 }]);
  write("three", 0, [{ command: "npm test", exitCode: 0, durationMs: 6000 }, { command: "npm run build", exitCode: 0, durationMs: 9000 }]);
  // Two runs with no new best and plateau 1: the target stops at a plateau.
  fs.writeFileSync(path.join(p.dir, "score.json"), JSON.stringify({ score: 0.5 }));
  assert.equal(p.json(["target", "run", "M1"]).code, 0);
  assert.equal(p.json(["target", "run", "M1"]).code, 0);
  p.json(["ticket", "new", "Needs the user", "--milestone", "M1"]);
  assert.equal(p.json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which colour? - default: blue"]).code, 0);
  assert.equal(p.json(["session", "limited", "--session", "s1"]).code, 0);

  const r = p.json(["status"]);
  assert.equal(r.code, 0);
  const b = r.data.blockers;
  assert.equal(b.receipts, 3);
  assert.equal(b.checkMs, 28000);
  assert.ok(b.lockWaitMs >= 3500 && b.lockWaitMs < 4500, `receipts wait 3500 ms plus two short target waits: ${b.lockWaitMs}`);
  assert.deepEqual(b.slowest, { command: "npm run build", durationMs: 9000, receipt: ".factory/artifacts/verify-three.json" });
  assert.deepEqual(b.red, [{ command: "npm test", red: 2, runs: 3 }]);
  assert.equal(b.waiting, 2, "the ticket wait and the target plateau");
  assert.equal(b.limited, 1);
  assert.deepEqual(b.targets, [{ item: "M1", state: "plateau", best: 0.5, threshold: 0.9, runs: 2 }]);

  const text = p.run(["status"]).stdout;
  assert.match(text, /heavy lock wait/);
  assert.match(text, /slowest check: 9\.0 s +npm run build/);
  assert.match(text, /npm test +red 2 of 3 runs/);
  assert.match(text, /M1 +plateau/);
});

test("F068: status with no receipts and no target reports zeros and no slowest check", () => {
  const p = project();
  const b = p.json(["status"]).data.blockers;
  assert.deepEqual(b, { receipts: 0, lockWaitMs: 0, checkMs: 0, slowest: null, red: [], waiting: 0, limited: 0, targets: [] });
});
