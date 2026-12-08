import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  SKILLS_MARKER,
  CLI,
  VERSION,
  cleanEnv,
  run,
  json,
  tmp,
  project,
  gitRepo,
  agreementV11,
  hashTree,
  vendored,
  shippedV44,
  hooksPath,
  PROSE_LINE,
  WORK_LINE,
  transcriptOf,
  hook,
  OLD_MEMORY,
} from "./_factory-helpers.mjs";

// ─────────────────────────────────────────── statuses off the flow

// Deleting the file was the only way to drop work, and that destroys the record of
// deciding to drop it - which is the part worth keeping.
test("a cancelled ticket leaves the queue and stays on the board", () => {
  const dir = project();
  json(["ticket", "new", "Not wanted"], { cwd: dir });
  json(["ticket", "new", "Wanted"], { cwd: dir });

  const moved = json(["ticket", "move", "F001", "cancelled"], { cwd: dir });
  assert.equal(moved.code, 0);
  assert.equal(moved.data.to, "cancelled");
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/cancelled/F001-not-wanted.md")), "the file is still there");

  assert.equal(json(["next"], { cwd: dir }).data.item, "F002", "next walks past it");
  assert.equal(json(["ticket", "list", "--status", "cancelled"], { cwd: dir }).data.count, 1, "and it is searchable");
  assert.equal(json(["ticket", "show", "F001"], { cwd: dir }).data.status, "cancelled");
});

test("blocked is open work next never hands out", () => {
  const dir = project();
  json(["ticket", "new", "Needs the vendor"], { cwd: dir });
  json(["ticket", "move", "F001", "blocked"], { cwd: dir });

  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  assert.deepEqual(next.blockedExternally, ["F001"]);
  assert.match(next.reason, /F001 is blocked on something outside this board/);
  assert.equal(next.open, 1, "it is still open work - it just cannot move");

  json(["ticket", "move", "F001", "todo"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001", "and it comes back when the outside change lands");
});

test("a cancelled ticket is in neither the open count nor the done count", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "move", "F001", "cancelled"], { cwd: dir });
  const n = json(["next"], { cwd: dir }).data;
  assert.equal(n.open, 1);
  assert.equal(n.done, 0);
  assert.equal(n.cancelled, 1);
});

test("move names every status it will take", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "abandoned"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "bad-status");
  assert.match(r.data.error.message, /cancelled/);
  assert.match(r.data.error.message, /blocked/);
});

// A cancelled blocker never reaches done/, so it holds nothing back: the ticket behind it is free,
// and next says why with it.
test("cancelling a blocker frees the tickets behind it, and next says why", () => {
  const dir = project();
  json(["ticket", "new", "Base"], { cwd: dir });
  json(["ticket", "new", "Behind it", "--blocked-by", "F001"], { cwd: dir });

  const moved = json(["ticket", "move", "F001", "cancelled"], { cwd: dir }).data;
  assert.deepEqual(moved.blocking, ["F002"]);
  assert.match(moved.hint, /a cancelled blocker holds nothing back, so it is free work now/);

  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.item, "F002");
  assert.match(next.reason, /Base was cancelled, so this ticket is free\./);
});

test("help says which folders are the flow and which are off it", () => {
  const { data } = json(["help"]);
  assert.deepEqual(data.statuses, ["todo", "in-progress", "in-review", "done"]);
  assert.deepEqual(data.parkedStatuses, ["cancelled", "blocked"]);
  assert.match(json(["help", "ticket"]).data.detail, /cancelled\/ is work no longer wanted/);
});

// ─────────────────────────────────────────── who holds a ticket

// Measured on 2026-08-31: one session claimed a ticket and held it all day, and every
// other session's next kept handing that same ticket back, because nothing recorded it.
test("a ticket owned by a person leaves the agent's queue", () => {
  const dir = project();
  json(["ticket", "new", "Theirs"], { cwd: dir });
  json(["ticket", "new", "Mine"], { cwd: dir });
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-theirs.md"), "utf8"), /^owner: agent$/m);

  const owned = json(["ticket", "own", "F001", "Ali"], { cwd: dir });
  assert.equal(owned.code, 0);
  assert.equal(owned.data.owner, "Ali");
  assert.equal(json(["next"], { cwd: dir }).data.item, "F002", "next skips it");

  json(["ticket", "move", "F002", "done"], { cwd: dir });
  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  assert.deepEqual(next.ownedElsewhere, [{ item: "F001", owner: "Ali" }]);
  assert.match(next.reason, /F001 belongs to Ali, not to you/);
});

test("--clear hands a ticket back to the agent", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "own", "F001", "Ali"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "stop");

  const back = json(["ticket", "own", "F001", "--clear"], { cwd: dir }).data;
  assert.equal(back.owner, "agent");
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001");
});

// The half of the 2026-08-31 stall the board can fix: a session that claims work under
// its own name keeps it, and nobody else is handed it.
test("a session that claims a ticket still gets it back, and only it", () => {
  const dir = project();
  json(["ticket", "new", "Claimed"], { cwd: dir });
  json(["ticket", "own", "F001", "session-a"], { cwd: dir });

  assert.equal(json(["next", "--as", "session-a"], { cwd: dir }).data.item, "F001");
  assert.equal(json(["next", "--as", "session-b"], { cwd: dir }).data.action, "stop");
  assert.equal(json(["next"], { cwd: dir }).data.action, "stop");
  assert.match(json(["next"], { cwd: dir }).data.hint, /next --as <your name>/);
});

