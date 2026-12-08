// F141: a ticket in review is work for an agent, not a parking place. And: a plan is shown only on
// the review page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CLI, TEMPLATE, cleanEnv, hook, json, project } from "./_stop-hook-helpers.mjs";

const text = (dir, args) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout;
const front = (dir, id) => fs.readFileSync(path.join(dir, json(["ticket", "show", id], { cwd: dir }).data.path), "utf8");

test("F141: a ticket in review has 2 states: proof by default, user with a reason; an old value reads as proof", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "new", "Import"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.match(front(dir, "F001"), /^review-waits: proof$/m);
  json(["ticket", "move", "F002", "in-review", "--waits", "user", "--why", "the user tries the import live"], { cwd: dir });
  assert.match(front(dir, "F002"), /^review-waits: user$/m);
  assert.equal(json(["ticket", "move", "F002", "done", "--waits", "user"], { cwd: dir }).code, 2, "--waits goes with in-review");
  assert.equal(json(["ticket", "review", "F002", "ticket", "F001"], { cwd: dir }).code, 2, "the ticket state is gone");
  assert.equal(json(["ticket", "move", "F001", "todo"], { cwd: dir }).code, 0);
  assert.equal(json(["ticket", "move", "F001", "in-review", "--waits", "ticket"], { cwd: dir }).code, 2);
  assert.equal(json(["ticket", "review", "F001", "proof", "--cannot", "staging is down until tomorrow"], { cwd: dir }).data.error.code, "bad-flag", "--cannot is gone");
  // A ticket file that still has an old value is read as proof, with no error.
  const f = path.join(dir, json(["ticket", "show", "F002"], { cwd: dir }).data.path);
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^review-waits: user$/m, "review-waits: ticket\nreview-cannot: 2026-12-05T10:00:00.000Z old reason\nreview-cannots: 2"));
  const n = json(["next", "--peek"], { cwd: dir });
  assert.equal(n.code, 0);
  assert.equal(n.data.item, "F002", "read as proof: free work before the todo ticket");
  assert.equal(n.data.review.waits, "proof");
});

test("F141: next gives a proof ticket before new work, the oldest first; a user ticket holds no stop", () => {
  const dir = project();
  for (const t of ["New work", "Proof young", "Proof old", "For the user"]) json(["ticket", "new", t], { cwd: dir });
  json(["ticket", "move", "F002", "in-review"], { cwd: dir, env: { FACTORY_NOW: "2026-12-05T10:00:00.000Z" } });
  json(["ticket", "move", "F003", "in-review"], { cwd: dir, env: { FACTORY_NOW: "2026-12-01T10:00:00.000Z" } });
  json(["ticket", "move", "F004", "in-review", "--waits", "user", "--why", "only the owner can sign in there"], { cwd: dir });
  const first = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(first.item, "F003", "the oldest proof first");
  assert.match(first.hint, /^F003 waits for a live proof\. Prove each "Done when" line on the environment that it names/);
  json(["ticket", "move", "F003", "done"], { cwd: dir });
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F001", "then new work; the user ticket is not handed out");
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const stop = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(stop.action, "stop");
  assert.match(stop.reason, /F004 waits for the user to try it\./);
  // The try card waits on the question page: the stop is allowed, with the one line for the user.
  assert.notEqual(hook(dir)?.decision, "block", "a ticket for the user holds no stop");
});

test("F141: the output of next for a proof ticket names the 4 exits, one line each", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const said = spawnSync(process.execPath, [CLI, "next", "--peek"], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout;
  assert.match(said, /\n {2}When you cannot prove it now, use one of 4 exits:\n {2}- wait on a login: \.\/factory ticket wait F001 --login "<name in ## Access>"\n {2}- ask the owner: \.\/factory ticket wait F001 "<question> - default: <what you do>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>"\n {2}- wait on another ticket: \.\/factory ticket block F001 <other id>\n {2}- put it in Later with a reason: \.\/factory ticket later F001 "<why>"\n/);
  const pushed = hook(dir);
  assert.equal(pushed?.decision, "block");
});

