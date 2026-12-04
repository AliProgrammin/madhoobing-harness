// F132: a ticket that an owner can read cold. ticket new writes the parts for the owner, a move to
// in-review or done refuses guide text, an empty "How to try it" and a lost proof file, and show
// --short prints what the owner reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CLI, cleanEnv, json, project } from "./_stop-hook-helpers.mjs";

// A real image: the proof check reads the first bytes.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// A project updated by an older path has no checks-from mark: it trusts the made line alone.
const dropMark = (dir) => {
  const c = path.join(dir, ".factory/config");
  fs.writeFileSync(c, fs.readFileSync(c, "utf8").replace(/^checks-from:.*\n/m, ""));
};

// The suite turns the owner check off for its old fixtures (test/setup.mjs). These tests turn it on.
const ON = { FACTORY_TICKET_CHECK: "" };
const run = (dir, args) => json(args, { cwd: dir, env: ON });
const text = (dir, args) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(ON) });
const file = (dir, id) => {
  const t = json(["ticket", "show", id], { cwd: dir }).data;
  return path.join(dir, t.path);
};
/** Write the parts for the owner over the guide text. */
function writeParts(dir, id, { tryIt = "http://localhost:3000/reset\n\n1. Click Forgot password.\n2. Open the mail link." } = {}) {
  const f = file(dir, id);
  const body = fs.readFileSync(f, "utf8")
    .replace("One sentence on what has to become true.", "A user who forgot the password gets back in.")
    .replace("One or two sentences: who uses the result, and why it matters to them.", "A shop owner. Today the owner waits a day for support.")
    .replace("A link or a screen name, then numbered steps that a person can follow in 2 minutes.", tryIt)
    .replace("- [ ] Something you can observe being true or false\n- [ ] Another one", "- [ ] The mail link sets a new password\n- [x] A used link shows a clear message");
  fs.writeFileSync(f, body);
}

