// M16: a milestone can carry a measured target. `factory target run` stores each score in a
// ledger, the stop engine pushes while the target is not met, and the climb stops by itself
// at a plateau, a run cap or a changed target, and names a case that broke (F064, F065).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, "../bin/factory.mjs");

// target run takes the heavy lock. This file has a lock of its own, so a real session on this
// machine never waits on these tests and they never wait on it (B058).
const LOCK = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "target-lock-")), "factory-heavy.lock");

function cleanEnv(extra = {}) {
  const env = { ...process.env, FACTORY_HEAVY_LOCK_FILE: LOCK, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) if (!(k in extra)) delete env[k];
  return env;
}

function run(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: opts.cwd, encoding: "utf8", env: cleanEnv(opts.env) });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function json(args, opts = {}) {
  const r = run([...args, "--json"], opts);
  return { code: r.code, data: JSON.parse(r.stdout) };
}

const as = (id) => ({ env: { FACTORY_SESSION: id } });

let goldenClimbBase = null;
// A project in git, with milestone M1. The score command prints whatever score.json holds,
// so each test says the score of the next run.
function climb(target = "  command: node score.mjs\n  threshold: 0.9\n") {
  if (!goldenClimbBase) {
    const base = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "target-golden-")), "app");
    assert.equal(json(["create", base]).code, 0);
    const rel = json(["milestone", "new", "Climb"], { cwd: base }).data.path;
    // F135: a milestone of this version holds goal done until its check passes. These tests are
    // about the target, so the milestone is from before that version.
    fs.writeFileSync(path.join(base, rel), fs.readFileSync(path.join(base, rel), "utf8").replace(/^made: .*\n/m, ""));
    fs.writeFileSync(path.join(base, ".factory/config"), fs.readFileSync(path.join(base, ".factory/config"), "utf8").replace(/^checks-from:.*\n/m, ""));
    fs.writeFileSync(path.join(base, "score.mjs"), 'import fs from "node:fs";\nconsole.log("building...");\nconsole.log(fs.readFileSync("score.json", "utf8").trim());\n');
    const gg = (...a) => execFileSync("git", a, { cwd: base, stdio: "pipe", encoding: "utf8" });
    gg("init", "-q", "-b", "main");
    gg("config", "user.email", "test@example.com");
    gg("config", "user.name", "Test");
    goldenClimbBase = { base, rel };
    process.on("exit", () => fs.rmSync(path.dirname(base), { recursive: true, force: true }));
  }
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "target-test-")), "app");
  fs.cpSync(goldenClimbBase.base, dir, { recursive: true, verbatimSymlinks: true });
  const file = path.join(dir, goldenClimbBase.rel);
  if (target !== null) {
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: []\n", `requires: []\ntarget:\n${target}`));
  }
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  git("add", "-A");
  git("commit", "-qm", "F000 initial");
  return { dir, file, git };
}

function score(dir, value, cases = {}) {
  fs.writeFileSync(path.join(dir, "score.json"), JSON.stringify({ score: value, cases }));
}

function ledger(dir, id = "M1") {
  const file = path.join(dir, ".factory/targets", `${id}.jsonl`);
  return fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
}

async function engine(dir) {
  return (await import(path.join(dir, ".factory/hooks/engine.mjs"))).decide;
}
const INPUT = { isSubagent: false, sessionId: "eng", tookWork: true, maxContinuations: 6 };

// ─────────────────────────────────────────── F064: a target with a score history

