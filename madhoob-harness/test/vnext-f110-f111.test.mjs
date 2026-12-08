// F110 & F111: Auto "What Changed" behavior feed, stop-hook enforcement, lean 3-lane flow,
// compound start/done, conflict-free .factory/memory/ files, 24h agent expiry, 14d artifact
// auto-prune on goal done, milestone fold, and 3-compaction fresh-session nudge.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) {
    if (!(k in extra)) delete env[k];
  }
  return env;
}

function run(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    cwd: opts.cwd,
    encoding: "utf8",
    env: cleanEnv(opts.env),
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function json(args, opts = {}) {
  const r = run([...args, "--json"], opts);
  return { ...r, data: JSON.parse(r.stdout) };
}

function runAsync(args, opts = {}) {
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { cwd: opts.cwd, env: cleanEnv(opts.env), encoding: "utf8" }, (err, stdout, stderr) =>
      resolve({ code: err ? err.code : 0, stdout, stderr }),
    );
  });
}

function project(t, { git = false } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "vnext-f110-f111-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, "app");
  assert.equal(json(["create", dir]).code, 0);
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  if (git) {
    g("init", "-q", "-b", "main");
    g("config", "user.email", "test@example.com");
    g("config", "user.name", "Test");
    g("add", "-A");
    g("commit", "-qm", "F000 initial");
  }
  return { dir, git: g };
}

async function engineOf(dir) {
  return await import(path.join(dir, ".factory/hooks/engine.mjs"));
}

const ageFile = (file, days) => {
  const t = new Date(Date.now() - days * 24 * 60 * 60_000);
  fs.utimesSync(file, t, t);
};

// ─────────────────────────────────────────── F110: changes.json / changes.md + compound done