test("a ticket can be filed for somebody else at birth, and found again by owner", () => {
  const dir = project();
  const made = json(["ticket", "new", "For Ali", "--owner", "Ali"], { cwd: dir });
  assert.equal(made.data.owner, "Ali");
  json(["ticket", "new", "For the agent"], { cwd: dir });

  assert.equal(json(["next"], { cwd: dir }).data.item, "F002");
  assert.equal(json(["ticket", "list", "--owner", "Ali"], { cwd: dir }).data.count, 1);
  assert.equal(json(["ticket", "list", "--owner", "agent"], { cwd: dir }).data.count, 1);
  assert.match(run(["ticket", "list"], { cwd: dir }).stdout, /F001.*\(Ali\)/);
});

test("next carries the owner of what it hands out", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.owner, "agent");
});

// ─────────────────────────────────────────── a milestone's required outcomes

// "every ticket in done/" made a milestone permanently unfinishable the moment one of
// its tickets was cancelled or handed to a person.
test("cancelled and person-owned tickets do not hold a milestone open", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["One", "Dropped", "Ali's"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F002", "cancelled"], { cwd: dir });
  json(["ticket", "own", "F003", "Ali"], { cwd: dir });

  const done = json(["ticket", "move", "F001", "done"], { cwd: dir }).data;
  assert.equal(done.milestoneComplete, "M1");
  assert.deepEqual(done.milestoneStanding.required, ["F001"]);
  assert.deepEqual(done.milestoneStanding.excused.map((e) => e.item).sort(), ["F002", "F003"]);
  assert.equal(json(["milestone", "list"], { cwd: dir }).data.milestones[0].standing.complete, true);
});

test("a milestone names the tickets it will not ship without", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["Core", "Nice to have"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });

  const set = json(["milestone", "requires", "M1", "F001"], { cwd: dir });
  assert.equal(set.code, 0);
  assert.deepEqual(set.data.requires, ["F001"]);
  assert.match(fs.readFileSync(path.join(dir, ".factory/milestones/M1-first-release.md"), "utf8"), /^requires: \[F001\]$/m);

  const done = json(["ticket", "move", "F001", "done"], { cwd: dir }).data;
  assert.equal(done.milestoneComplete, "M1", "F002 is welcome, not required");
  assert.match(done.hint, /every ticket M1 requires is in done/);

  const show = json(["milestone", "show", "M1"], { cwd: dir }).data;
  assert.deepEqual(show.requires, ["F001"]);
  assert.equal(show.standing.complete, true);
  assert.deepEqual(show.standing.excused.map((e) => e.item), ["F002"]);
});

test("milestone requires refuses a ticket that is not in it, and --clear puts it back", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "In it", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Elsewhere"], { cwd: dir });

  assert.equal(json(["milestone", "requires", "M1", "F999"], { cwd: dir }).data.error.code, "no-such-ticket");
  assert.equal(json(["milestone", "requires", "M1", "F002"], { cwd: dir }).data.error.code, "wrong-milestone");

  json(["milestone", "requires", "M1", "F001"], { cwd: dir });
  const cleared = json(["milestone", "requires", "M1", "--clear"], { cwd: dir }).data;
  assert.deepEqual(cleared.requires, []);
  assert.equal(json(["milestone", "show", "M1"], { cwd: dir }).data.standing.declared, false);
});

test("milestone show says what is still outstanding", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });

  const { data } = json(["milestone", "show", "M1"], { cwd: dir });
  assert.equal(data.standing.complete, false);
  assert.deepEqual(data.standing.outstanding, [{ item: "F002", status: "todo", owner: "agent" }]);
  assert.match(run(["milestone", "show", "M1"], { cwd: dir }).stdout, /still outstanding: F002 \(todo\)/);
});

// `requires:` exists to stop one cancelled or handed-over ticket stranding a milestone for
// good. Naming a ticket in it used to put that trap straight back.
test("a named requirement that is cancelled or handed to a person still does not strand the milestone", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["Core", "Dropped", "Ali's"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  json(["milestone", "requires", "M1", "F001", "F002", "F003"], { cwd: dir });

  // Said where it happens: the milestone by name, and the command that repairs it.
  const cancelled = json(["ticket", "move", "F002", "cancelled"], { cwd: dir });
  assert.deepEqual(cancelled.data.excusedFrom, ["M1"]);
  const owned = json(["ticket", "own", "F003", "Ali"], { cwd: dir });
  assert.deepEqual(owned.data.excusedFrom, ["M1"]);
  assert.match(run(["ticket", "own", "F003", "Ali"], { cwd: dir }).stdout, /M1 requires F003.*factory milestone requires M1 <ids>/s);

  const done = json(["ticket", "move", "F001", "done"], { cwd: dir }).data;
  assert.equal(done.milestoneComplete, "M1");
  assert.deepEqual(done.milestoneStanding.required, ["F001"]);
  assert.deepEqual(done.milestoneStanding.stranded.map((s) => s.item).sort(), ["F002", "F003"]);
  assert.equal(json(["milestone", "show", "M1"], { cwd: dir }).data.standing.complete, true);
});

