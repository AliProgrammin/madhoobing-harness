// F134: where are we has one answer first, and logins that expired show before the user leaves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLI, cleanEnv, json, project } from "./_stop-hook-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const text = (dir, args) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout;
const rules = (dir) => path.join(dir, ".factory/project.md");
function setPart(dir, heading, lines) {
  const t = fs.readFileSync(rules(dir), "utf8");
  const re = new RegExp(`## ${heading}\\n[\\s\\S]*?(?=\\n## |$)`);
  fs.writeFileSync(rules(dir), t.replace(re, `## ${heading}\n\n${lines.join("\n")}\n`));
}

test("F134: the project rules have a Where to open it part with one line for each environment", () => {
  const t = fs.readFileSync(path.resolve(HERE, "../templates/basic/.factory/project.md"), "utf8");
  assert.match(t, /\n## Where to open it\n[\s\S]*\n- <environment>: <url>\n/);
  assert.match(t, /check: `<command>`/);
});

test("F134: status and report start with 3 lines, and status --json has the same as where", () => {
  const dir = project();
  // An old project with no part and no brief still answers.
  const old = json(["status"], { cwd: dir }).data.where;
  assert.deepEqual(old, { finished: true, goal: "", linesWork: null, linesTotal: null, open: [], left: "Nothing is left.", expired: [], forYou: 0, agentOpen: 0, proofWaits: { count: 0, oldestDays: null }, yourTry: { count: 0, oldestDays: null }, briefNoTicket: [] });
  setPart(dir, "Where to open it", ["- staging: https://staging.example.com", "- production: https://example.com"]);
  json(["milestone", "new", "Checkout"], { cwd: dir });
  json(["brief", "set", "Pay with a card\nGet a receipt"], { cwd: dir });
  json(["ticket", "new", "Card payment", "--milestone", "M1", "--serves", "R1"], { cwd: dir });
  json(["ticket", "new", "Receipt mail", "--milestone", "M1", "--serves", "R2"], { cwd: dir });
  json(["done", "F001"], { cwd: dir });
  const where = json(["status"], { cwd: dir }).data.where;
  assert.deepEqual(where, {
    finished: false, goal: "M1 Checkout", linesWork: 1, linesTotal: 2,
    open: [{ env: "staging", url: "https://staging.example.com" }, { env: "production", url: "https://example.com" }],
    left: "1 open ticket: Receipt mail.", expired: [], forYou: 0, agentOpen: 1, proofWaits: { count: 0, oldestDays: null }, yourTry: { count: 0, oldestDays: null }, briefNoTicket: [],
  });
  const lines = text(dir, ["status"]).split("\n");
  assert.deepEqual(lines.slice(0, 4), [
    "status",
    "  Finished: no - 1 of 2 lines of the brief work. Goal: M1 Checkout",
    "  Open it: staging https://staging.example.com, production https://example.com",
    "  Left: 1 open ticket: Receipt mail.",
  ]);
  const report = json(["report", "a checkout", "Card payment works"], { cwd: dir }).data;
  assert.deepEqual(report.where, where);
  assert.match(report.text, /^## [^\n]+\nFinished: no - 1 of 2 lines of the brief work\. Goal: M1 Checkout\nOpen it: staging https:\/\/staging\.example\.com, production https:\/\/example\.com\nLeft: 1 open ticket: Receipt mail\.\nYou asked for: a checkout\n/);
});

test("F134: access check marks each login ok, expired or unknown, never prints a secret, and the 3 lines name an expired login", () => {
  const dir = project();
  setPart(dir, "Access", [
    "- GitHub: works, renews by gh auth login, check: `echo s3cret-token; true`",
    "- AWS: expires daily, renews by aws sso login, check: `echo s3cret-token >&2; exit 1`",
    "- Stripe: test keys, no check",
    "- Missing tool: check: `no-such-tool-xyz --version`",
  ]);
  assert.deepEqual(json(["access"], { cwd: dir }).data.access.map((a) => a.state), ["unknown", "unknown", "unknown", "unknown"]);
  const r = spawnSync(process.execPath, [CLI, "access", "check"], { cwd: dir, encoding: "utf8", env: cleanEnv() });
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout + r.stderr, /s3cret/);
  assert.match(r.stdout, /expired: AWS\. Tell the user now/);
  const status = json(["status"], { cwd: dir }).data;
  assert.deepEqual(status.access.map((a) => [a.name, a.state]), [["GitHub", "ok"], ["AWS", "expired"], ["Stripe", "unknown"], ["Missing tool", "unknown"]]);
  assert.ok(status.access.every((a) => Number.isFinite(Date.parse(a.checked))));
  assert.deepEqual(status.where.expired, ["AWS"]);
  assert.match(text(dir, ["status"]), /\n {2}Left: Nothing is left\. Expired login: AWS - renew it before you leave\.\n/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, ".factory/state/access.json"), "utf8"), /s3cret/);
});

test("F134: a check that passes the time limit of 20 seconds is unknown", { timeout: 60_000 }, () => {
  const dir = project();
  setPart(dir, "Access", ["- Slow: check: `sleep 30`"]);
  const began = Date.now();
  assert.equal(json(["access", "check"], { cwd: dir }).data.access[0].state, "unknown");
  assert.ok(Date.now() - began < 28_000);
});

test("F134 fix 2 and 11: a ticket in progress or one that a person owns is never Finished: yes", () => {
  const dir = project();
  json(["ticket", "new", "A user can refund"], { cwd: dir });
  json(["ticket", "own", "F001", "ali"], { cwd: dir });
  const theirs = json(["status"], { cwd: dir }).data.where;
  assert.equal(theirs.finished, false);
  assert.equal(theirs.left, "1 ticket waits for you: A user can refund (ali).");
  assert.match(text(dir, ["status"]), /\n {2}Finished: no - 1 ticket waits for you\n {2}Open it: .*\n {2}Left: 1 ticket waits for you: A user can refund \(ali\)\.\n/);
  json(["ticket", "own", "F001", "--clear"], { cwd: dir });
  json(["start", "F001"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "s-live" } });
  json(["ticket", "later", "F001", "not now"], { cwd: dir });
  const running = json(["status"], { cwd: dir }).data.where;
  assert.equal(running.finished, false);
  assert.equal(running.left, "1 open ticket: A user can refund.");
});