test("F064: a score of 0.4 then 0.7 gives 2 ledger lines and not met against 0.9", () => {
  const { dir, git } = climb();
  score(dir, 0.4, { ollie: true });
  const first = json(["target", "run", "M1"], { cwd: dir });
  assert.equal(first.code, 0);
  assert.equal(first.data.met, false);
  score(dir, 0.7, { ollie: true });
  const second = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(second.code, 0);
  assert.match(second.stdout, /not met, best 0\.7 of 0\.9/);

  const lines = ledger(dir);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map((l) => l.score), [0.4, 0.7]);
  const head = git("rev-parse", "HEAD").trim();
  for (const l of lines) {
    assert.equal(l.revision, head, "the full revision");
    assert.ok(!Number.isNaN(Date.parse(l.at)), "the time");
    assert.match(l.hash, /^[a-f0-9]{64}$/, "a hash of the target block");
    assert.deepEqual(l.cases, { ollie: true });
  }

  const show = run(["target", "show", "M1"], { cwd: dir });
  assert.equal(show.code, 0);
  assert.match(show.stdout, /M1 .*not met, best 0\.7 of 0\.9/);
  assert.match(show.stdout, /0\.4/);
  assert.match(show.stdout, new RegExp(head.slice(0, 7)));
  const data = json(["target", "show", "M1"], { cwd: dir }).data;
  assert.equal(data.targets[0].runs.length, 2);
  assert.equal(data.targets[0].best, 0.7);
});

test("F064: the target block carries command, threshold, direction, plateau and run cap", () => {
  const { dir } = climb("  command: node score.mjs\n  threshold: 120\n  direction: down\n  plateau: 3\n  cap: 10\n");
  score(dir, 150);
  const r = json(["target", "run", "M1"], { cwd: dir }).data;
  assert.deepEqual(
    { command: r.target.command, threshold: r.target.threshold, direction: r.target.direction, plateau: r.target.plateau, cap: r.target.cap },
    { command: "node score.mjs", threshold: 120, direction: "down", plateau: 3, cap: 10 },
  );
  assert.equal(r.met, false);
  score(dir, 110);
  assert.equal(json(["target", "run", "M1"], { cwd: dir }).data.met, true, "down: at or below the threshold is met");
  // Defaults: direction up, plateau 5, no run cap.
  const d = climb();
  score(d.dir, 0.1);
  const t = json(["target", "run", "M1"], { cwd: d.dir }).data.target;
  assert.equal(t.direction, "up");
  assert.equal(t.plateau, 5);
  assert.equal(t.cap, null);
});

test("F064: a score command that prints no score line records nothing and exits 1", () => {
  const { dir } = climb();
  fs.writeFileSync(path.join(dir, "score.json"), "no json here");
  const r = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /score/);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/targets/M1.jsonl")));
});

test("F064: the stop engine pushes the target once per new score while the goal has no open ticket", async () => {
  const { dir } = climb();
  // The session's only ticket in M1 is done: no open ticket is left in the goal.
  json(["ticket", "new", "First step", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("eng") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("eng") });
  score(dir, 0.4);
  json(["target", "run", "M1"], { cwd: dir });
  score(dir, 0.7);
  json(["target", "run", "M1"], { cwd: dir });

  const next = json(["next", "--peek", "--session", "eng"], { cwd: dir }).data;
  assert.equal(next.action, "climb");
  assert.equal(next.item, "M1");

  const decide = await engine(dir);
  const first = decide({ ...INPUT, cwd: dir });
  assert.equal(first.kind, "push");
  assert.match(first.reason, /target not met, best 0\.7 of 0\.9/);
  assert.match(first.reason, /target run M1/);
  assert.equal(decide({ ...INPUT, cwd: dir }).kind, "allow", "the same score is said once (D022)");

  // goal done is refused while the target is not met.
  const refused = json(["goal", "done", "climbed"], { cwd: dir, ...as("eng") });
  assert.notEqual(refused.code, 0);
  assert.equal(refused.data.error.code, "goal-open");
  assert.match(refused.data.error.message, /M1/);

  score(dir, 0.8);
  json(["target", "run", "M1"], { cwd: dir });
  const again = decide({ ...INPUT, cwd: dir });
  assert.equal(again.kind, "push", "a new score is pushed again");
  assert.match(again.reason, /best 0\.8 of 0\.9/);

  score(dir, 0.92);
  assert.equal(json(["target", "run", "M1"], { cwd: dir }).data.met, true);
  assert.notEqual(json(["next", "--peek", "--session", "eng"], { cwd: dir }).data.action, "climb");
  assert.equal(decide({ ...INPUT, cwd: dir }).kind, "allow", "a met target is not pushed");
  assert.equal(json(["goal", "done", "climbed"], { cwd: dir, ...as("eng") }).code, 0);
});