// Three false-report bugs were fixed here in one day. This hint claimed a done/ folder that
// anybody looking at the board could see was not full.
test("a milestone completed with excused work never claims every ticket is in done/", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["Core", "Dropped"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F002", "cancelled"], { cwd: dir });

  const hint = json(["ticket", "move", "F001", "done"], { cwd: dir }).data.hint;
  assert.match(hint, /every ticket in it, less what is cancelled or owned by a person, is in done\//);
  assert.doesNotMatch(hint, /every ticket in it is in done\//);
});

test("a milestone held open only by a ghost requirement prints no empty outstanding list", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["milestone", "requires", "M1", "F001"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const file = path.join(dir, ".factory/milestones/M1-first.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: [F001]", "requires: [F001, F404]"));

  const shown = run(["milestone", "show", "M1"], { cwd: dir }).stdout;
  assert.equal(json(["milestone", "show", "M1"], { cwd: dir }).data.standing.complete, false);
  assert.doesNotMatch(shown, /still outstanding:\s*$/m);
  assert.match(shown, /requires F404, which is not on the board at all/);
});

// `milestone requires` refuses this with wrong-milestone; a hand-edited `requires:` used to
// report the ticket as absent, which it is not.
test("a required ticket that sits in another milestone is reported as elsewhere, not as absent", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "Mine", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Theirs", "--milestone", "M2"], { cwd: dir });
  const file = path.join(dir, ".factory/milestones/M1-first.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: []", "requires: [F001, F002]"));

  const { data } = json(["milestone", "show", "M1"], { cwd: dir });
  assert.deepEqual(data.standing.elsewhere, [{ item: "F002", milestone: "M2" }]);
  const shown = run(["milestone", "show", "M1"], { cwd: dir }).stdout;
  assert.match(shown, /requires F002 \(in M2\), which is not in M1/);
  assert.doesNotMatch(shown, /not on the board at all/);
});

// ─────────────────────────────────────────── shape warnings, never refusals

test("a ticket four others wait on is called a hub, and still created", () => {
  const dir = project();
  json(["ticket", "new", "Foundation"], { cwd: dir });
  for (let i = 0; i < 3; i++) json(["ticket", "new", `Dependent ${i}`, "--blocked-by", "F001"], { cwd: dir });
  const fourth = json(["ticket", "new", "Dependent 3", "--blocked-by", "F001"], { cwd: dir });

  assert.equal(fourth.code, 0, "a warning is never a refusal");
  const hub = fourth.data.warnings.find((w) => w.kind === "hub");
  assert.equal(hub.item, "F001");
  assert.equal(hub.blocks.length, 4);
  assert.match(hub.message, /blocks 4 other tickets/);
  assert.match(run(["ticket", "new", "Dependent 4", "--blocked-by", "F001"], { cwd: dir }).stdout, /warning: F001 blocks 5/);
});

test("more than seven acceptance checks on one ticket is warned about when it is handed out", () => {
  const dir = project();
  json(["ticket", "new", "Everything"], { cwd: dir });
  const file = path.join(dir, ".factory/tickets/todo/F001-everything.md");
  const text = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, text.replace("- [ ] Another one", Array.from({ length: 8 }, (_, i) => `- [ ] Check ${i}`).join("\n")));

  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "implement", "a warning is never a refusal");
  const checks = next.warnings.find((w) => w.kind === "checks");
  assert.equal(checks.item, "F001");
  assert.equal(checks.checks, 9);
  assert.match(checks.message, /usually two/);
});

test("a milestone that is one long serial chain is named as one", () => {
  const dir = project();
  json(["milestone", "new", "Serial"], { cwd: dir });
  json(["ticket", "new", "Step 1", "--milestone", "M1"], { cwd: dir });
  for (let i = 2; i <= 4; i++)
    json(["ticket", "new", `Step ${i}`, "--milestone", "M1", "--blocked-by", `F00${i - 1}`], { cwd: dir });

  const chain = json(["next"], { cwd: dir }).data.warnings.find((w) => w.kind === "chain");
  assert.equal(chain.milestone, "M1");
  assert.deepEqual(chain.chain, ["F001", "F002", "F003", "F004"]);
  assert.match(chain.message, /one long serial chain/);
});

test("a healthy board is handed out without a word of warning", () => {
  const dir = project();
  json(["milestone", "new", "Wide"], { cwd: dir });
  for (const t of ["A", "B", "C"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.warnings, undefined);
  assert.equal(json(["ticket", "new", "D", "--milestone", "M1"], { cwd: dir }).data.warnings, undefined);
});

// blocked-by written by hand can name a cycle; the chain walk must not disappear into it.
/** Write a blocked-by line by hand, as a merge or an edit can leave it. */
function handBlock(dir, id, on) {
  const f = path.join(dir, json(["ticket", "show", id], { cwd: dir }).data.path);
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^blocked-by:.*$/m, `blocked-by: [${on}]`));
}

test("a cycle in blocked-by does not hang the shape check", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "block", "F001", "F002"], { cwd: dir });
  // M28: ticket block refuses the ring; a ring written by hand still must not hang next.
  assert.equal(json(["ticket", "block", "F002", "F001"], { cwd: dir }).data.error.code, "block-cycle");
  handBlock(dir, "F002", "F001");
  const r = json(["next"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.action, "stop");
});