test("F141: each of the 4 exits releases the stop only while it is true", () => {
  const free = (dir) => json(["next", "--peek"], { cwd: dir }).data;
  // 1. A login wait: the stop is free while the login is expired; when it works the ticket is work.
  const a = project();
  const rules = path.join(a, ".factory/project.md");
  const flag = path.join(a, "aws-state");
  fs.writeFileSync(flag, "expired");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- <login>:.*$/m, `- AWS: daily, renews by aws sso login, check: \`grep -q ok ${flag}\``));
  json(["ticket", "new", "Export"], { cwd: a });
  json(["ticket", "move", "F001", "in-review"], { cwd: a });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: a });
  assert.equal(free(a).action, "stop");
  fs.writeFileSync(flag, "ok");
  json(["access", "check"], { cwd: a });
  assert.equal(free(a).item, "F001", "the login works: the ticket is work again");
  // 2. A question: the stop is free while it waits; the answer makes it work.
  const b = project();
  json(["ticket", "new", "Export"], { cwd: b });
  json(["ticket", "move", "F001", "in-review"], { cwd: b });
  json(["ticket", "wait", "F001", "Is the layout right? - default: I keep it", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I keep it"], { cwd: b });
  assert.equal(free(b).action, "stop");
  json(["ticket", "wait", "F001", "--clear", "yes"], { cwd: b });
  assert.equal(free(b).item, "F001");
  // 3. A blocked-by: free while the blocker is open; done blocker, work again.
  const c = project();
  json(["ticket", "new", "Export"], { cwd: c });
  json(["ticket", "new", "Data"], { cwd: c });
  json(["ticket", "move", "F001", "in-review"], { cwd: c });
  json(["ticket", "block", "F001", "F002"], { cwd: c });
  json(["ticket", "wait", "F002", "Which data? - default: none", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I use the sample"], { cwd: c });
  assert.equal(free(c).action, "stop");
  json(["ticket", "move", "F002", "done"], { cwd: c });
  assert.equal(free(c).item, "F001");
  // 4. Later: free while in Later; now, work again.
  const d = project();
  json(["ticket", "new", "Export"], { cwd: d });
  json(["ticket", "move", "F001", "in-review"], { cwd: d });
  json(["ticket", "later", "F001", "not for this goal"], { cwd: d });
  assert.equal(free(d).action, "stop");
  json(["ticket", "now", "F001"], { cwd: d });
  assert.equal(free(d).item, "F001");
});

test("F141: ticket block refuses a ring, also through 3 tickets, and a cancelled blocker; a blocker in Later shows the blocked ticket in Later", () => {
  const dir = project();
  for (const t of ["A", "B", "C", "Gone", "Sleeping"]) json(["ticket", "new", t], { cwd: dir });
  json(["ticket", "block", "F001", "F002"], { cwd: dir });
  const two = json(["ticket", "block", "F002", "F001"], { cwd: dir });
  assert.equal(two.data.error.code, "block-cycle");
  assert.match(two.data.error.message, /F002 -> F001 -> F002/);
  json(["ticket", "block", "F002", "F003"], { cwd: dir });
  assert.equal(json(["ticket", "block", "F003", "F001"], { cwd: dir }).data.error.code, "block-cycle", "through 3 tickets");
  json(["ticket", "move", "F004", "cancelled"], { cwd: dir });
  assert.equal(json(["ticket", "block", "F003", "F004"], { cwd: dir }).data.error.code, "cancelled-blocker");
  assert.equal(json(["ticket", "new", "D", "--blocked-by", "F004"], { cwd: dir }).data.error.code, "cancelled-blocker");
  json(["ticket", "later", "F005", "not now"], { cwd: dir });
  json(["ticket", "block", "F003", "F005"], { cwd: dir });
  const later = json(["status"], { cwd: dir }).data.later;
  assert.ok(later.some((l) => l.item === "F003" && l.why === "waits for Sleeping, which is in Later"), JSON.stringify(later));
});


test("F141: the 3 first lines show the count and the age of the oldest proof ticket", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir, env: { FACTORY_NOW: "2026-11-20T10:00:00.000Z" } });
  const where = json(["status"], { cwd: dir, env: { FACTORY_NOW: "2026-12-05T11:00:00.000Z" } }).data.where;
  assert.deepEqual(where.proofWaits, { count: 1, oldestDays: 15 });
  const lines = spawnSync(process.execPath, [CLI, "status"], { cwd: dir, encoding: "utf8", env: cleanEnv({ FACTORY_NOW: "2026-12-05T11:00:00.000Z" }) }).stdout;
  assert.match(lines, /\n {2}Left: 1 open ticket: Export\. 1 ticket waits for a live proof by an agent, the oldest for 15 days\.\n/);
});

