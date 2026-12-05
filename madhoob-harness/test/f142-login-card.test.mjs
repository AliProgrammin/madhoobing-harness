// F142: one card for a login that expired, and its tickets are free again when the login works.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { INPUT, engine, hook, json, project } from "./_stop-hook-helpers.mjs";

/** A project whose AWS login check reads a file: "ok" passes, anything else fails. */
function withLogin() {
  const dir = project();
  const rules = path.join(dir, ".factory/project.md");
  const flag = path.join(dir, "aws-state");
  fs.writeFileSync(flag, "expired");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- <login>:.*$/m, `- AWS: expires daily, renews by aws sso login --profile dev, check: \`grep -q ok ${flag}\`\n- Stripe: test keys, renews by the dashboard`));
  return { dir, renew: () => fs.writeFileSync(flag, "ok") };
}
// A result younger than 30 minutes stands: make the last check old, so the next command checks again.
function age(dir) {
  const access = path.join(dir, ".factory/state/access.json");
  const s = JSON.parse(fs.readFileSync(access, "utf8"));
  for (const k of Object.keys(s)) s[k].checked = new Date(Date.now() - 31 * 60_000).toISOString();
  fs.writeFileSync(access, JSON.stringify(s));
}
const front = (dir, id) => fs.readFileSync(path.join(dir, json(["ticket", "show", id], { cwd: dir }).data.path), "utf8");
const state = (dir) => JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/questions.json"), "utf8"));
let seq = 0;
function answer(dir, header, text) {
  const file = path.join(dir, `r${seq++}.json`);
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: ["# File Feedback", "", "## Answers to your questions", "", `### Q1. ${header} (line 5)`, `Answer: ${text}`, "", "---", ""].join("\n"), at: `${new Date().toISOString()}-${seq}` }));
  return json(["questions", "--apply", file], { cwd: dir });
}

test("F142: ticket wait --login records the login with no question; an unknown login, a login with no check, or one whose saved result is ok is refused", () => {
  const { dir, renew } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  // No result is saved yet: the wait runs the check one time and saves it.
  const r = json(["ticket", "wait", "F001", "--login", "aws"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.login, "AWS");
  assert.equal(r.data.state, "expired");
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/access.json"), "utf8")).AWS.state, "expired");
  assert.match(front(dir, "F001"), /^login: AWS$/m);
  assert.doesNotMatch(front(dir, "F001"), /^waiting-on: \S/m, "no question of its own");
  const unknown = json(["ticket", "wait", "F001", "--login", "GCP"], { cwd: dir });
  assert.equal(unknown.data.error.code, "unknown-login");
  assert.match(unknown.data.error.message, /The logins: AWS, Stripe\./);
  assert.match(json(["ticket", "wait", "F001", "--login", "Stripe"], { cwd: dir }).data.error.message, /has no check command[\s\S]*check: `<a command that exits 0 while the login works>`/);
  assert.equal(json(["ticket", "wait", "F001", "Q? - default: x", "--login", "AWS"], { cwd: dir }).code, 2, "no question beside --login");
  // The saved result stands: the login works now, but the wait reads the saved expired.
  renew();
  json(["ticket", "new", "Second"], { cwd: dir });
  assert.equal(json(["ticket", "wait", "F002", "--login", "AWS"], { cwd: dir }).data.state, "expired");
  // access check saves ok and frees both tickets; a wait on a login saved ok is refused.
  const checked = json(["access", "check"], { cwd: dir }).data;
  assert.deepEqual(checked.loginsFreed, [{ item: "F001", login: "AWS" }, { item: "F002", login: "AWS" }]);
  json(["ticket", "new", "Third"], { cwd: dir });
  const works = json(["ticket", "wait", "F003", "--login", "AWS"], { cwd: dir }).data.error;
  assert.equal(works.code, "login-works");
  assert.match(works.message, /When it does not work, run \.\/factory access check, then wait again\./);
});


test("F142: the question page has one card for each expired login, with the tickets and the renew command", () => {
  const { dir } = withLogin();
  for (const t of ["Deploy check", "Bucket list", "Cost report"]) json(["ticket", "new", t], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  json(["ticket", "wait", "F002", "--login", "AWS"], { cwd: dir });
  const q = json(["questions"], { cwd: dir }).data;
  assert.equal(q.open, 1, "one card, not one for each ticket");
  assert.equal(q.cards[0].item, "L-AWS");
  const page = fs.readFileSync(path.join(dir, ".factory/plans/questions.md"), "utf8");
  assert.match(page, /\] AWS login expired: 2 tickets wait\n\nThe tickets: Deploy check; Bucket list\.\n\nRenew it: aws sso login --profile dev\n/);
  assert.match(page, /- \[ \] I renewed it - check again\n- \[ \] Not yet - the 2 tickets are parked until you open them\n/);
  assert.equal(json(["status"], { cwd: dir }).data.questions.open, 1);
  // next skips them and says why; the other work goes on.
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F003");
});

test("F142: I renewed it runs the check: still expired keeps the card, ok frees the tickets", () => {
  const { dir, renew } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  json(["questions"], { cwd: dir });
  const header = state(dir).cards[0].header;
  const still = answer(dir, `${header}: 1 ticket wait`, "I renewed it - check again").data;
  assert.match(still.applied[0].answer, /^still expired: the check of AWS does not pass, and the card stays/);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 1);
  renew();
  const header2 = state(dir).cards[0].header;
  const ok = answer(dir, `${header2}: 1 ticket wait`, "I renewed it - check again").data;
  assert.match(ok.applied[0].answer, /^the AWS login works: F001 is free/);
  assert.doesNotMatch(front(dir, "F001"), /^login:/m);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 0);
});