// The one board state a session could not read its way out of: every ticket waits on
// another that is also waiting, so counting the blockers says nothing.
test("a cycle in blocked-by is called a cycle, and next names the way out", () => {
  const dir = project();
  for (let i = 1; i <= 5; i++) json(["ticket", "new", `Step ${i}`], { cwd: dir });
  // M28: ticket block refuses the last link of the ring; written by hand, next still names it.
  for (let i = 1; i <= 4; i++) json(["ticket", "block", `F00${i}`, `F00${i + 1}`], { cwd: dir });
  assert.equal(json(["ticket", "block", "F005", "F001"], { cwd: dir }).data.error.code, "block-cycle");
  handBlock(dir, "F005", "F001");

  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "stop");
  assert.equal(data.cycles.length, 1);
  assert.deepEqual([...data.cycles[0]].sort(), ["F001", "F002", "F003", "F004", "F005"]);
  assert.match(data.reason, /is a cycle: each waits on the next/);
  assert.match(data.reason, /factory ticket block <id> --clear/);
  assert.match(data.hint, /--clear on one ticket of the cycle/);

  json(["ticket", "block", "F001", "--clear"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001");
});

// ─────────────────────────────────────────── evidence

const today = () => new Date().toISOString().slice(0, 10);

// The files that prove a ticket, named in the ticket itself, so a person can open the proof.
test("ticket evidence writes a dated line into the ticket's Evidence section", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/report.md"), "findings\n");

  const r = json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "blind verification, round 1"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.added, true);
  const text = fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8");
  assert.ok(text.includes(`## Evidence\n\n- ${today()} .factory/artifacts/report.md - blind verification, round 1\n`), text);
  assert.match(run(["ticket", "evidence", "F001", ".factory/artifacts/report.md"], { cwd: dir }).stdout, /already lists/);
});

test("ticket evidence refuses a path that does not exist", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  const r = json(["ticket", "evidence", "F001", ".factory/artifacts/nope.md"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "no-such-file");
  assert.ok(!fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8").includes("## Evidence"));
});

test("ticket evidence never lists the same path twice", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/report.md"), "findings\n");
  json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "first"], { cwd: dir });
  const again = json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "second"], { cwd: dir });
  assert.equal(again.code, 0);
  assert.equal(again.data.added, false);
  assert.equal(again.data.evidence.length, 1);
  assert.equal(again.data.evidence[0].note, "first");
  const text = fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8");
  assert.equal(text.split(".factory/artifacts/report.md").length, 2, "one line");
});

// The id is a whole token in the file name: F001-rail.png and verify-F001.md, never F0011.
test("a move to in-review or done links the artifacts named with the ticket id, and never a near miss", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  const art = path.join(dir, ".factory/artifacts");
  fs.mkdirSync(path.join(art, "shots"), { recursive: true });
  for (const f of ["verify-F001.md", "F001-rail.png", "shots/f001-markdown-parity.png", "F0011-other.png", "verify-F0011.md", "unrelated.md"])
    fs.writeFileSync(path.join(art, f), "x\n");

  const review = json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.deepEqual(review.data.evidenceLinked, [
    ".factory/artifacts/F001-rail.png",
    ".factory/artifacts/shots/f001-markdown-parity.png",
    ".factory/artifacts/verify-F001.md",
  ]);
  assert.match(run(["ticket", "move", "F001", "in-progress"], { cwd: dir }).stdout, /^(?!.*evidence linked)/s);
  assert.match(run(["ticket", "move", "F001", "in-review"], { cwd: dir }).stdout, /^(?!.*evidence linked)/s, "nothing is linked twice");
  assert.ok(run(["ticket", "show", "F001"], { cwd: dir }).stdout.includes(`## Evidence\n\n- ${today()} .factory/artifacts/F001-rail.png\n`));

  // A file taken after the review is linked on the move to done.
  fs.writeFileSync(path.join(art, "F001-after-review.log"), "x\n");
  const done = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.deepEqual(done.data.evidenceLinked, [".factory/artifacts/F001-after-review.log"]);
  assert.match(run(["ticket", "move", "F001", "done"], { cwd: dir }).stdout, /already in done/);

  const evidence = json(["ticket", "show", "F001"], { cwd: dir }).data.evidence;
  assert.deepEqual(evidence.map((e) => e.path).sort(), [
    ".factory/artifacts/F001-after-review.log",
    ".factory/artifacts/F001-rail.png",
    ".factory/artifacts/shots/f001-markdown-parity.png",
    ".factory/artifacts/verify-F001.md",
  ]);
  assert.ok(evidence.every((e) => e.note === ""), "an auto-linked file carries no note");
});

test("a move to in-progress links nothing", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-F001.md"), "x\n");
  const r = json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.equal(r.data.evidenceLinked, undefined);
  assert.deepEqual(json(["ticket", "show", "F001"], { cwd: dir }).data.evidence, []);
});