test("F064: after goal continue, a target with no run yet is climb work, and the push names the first run", async () => {
  const { dir } = climb();
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  const next = json(["next", "--session", "eng"], { cwd: dir }).data;
  assert.equal(next.action, "climb");
  assert.match(next.reason, /no run yet/);
  assert.equal(json(["goal", "done", "x"], { cwd: dir, ...as("eng") }).data.error.code, "goal-open");
  const r = (await engine(dir))({ ...INPUT, cwd: dir });
  assert.equal(r.kind, "push");
  assert.match(r.reason, /target run M1/);
});

test("F064: a project with no target block gets no new output and no new step", async () => {
  const { dir } = climb(null);
  const next = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(next.action, "plan");
  assert.ok(!("target" in next) && !("targets" in next));
  const r = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /M1 has no target/);
  assert.match(run(["target", "show"], { cwd: dir }).stdout, /no milestone has a target/);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/targets")));
  assert.equal((await engine(dir))({ ...INPUT, cwd: dir }).kind, "allow");
});

test("F064: help names the target commands", () => {
  const r = run(["help", "target"], { cwd: os.tmpdir() });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /factory target run <milestone>/);
  assert.match(r.stdout, /factory target show/);
  assert.match(r.stdout, /factory target reset/);
  assert.match(run(["help"], { cwd: os.tmpdir() }).stdout, /\n  measure +verify, target, size\n/);
});

// ─────────────────────────────────────────── F065: plateau, regression, target changed, run cap