test("F141: an old ticket in review with no field gets one push of next that lists it, and no loop", () => {
  const dir = project();
  json(["ticket", "new", "Old review"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const f = path.join(dir, json(["ticket", "show", "F001"], { cwd: dir }).data.path);
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^(?:review-(?:waits|why|since)|made):.*\n/gm, ""));
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.reviewUnset.tickets[0], "F001", "a peek says it and marks nothing");
  const first = json(["next"], { cwd: dir }).data;
  assert.deepEqual(first.reviewUnset.tickets, ["F001"]);
  assert.match(first.reviewUnset.hint, /^1 ticket is in review: F001\. Each is free work for you unless you hand it to the owner \(\.\/factory ticket review <id> user --why "<what only you can try>"\) or give it one of the 4 exits: a login wait, a question, a blocked-by, or Later\.$/);
  assert.equal(json(["next"], { cwd: dir }).data.reviewUnset, undefined, "one time");
  json(["ticket", "review", "F001", "user", "--why", "only the owner can sign in there"], { cwd: dir });
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.action, "stop", "set to user, it holds no work");
});

test("F141 plans: each session start carries the 3 page rules, and the compaction text too", () => {
  const dir = project();
  const run = (source) => JSON.parse(execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], { input: JSON.stringify({ source, cwd: dir }), encoding: "utf8" })).hookSpecificOutput.additionalContext;
  for (const source of ["startup", "resume", "clear", "compact"]) {
    const t = run(source);
    assert.match(t, /A plan, a question for the user, or a status is never a new HTML page\. A plan is a file in \.factory\/plans\/ that the user reads on the review page: \.\/factory review <plan>\./, source);
    assert.match(t, /When the user asks where to see a plan or the state, give the path or the review link, and the 3 first lines of \.\/factory status: \.\/factory review --list prints both\. Make no new page for it\./, source);
    assert.match(t, /Open a browser window only when the user asks for it, or when you start a review page for the user's answers\. A mock or a diagram goes inside the plan\./, source);
  }
  const settings = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.deepEqual(settings.hooks.SessionStart.map((h) => h.matcher), ["startup|resume|clear", "compact"]);
  const skill = fs.readFileSync(path.join(TEMPLATE, ".claude/skills/harness-cli/SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.ok(skill.includes("A plan, a question for the user, or a status is never a new HTML page."));
});

test("F141 plans: review --list prints the plans that wait, with the review address, and the 3 lines, and opens nothing", () => {
  const dir = project();
  const none = text(dir, ["review", "--list"]);
  assert.match(none, /^No plan waits for the user, and no plan changed in the last 24 hours\.\n\nFinished: /);
  fs.writeFileSync(path.join(dir, ".factory/plans/checkout.md"), "# Checkout plan\n\nThe plan.\n");
  const one = json(["review", "--list"], { cwd: dir }).data;
  assert.deepEqual(one.plans.map((p) => [p.title, p.path, p.review, p.answered]), [["Checkout plan", ".factory/plans/checkout.md", null, false]]);
  assert.match(text(dir, ["review", "--list"]), /^Checkout plan\n {2}\.factory\/plans\/checkout\.md\n {2}show it: \.\/factory review \.factory\/plans\/checkout\.md\n\nFinished: /);
  // A review that runs now: its address shows. The state file names a live process of this test.
  fs.writeFileSync(path.join(dir, ".factory/state/review.json"), JSON.stringify({ url: "http://127.0.0.1:4391", title: "Checkout plan", pages: [path.join(dir, ".factory/plans/checkout.md")], pid: process.pid }));
  const live = json(["review", "--list"], { cwd: dir }).data;
  assert.equal(live.plans[0].review, "http://127.0.0.1:4391");
  assert.match(text(dir, ["review", "--list"]), /on the review page now: http:\/\/127\.0\.0\.1:4391/);
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/browser.url")), false, "no page handed to a viewer");
  assert.match(json(["help", "review"], { cwd: dir }).data.detail, /Answer 'where can I see the plan' with this output\./);
});

test("F141 fix 5: a try by the owner needs --why, shows in the 3 lines, and is one group card on the question page", () => {
  const dir = project();
  for (const t of ["Dark mode", "Print view"]) json(["ticket", "new", t], { cwd: dir });
  assert.equal(json(["ticket", "move", "F001", "in-review", "--waits", "user"], { cwd: dir }).code, 2, "--why is needed");
  assert.equal(json(["ticket", "move", "F001", "in-review", "--waits", "user", "--why", "too short"], { cwd: dir }).code, 2);
  json(["ticket", "move", "F001", "in-review", "--waits", "user", "--why", "only the owner sees the real screen"], { cwd: dir });
  json(["ticket", "move", "F002", "in-review"], { cwd: dir });
  json(["ticket", "review", "F002", "user", "--why", "only the owner has the printer here"], { cwd: dir });
  const where = json(["status"], { cwd: dir }).data.where;
  assert.deepEqual(where.yourTry, { count: 2, oldestDays: 0 });
  assert.match(where.left, /2 tickets wait for your try\./);
  const q = json(["questions"], { cwd: dir }).data;
  assert.equal(q.open, 1);
  assert.equal(q.cards[0].item, "T-try");
  const page = fs.readFileSync(path.join(dir, ".factory/plans/questions.md"), "utf8");
  assert.match(page, /\] Ready for you to try: 2\n\n- Dark mode\n- Print view\n/);
  assert.match(page, /- \[ \] It works - close them\n- \[ \] I answer one by one below\n- \[ \] Not yet - they stay in review\n/);
  const header = JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/questions.json"), "utf8")).cards[0].header;
  const file = path.join(dir, "try.json");
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: ["# File Feedback", "", "## Answers to your questions", "", `### Q1. ${header}: 2 (line 5)`, "Answer: It works - close them", "", "---", ""].join("\n"), at: new Date().toISOString() }));
  const applied = json(["questions", "--apply", file], { cwd: dir }).data;
  assert.match(applied.applied[0].answer, /^it works: F001, F002 closed/);
  assert.equal(json(["ticket", "show", "F001"], { cwd: dir }).data.status, "done");
});