test("evidence the repository ignores is marked local only", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  gitRepo(dir);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F001-shot.png"), "png\n");
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-F001.md"), "findings\n");
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });

  const text = fs.readFileSync(path.join(dir, ".factory/tickets/in-review/F001-login.md"), "utf8");
  assert.ok(text.includes(`- ${today()} .factory/artifacts/F001-shot.png (local only)\n`), text);
  assert.ok(text.includes(`- ${today()} .factory/artifacts/verify-F001.md\n`), text);
  const evidence = json(["ticket", "show", "F001"], { cwd: dir }).data.evidence;
  assert.equal(evidence.find((e) => e.path.endsWith(".png")).local, true);
  assert.equal(evidence.find((e) => e.path.endsWith(".md")).local, false);
});

test("ticket show --json returns evidence as date, path, note and local", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/report.md"), "findings\n");
  json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "what it shows"], { cwd: dir });
  const shown = json(["ticket", "show", "F001"], { cwd: dir });
  assert.deepEqual(shown.data.evidence, [{ date: today(), path: ".factory/artifacts/report.md", note: "what it shows", local: false }]);
  assert.ok(shown.data.contents.includes("## Evidence"), "the text is the file as it is");
});

test("a milestone carries its evidence the same way", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-M1.md"), "findings\n");

  assert.equal(json(["milestone", "evidence", "M1", ".factory/artifacts/nope.md"], { cwd: dir }).data.error.code, "no-such-file");
  const r = json(["milestone", "evidence", "M1", ".factory/artifacts/verify-M1.md", "proof round 1"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(json(["milestone", "evidence", "M1", ".factory/artifacts/verify-M1.md"], { cwd: dir }).data.added, false);

  const text = fs.readFileSync(path.join(dir, ".factory/milestones/M1-first-release.md"), "utf8");
  assert.ok(text.includes(`## Evidence\n\n- ${today()} .factory/artifacts/verify-M1.md - proof round 1\n`), text);
  assert.deepEqual(json(["milestone", "show", "M1"], { cwd: dir }).data.evidence, [
    { date: today(), path: ".factory/artifacts/verify-M1.md", note: "proof round 1", local: false },
  ]);
});

test("help ticket and help milestone mention evidence", () => {
  for (const c of ["ticket", "milestone"]) {
    const { data } = json(["help", c]);
    assert.match(data.usage, new RegExp(`factory ${c} evidence <id> <path>`));
    assert.match(data.detail, /## Evidence/);
  }
});

test("update carries the evidence skills into an existing project and leaves the agreement alone", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir, "--with", "browser-qa,harness-cli"]);
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  fs.writeFileSync(path.join(dir, ".factory/version"), "7\n");
  for (const s of ["verify", "browser-qa", "harness-cli"])
    fs.writeFileSync(path.join(dir, `.claude/skills/${s}/SKILL.md`), shippedV44(`.claude/skills/${s}/SKILL.md`));

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  assert.deepEqual([...r.data.skills].sort(), ["browser-qa", "harness-cli", "verify"]);
  assert.match(fs.readFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "utf8"), /milestone evidence/);
  assert.match(fs.readFileSync(path.join(dir, ".claude/skills/browser-qa/SKILL.md"), "utf8"), /## Evidence/);
  assert.match(fs.readFileSync(path.join(dir, ".claude/skills/harness-cli/FORMATS.md"), "utf8"), /## Evidence/);
  assert.equal(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), agreement, "the agreement did not change");
  assert.equal(fs.readFileSync(path.join(dir, ".factory/version"), "utf8").trim(), VERSION);
});

// ─────────────────────────────────────────── cloud mode

// The harness on a machine with nobody at the keyboard. One switch in .factory/config, and
// what would have been said to the user goes out through .factory/state/outbox.jsonl.
function cloud(dir) {
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: cloud\n");
}

function outbox(dir) {
  const f = path.join(dir, ".factory/state/outbox.jsonl");
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
}

/** Run a PreToolUse hook the way Claude Code runs it, and give back its decision or null. */
function preToolUse(dir, script, tool_name, tool_input, extra = {}) {
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks", script)], {
    cwd: dir,
    encoding: "utf8",
    input: JSON.stringify({ session_id: "test", cwd: dir, hook_event_name: "PreToolUse", tool_name, tool_input, ...extra }),
  });
  return r.trim() ? JSON.parse(r).hookSpecificOutput : null;
}

test("create and init write mode: local, and help names the file and the modes", () => {
  const dir = project();
  assert.match(fs.readFileSync(path.join(dir, ".factory/config"), "utf8"), /^mode: local$/m);

  const adopted = tmp();
  json(["init", adopted]);
  assert.match(fs.readFileSync(path.join(adopted, ".factory/config"), "utf8"), /^mode: local$/m);

  const help = json(["help"], { cwd: dir });
  assert.equal(help.data.layout.config, ".factory/config");
  assert.deepEqual(help.data.modes.values, ["local", "cloud"]);
  assert.match(run(["help"], { cwd: dir }).stdout, /\.factory\/config says mode: local or mode: cloud\. Missing means local/);
  assert.match(json(["help", "ticket"]).data.usage, /ticket wait <id> "<what you need from the user> - default: <what you do>" --context "<what the work is, why it matters>" \[--tried "<what you tried>"\] \[--to requester\|admin\]/);
});

test("in local mode wait, report and moves write nothing to the outbox", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "an admin token"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  json(["report", "--ticket", "F001", "login", "works"], { cwd: dir });
  assert.deepEqual(outbox(dir), []);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/outbox.jsonl")));
});