test("F110: done writes changes.json and changes.md with inferred status, newest first, and compound flags", (t) => {
  const { dir } = project(t);
  const slotDir = fs.mkdtempSync(path.join(os.tmpdir(), "vnext-slots-"));
  t.after(() => fs.rmSync(slotDir, { recursive: true, force: true }));
  const env = { FACTORY_SESSION: "sess-1", FACTORY_SLOT_DIR: slotDir };

  json(["ticket", "new", "Password reset"], { cwd: dir, env });
  json(["ticket", "new", "Billing webhook"], { cwd: dir, env });
  json(["ticket", "new", "Dark mode toggle"], { cwd: dir, env });
  json(["ticket", "new", "Explicit status"], { cwd: dir, env });

  // Attach evidence file inside artifacts
  fs.writeFileSync(path.join(dir, ".factory/artifacts/reset-proof.png"), "png\n");

  // Start F001 with slot worker-a, then close with compound flags
  const started = json(["start", "F001", "--slot", "worker-a"], { cwd: dir, env });
  assert.equal(started.code, 0);
  assert.equal(started.data.to, "in-progress");
  assert.equal(started.data.slot.name, "worker-a");
  assert.equal(started.data.slot.slot, 1);

  const done1 = json(
    [
      "done",
      "F001",
      "npm test",
      "--check",
      "npm run lint",
      "--evidence",
      ".factory/artifacts/reset-proof.png",
      "Reset flow works",
      "--behavior",
      "Users can reset passwords from the sign-in screen",
      "--where",
      "live on https://app.example.com/reset",
      "--free-slot",
      "worker-a",
    ],
    { cwd: dir, env },
  );
  assert.equal(done1.code, 0, done1.stderr);
  assert.deepEqual(done1.data.checks, ["npm test", "npm run lint"]);
  assert.deepEqual(done1.data.evidenceRecorded, [".factory/artifacts/reset-proof.png"]);
  assert.equal(done1.data.change.status, "live");
  assert.equal(done1.data.change.reported, false);
  assert.equal(done1.data.change.session, "sess-1");
  assert.deepEqual(done1.data.slotFreed.freed, [1]);

  // Verify slot was freed
  const slots = json(["slot", "list"], { cwd: dir, env });
  assert.equal(slots.data.slots.length, 0);

  // Blocked inference from --where
  const done2 = json(["done", "F002", "--where", "blocked on Stripe secret"], { cwd: dir, env });
  assert.equal(done2.code, 0);
  assert.equal(done2.data.change.status, "blocked");
  assert.equal(done2.data.change.behavior, "Billing webhook", "behavior defaults to ticket title");

  // Built inference when --where omitted
  const done3 = json(["done", "F003", "--behavior", "Added dark theme toggle"], { cwd: dir, env });
  assert.equal(done3.code, 0);
  assert.equal(done3.data.change.status, "built");
  assert.equal(done3.data.change.where, "not live yet");

  // Explicit --status overrides --where; ticket move done with --behavior also records
  const done4 = json(["ticket", "move", "F004", "done", "--behavior", "Shipped behind flag", "--where", "local", "--status", "live"], { cwd: dir, env });
  assert.equal(done4.code, 0);
  assert.equal(done4.data.change.status, "live");

  // Invalid --status rejected
  json(["ticket", "new", "Bad status"], { cwd: dir, env });
  const bad = json(["done", "F005", "--status", "shipped"], { cwd: dir, env });
  assert.equal(bad.code, 2);

  // Check changes.json structure & newest-first order
  const feed = JSON.parse(fs.readFileSync(path.join(dir, ".factory/changes.json"), "utf8"));
  assert.equal(feed.version, 1);
  // F132: the fixture tickets keep the guide text, so each move with the check off adds a check-off line.
  assert.deepEqual(feed.entries.filter((e) => e.kind !== "check-off").map((e) => e.id), ["F004", "F003", "F002", "F001"]);

  // Check changes.md mirror format
  const md = fs.readFileSync(path.join(dir, ".factory/changes.md"), "utf8");
  assert.match(md, /^## Latest changes$/m);
  assert.match(md, /- \*\*Password reset\*\* \(live - live on https:\/\/app\.example\.com\/reset\): Users can reset passwords from the sign-in screen \(\d{4}-\d{2}-\d{2}\)/);
  assert.match(md, /^## Current state$/m);
  assert.match(md, /\| Feature \| Status \| Where \|/);
  assert.match(md, /\| Password reset \| live \| live on https:\/\/app\.example\.com\/reset \|/);
});

test("ask tells the session to put its questions in a plan from the third open question", (t) => {
  const { dir } = project(t);
  const env = { FACTORY_SESSION: "sess-plan" };
  const ask = (text, e = env) => json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", text, "--tried", "read the config"], { cwd: dir, env: e });
  assert.equal(ask("Which node size?").data.plan, undefined);
  assert.equal(ask("Which database?").data.plan, undefined);
  // The question of another session does not count.
  assert.equal(ask("Which region?", { FACTORY_SESSION: "sess-other" }).data.plan, undefined);
  const third = ask("Which DNS record?");
  // F126: the questions go on the one question page, after the work that needs no answer.
  assert.match(third.data.plan, /^3 questions are open in this session\. Do not ask them as a list in the chat\. Do all work that needs no answer first/);
  assert.match(third.data.plan, /questions --open/);
  const human = run(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which monitor?", "--tried", "read the config"], { cwd: dir, env }).stdout;
  assert.match(human, /plan: 4 questions are open in this session/);
  // An answered question frees a place.
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--answer", "1", "small"], { cwd: dir, env });
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--answer", "2", "Postgres"], { cwd: dir, env });
  assert.equal(ask("Which bucket?").data.plan, "3 questions are open in this session." + third.data.plan.slice("3 questions are open in this session.".length));
});

test("waits with the same words show as one decision in status and in next", (t) => {
  const { dir } = project(t);
  const env = { FACTORY_SESSION: "sess-group" };
  for (const title of ["Pay by card", "Refund an order", "Send a receipt"]) json(["ticket", "new", title], { cwd: dir, env });
  const paid = "Run one paid session (about 3 USD)? - default: no paid session";
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", paid, "--tried", "tests are green"], { cwd: dir, env });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", paid, "--tried", "tests are green"], { cwd: dir, env });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F003", "Which mail sender? - default: the test sender", "--tried", "read the config"], { cwd: dir, env });

  const status = json(["status"], { cwd: dir, env });
  assert.deepEqual(status.data.waitGroups, [
    { on: paid, items: ["F001", "F002"] },
    { on: "Which mail sender? - default: the test sender", items: ["F003"] },
  ]);
  assert.equal(status.data.waiting.length, 3, "the list of single waits stays");
  const human = run(["status"], { cwd: dir, env }).stdout;
  assert.match(human, /waiting on the user: 2 decisions for 3 waits/);
  assert.match(human, /1 answer frees 2 tickets: Run one paid session/);
  assert.match(human, /tickets: F001, F002/);
  assert.match(human, /F003 +Which mail sender\?/);

  const next = json(["next", "--peek"], { cwd: dir, env });
  assert.equal(next.data.action, "stop");
  assert.match(next.data.reason, /1 answer frees 2 tickets \(F001, F002\): Run one paid session/);
  assert.match(next.data.reason, /F003 waits on you: Which mail sender\?/);
});

test("next puts the in-progress tickets of a session that is dead for days back in todo, and keeps the wait", (t) => {
  const { dir } = project(t);
  const dead = { FACTORY_SESSION: "sess-dead" };
  const idle = { FACTORY_SESSION: "sess-idle" };
  const live = { FACTORY_SESSION: "sess-live" };
  json(["ticket", "new", "Pay by card"], { cwd: dir, env: dead });
  json(["ticket", "new", "Refund an order"], { cwd: dir, env: dead });
  json(["start", "F001"], { cwd: dir, env: dead });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which bank? - default: the test bank", "--tried", "read the docs"], { cwd: dir, env: dead });
  json(["start", "F002"], { cwd: dir, env: idle });
  const beat = (session, hoursAgo) => {
    const file = path.join(dir, ".factory/state/heartbeat", session);
    assert.ok(fs.existsSync(file), `${session} has a heartbeat file`);
    const at = new Date(Date.now() - hoursAgo * 3_600_000);
    fs.utimesSync(file, at, at);
  };
  beat("sess-dead", 4 * 24);
  beat("sess-idle", 2);
  const inProgress = () => fs.readdirSync(path.join(dir, ".factory/tickets/in-progress")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, 4)).sort();

  // A peek changes nothing.
  run(["next", "--peek"], { cwd: dir, env: live });
  assert.deepEqual(inProgress(), ["F001", "F002"]);

  const next = run(["next"], { cwd: dir, env: live });
  assert.match(next.stderr, /freed: F001 went back to todo\. Session sess-dead had no sign of life for 4 days or more\./);
  assert.deepEqual(inProgress(), ["F002"], "a session that is idle for 2 hours keeps its ticket");
  const file = fs.readdirSync(path.join(dir, ".factory/tickets/todo")).find((f) => f.startsWith("F001"));
  const text = fs.readFileSync(path.join(dir, ".factory/tickets/todo", file), "utf8");
  assert.match(text, /Which bank\? - default: the test bank/, "the wait stays");
  assert.doesNotMatch(text, /sess-dead/, "the session is cleared");
});