test("F141 fix 6: with review gates on, a proof ticket holds the stop the same way", () => {
  const dir = project();
  fs.appendFileSync(path.join(dir, ".factory/config"), "review-gates: on\n");
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const r = hook(dir);
  assert.equal(r?.decision, "block");
  assert.match(r.reason, /F001 waits for a live proof/);
});

test("F141 fix 7: while a background job runs, proof tickets count as ready work, like todo tickets", () => {
  const dir = project();
  for (const t of ["Export", "Import"]) json(["ticket", "new", t], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  json(["ticket", "move", "F002", "in-review"], { cwd: dir });
  const job = { background_tasks: [{ id: "b1", type: "subagent", status: "running", description: "build docs" }] };
  // 2 proof tickets and 1 job: one ticket is unstarted work, so the hook pushes the work, not a wait.
  const pushed = hook(dir, job);
  assert.equal(pushed?.decision, "block");
  assert.match(pushed.reason, /F001/);
  assert.doesNotMatch(pushed.reason, /^Background work runs/);
  // 1 proof ticket and 1 job: the ready list names it one time, then the stop waits on the job.
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  const listed = hook(dir, job);
  assert.equal(listed?.decision, "block");
  assert.match(listed.reason, /^Background work runs: build docs\. This work is ready now:\n- F001 "Export"\n/);
  assert.match(hook(dir, job)?.systemMessage, /^Waiting on background work: build docs\. While this runs: F001 "Export"\./);
});

test("F141 fix 8: a board with one id on 2 tickets makes next exit 2, and the stop hook blocks with the id", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  const file = path.join(dir, json(["ticket", "show", "F001"], { cwd: dir }).data.path);
  fs.writeFileSync(path.join(path.dirname(file), "F001-copy.md"), fs.readFileSync(file, "utf8").replace("Export", "Export copy"));
  assert.equal(json(["next", "--peek"], { cwd: dir }).code, 2);
  const blocked = hook(dir);
  assert.equal(blocked?.decision, "block");
  assert.equal(blocked.reason, "The board has one id on 2 tickets: F001. Correct it, then run ./factory next.");
});