test("in cloud mode ticket wait sends the question, to the admin for access words", () => {
  const dir = project();
  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["ticket", "new", "Deploy"], { cwd: dir });

  const r = json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "which colour for the button"], { cwd: dir });
  assert.equal(r.data.to, "requester");
  assert.equal(r.data.outbox, ".factory/state/outbox.jsonl");
  assert.match(run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "which colour"], { cwd: dir }).stdout, /sent to the requester through \.factory\/state\/outbox\.jsonl/);
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "an API token for the staging environment"], { cwd: dir }).data.to, "admin");
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "a decision"], { cwd: dir, }).data.to, "requester");
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "a decision", "--to", "admin"], { cwd: dir }).data.to, "admin");
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "a decision", "--to", "boss"], { cwd: dir }).code, 2, "--to takes two names only");
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "--clear"], { cwd: dir });

  const lines = outbox(dir);
  assert.deepEqual(lines.map((l) => [l.kind, l.to, l.ticket, l.text]), [
    ["question", "requester", "F001", "which colour for the button"],
    ["question", "requester", "F001", "which colour"],
    ["question", "admin", "F002", "an API token for the staging environment"],
    ["question", "requester", "F002", "a decision"],
    ["question", "admin", "F002", "a decision"],
  ]);
  assert.ok(lines.every((l) => !Number.isNaN(Date.parse(l.at))), "every line is stamped");
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8"), /^waiting-on: which colour$/m, "the ticket still records the wait");
});

test("in cloud mode report and the moves to in-review and done go to the outbox", () => {
  const dir = project();
  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.equal(json(["ticket", "move", "F001", "in-review"], { cwd: dir }).data.outbox, ".factory/state/outbox.jsonl");
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const r = json(["report", "--ticket", "F001", "a login page", "You can sign in now", "Password reset comes next"], { cwd: dir });
  assert.equal(r.data.outbox, ".factory/state/outbox.jsonl");
  assert.match(run(["report", "a login page", "works"], { cwd: dir }).stdout, /sent through \.factory\/state\/outbox\.jsonl/);

  const lines = outbox(dir);
  assert.deepEqual(lines.slice(0, 3).map(({ at, ...rest }) => rest), [
    { kind: "status", ticket: "F001", title: "Login", from: "in-progress", to: "in-review" },
    { kind: "status", ticket: "F001", title: "Login", from: "in-review", to: "done" },
    { kind: "report", ticket: "F001", asked: "a login page", bullets: ["You can sign in now", "Password reset comes next"] },
  ]);
  assert.equal(lines.length, 4);
});

test("the question hook does nothing in local mode and refuses the tool in cloud mode", () => {
  const dir = project();
  const ask = { questions: [{ question: "Which colour for the button?", header: "Colour", options: [] }] };
  assert.equal(preToolUse(dir, "cloud-question.mjs", "AskUserQuestion", ask), null, "local: no decision");
  assert.deepEqual(outbox(dir), []);

  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["next"], { cwd: dir });
  const r = preToolUse(dir, "cloud-question.mjs", "AskUserQuestion", ask);
  assert.equal(r.hookEventName, "PreToolUse");
  assert.equal(r.permissionDecision, "deny");
  assert.match(r.permissionDecisionReason, /\.\/factory ticket wait F001 "<the question>" --to requester/);
  const [line] = outbox(dir);
  assert.equal(line.kind, "question");
  assert.equal(line.to, "requester");
  assert.equal(line.ticket, "F001", "the ticket next last handed out");
  assert.equal(line.text, "Which colour for the button?");
  assert.equal(preToolUse(dir, "cloud-question.mjs", "AskUserQuestion", ask, { cwd: os.tmpdir() }), null, "outside a project: no decision");
});

test("the guard hook lets everything through in local mode and refuses the dangerous list in cloud mode", () => {
  const dir = project();
  gitRepo(dir);
  execFileSync("git", ["commit", "-qm", "F000 initial"], { cwd: dir, stdio: "pipe" });
  const bash = (command) => preToolUse(dir, "cloud-guard.mjs", "Bash", { command });
  assert.equal(bash("git push --force origin main"), null, "local: no decision");
  assert.equal(bash("DROP TABLE users"), null);
  assert.deepEqual(outbox(dir), []);

  cloud(dir);
  const refused = [
    "git push --force",
    "git push -f origin feature",
    "rm -rf /tmp/anything",
    "rm -rf ../sibling",
    "rm -rf ~/Library",
    "rm -rf $HOME/x",
    "sudo rm -fr /",
    "psql -c 'DROP TABLE users'",
    "psql -c 'drop database app'",
    "psql -c 'TRUNCATE sessions'",
    "terraform destroy -auto-approve",
    "npx sst remove",
    "npx sst deploy --stage prod",
    "npx sst deploy --stage=production",
  ];
  for (const command of refused) {
    const r = bash(command);
    assert.equal(r?.permissionDecision, "deny", `${command} must be refused`);
    assert.match(r.permissionDecisionReason, /Cloud mode refuses this command/);
  }
  const allowed = [
    // A push to main is allowed: the user decided the branch is recoverable and the factory
    // has to be able to ship unattended. 2026-09-05, .factory/memory.md.
    "git push origin main",
    "git push origin HEAD:master",
    "git push",
    "npm test && git push origin HEAD",
    "git push origin feature-x",
    "git push -u origin feature/menu-fix",
    "git status",
    "rm -rf dist",
    "rm -rf ./node_modules/.cache",
    "rm dist/bundle.js",
    "npm test",
    "npx sst deploy --stage staging",
    "echo production ready",
    "grep -r truncated src/",
  ];
  for (const command of allowed) assert.equal(bash(command), null, `${command} must pass`);

  const lines = outbox(dir);
  assert.deepEqual(lines.map((l) => l.command), refused);
  assert.ok(lines.every((l) => l.kind === "refused" && l.rule && Date.parse(l.at)));
});