test("F142: Not yet parks the tickets of the login", () => {
  const { dir } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  json(["questions"], { cwd: dir });
  const header = state(dir).cards[0].header;
  answer(dir, `${header}: 1 ticket wait`, "Not yet - the 1 ticket are parked until you open them");
  assert.match(front(dir, "F001"), /^parked: /m);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 0);
});

test("F142: next runs no login check; status checks a result that is not ok once in 30 minutes, saves it, and frees the tickets when it is ok", () => {
  const { dir, renew } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  renew();
  age(dir);
  const access = path.join(dir, ".factory/state/access.json");
  const before = fs.readFileSync(access, "utf8");
  // next and next --peek run no check, also when the result is old: the ticket still waits.
  assert.equal(json(["next"], { cwd: dir }).data.action, "stop");
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.action, "stop");
  assert.equal(fs.readFileSync(access, "utf8"), before, "next saves no result");
  // status checks the old result that is not ok, saves ok, and frees the ticket.
  assert.deepEqual(json(["status"], { cwd: dir }).data.loginsFreed, [{ item: "F001", login: "AWS" }]);
  assert.equal(JSON.parse(fs.readFileSync(access, "utf8")).AWS.state, "ok");
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F001");
  // A result that is not ok and younger than 30 minutes is not checked again by status.
  fs.writeFileSync(path.join(dir, "aws-state"), "expired");
  json(["access", "check"], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  renew();
  assert.equal(json(["status"], { cwd: dir }).data.loginsFreed, undefined);
  assert.equal(JSON.parse(fs.readFileSync(access, "utf8")).AWS.state, "expired");
});

test("F142 fix 4: status runs the checks of several logins side by side, 5 seconds in all; next --peek runs none", { timeout: 60_000 }, () => {
  const dir = project();
  const rules = path.join(dir, ".factory/project.md");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- <login>:.*$/m, "- one: check: `sleep 30`\n- two: check: `sleep 30`\n- three: check: `sleep 30`"));
  for (const t of ["A", "B", "C", "Free"]) json(["ticket", "new", t], { cwd: dir });
  for (const [id, login] of [["F001", "one"], ["F002", "two"], ["F003", "three"]]) json(["ticket", "wait", id, "--login", login], { cwd: dir });
  age(dir);
  let began = Date.now();
  json(["status"], { cwd: dir });
  const full = Date.now() - began;
  assert.ok(full < 9_000, `3 checks in one limit of 5 s, not 15 s: ${full} ms`);
  age(dir);
  began = Date.now();
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F004");
  const peek = Date.now() - began;
  assert.ok(peek < 2_500, `the stop hook path runs no check: ${peek} ms`);
});