test("a recorded question or wait names the free work, so the session does not stop for it", (t) => {
  const { dir } = project(t);
  const env = { FACTORY_SESSION: "sess-free" };
  json(["ticket", "new", "Pay by card"], { cwd: dir, env });
  json(["ticket", "new", "Refund an order"], { cwd: dir, env });
  const wait = json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which bank? - default: the test bank", "--tried", "read the docs"], { cwd: dir, env });
  assert.match(wait.data.freeWork, /^free work now: F002 Refund an order\. Do not stop for this question: run .*start F002/);
  const ask = json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which region?", "--tried", "read the config"], { cwd: dir, env });
  assert.match(ask.data.freeWork, /^free work now: F002 Refund an order/);
  // With nothing free, the line is absent.
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "Which refund rule? - default: full refund", "--tried", "read the docs"], { cwd: dir, env });
  const last = json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which currency?", "--tried", "read the config"], { cwd: dir, env });
  assert.equal(last.data.freeWork, undefined);
});

test("F110: changes command prints 4 sections, supports --all and --mark-reported, and help documents it", (t) => {
  const { dir } = project(t);
  const env = { FACTORY_SESSION: "sess-c" };
  json(["ticket", "new", "Auth flow"], { cwd: dir, env });
  json(["ticket", "new", "Search UI"], { cwd: dir, env });
  json(["ticket", "new", "Export CSV"], { cwd: dir, env });
  json(["ticket", "new", "Domain choice"], { cwd: dir, env });

  json(["done", "F001", "--behavior", "Users can sign in with SSO", "--where", "live on https://sso.test"], { cwd: dir, env });
  json(["start", "F002"], { cwd: dir, env });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F004", "Which domain should we use?", "--tried", "checked DNS"], { cwd: dir, env });
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Should we enable billing?", "--tried", "read config"], { cwd: dir, env });

  const human = run(["changes"], { cwd: dir, env }).stdout;
  assert.match(human, /## Latest changes/);
  assert.match(human, /\*\*Auth flow\*\* \(live - live on https:\/\/sso\.test\): Users can sign in with SSO/);
  assert.match(human, /## Current state/);
  assert.match(human, /\| Auth flow \| live \| live on https:\/\/sso\.test \|/);
  assert.match(human, /## In progress \/ Next/);
  assert.match(human, /F002 \(in-progress\): Search UI/);
  assert.match(human, /Next ready: F003 - Export CSV/);
  assert.match(human, /## Needs your decision/);
  assert.match(human, /F004: Which domain should we use\?/);
  assert.match(human, /Q1: Should we enable billing\?/);

  const marked = json(["changes", "--mark-reported"], { cwd: dir, env });
  assert.equal(marked.code, 0);
  // F132: the check-off line of the fixture move is marked too.
  assert.equal(marked.data.markedReported, 2);

  // Unreported list is now empty; --all still shows recent entries
  const after = json(["changes"], { cwd: dir, env });
  assert.equal(after.data.latest.length, 0);
  const all = json(["changes", "--all"], { cwd: dir, env });
  assert.deepEqual(all.data.latest.map((e) => e.id), ["F001", "F001-check-off"]);
  assert.equal(all.data.latest[0].reported, true);

  // Help includes changes, start, done
  const helpCmds = json(["help"]).data.commands.map((c) => c.name);
  for (const name of ["changes", "start", "done"]) {
    assert.ok(helpCmds.includes(name), `help lists ${name}`);
    assert.equal(run(["help", name]).code, 0);
  }
});

test("F110: report omits noisy metrics by default, includes them with --metrics, marks changes reported, and lists Done bullets", (t) => {
  const { dir, git } = project(t, { git: true });
  const env = { FACTORY_SESSION: "sess-r" };
  json(["ticket", "new", "User profile"], { cwd: dir, env });
  fs.writeFileSync(path.join(dir, "README.md"), "# App\n\nBuilt in F001.\n");
  git("add", "-A");
  git("commit", "-qm", "F001 profile");

  json(["done", "F001", "--behavior", "Users can edit their avatar and bio", "--where", "live on staging"], { cwd: dir, env });

  const cleanRep = run(["report", "Profile editing", "Profile screen works"], { cwd: dir, env });
  assert.equal(cleanRep.code, 0);
  assert.doesNotMatch(cleanRep.stdout, /^- Size:/m);
  assert.doesNotMatch(cleanRep.stdout, /board id in product text/);
  assert.doesNotMatch(cleanRep.stdout, /^- Waste:/m);
  assert.match(cleanRep.stdout, /Done:\n- \*\*User profile\*\* \(live - live on staging\): Users can edit their avatar and bio/);

  const feed = JSON.parse(fs.readFileSync(path.join(dir, ".factory/changes.json"), "utf8"));
  assert.equal(feed.entries[0].reported, true);

  const metricsRep = run(["report", "--metrics", "Profile editing", "With metrics"], { cwd: dir, env });
  assert.match(metricsRep.stdout, /^- Size:/m);
  assert.match(metricsRep.stdout, /1 board id in product text/);
});

test("F110: Stop hook pushes once for unreported changes on empty board, waits, and goal done; respects session and sharedGoalMarker", async (t) => {
  const { dir } = project(t);
  const { decide, ranWork } = await engineOf(dir);

  assert.equal(ranWork("./factory start F001"), true);
  assert.equal(ranWork("./factory done F001 --behavior x"), true);

  // Case 1: Empty board stop with unreported change for s1
  json(["ticket", "new", "Ship A"], { cwd: dir, env: { FACTORY_SESSION: "s1" } });
  json(["done", "F001", "--behavior", "Shipped A", "--where", "local"], { cwd: dir, env: { FACTORY_SESSION: "s1" } });

  // Other session s2 is NOT pushed for s1's unreported change
  assert.equal(decide({ isSubagent: false, sessionId: "s2", cwd: dir, tookWork: true }).kind, "allow");

  // Session s1 IS pushed once
  const p1 = decide({ isSubagent: false, sessionId: "s1", cwd: dir, tookWork: true });
  assert.equal(p1.kind, "push");
  assert.match(p1.reason, /You finished 1 task\(s\) since your last summary \(F001\)\./);
  assert.match(p1.reason, /\.\/factory changes --mark-reported or \.\/factory report before stopping\./);

  // Second stop with same unreported batch is allowed (at most once per batch)
  assert.equal(decide({ isSubagent: false, sessionId: "s1", cwd: dir, tookWork: true }).kind, "allow");

  // Case 2: goal done with a new unreported change pushes once, then allows after --mark-reported
  json(["ticket", "new", "Ship B"], { cwd: dir, env: { FACTORY_SESSION: "s1" } });
  json(["done", "F002", "--behavior", "Shipped B", "--where", "live on https://b.test"], { cwd: dir, env: { FACTORY_SESSION: "s1" } });
  json(["goal", "done", "Finished B"], { cwd: dir, env: { FACTORY_SESSION: "s1" } });

  const p2 = decide({ isSubagent: false, sessionId: "s1", cwd: dir, tookWork: true });
  assert.equal(p2.kind, "push");
  assert.match(p2.reason, /You finished 2 task\(s\) since your last summary \(F002, F001\)\./);

  // Marking reported clears it
  json(["changes", "--mark-reported"], { cwd: dir, env: { FACTORY_SESSION: "s1" } });
  assert.equal(decide({ isSubagent: false, sessionId: "s1", cwd: dir, tookWork: true }).kind, "allow");

  // Case 3: stopping on wait + sharedGoalMarker pushes for any unreported entry
  json(["next"], { cwd: dir, env: { FACTORY_SESSION: "s1" } }); // clears goal-done
  json(["ticket", "new", "Ship C"], { cwd: dir, env: { FACTORY_SESSION: "s-other" } });
  json(["ticket", "new", "Blocked D"], { cwd: dir, env: { FACTORY_SESSION: "s-other" } });
  json(["done", "F003", "--behavior", "Shipped C"], { cwd: dir, env: { FACTORY_SESSION: "s-other" } });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F004", "Need key", "--tried", "checked env"], { cwd: dir, env: { FACTORY_SESSION: "s-other" } });

  const pShared = decide({ isSubagent: false, sessionId: "oc-1", sharedGoalMarker: true, cwd: dir, tookWork: true });
  assert.equal(pShared.kind, "push");
  assert.match(pShared.reason, /F003/);
  // Second stop returns wait line
  const afterShared = decide({ isSubagent: false, sessionId: "oc-1", sharedGoalMarker: true, cwd: dir, tookWork: true });
  assert.equal(afterShared.kind, "allow");
  // F126: the wait has a reason, so it is on the question page.
  assert.equal(afterShared.status, "Waiting on your answers: 1 question on the question page. No other action is needed.");
});

// ─────────────────────────────────────────── F111: 3-lane default & review-gates: on config

test("F111: 3-lane default hints use start/done; review-gates: on config switches back to 4-lane hints and stop-hook gates", async (t) => {
  const { dir } = project(t);
  const { decide } = await engineOf(dir);

  // Default help shows 3-lane flow
  const helpDefault = run(["help"], { cwd: dir }).stdout;
  assert.match(helpDefault, /Flow: todo -> in-progress -> done\./);

  json(["ticket", "new", "Lean flow"], { cwd: dir });
  const n1 = json(["next"], { cwd: dir }).data;
  assert.equal(n1.reviewGates, false);
  assert.equal(n1.hint, "./factory start F001");

  json(["start", "F001"], { cwd: dir });
  const n2 = json(["next"], { cwd: dir }).data;
  assert.match(n2.hint, /\.\/factory done F001/);

  // in-review still works even with review-gates off
  assert.equal(json(["ticket", "move", "F001", "in-review"], { cwd: dir }).code, 0);
  const nRevOff = json(["next"], { cwd: dir }).data;
  assert.equal(nRevOff.status, "in-review");
  assert.equal(nRevOff.reviewGates, false);

  // M28: a ticket in review is proof work, with review gates on too: the stop hook pushes it.
  // Turn on review-gates via .factory/config (no review-gates skill needed!)
  fs.appendFileSync(path.join(dir, ".factory/config"), "review-gates: on\n");
  assert.match(run(["help"], { cwd: dir }).stdout, /Flow: todo -> in-progress -> in-review -> done\./);
  const nRevOn = json(["next"], { cwd: dir }).data;
  assert.equal(nRevOn.reviewGates, true);
  assert.equal(nRevOn.review?.waits, "proof");

  // Stop hook sees reviewGates: true, and the stop text names the review gate.
  const stopRes = decide({ isSubagent: false, sessionId: "s-gate", cwd: dir, tookWork: true });
  assert.equal(stopRes.kind, "push");
  assert.match(stopRes.reason, /review gate needs the user/);


  // Back in todo/in-progress with review-gates: on, hints use ticket move ... in-progress / in-review
  json(["ticket", "move", "F001", "todo"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.hint, "./factory ticket move F001 in-progress");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.match(json(["next"], { cwd: dir }).data.hint, /\.\/factory ticket move F001 in-review/);
});

// ─────────────────────────────────────────── F111: conflict-free .factory/memory/ files

test("F111: memory writes per-decision files in .factory/memory/ and merges parallel files with legacy memory.md", async (t) => {
  const { dir } = project(t);

  // Legacy entry directly in memory.md
  const memPath = path.join(dir, ".factory/memory.md");
  fs.writeFileSync(
    memPath,
    "# Memory\n\n## Index\n\n- D001 2026-10-01 - Legacy decision\n\n## Entries\n\n### D001 - 2026-10-01 - Legacy decision\n\nKept from before.\n",
  );

  // 6 parallel memory add calls create 6 distinct per-decision files without losing any
  const results = await Promise.all(
    Array.from({ length: 6 }, (_, i) => runAsync(["memory", "add", `Parallel choice ${i}`, `Reason ${i}`], { cwd: dir })),
  );
  assert.deepEqual(results.map((r) => r.code), Array(6).fill(0));

  const memDir = path.join(dir, ".factory/memory");
  const files = fs.readdirSync(memDir).filter((f) => f.endsWith(".md")).sort();
  assert.equal(files.length, 6);
  assert.match(files[0], /^D002-parallel-choice-\d\.md$/);

  // Simulate two parallel git worktrees adding separate .factory/memory/D###-*.md files without touching memory.md
  fs.writeFileSync(
    path.join(memDir, "D020-worktree-a.md"),
    "### D020 - 2026-11-20 - Worktree A choice\n\nFrom branch A.\n",
  );
  fs.writeFileSync(
    path.join(memDir, "D021-worktree-b.md"),
    "---\nid: D021\ndate: 2026-11-20\ntitle: Worktree B choice\n---\n\nFrom branch B.\n",
  );

  // Rebuild index and verify all commands work across legacy + dir files
  const idx = json(["memory", "index"], { cwd: dir });
  assert.equal(idx.code, 0);
  assert.equal(idx.data.index, 9);

  assert.equal(json(["memory", "show", "D001"], { cwd: dir }).data.title, "Legacy decision");
  assert.equal(json(["memory", "show", "D020"], { cwd: dir }).data.title, "Worktree A choice");
  assert.equal(json(["memory", "show", "D021"], { cwd: dir }).data.text, "From branch B.");

  // Supersede and retire per-decision files
  const sup = json(["memory", "supersede", "D020", "Worktree A v2", "Updated reason"], { cwd: dir });
  assert.equal(sup.code, 0);
  assert.equal(sup.data.id, "D022");
  assert.match(fs.readFileSync(path.join(memDir, "D020-worktree-a.md"), "utf8"), /Superseded by: D022/);

  const ret = json(["memory", "retire", "D021", "No longer needed"], { cwd: dir });
  assert.equal(ret.code, 0);
  assert.match(fs.readFileSync(path.join(memDir, "D021-worktree-b.md"), "utf8"), /Retired: \d{4}-\d{2}-\d{2} - No longer needed/);

  const list = json(["memory", "list"], { cwd: dir }).data.index.map((x) => x.id);
  assert.ok(list.includes("D001") && list.includes("D022"));
  assert.ok(!list.includes("D020") && !list.includes("D021"));
});

// ─────────────────────────────────────────── F111: 24h stale agent expiry

test("F111: unfinished agent records older than 24 hours expire in agent list and context-recovery", (t) => {
  const { dir } = project(t);
  const agentsDir = path.join(dir, ".factory/agents");
  fs.mkdirSync(agentsDir, { recursive: true });

  const oldStarted = new Date(Date.now() - 25 * 60 * 60_000).toISOString();
  const freshStarted = new Date(Date.now() - 2 * 60 * 60_000).toISOString();
  fs.writeFileSync(
    path.join(agentsDir, "stale-worker.md"),
    `---\nagent: stale-worker\nticket: F001\nstarted: ${oldStarted}\nfinished:\n---\n\n## Brief\n\nStale brief.\n`,
  );
  fs.writeFileSync(
    path.join(agentsDir, "fresh-worker.md"),
    `---\nagent: fresh-worker\nticket: F002\nstarted: ${freshStarted}\nfinished:\n---\n\n## Brief\n\nFresh brief.\n`,
  );

  const list = json(["agent", "list"], { cwd: dir }).data;
  assert.deepEqual(list.agents.map((a) => a.name), ["fresh-worker"]);
  assert.equal(list.inFlight, 1);

  const all = json(["agent", "list", "--all"], { cwd: dir }).data;
  assert.equal(all.agents.find((a) => a.name === "stale-worker").stale, true);

  const raw = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    input: JSON.stringify({ source: "compact", cwd: dir, session_id: "s-exp" }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  const ctx = JSON.parse(raw).hookSpecificOutput.additionalContext;
  assert.match(ctx, /fresh-worker/);
  assert.doesNotMatch(ctx, /stale-worker/);
});

// ─────────────────────────────────────────── F111: 14-day untracked artifact auto-prune on goal done

test("F111: goal done auto-prunes untracked unlinked artifacts older than 14 days and keeps tracked, linked, young, and receipts", (t) => {
  const { dir, git } = project(t, { git: true });
  const art = (name) => path.join(dir, ".factory/artifacts", name);

  fs.writeFileSync(art("old-untracked.png"), Buffer.alloc(1024, "a"));
  fs.writeFileSync(art("young-untracked.png"), Buffer.alloc(1024, "b"));
  fs.writeFileSync(art("old-tracked.png"), Buffer.alloc(1024, "c"));
  fs.writeFileSync(art("old-linked-ticket.png"), Buffer.alloc(1024, "d"));
  fs.writeFileSync(art("old-linked-memory.png"), Buffer.alloc(1024, "e"));
  fs.writeFileSync(art("verify-F001.json"), JSON.stringify({ result: "pass" }) + "\n");

  json(["ticket", "new", "Linked work"], { cwd: dir });
  fs.appendFileSync(path.join(dir, ".factory/tickets/todo/F001-linked-work.md"), "\nSee .factory/artifacts/old-linked-ticket.png\n");
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  json(["memory", "add", "Keep screenshot", "Linked in .factory/artifacts/old-linked-memory.png"], { cwd: dir });

  git("add", "-f", ".factory/artifacts/old-tracked.png");
  git("commit", "-qm", "F001 track one artifact");

  for (const name of ["old-untracked.png", "old-tracked.png", "old-linked-ticket.png", "old-linked-memory.png", "verify-F001.json"]) {
    ageFile(art(name), 15);
  }
  ageFile(art("young-untracked.png"), 10);

  const gd = json(["goal", "done", "Finished goal"], { cwd: dir, env: { FACTORY_SESSION: "s-prune" } });
  assert.equal(gd.code, 0);
  assert.deepEqual(gd.data.pruned.removed, [".factory/artifacts/old-untracked.png"]);
  assert.equal(gd.data.pruned.count, 1);

  assert.ok(!fs.existsSync(art("old-untracked.png")), "15-day untracked unlinked artifact pruned");
  assert.ok(fs.existsSync(art("young-untracked.png")), "10-day artifact kept");
  assert.ok(fs.existsSync(art("old-tracked.png")), "tracked artifact NEVER deleted");
  assert.ok(fs.existsSync(art("old-linked-ticket.png")), "ticket-linked artifact NEVER deleted");
  assert.ok(fs.existsSync(art("old-linked-memory.png")), "memory-linked artifact NEVER deleted");
  assert.ok(fs.existsSync(art("verify-F001.json")), "verify receipt NEVER deleted");
});

// ─────────────────────────────────────────── F111: milestone fold

test("F111: milestone fold archives completed milestone done tickets, preserves ids and evidence links, and refuses open milestone", (t) => {
  const { dir } = project(t);
  json(["milestone", "new", "Alpha"], { cwd: dir });
  json(["ticket", "new", "First", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Second", "--milestone", "M1"], { cwd: dir });

  // Incomplete milestone refused
  const openFold = json(["milestone", "fold", "M1"], { cwd: dir });
  assert.equal(openFold.code, 2);
  assert.equal(openFold.data.error.code, "milestone-open");

  fs.writeFileSync(path.join(dir, ".factory/artifacts/alpha-proof.png"), "proof\n");
  json(["done", "F001", "npm test", "--evidence", ".factory/artifacts/alpha-proof.png", "Alpha works"], { cwd: dir });
  const lastDone = json(["done", "F002", "npm test"], { cwd: dir });
  assert.match(lastDone.data.hint, /milestone fold M1/);

  // F135: the milestone folds only after its check passed.
  assert.equal(json(["milestone", "fold", "M1"], { cwd: dir }).data.error.code, "milestone-check");
  const rules = path.join(dir, ".factory/project.md");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- Tests:.*$/m, "- Tests: true"));
  assert.equal(json(["milestone", "check", "M1"], { cwd: dir, env: { FACTORY_HEAVY_LOCK_FILE: path.join(dir, ".factory/state/heavy-test.lock") } }).code, 0);

  const folded = json(["milestone", "fold", "M1"], { cwd: dir });
  assert.equal(folded.code, 0);
  assert.equal(folded.data.folded, 2);
  assert.deepEqual(folded.data.tickets, ["F001", "F002"]);
  assert.equal(folded.data.path, ".factory/milestones/M1-archive.md");

  // Done files removed and archive written
  assert.equal(fs.readdirSync(path.join(dir, ".factory/tickets/done")).filter((f) => f.endsWith(".md")).length, 0);
  const archive = fs.readFileSync(path.join(dir, ".factory/milestones/M1-archive.md"), "utf8");
  assert.match(archive, /- \*\*F001\*\* - First/);
  assert.match(archive, /- \*\*F002\*\* - Second/);
  assert.match(archive, /alpha-proof\.png/);

  // Archive is not treated as a second milestone
  assert.equal(json(["milestone", "list"], { cwd: dir }).data.milestones.length, 1);

  // Next ticket new does NOT reuse F001/F002
  const nextTicket = json(["ticket", "new", "Third"], { cwd: dir });
  assert.equal(nextTicket.data.item, "F003");
});

// ─────────────────────────────────────────── F111: 3-compaction fresh-session nudge

test("F111: context-recovery nudges for a fresh session after 3 compactions or on .factory/version change", (t) => {
  const { dir } = project(t);
  const recover = (session_id) => {
    const raw = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
      input: JSON.stringify({ source: "compact", cwd: dir, session_id }),
      encoding: "utf8",
      env: cleanEnv(),
    });
    assert.ok(Buffer.byteLength(raw, "utf8") < 6000);
    return JSON.parse(raw).hookSpecificOutput.additionalContext;
  };

  // Compactions 1 & 2: silent
  assert.doesNotMatch(recover("s-nudge"), /Consider starting a fresh session/);
  assert.doesNotMatch(recover("s-nudge"), /Consider starting a fresh session/);

  // Compaction 3: nudge appears at top
  const third = recover("s-nudge");
  assert.match(third, /^Note: this session compacted 3 times\. Consider starting a fresh session - the board on disk keeps all state\./);

  // Version change triggers nudge even before 3 compactions
  assert.doesNotMatch(recover("s-ver"), /Consider starting a fresh session/);
  fs.writeFileSync(path.join(dir, ".factory/version"), "999\n");
  const verChanged = recover("s-ver");
  assert.match(verChanged, /^Note: this session compacted 2 times and \.factory\/version changed .*\. Consider starting a fresh session - the board on disk keeps all state\./);
});

test("v69: update removes the grill-me skill of an older version and keeps a changed one", (t) => {
  const { dir } = project(t);
  const skill = path.join(dir, ".claude/skills/grill-me");
  const shipped = '---\nname: grill-me\ndescription: A relentless interview to sharpen a plan or design.\ndisable-model-invocation: true\n---\n\nCall the Skill tool with "grilling".\n';
  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, "SKILL.md"), shipped);
  assert.equal(run(["update", dir]).code, 0);
  assert.ok(!fs.existsSync(skill), "the shipped copy is removed");
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.doesNotMatch(agreement, /grill-me/);
  // Version 73: the question blocks are part of the one-place rule of step 4.
  assert.ok(agreement.includes("One plan holds all that the user reviews: `:::question` blocks, research, diagrams, mocks."));

  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, "SKILL.md"), "---\nname: grill-me\ndescription: mine\n---\n\nMy own text.\n");
  assert.equal(run(["update", dir]).code, 0);
  assert.ok(fs.existsSync(path.join(skill, "SKILL.md")), "a changed copy stays");
});