test("a git push is allowed on any branch in cloud mode, and a force push is still refused", () => {
  const dir = project();
  gitRepo(dir);
  cloud(dir);
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  const bash = (command) => preToolUse(dir, "cloud-guard.mjs", "Bash", { command });
  git("commit", "-qm", "F000 initial");
  git("checkout", "-qb", "feature");
  assert.equal(bash("git push -u origin feature"), null);
  assert.equal(bash("git push"), null, "the current branch is feature");
  git("checkout", "-q", "main");
  // The user decided the factory may ship to main unattended: a branch is recoverable.
  // 2026-09-05, .factory/memory.md.
  assert.equal(bash("git push"), null, "on main too");
  assert.equal(bash("git push origin main"), null);
  // A force push still goes: it is the one that loses history.
  assert.equal(bash("git push --force origin main")?.permissionDecision, "deny");
  assert.equal(bash("git push -f")?.permissionDecision, "deny");
  // And the destructive rules are untouched.
  assert.equal(bash("psql -c 'DROP DATABASE app'")?.permissionDecision, "deny");
  assert.equal(bash("rm -rf ~/Library")?.permissionDecision, "deny");
});

test("the stop hooks behave the same in cloud mode", () => {
  const dir = project();
  gitRepo(dir);
  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "keep-going still pushes the board");
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], { cwd: dir, encoding: "utf8" });
  assert.equal(r, "", "board-commit still says nothing on stdout");
  assert.match(execFileSync("git", ["log", "-1", "--format=%s"], { cwd: dir, encoding: "utf8" }), /^board: .*F001 new/, "and still commits the board");
  assert.deepEqual(outbox(dir), [], "and neither writes to the outbox");
});

test("update brings the cloud hooks, their registration and the agreement paragraph to an older project", () => {
  const dir = project();
  for (const h of ["cloud-question.mjs", "cloud-guard.mjs"]) fs.rmSync(path.join(dir, `.factory/hooks/${h}`));
  const settings = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  delete settings.hooks.PreToolUse;
  settings.hooks.Stop.push({ hooks: [{ type: "command", command: "echo mine" }] });
  fs.writeFileSync(path.join(dir, ".claude/settings.json"), JSON.stringify(settings, null, 2) + "\n");
  // The agreement as the harness shipped it before cloud mode, with its skills region intact.
  const agreement = agreementV11();
  const [before, after] = agreement.split(/`\.factory\/config` says which mode[\s\S]*?\n\n/);
  assert.ok(after, "the paragraph is in a fresh agreement");
  fs.writeFileSync(path.join(dir, "AGENTS.md"), before + after);
  fs.writeFileSync(path.join(dir, ".factory/version"), "9\n");

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  for (const h of ["cloud-question.mjs", "cloud-guard.mjs"]) {
    assert.ok(fs.existsSync(path.join(dir, `.factory/hooks/${h}`)), `${h} is back`);
    assert.equal(r.data.surfaces.hooks[`.factory/hooks/${h}`], "refreshed");
  }
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.deepEqual(cfg.hooks.PreToolUse.map((e) => e.matcher), ["AskUserQuestion", "Bash|Edit|MultiEdit|Write|NotebookEdit"]);
  assert.ok(cfg.hooks.PreToolUse[0].hooks[0].command.includes("cloud-question.mjs"));
  assert.ok(cfg.hooks.PreToolUse[1].hooks[0].command.includes("cloud-guard.mjs"));
  assert.ok(cfg.hooks.Stop.some((e) => e.hooks[0].command === "echo mine"), "their own hook survives");
  assert.equal(r.data.surfaces.agreement, "refreshed", "the prior hash is listed, so the old agreement is recognised as ours");
  const updatedAgreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(updatedAgreement, /`\.factory\/config` sets `mode: local` or `mode: cloud`/);
  assert.match(updatedAgreement, /In `mode: cloud`, each question is a `ticket wait`/);
  assert.equal(fs.readFileSync(path.join(dir, ".factory/version"), "utf8").trim(), VERSION);
});

// ─────────────────────────────────────────── F072: a slot for each parallel agent

