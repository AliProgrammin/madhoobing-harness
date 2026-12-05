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

test("F141: a ticket in review has one field for what it waits for; the move records proof by default", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "new", "Import"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.match(front(dir, "F001"), /^review-waits: proof$/m);
  json(["ticket", "move", "F002", "in-review", "--waits", "user", "--why", "the user tries the import"], { cwd: dir });
  assert.match(front(dir, "F002"), /^review-waits: user$/m);
  assert.equal(json(["ticket", "move", "F002", "done", "--waits", "user"], { cwd: dir }).code, 2, "--waits goes with in-review");
  assert.equal(json(["ticket", "review", "F002", "ticket", "nothing"], { cwd: dir }).code, 2, "a ticket wait names a ticket");
  assert.equal(json(["ticket", "review", "F002", "ticket", "F001"], { cwd: dir }).data.waits, "ticket");
  assert.equal(json(["ticket", "review", "F002", "later"], { cwd: dir }).code, 2);
});

test("F141: next gives a proof ticket before new work, the oldest first; user and ticket kinds hold no stop", () => {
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

test("F141: the stop check holds the agent while a proof ticket is open, unless it recorded why it cannot prove it; the reason holds 24 hours", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const pushed = hook(dir);
  assert.equal(pushed?.decision, "block");
  assert.match(pushed.reason, /F001 waits for a live proof/);
  assert.equal(json(["ticket", "review", "F001", "proof", "--cannot", ""], { cwd: dir }).code, 2);
  const r = json(["ticket", "review", "F001", "proof", "--cannot", "staging is down until tomorrow"], { cwd: dir, env: { FACTORY_NOW: "2026-12-05T10:00:00.000Z" } });
  assert.equal(r.code, 0);
  assert.equal(json(["next", "--peek"], { cwd: dir, env: { FACTORY_NOW: "2026-12-05T20:00:00.000Z" } }).data.action, "stop");
  assert.equal(json(["next", "--peek"], { cwd: dir, env: { FACTORY_NOW: "2026-12-06T10:30:00.000Z" } }).data.item, "F001", "after 24 hours it is work again");
});

test("F141: a reason that names a login goes through the login wait, not through text", () => {
  const dir = project();
  const rules = path.join(dir, ".factory/project.md");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- <login>:.*$/m, "- AWS: daily, renews by aws sso login, check: `exit 1`"));
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const r = json(["ticket", "review", "F001", "proof", "--cannot", "the AWS login expired this morning"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "use-login");
  assert.match(r.data.error.message, /\.\/factory ticket wait F001 --login "AWS"/);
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
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^review-(?:waits|why|since):.*\n/gm, ""));
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.reviewUnset.tickets[0], "F001", "a peek says it and marks nothing");
  const first = json(["next"], { cwd: dir }).data;
  assert.deepEqual(first.reviewUnset.tickets, ["F001"]);
  assert.match(first.reviewUnset.hint, /Set it for each one: \.\/factory ticket review <id> proof\|user\|ticket/);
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

test("F141 fix 5: a ticket kind names an open ticket, and turns back to proof when that ticket closes", () => {
  const dir = project();
  for (const t of ["Export", "Import", "Closed one"]) json(["ticket", "new", t], { cwd: dir });
  json(["done", "F003"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.equal(json(["ticket", "review", "F001", "ticket", "--why", "F003"], { cwd: dir }).code, 2, "a done ticket");
  assert.equal(json(["ticket", "review", "F001", "ticket", "--why", "F999"], { cwd: dir }).code, 2, "no such ticket");
  assert.equal(json(["ticket", "move", "F002", "in-review", "--waits", "ticket"], { cwd: dir }).code, 2, "the move checks it too");
  assert.equal(json(["ticket", "review", "F001", "ticket", "--why", "F002"], { cwd: dir }).data.waits, "ticket");
  json(["done", "F002"], { cwd: dir });
  json(["next", "--peek"], { cwd: dir });
  assert.match(front(dir, "F001"), /^review-waits: proof$/m);
});

test("F141 fix 5: --cannot needs 5 words, and a third one in a row is refused", () => {
  const dir = project();
  json(["ticket", "new", "Export"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.equal(json(["ticket", "review", "F001", "proof", "--cannot", "no"], { cwd: dir }).code, 2);
  const reason = ["--cannot", "staging is down until tomorrow"];
  assert.equal(json(["ticket", "review", "F001", "proof", ...reason], { cwd: dir, env: { FACTORY_NOW: "2026-12-05T10:00:00.000Z" } }).code, 0);
  assert.equal(json(["ticket", "review", "F001", "proof", ...reason], { cwd: dir, env: { FACTORY_NOW: "2026-12-06T11:00:00.000Z" } }).code, 0);
  const third = json(["ticket", "review", "F001", "proof", ...reason], { cwd: dir, env: { FACTORY_NOW: "2026-12-07T12:00:00.000Z" } });
  assert.equal(third.data.error.code, "cannot-again");
  assert.match(third.data.error.message, /Prove it, or hand it to the owner: \.\/factory ticket review F001 user --why "<what only you can try, and why I cannot>"/);
  // A reason that names a word that is not a login with a check is accepted.
  json(["ticket", "new", "Import"], { cwd: dir });
  json(["ticket", "move", "F002", "in-review"], { cwd: dir });
  assert.equal(json(["ticket", "review", "F002", "proof", "--cannot", "the AWS console is down today"], { cwd: dir }).code, 0);
  // Later stays allowed on a proof ticket.
  assert.equal(json(["ticket", "later", "F002", "not for this goal"], { cwd: dir }).code, 0);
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