test("F142: a login wait whose login left the access list, or whose check command is gone, holds nothing, and next says why", () => {
  const { dir } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  json(["ticket", "new", "Bucket list"], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  json(["ticket", "wait", "F002", "--login", "AWS"], { cwd: dir });
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.action, "stop");
  const rules = path.join(dir, ".factory/project.md");
  // The check command is gone from the line: both tickets are free, with the reason.
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/, check: `[^`]*`/, ""));
  const next = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(next.item, "F001");
  assert.match(next.reason, /The login AWS has no check command any more, so F001 is free\./);
  // The line is gone: the reason names the access list; the question page has no card for it.
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- AWS:.*\n/m, ""));
  assert.match(json(["next", "--peek"], { cwd: dir }).data.reason, /The login AWS is not in the access list any more, so F001 is free\./);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 0);
});

test("F142: with no free work and a ticket on a login, the stop hook pushes one time in the turn to run access check, and runs no check", () => {
  const { dir } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  age(dir);
  const access = path.join(dir, ".factory/state/access.json");
  const before = fs.readFileSync(access, "utf8");
  const pushed = hook(dir);
  assert.equal(pushed?.decision, "block");
  assert.equal(pushed.reason, "1 ticket waits on a login. Run ./factory access check. If the login works, it is free.");
  assert.notEqual(hook(dir)?.decision, "block", "one time: then the normal rules");
  assert.equal(fs.readFileSync(access, "utf8"), before, "the hook ran no check");
});


/** A project with logins whose check hangs, or is no command. */
function oddLogins() {
  const dir = project();
  const rules = path.join(dir, ".factory/project.md");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- <login>:.*$/m, "- hang: a login whose check hangs, check: `sleep 30`\n- missing: a login whose check is no command, check: `no-such-command-xyz`"));
  return dir;
}

test("F142 fix 1 and 7: a check runs at most 5 seconds, a time limit saves unknown, status does not check it again within 30 minutes, and the card says the check did not answer", { timeout: 60_000 }, () => {
  const dir = oddLogins();
  json(["ticket", "new", "Deploy"], { cwd: dir });
  json(["ticket", "new", "Other work"], { cwd: dir });
  let began = Date.now();
  assert.equal(json(["ticket", "wait", "F001", "--login", "hang"], { cwd: dir }).data.state, "unknown");
  assert.ok(Date.now() - began < 10_000, "5 seconds, not 20");
  const saved = JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/access.json"), "utf8")).hang;
  assert.deepEqual([saved.state, saved.note], ["unknown", "timeout"]);
  // The same check does not run again within 30 minutes, also after a time limit.
  began = Date.now();
  assert.equal(json(["next"], { cwd: dir }).data.item, "F002");
  json(["status"], { cwd: dir });
  assert.ok(Date.now() - began < 4_000, "no second check");
  // The tickets stay waiting, and the question page has the card with the line.
  json(["questions"], { cwd: dir });
  assert.match(fs.readFileSync(path.join(dir, ".factory/plans/questions.md"), "utf8"), /\] hang login - the check did not answer: 1 ticket wait\n\nThe check did not answer in its time limit/);
});

test("F142 fix 7: a login whose check command does not exist is refused, with the access line to correct", () => {
  const dir = oddLogins();
  json(["ticket", "new", "Deploy"], { cwd: dir });
  const r = json(["ticket", "wait", "F001", "--login", "missing"], { cwd: dir });
  assert.equal(r.data.error.code, "login-check-missing");
  assert.match(r.data.error.message, /the check command of missing does not exist on this machine \(no-such-command-xyz\)\. Correct the check: part of its line in "## Access"/);
});

test("F142 fix 1: the stop hook runs no login check, and a board check past its time limit never allows a stop", async () => {
  const dir = oddLogins();
  json(["ticket", "new", "Proof work"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  json(["ticket", "new", "Deploy"], { cwd: dir });
  json(["ticket", "wait", "F002", "--login", "hang"], { cwd: dir });
  age(dir);
  const began = Date.now();
  const r = hook(dir);
  assert.ok(Date.now() - began < 8_000, "the hook ran no hanging check");
  assert.equal(r?.decision, "block", "the proof ticket holds the stop");
  // A board check that hangs: the hook blocks with the short text, never allows.
  const cli = path.join(dir, ".factory/cli.mjs");
  const real = fs.readFileSync(cli, "utf8");
  fs.writeFileSync(cli, "#!/usr/bin/env node\nsetTimeout(() => {}, 60_000);\n");
  try {
    const decide = await engine(dir);
    const timed = decide({ ...INPUT, cwd: dir });
    assert.equal(timed.kind, "push");
    assert.equal(timed.reason, "The board check did not finish. Run ./factory next.");
  } finally {
    fs.writeFileSync(cli, real);
  }
});