test("F065: 5 runs with no new best record a wait with the score history and a default, and the engine goes quiet", async () => {
  const { dir } = climb();
  const decide = await engine(dir);
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  score(dir, 0.5);
  for (let i = 0; i < 5; i++) {
    const r = json(["target", "run", "M1"], { cwd: dir }).data;
    assert.equal(r.stop, null, `run ${i + 1} is not a plateau yet`);
  }
  score(dir, 0.45);
  const last = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(last.code, 0);
  assert.match(last.stdout, /plateau/);
  assert.match(last.stdout, /default:/);

  const next = json(["next", "--peek", "--session", "eng"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  const wait = next.waiting.find((w) => w.item === "M1");
  assert.ok(wait, "the plateau is a wait on the user");
  assert.match(wait.on, /plateau/);
  assert.match(wait.on, /0\.5, 0\.5, 0\.5, 0\.5, 0\.5, 0\.45/, "the score history");
  assert.match(wait.on, /default:/);

  const r = decide({ ...INPUT, cwd: dir });
  assert.equal(r.kind, "allow");
  assert.match(r.status, /Waiting on your answer: milestone M1 - target /);
  // A wait on the user ends the goal legitimately.
  assert.equal(json(["goal", "done", "plateau"], { cwd: dir, ...as("eng") }).code, 0);
});

test("F065: a raised plateau limit or target reset lets the climb go on", () => {
  const { dir, file } = climb("  command: node score.mjs\n  threshold: 0.9\n  plateau: 2\n");
  score(dir, 0.5);
  for (let i = 0; i < 3; i++) json(["target", "run", "M1"], { cwd: dir });
  assert.equal(json(["target", "show", "M1"], { cwd: dir }).data.targets[0].stop.reason, "plateau");
  // The limits are the user's answer, not a changed target.
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("plateau: 2", "plateau: 4"));
  const t = json(["target", "show", "M1"], { cwd: dir }).data.targets[0];
  assert.equal(t.stop, null);
  assert.equal(t.changed, false);
  for (let i = 0; i < 2; i++) json(["target", "run", "M1"], { cwd: dir });
  assert.equal(json(["target", "show", "M1"], { cwd: dir }).data.targets[0].stop.reason, "plateau");
  const reset = json(["target", "reset", "M1", "the user said keep going"], { cwd: dir });
  assert.equal(reset.code, 0);
  assert.equal(json(["target", "show", "M1"], { cwd: dir }).data.targets[0].stop, null);
  assert.equal(ledger(dir).at(-1).reset, true);
});

test("F065: a case that passed before and fails now exits 1 and names inward-heelflip", () => {
  const { dir } = climb();
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  score(dir, 0.6, { "inward-heelflip": true, kickflip: false, "grind-score": 0.95 });
  assert.equal(run(["target", "run", "M1"], { cwd: dir }).code, 0);
  score(dir, 0.7, { "inward-heelflip": false, kickflip: true, "grind-score": 0.95 });
  const r = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(r.code, 1);
  assert.match(r.stdout + r.stderr, /regression: inward-heelflip/);
  assert.doesNotMatch(r.stdout + r.stderr, /regression:.*kickflip/, "a case that never passed is no regression");
  assert.deepEqual(ledger(dir).at(-1).regressions, ["inward-heelflip"], "the run stays on record");

  // A number case passes when it meets the threshold.
  const d = climb();
  score(d.dir, 0.6, { "grind-score": 0.95 });
  assert.equal(run(["target", "run", "M1"], { cwd: d.dir }).code, 0);
  score(d.dir, 0.75, { "grind-score": 0.5 });
  const n = json(["target", "run", "M1"], { cwd: d.dir });
  assert.equal(n.code, 1);
  assert.deepEqual(n.data.regressions, ["grind-score"]);
});

test("F065: a lowered threshold after a run prints target changed in target run and in the stop engine", async () => {
  const { dir, file } = climb();
  const decide = await engine(dir);
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  score(dir, 0.6);
  json(["target", "run", "M1"], { cwd: dir });
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("threshold: 0.9", "threshold: 0.5"));

  const r = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(r.code, 1);
  assert.match(r.stdout + r.stderr, /target changed/);
  assert.match(r.stdout + r.stderr, /default:/);
  assert.equal(ledger(dir).length, 1, "a changed target runs nothing");

  const stop = decide({ ...INPUT, cwd: dir });
  assert.equal(stop.kind, "allow");
  assert.match(stop.status, /target changed/);
  assert.equal(json(["goal", "done", "asked"], { cwd: dir, ...as("eng") }).code, 0, "the question is a legitimate stop");

  // The user agrees to the new target: a reset starts a new climb on it.
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  assert.equal(json(["target", "reset", "M1", "the user lowered it"], { cwd: dir }).code, 0);
  const again = json(["target", "run", "M1"], { cwd: dir });
  assert.equal(again.code, 0);
  assert.equal(again.data.met, true);
});

test("F065: a changed command is a changed target too", () => {
  const { dir, file } = climb();
  score(dir, 0.6);
  json(["target", "run", "M1"], { cwd: dir });
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("command: node score.mjs", "command: node ./score.mjs"));
  const t = json(["target", "show", "M1"], { cwd: dir }).data.targets[0];
  assert.equal(t.changed, true);
  assert.equal(t.stop.reason, "changed");
});

test("F065: the run cap stops the push and asks the user", async () => {
  const { dir } = climb("  command: node score.mjs\n  threshold: 0.9\n  cap: 3\n");
  const decide = await engine(dir);
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  for (const s of [0.1, 0.2, 0.3]) {
    score(dir, s);
    json(["target", "run", "M1"], { cwd: dir });
  }
  const t = json(["target", "show", "M1"], { cwd: dir }).data.targets[0];
  assert.equal(t.stop.reason, "cap");
  assert.match(t.stop.question, /3 runs/);
  assert.match(t.stop.question, /default:/);
  const r = decide({ ...INPUT, cwd: dir });
  assert.equal(r.kind, "allow");
  assert.match(r.status, /Waiting on your answer: milestone M1 - target /);
  // A run past the cap is refused, and nothing is recorded.
  const over = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(over.code, 1);
  assert.match(over.stdout + over.stderr, /run cap/);
  assert.equal(ledger(dir).length, 3);
});