test("F141 fix 11: an old ticket in review counts as proof work in where and holds the stop, also with review gates on", () => {
  const dir = project();
  json(["ticket", "new", "Old review"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const f = path.join(dir, json(["ticket", "show", "F001"], { cwd: dir }).data.path);
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^(?:review-(?:waits|why|since)|made):.*\n/gm, ""));
  assert.equal(json(["status"], { cwd: dir }).data.where.proofWaits.count, 1);
  const pushed = hook(dir);
  assert.equal(pushed?.decision, "block");
  assert.match(pushed.reason, /F001/);
  const gated = project();
  fs.appendFileSync(path.join(gated, ".factory/config"), "\nreview-gates: on\n");
  json(["ticket", "new", "Old review"], { cwd: gated });
  json(["ticket", "move", "F001", "in-review"], { cwd: gated });
  const g = path.join(gated, json(["ticket", "show", "F001"], { cwd: gated }).data.path);
  fs.writeFileSync(g, fs.readFileSync(g, "utf8").replace(/^(?:review-(?:waits|why|since)|made):.*\n/gm, ""));
  assert.equal(json(["next", "--peek"], { cwd: gated }).data.review?.waits, "proof");
  assert.equal(hook(gated)?.decision, "block", "review gates on: the old ticket holds the stop the same way");
});

test("F141 fix 12: where counts only the proof tickets that are free now, and a ticket in blocked/ shows in Later", () => {
  const dir = project();
  for (const t of ["Free proof", "In Later", "Parked", "Behind a blocker", "On a question", "Blocker", "Stuck outside"]) json(["ticket", "new", t], { cwd: dir });
  for (const id of ["F001", "F002", "F003", "F004", "F005"]) json(["ticket", "move", id, "in-review"], { cwd: dir });
  json(["ticket", "later", "F002", "not for this goal"], { cwd: dir });
  const p = path.join(dir, json(["ticket", "show", "F003"], { cwd: dir }).data.path);
  fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/^---\n/, "---\nparked: 2026-12-05T10:00:00.000Z\n"));
  json(["ticket", "block", "F004", "F006"], { cwd: dir });
  json(["ticket", "wait", "F005", "Which plan name? - default: Pro", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I keep Pro"], { cwd: dir });
  json(["ticket", "block", "F007", "F006"], { cwd: dir });
  json(["ticket", "move", "F007", "blocked"], { cwd: dir });
  const s = json(["status"], { cwd: dir }).data;
  assert.equal(s.where.proofWaits.count, 1, "only the free proof ticket");
  assert.match(s.where.left, /1 ticket waits for a live proof by an agent/);
  const stuck = s.later.find((l) => l.item === "F007");
  assert.deepEqual([stuck?.kind, stuck?.why], ["blocked", "waits for Blocker"]);
});

test("F141 fix 13: a board check that fails blocks the stop with the first line of the error", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  fs.mkdirSync(path.join(dir, ".factory/tickets/todo/F009-a-folder.md"));
  assert.notEqual(json(["next", "--peek"], { cwd: dir }).code, 0);
  const blocked = hook(dir);
  assert.equal(blocked?.decision, "block");
  assert.match(blocked.reason, /^The board check failed: \S.*\. Correct it, then run \.\/factory next\.$/);
});

test("F141 fix 10: review --list lists each plan with questions and no answer, at any age", () => {
  const dir = project();
  const plans = path.join(dir, ".factory/plans");
  const old = new Date(Date.now() - 5 * 86_400_000);
  fs.writeFileSync(path.join(plans, "old-plan.md"), "# Old plan\n\n:::question\nScope: Which one?\n\n- [ ] A - a\n- [ ] B - b\n:::\n");
  fs.writeFileSync(path.join(plans, "old-answered.md"), "# Old answered\n\n:::question\nScope: Which one?\n\n- [ ] A - a\n- [ ] B - b\n:::\n");
  fs.writeFileSync(path.join(plans, "old-answered.review.json"), "{}");
  fs.writeFileSync(path.join(plans, "old-notes.md"), "# Old notes\n\nNo question here.\n");
  for (const f of ["old-plan.md", "old-answered.md", "old-notes.md"]) fs.utimesSync(path.join(plans, f), old, old);
  const r = json(["review", "--list"], { cwd: dir }).data;
  assert.deepEqual(r.plans.map((p) => p.title), ["Old plan"]);
});
