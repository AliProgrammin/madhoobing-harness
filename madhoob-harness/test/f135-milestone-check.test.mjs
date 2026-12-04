// F135: the milestone check - the tests of the project rules and the lines of the brief, in one command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CLI, cleanEnv, json, project } from "./_stop-hook-helpers.mjs";

// The check is a heavy check: each test gets its own heavy lock.
const lockEnv = () => ({ FACTORY_HEAVY_LOCK_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "f135-lock-")), "heavy.lock") });
const check = (dir, extra = []) => json(["milestone", "check", "M1", ...extra], { cwd: dir, env: lockEnv() });
function tests(dir, command) {
  const file = path.join(dir, ".factory/project.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^- Tests:.*$/m, `- Tests: \`${command}\``));
}
function board(dir) {
  json(["milestone", "new", "Checkout"], { cwd: dir });
  json(["ticket", "new", "Card payment", "--milestone", "M1"], { cwd: dir });
  json(["done", "F001"], { cwd: dir });
}

test("F135: a green test command passes the check, records it in the milestone, and lets the milestone fold", () => {
  const dir = project();
  board(dir);
  assert.equal(json(["milestone", "fold", "M1"], { cwd: dir }).data.error.code, "milestone-check", "no fold before a check");
  tests(dir, "echo all green");
  const r = check(dir);
  assert.equal(r.code, 0);
  assert.equal(r.data.result, "passed");
  assert.deepEqual([r.data.tests.command, r.data.tests.state, r.data.tests.exitCode], ["echo all green", "passed", 0]);
  assert.deepEqual(r.data.brief, []);
  const milestone = fs.readFileSync(path.join(dir, r.data.path), "utf8");
  assert.match(milestone, /## Milestone check\n\n- \S+ passed: tests passed \(echo all green, exit 0, \d+ s\); brief lines ok\n/);
  assert.equal(json(["milestone", "fold", "M1"], { cwd: dir }).code, 0);
});

test("F135: a red test command fails the check, exits 1, and the milestone cannot fold or close the goal", () => {
  const dir = project();
  board(dir);
  tests(dir, "echo 'not ok 3 - the receipt test'; exit 1");
  const r = spawnSync(process.execPath, [CLI, "milestone", "check", "M1"], { cwd: dir, encoding: "utf8", env: cleanEnv(lockEnv()) });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^M1 {2}milestone check failed\n/);
  assert.match(r.stdout, /the tests are red\. Fix them\. A red test can stay only when the test command of the project skips it/);
  assert.match(r.stdout, /not ok 3 - the receipt test/);
  assert.match(r.stdout, /M1 cannot fold while the check fails\./);
  assert.match(json(["milestone", "fold", "M1"], { cwd: dir }).data.error.message, /its last milestone check failed/);
  json(["goal", "continue"], { cwd: dir });
  const goal = json(["goal", "done", "the checkout"], { cwd: dir });
  assert.equal(goal.code, 2);
  assert.match(goal.data.error.message, /M1 cannot close the goal: its last milestone check failed/);
});

test("F135: a run that hits its time limit says timed out, not failed", { timeout: 60_000 }, () => {
  const dir = project();
  board(dir);
  tests(dir, "sleep 20");
  const began = Date.now();
  const r = check(dir, ["--limit", "0.05"]);
  assert.ok(Date.now() - began < 15_000);
  assert.equal(r.code, 1);
  assert.equal(r.data.result, "timed out");
  assert.equal(r.data.tests.state, "timed out");
  const out = spawnSync(process.execPath, [CLI, "milestone", "show", "M1"], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout;
  assert.match(out, /- \S+ timed out: tests timed out/);
});

test("F135: each line of the brief that the milestone serves with no done ticket or no proof is listed; no test command fails", () => {
  const dir = project();
  json(["milestone", "new", "Checkout"], { cwd: dir });
  json(["brief", "set", "Pay with a card\nGet a receipt\nSee the history"], { cwd: dir });
  json(["ticket", "new", "Card payment", "--milestone", "M1", "--serves", "R1"], { cwd: dir });
  json(["ticket", "new", "Receipt mail", "--milestone", "M1", "--serves", "R2"], { cwd: dir });
  json(["ticket", "checks", "F001", "npm test"], { cwd: dir });
  json(["done", "F001"], { cwd: dir });
  const none = check(dir);
  assert.equal(none.data.result, "failed");
  assert.equal(none.data.tests.state, "none");
  assert.deepEqual(none.data.brief, [{ line: "R2", text: "Get a receipt", why: "no done ticket" }]);
  json(["done", "F002"], { cwd: dir });
  tests(dir, "true");
  assert.deepEqual(check(dir).data.brief, [{ line: "R2", text: "Get a receipt", why: "no proof" }]);
  json(["ticket", "checks", "F002", "npm test"], { cwd: dir });
  assert.equal(check(dir).data.result, "passed");
});

/** Make M1 a milestone from before this version: no made line. */
const oldMilestone = (dir) => {
  const file = path.join(dir, ".factory/milestones/M1-checkout.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^made: .*\n/m, ""));
};

test("F135: milestone new writes made; an old milestone folds and closes the goal with one warning line, a new one is refused", () => {
  const dir = project();
  board(dir);
  assert.match(fs.readFileSync(path.join(dir, ".factory/milestones/M1-checkout.md"), "utf8"), /^made: \d+$/m);
  assert.match(json(["milestone", "fold", "M1"], { cwd: dir }).data.error.message, /^M1 cannot fold: its milestone check has not run\./);
  json(["goal", "continue"], { cwd: dir });
  assert.match(json(["goal", "done", "x"], { cwd: dir }).data.error.message, /M1 cannot close the goal: its milestone check has not run/);
  oldMilestone(dir);
  const goal = json(["goal", "done", "the checkout"], { cwd: dir });
  assert.equal(goal.code, 0);
  assert.match(goal.data.warnings[0], /^M1 is an old milestone, so goal done goes on, but its milestone check has not run\. Run it: \.\/factory milestone check M1\.$/);
  const fold = spawnSync(process.execPath, [CLI, "milestone", "fold", "M1"], { cwd: dir, encoding: "utf8", env: cleanEnv() });
  assert.equal(fold.status, 0);
  assert.match(fold.stdout, /M1 folded 1 done ticket[\s\S]*\n {2}warning: M1 is an old milestone, so fold goes on, but its milestone check has not run\./);
});

test("F135: with no test command, the check says how to fix it, holds a new milestone, and --no-tests with a reason passes the suite part", () => {
  const dir = project();
  board(dir);
  const r = spawnSync(process.execPath, [CLI, "milestone", "check", "M1"], { cwd: dir, encoding: "utf8", env: cleanEnv(lockEnv()) });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /No test command in the project rules\. Write it under Checks, or run: \.\/factory milestone check M1 --no-tests "<why>"/);
  const skipped = check(dir, ["--no-tests", "a static site with no code to test"]);
  assert.equal(skipped.code, 0);
  assert.equal(skipped.data.result, "passed");
  assert.deepEqual([skipped.data.tests.state, skipped.data.tests.reason], ["skipped", "a static site with no code to test"]);
  assert.match(fs.readFileSync(path.join(dir, skipped.data.path), "utf8"), /## No tests\n\n- \d{4}-\d{2}-\d{2} a static site with no code to test\n/);
  // The reason shows each time, and the brief lines still decide.
  const again = spawnSync(process.execPath, [CLI, "milestone", "check", "M1"], { cwd: dir, encoding: "utf8", env: cleanEnv(lockEnv()) });
  assert.equal(again.status, 0);
  assert.match(again.stdout, /no tests, and the reason is recorded: a static site with no code to test/);
  assert.equal(check(dir, ["--no-tests", ""]).code, 2);
  tests(dir, "true");
  assert.equal(check(dir, ["--no-tests", "x"]).data.error.code, "bad-args", "a project with a test command runs it");
});

test("F135: an old milestone with no test command is not held for it: the brief lines decide", () => {
  const dir = project();
  board(dir);
  oldMilestone(dir);
  const r = check(dir);
  assert.equal(r.code, 0);
  assert.equal(r.data.result, "passed");
  assert.equal(r.data.tests.state, "none");
});

test("F135: a red suite says in one line that the command does not read the list of known red checks", () => {
  const dir = project();
  board(dir);
  tests(dir, "exit 1");
  const r = spawnSync(process.execPath, [CLI, "milestone", "check", "M1"], { cwd: dir, encoding: "utf8", env: cleanEnv(lockEnv()) });
  assert.match(r.stdout, /A red test can stay only when the test command of the project skips it and "## Known red checks" of \.factory\/project\.md names it\. This command does not read that list\./);
});
