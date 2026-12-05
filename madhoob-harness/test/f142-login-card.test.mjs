// F142: one card for a login that expired, and its tickets are free again when the login works.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { json, project } from "./_stop-hook-helpers.mjs";

/** A project whose AWS login check reads a file: "ok" passes, anything else fails. */
function withLogin() {
  const dir = project();
  const rules = path.join(dir, ".factory/project.md");
  const flag = path.join(dir, "aws-state");
  fs.writeFileSync(flag, "expired");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- <login>:.*$/m, `- AWS: expires daily, renews by aws sso login --profile dev, check: \`grep -q ok ${flag}\`\n- Stripe: test keys, renews by the dashboard`));
  return { dir, renew: () => fs.writeFileSync(flag, "ok") };
}
const front = (dir, id) => fs.readFileSync(path.join(dir, json(["ticket", "show", id], { cwd: dir }).data.path), "utf8");
const state = (dir) => JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/questions.json"), "utf8"));
let seq = 0;
function answer(dir, header, text) {
  const file = path.join(dir, `r${seq++}.json`);
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: ["# File Feedback", "", "## Answers to your questions", "", `### Q1. ${header} (line 5)`, `Answer: ${text}`, "", "---", ""].join("\n"), at: `${new Date().toISOString()}-${seq}` }));
  return json(["questions", "--apply", file], { cwd: dir });
}

test("F142: ticket wait --login records the login with no question; an unknown login, a login with no check, or one that works is refused", () => {
  const { dir, renew } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  const r = json(["ticket", "wait", "F001", "--login", "aws"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.login, "AWS");
  assert.match(front(dir, "F001"), /^login: AWS$/m);
  assert.doesNotMatch(front(dir, "F001"), /^waiting-on: \S/m, "no question of its own");
  const unknown = json(["ticket", "wait", "F001", "--login", "GCP"], { cwd: dir });
  assert.equal(unknown.data.error.code, "unknown-login");
  assert.match(unknown.data.error.message, /The logins: AWS, Stripe\./);
  assert.match(json(["ticket", "wait", "F001", "--login", "Stripe"], { cwd: dir }).data.error.message, /has no check command[\s\S]*check: `<a command that exits 0 while the login works>`/);
  assert.equal(json(["ticket", "wait", "F001", "Q? - default: x", "--login", "AWS"], { cwd: dir }).code, 2, "no question beside --login");
  renew();
  json(["ticket", "new", "Second"], { cwd: dir });
  assert.equal(json(["ticket", "wait", "F002", "--login", "AWS"], { cwd: dir }).data.error.code, "login-works");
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

test("F142: next and status check the login when the last result is older than 30 minutes, and free the tickets at once", () => {
  const { dir, renew } = withLogin();
  json(["ticket", "new", "Deploy check"], { cwd: dir });
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  renew();
  // The last result is fresh: no new check yet, the ticket still waits.
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.action, "stop");
  const access = path.join(dir, ".factory/state/access.json");
  const s = JSON.parse(fs.readFileSync(access, "utf8"));
  s.AWS.checked = new Date(Date.now() - 31 * 60_000).toISOString();
  fs.writeFileSync(access, JSON.stringify(s));
  const next = json(["next", "--peek"], { cwd: dir }).data;
  assert.deepEqual(next.loginsFreed, [{ item: "F001", login: "AWS" }]);
  assert.equal(next.item, "F001");
  // status runs the same check.
  const fresh = path.join(dir, "aws-state");
  fs.writeFileSync(fresh, "expired");
  json(["ticket", "wait", "F001", "--login", "AWS"], { cwd: dir });
  fs.writeFileSync(fresh, "ok");
  const s2 = JSON.parse(fs.readFileSync(access, "utf8"));
  s2.AWS.checked = new Date(Date.now() - 31 * 60_000).toISOString();
  fs.writeFileSync(access, JSON.stringify(s2));
  assert.deepEqual(json(["status"], { cwd: dir }).data.loginsFreed, [{ item: "F001", login: "AWS" }]);
});