test("slot take gives each live agent its own number, the same one again, and frees a dead one", () => {
  const a = project();
  const b = project();
  const slots = tmp();
  const as = (session, extra = {}) => ({ env: { FACTORY_SESSION: session, FACTORY_SLOT_DIR: slots, ...extra } });
  const take = (dir, session, ...args) => json(["slot", "take", ...args], { cwd: dir, ...as(session) });
  assert.equal(take(a, "s1").data.slot, 1);
  assert.equal(take(a, "s1").data.again, true, "the same session and name get the same slot");
  assert.equal(take(a, "s1").data.slot, 1);
  assert.equal(take(a, "s1", "--as", "agent-b").data.slot, 2, "a second agent under one session gets its own slot");
  assert.equal(take(b, "s2").data.slot, 3, "slots are for the machine, across projects");
  const list = json(["slot", "list"], { cwd: a, ...as("s1") }).data.slots;
  assert.deepEqual(list.map((r) => [r.slot, r.name, r.live]), [[1, "main", true], [2, "agent-b", true], [3, "main", true]]);
  // s2's heartbeat is 31 minutes old: its slot is free for the next caller.
  const old = new Date(Date.now() - 31 * 60_000);
  fs.utimesSync(path.join(b, ".factory/state/heartbeat/s2"), old, old);
  assert.equal(take(a, "s3").data.slot, 3, "a dead session's slot goes to the next caller");
  assert.deepEqual(json(["slot", "free", "--as", "agent-b"], { cwd: a, ...as("s1") }).data.freed, [2]);
  assert.equal(take(b, "s4").data.slot, 2, "a freed slot is taken again");
  const none = run(["slot", "take", "--json"], { cwd: a, env: { FACTORY_SLOT_DIR: slots } });
  assert.notEqual(none.code, 0);
  assert.match(none.stdout, /no-session/);
  assert.match(run(["help", "slot"]).stdout, /3000 \+ slot \* 10/);
});

test("slot take never gives a dead slot to two live agents that ask at once", async () => {
  const dir = project();
  for (let round = 0; round < 8; round++) {
    const slots = tmp();
    // Several dead slots give the race more places to happen.
    for (const n of [1, 2, 3]) fs.writeFileSync(path.join(slots, `${n}.json`), JSON.stringify({ root: dir, session: "dead", name: "main" }));
    const takes = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        new Promise((resolve) =>
          execFile(process.execPath, [CLI, "slot", "take", "--json"], { cwd: dir, env: cleanEnv({ FACTORY_SESSION: `p${round}-${i}`, FACTORY_SLOT_DIR: slots }) }, (e, out) => resolve(JSON.parse(out).slot)),
        ),
      ),
    );
    assert.equal(new Set(takes).size, 8, `round ${round}: slots ${takes}`);
    assert.equal(fs.readdirSync(slots).filter((f) => f.endsWith(".json")).length, 8);
  }
});

test("a decision whose own text has a Retired or Superseded line stays live, and add refuses one that ends so", () => {
  const dir = project();
  json(["memory", "add", "Old API note", "Retired: the v1 API.\n\nWe keep v2."], { cwd: dir });
  json(["memory", "add", "Other", "Superseded by: D009 is how the old file said it.\n\nStill true."], { cwd: dir });
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 2);
  json(["memory", "index"], { cwd: dir });
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 2, "a rebuild keeps both");
  const r = run(["memory", "add", "Bad", "Retired: 2026-01-01 - x", "--json"], { cwd: dir });
  assert.notEqual(r.code, 0);
});

test("a supersede that crashed between the archive and memory.md loses no live decision", () => {
  const dir = project();
  json(["memory", "add", "A", "Alpha."], { cwd: dir });
  json(["memory", "add", "B", "Beta."], { cwd: dir });
  // The archive as a crashed `supersede D001` left it: D003 never reached memory.md.
  fs.writeFileSync(path.join(dir, ".factory/memory-archive.md"), "# Memory archive\n\n### D001 - 2026-11-08 - A\n\nAlpha.\n\nSuperseded by: D003\n");
  const list = json(["memory", "list"], { cwd: dir }).data;
  assert.deepEqual(list.index.map((e) => e.id), ["D001", "D002"]);
  json(["memory", "add", "Unrelated"], { cwd: dir });
  assert.equal(json(["memory", "show", "D001"], { cwd: dir }).data.supersededBy, null, "D001 does not point at the unrelated D003");
  assert.doesNotMatch(fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8"), /D001/);
});

// C037: two one-time commands left in version 43, and the help overview is short.
test("C037: memory migrate and ticket renumber say in one line that they left", () => {
  const dir = project();
  for (const args of [["memory", "migrate"], ["ticket", "renumber", "x.md"]]) {
    const r = run(args, { cwd: dir });
    assert.equal(r.code, 2);
    assert.equal(r.stderr, `error: ${args.slice(0, 2).join(" ")} left in version 43.\n`);
  }
  fs.writeFileSync(path.join(dir, ".factory/memory.md"), OLD_MEMORY);
  const old = run(["memory", "add", "New"], { cwd: dir });
  assert.equal(old.code, 2);
  assert.match(old.stderr, /### D001 - <date> - <title>.*memory index/);
});

test("C037: the help overview names each command and each path in at most 1731 bytes", () => {
  const r = run(["help"]);
  assert.ok(Buffer.byteLength(r.stdout) <= 1731, `${Buffer.byteLength(r.stdout)} bytes`);
  for (const c of json(["help"]).data.commands) assert.match(r.stdout, new RegExp(`\\b${c.name}\\b`), c.name);
  for (const p of Object.values(json(["help"]).data.layout)) assert.ok(r.stdout.includes(p), p);
});