test("F132: a new ticket has the parts for the owner and the made line; a title that reads like a file, a code or an id gets a warning", () => {
  const dir = project();
  const r = run(dir, ["ticket", "new", "A user can reset the password"]);
  const body = fs.readFileSync(path.join(dir, r.data.path), "utf8");
  assert.match(body, /^made: \d+$/m);
  assert.match(body, /\n## For whom and why\n\n.+\n\n## How to try it\n\n.+\n\n## Done when\n/);
  assert.equal(r.data.titleWarning, undefined);
  for (const [title, kind] of [["src/reset.mjs fix", "a file name"], ["Fix resetPassword", "code"], ["F012 follow-up", "an id"]]) {
    const w = run(dir, ["ticket", "new", title]).data.titleWarning;
    assert.match(w, new RegExp(`reads like ${kind}`), title);
  }
  assert.match(text(dir, ["ticket", "new", "Update README.md"]).stdout, /warning: the title reads like a file name/);
});

test("F132: the move to in-review or done refuses guide text and says what to write; written parts move", () => {
  const dir = project();
  run(dir, ["ticket", "new", "A user can reset the password"]);
  run(dir, ["start", "F001"]);
  const refused = run(dir, ["done", "F001"]);
  assert.equal(refused.code, 2);
  assert.equal(refused.data.error.code, "ticket-unclear");
  assert.match(refused.data.error.message, /guide text "One sentence on what has to become true\." is still in the ticket\. Write under "## Goal"/);
  assert.match(refused.data.error.message, /Write under "## How to try it": a link or a screen name, then numbered steps/);
  assert.equal(run(dir, ["ticket", "move", "F001", "in-review"]).code, 2);
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/in-progress")) && json(["ticket", "show", "F001"], { cwd: dir }).data.status === "in-progress", "nothing moved");
  writeParts(dir, "F001");
  const done = run(dir, ["done", "F001"]);
  assert.equal(done.code, 0, JSON.stringify(done.data));
  assert.equal(done.data.to, "done");
});

test("F132: an empty How to try it and a proof file that is not on the disk are refused", () => {
  const dir = project();
  run(dir, ["ticket", "new", "A user can reset the password"]);
  writeParts(dir, "F001", { tryIt: "" });
  const empty = run(dir, ["ticket", "move", "F001", "in-review"]);
  assert.equal(empty.code, 2);
  assert.match(empty.data.error.message, /"How to try it" is empty\. Write a part "## How to try it"/);
  writeParts(dir, "F001");
  fs.writeFileSync(file(dir, "F001"), fs.readFileSync(file(dir, "F001"), "utf8").replace("A link or a screen name", "x").replace(/\n## Done when/, "http://localhost:3000\n\n1. Open it.\n\n## Done when"));
  fs.appendFileSync(file(dir, "F001"), "\n## Evidence\n\n- 2026-12-04 .factory/artifacts/gone.png - the reset form\n");
  const lost = run(dir, ["done", "F001"]);
  assert.equal(lost.code, 2);
  assert.match(lost.data.error.message, /the proof file \.factory\/artifacts\/gone\.png is not on the disk/);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/gone.png"), PNG);
  assert.equal(run(dir, ["done", "F001"]).code, 0);
});

test("F132: an old ticket with no made line still moves, with a warning only", () => {
  const dir = project();
  dropMark(dir);
  run(dir, ["ticket", "new", "Old work"]);
  const f = file(dir, "F001");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^made: .*\n/m, ""));
  const r = run(dir, ["done", "F001"]);
  assert.equal(r.code, 0);
  assert.match(r.data.unclear[0], /^F001 is an old ticket, so it moves\. the guide text/);
  run(dir, ["ticket", "new", "Old two"]);
  const f2 = file(dir, "F002");
  fs.writeFileSync(f2, fs.readFileSync(f2, "utf8").replace(/^made: .*\n/m, ""));
  assert.match(text(dir, ["done", "F002"]).stdout, /warning: F002 is an old ticket, so it moves\./);
});

test("F132: with the check off, a move that it would refuse warns, goes to the changes log and the report, and status counts it", () => {
  const dir = project();
  const OFF = { FACTORY_TICKET_CHECK: "off" };
  json(["ticket", "new", "A user can reset the password"], { cwd: dir, env: OFF });
  json(["ticket", "new", "Written ticket"], { cwd: dir, env: OFF });
  writeParts(dir, "F002");
  const moved = spawnSync(process.execPath, [CLI, "done", "F001"], { cwd: dir, encoding: "utf8", env: cleanEnv(OFF) });
  assert.equal(moved.status, 0);
  const line = "the ticket check was off: A user can reset the password moved with guide text in Goal, For whom and why, How to try it, Done when";
  assert.ok(moved.stdout.includes(`warning: ${line}. The user reads this line in the report.`), moved.stdout);
  assert.equal(json(["done", "F002"], { cwd: dir, env: OFF }).data.unclear, undefined, "a written ticket moves with no line");
  const changes = json(["changes"], { cwd: dir }).data;
  assert.ok(changes.latest.some((e) => e.kind === "check-off" && e.behavior === line));
  assert.ok(!changes.currentState.some((e) => e.id === "F001-check-off"), "not a feature");
  assert.equal(json(["status"], { cwd: dir }).data.checksOff, 1);
  const report = json(["report", "the reset", "Reset works"], { cwd: dir }).data;
  assert.ok(report.text.includes(`- Warning: ${line}\n`));
  assert.equal(json(["status"], { cwd: dir }).data.checksOff, 0, "counted since the last report");
  // The proof request is never off.
  json(["ticket", "new", "Third"], { cwd: dir, env: OFF });
  json(["ticket", "proof", "F003", "screenshot"], { cwd: dir });
  assert.equal(json(["done", "F003"], { cwd: dir, env: OFF }).code, 2);
  assert.equal(json(["status"], { cwd: dir }).data.checksOff, 0, "a refused move records nothing");
});

test("F132: show --short prints the owner form, and --json gives the same fields", () => {
  const dir = project();
  run(dir, ["ticket", "new", "A user can reset the password"]);
  writeParts(dir, "F001");
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F001-reset.png"), PNG);
  const s = json(["show", "F001", "--short"], { cwd: dir }).data;
  assert.deepEqual(Object.keys(s).filter((k) => k !== "command").sort(), ["doneWhen", "forWhom", "howToTry", "id", "parked", "proof", "status", "title", "waitingOn"]);
  assert.equal(s.id, "F001");
  assert.equal(s.status, "todo");
  assert.equal(s.forWhom, "A shop owner. Today the owner waits a day for support.");
  assert.equal(s.howToTry, "http://localhost:3000/reset\n\n1. Click Forgot password.\n2. Open the mail link.");
  assert.deepEqual(s.doneWhen, [{ text: "The mail link sets a new password", checked: false }, { text: "A used link shows a clear message", checked: true }]);
  assert.deepEqual(s.proof, { want: "", files: [{ path: ".factory/artifacts/F001-reset.png", kind: "image", exists: true, shows: "" }] });
  assert.equal(s.waitingOn, "");
  assert.equal(s.parked, null);
  assert.deepEqual(json(["ticket", "show", "F001", "--short"], { cwd: dir }).data, s);
  const plain = text(dir, ["show", "F001", "--short"]).stdout;
  assert.match(plain, /^F001  A user can reset the password  \(todo\)\nFor whom and why: A shop owner\./);
  assert.match(plain, /How to try it:\n  http:\/\/localhost:3000\/reset\n\n  1\. Click Forgot password\./);
  assert.match(plain, /Done when:\n  \[ \] The mail link sets a new password\n  \[x\] A used link shows a clear message/);
  assert.match(plain, /\.factory\/artifacts\/F001-reset\.png \(image, on the disk\)/);
  // A fresh ticket: guide text counts as not written.
  run(dir, ["ticket", "new", "Second"]);
  const fresh = json(["show", "F002", "--short"], { cwd: dir }).data;
  assert.equal(fresh.forWhom, "");
  assert.equal(fresh.howToTry, "");
  assert.deepEqual(fresh.doneWhen, []);
});

test("F132 fix 4: create, init and update write the checks-from mark one time; a ticket above it is new with or without made", () => {
  const dir = project();
  const config = path.join(dir, ".factory/config");
  assert.match(fs.readFileSync(config, "utf8"), /^checks-from: F000 B000 C000 M0$/m);
  // A ticket made by hand, with no made line.
  fs.writeFileSync(path.join(dir, ".factory/tickets/todo/F900-hand-made.md"), "---\nid: F900\ntitle: Hand made\nmilestone:\nblocked-by: []\nowner: agent\n---\n\n## Goal\n\nOne sentence on what has to become true.\n");
  assert.equal(run(dir, ["done", "F900"]).data.error.code, "ticket-unclear");
  // A made line that an agent deleted.
  run(dir, ["ticket", "new", "A user can tag a note"]);
  const f = file(dir, "F901");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^made: .*\n/m, ""));
  assert.equal(run(dir, ["done", "F901"]).data.error.code, "ticket-unclear");
  // The mark is written one time: an update keeps it.
  fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace(/^checks-from:.*$/m, "checks-from: F950 B000 C000 M0"));
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  assert.equal(json(["update", dir]).code, 0);
  assert.match(fs.readFileSync(config, "utf8"), /^checks-from: F950 B000 C000 M0$/m);
  assert.equal(run(dir, ["done", "F901"]).code, 0, "F901 is under the mark and has no made line: an old ticket");
  // A project with no mark writes it at its next update, from its highest ids.
  fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace(/^checks-from:.*\n/m, ""));
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  json(["update", dir]);
  assert.match(fs.readFileSync(config, "utf8"), /^checks-from: F901 B000 C000 M0$/m);
});