test("F065: in cloud mode the stop question goes to the outbox once", () => {
  const { dir } = climb("  command: node score.mjs\n  threshold: 0.9\n  cap: 1\n");
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: cloud\n");
  score(dir, 0.1);
  json(["target", "run", "M1"], { cwd: dir });
  run(["target", "run", "M1"], { cwd: dir });
  const lines = fs.readFileSync(path.join(dir, ".factory/state/outbox.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].kind, "question");
  assert.equal(lines[0].ticket, "M1");
  assert.match(lines[0].text, /run cap/);
});

// ─────────────────────────────────────────── B056: a regression stops the climb and asks the user

test("B056: after a regression, next waits on the user, the hook does not push, and the question names the case with a default", async () => {
  const { dir } = climb();
  const decide = await engine(dir);
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  score(dir, 0.5, { a: true, b: 0.5 });
  assert.equal(run(["target", "run", "M1"], { cwd: dir }).code, 0);
  score(dir, 0.6, { a: false, b: 0.6 });
  const r = json(["target", "run", "M1"], { cwd: dir });
  assert.equal(r.code, 1);
  assert.equal(r.data.stop?.reason, "regression");
  assert.match(r.data.stop.question, /\ba\b/);
  assert.match(r.data.stop.question, /default:/);

  const next = json(["next", "--peek", "--session", "eng"], { cwd: dir }).data;
  assert.notEqual(next.action, "climb");
  assert.equal(next.action, "stop");
  const wait = next.waiting.find((w) => w.item === "M1");
  assert.ok(wait, "the regression is a wait on the user");
  assert.match(wait.on, /regression/);
  assert.match(wait.on, /default:/);

  const hook = decide({ ...INPUT, cwd: dir });
  assert.equal(hook.kind, "allow", "the hook does not push");
  assert.match(hook.status, /Waiting on your answer/);
  assert.equal(json(["status"], { cwd: dir }).data.blockers.targets[0].state, "regression");

  // A stopped target runs nothing until the user answers.
  const again = run(["target", "run", "M1"], { cwd: dir });
  assert.equal(again.code, 1);
  assert.match(again.stdout, /stopped, nothing ran/);
  assert.equal(ledger(dir).length, 2);
  // The answer: a new climb.
  assert.equal(json(["target", "reset", "M1", "the user said go on"], { cwd: dir }).code, 0);
  assert.equal(json(["next", "--peek", "--session", "eng"], { cwd: dir }).data.action, "climb");
});

test("B056: a regression after the target was met stops too, and the run that broke a case is never the best", async () => {
  const { dir } = climb();
  const decide = await engine(dir);
  json(["goal", "continue"], { cwd: dir, ...as("eng") });
  score(dir, 0.92, { a: true });
  assert.equal(json(["target", "run", "M1"], { cwd: dir }).data.met, true);
  score(dir, 0.96, { a: false });
  const r = json(["target", "run", "M1"], { cwd: dir });
  assert.equal(r.code, 1);
  assert.equal(r.data.best, 0.92, "the regressing run is not the new best");
  assert.equal(r.data.stop?.reason, "regression");
  assert.match(r.data.stop.question, /revision/, "the default keeps the best run");

  const next = json(["next", "--peek", "--session", "eng"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  assert.ok(next.waiting.some((w) => w.item === "M1"));
  assert.equal(decide({ ...INPUT, cwd: dir }).kind, "allow");
  const t = json(["target", "show", "M1"], { cwd: dir }).data.targets[0];
  assert.equal(t.best, 0.92);
  assert.equal(json(["status"], { cwd: dir }).data.blockers.targets[0].state, "regression");

  // A regressing run with the highest score never becomes the best, also before the target is met.
  const d = climb();
  score(d.dir, 0.5, { a: true });
  json(["target", "run", "M1"], { cwd: d.dir });
  score(d.dir, 0.8, { a: false });
  assert.equal(json(["target", "run", "M1"], { cwd: d.dir }).data.best, 0.5);
});

test("B056: help for target says a regression stops the climb and asks the user", () => {
  const r = run(["help", "target"], { cwd: os.tmpdir() });
  assert.match(r.stdout, /regression[^.]*stops the climb/i);
  assert.doesNotMatch(r.stdout, /exits 1 - fix it first/);
});

// ─────────────────────────────────────────── B057: target waits in status, the hook and next

// Two milestones whose targets wait on the user: M1 at its run cap, M2 at a plateau.
function twoWaits() {
  const p = climb("  command: node score.mjs\n  threshold: 0.9\n  cap: 1\n");
  const rel = json(["milestone", "new", "Second"], { cwd: p.dir }).data.path;
  const file = path.join(p.dir, rel);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: []\n", "requires: []\ntarget:\n  command: node score.mjs\n  threshold: 0.9\n  plateau: 1\n"));
  score(p.dir, 0.5);
  json(["target", "run", "M1"], { cwd: p.dir });
  json(["target", "run", "M2"], { cwd: p.dir });
  json(["target", "run", "M2"], { cwd: p.dir });
  return p;
}

test("B057: status lists a target that waits under waiting on the user and counts it", () => {
  const { dir } = twoWaits();
  const data = json(["status"], { cwd: dir }).data;
  assert.deepEqual(data.waiting.map((w) => w.item), ["M1", "M2"]);
  assert.match(data.waiting[0].on, /run cap/);
  assert.match(data.waiting[1].on, /plateau/);
  assert.equal(data.blockers.waiting, 2);
  const text = run(["status"], { cwd: dir }).stdout;
  const block = text.split("waiting on the user:")[1].split("\n  what slows")[0];
  assert.match(block, /M1 +M1 target hit its run cap/);
  assert.match(block, /M2 +M2 target plateau/);
  assert.match(text, /waits on the user: 2/);
});

test("B057: the hook says milestone for a target wait and does not repeat the id", async () => {
  const one = climb("  command: node score.mjs\n  threshold: 0.9\n  cap: 1\n");
  score(one.dir, 0.5);
  json(["target", "run", "M1"], { cwd: one.dir });
  const single = (await engine(one.dir))({ ...INPUT, cwd: one.dir });
  assert.equal(single.kind, "allow");
  assert.match(single.status, /^Waiting on your answer: milestone M1 - target hit its run cap/);
  assert.doesNotMatch(single.status, /M1 - M1/);

  const { dir } = twoWaits();
  const both = (await engine(dir))({ ...INPUT, cwd: dir });
  assert.equal(both.status, "Waiting on your answers to 2 milestones: M1, M2. ./factory status lists them. No other action is needed.");
  assert.doesNotMatch(both.status, /ticket/);

  // A ticket wait and a target wait: each named for what it is. F126: a wait with a reason is on
  // the question page, and the line says so after the targets.
  json(["ticket", "new", "Needs a key", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the staging key"], { cwd: dir });
  const mixed = (await engine(dir))({ ...INPUT, cwd: dir });
  assert.equal(mixed.status, "Waiting on your answers to 2 milestones: M1, M2. ./factory status lists them. Also 1 question on the question page. No other action is needed.");
});

test("B057: next puts two waits on two lines", () => {
  const { dir } = twoWaits();
  const text = run(["next", "--peek"], { cwd: dir }).stdout;
  const lines = text.split("\n");
  const m1 = lines.findIndex((l) => /M1 waits on you:/.test(l));
  const m2 = lines.findIndex((l) => /M2 waits on you:/.test(l));
  assert.ok(m1 >= 0 && m2 >= 0, text);
  assert.notEqual(m1, m2, "each wait has its own line");
  assert.match(lines[m1], /^  M1 waits on you: M1 target hit its run cap/);
});
