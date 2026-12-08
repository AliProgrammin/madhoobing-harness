// F143: a board that shows what matters - at most 3 milestones in work, and the link to the brief.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CLI, as, cleanEnv, json, project } from "./_stop-hook-helpers.mjs";


/** Milestones M1..Mn, each in work (a ticket in progress) with one more todo ticket, plus M(n+1)
 *  with a todo ticket only (not in work). */
function board(inWork) {
  const dir = project();
  for (let i = 1; i <= inWork + 1; i++) json(["milestone", "new", `Scope ${i}`], { cwd: dir });
  const ids = {};
  for (let i = 1; i <= inWork; i++) {
    ids[`M${i}`] = json(["ticket", "new", `Open ${i}`, "--milestone", `M${i}`], { cwd: dir }).data.item;
    json(["start", ids[`M${i}`]], { cwd: dir });
    ids[`N${i}`] = json(["ticket", "new", `Next ${i}`, "--milestone", `M${i}`], { cwd: dir }).data.item;
  }
  ids.fresh = json(["ticket", "new", "A new scope", "--milestone", `M${inWork + 1}`], { cwd: dir }).data.item;
  return { dir, ids };
}

test("F143: next gives the work of the milestones in work, the oldest first, and opens no fourth milestone", () => {
  const { dir, ids } = board(3);
  const first = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(first.item, ids.M1);
  assert.deepEqual(first.notInWork, [ids.fresh]);
  assert.deepEqual(first.inWork, ["M1", "M2", "M3"]);
  assert.match(first.hint, new RegExp(`${ids.fresh} waits: 3 milestones are in work \\(M1, M2, M3\\), and milestones-in-work in \\.factory/config is 3\\. Finish one of them first\\.`));
  for (const m of ["M1", "M2", "M3"]) json(["done", ids[m]], { cwd: dir });
  const after = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(after.item, ids.N1, "a milestone with no agent work in it is no longer in work");
  assert.equal(after.notInWork, undefined);
});

test("F143: the number is in the project config", () => {
  const { dir, ids } = board(2);
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.notInWork, undefined, "2 in work, the limit is 3");
  fs.appendFileSync(path.join(dir, ".factory/config"), "milestones-in-work: 2\n");
  assert.deepEqual(json(["next", "--peek"], { cwd: dir }).data.notInWork, [ids.fresh]);
});

test("F143: a project with more milestones in work than the limit is not blocked", () => {
  const { dir, ids } = board(4);
  const r = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(r.action, "implement");
  assert.equal(r.item, ids.M1);
  for (const m of ["N2", "N3", "N4"]) assert.equal(json(["start", ids[m]], { cwd: dir }).code, 0, "nothing is refused");
});

test("F143: a bug that breaks live use is free of the limit, and next gives it first of the new work", () => {
  const { dir, ids } = board(3);
  assert.equal(json(["ticket", "new", "Feature", "--breaks-live"], { cwd: dir }).code, 2, "bugs only");
  const bug = json(["ticket", "new", "Sign-in is down", "--type", "bug", "--milestone", "M4", "--breaks-live"], { cwd: dir }).data.item;
  assert.match(fs.readFileSync(path.join(dir, json(["ticket", "show", bug], { cwd: dir }).data.path), "utf8"), /^breaks-live: yes$/m);
  assert.ok(!(json(["next", "--peek"], { cwd: dir }).data.notInWork || []).includes(bug));
  for (const m of ["M1", "M2", "M3"]) json(["done", ids[m]], { cwd: dir });
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, bug);
});

test("F143 fix 5: a bug that breaks live use comes before each ticket that the asking session does not have in progress, proof tickets too", () => {
  const dir = project();
  for (const t of ["Mine", "Theirs", "Proof", "New work"]) json(["ticket", "new", t], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("me") });
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir, ...as("other") });
  json(["ticket", "move", "F003", "in-review"], { cwd: dir });
  const bug = json(["ticket", "new", "Sign-in is down", "--type", "bug", "--breaks-live"], { cwd: dir }).data.item;
  const peek = (id) => json(["next", "--peek"], { cwd: dir, ...as(id) }).data.item;
  assert.equal(peek("me"), "F001", "the work of the asking session comes first");
  assert.equal(peek("third"), bug, "before a proof ticket and before new work");
  assert.match(json(["help", "ticket"], { cwd: dir }).data.detail, /next gives it before each ticket that the asking session does not have in progress, proof tickets too/);
});

test("F143 fix 2: a milestone counts as in work only with agent work in it, and next never stops while a free ticket exists", () => {
  // Case A: 3 milestones, each with a done ticket and an open ticket that waits on the user, is in
  // Later, or waits for the owner's try. The only free work is in a fourth milestone.
  const a = project();
  for (let i = 1; i <= 4; i++) json(["milestone", "new", `Milestone ${i}`], { cwd: a });
  for (let i = 1; i <= 3; i++) {
    json(["done", json(["ticket", "new", `Done work ${i}`, "--milestone", `M${i}`], { cwd: a }).data.item], { cwd: a });
    const w = json(["ticket", "new", `Waiting work ${i}`, "--milestone", `M${i}`], { cwd: a }).data.item;
    if (i === 1) json(["ticket", "wait", w, "Which colour? - default: blue", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I use red"], { cwd: a });
    if (i === 2) json(["ticket", "later", w, "not now"], { cwd: a });
    if (i === 3) json(["ticket", "move", w, "in-review", "--waits", "user", "--why", "only the owner can see the colour"], { cwd: a });
  }
  const freeA = json(["ticket", "new", "Free work in milestone 4", "--milestone", "M4"], { cwd: a }).data.item;
  const na = json(["next", "--peek"], { cwd: a }).data;
  assert.equal(na.action, "implement");
  assert.equal(na.item, freeA);
  // Case B: 3 milestones held by a ticket in review for the owner's try each, and free work in M4.
  const b = project();
  for (let i = 1; i <= 4; i++) json(["milestone", "new", `Milestone ${i}`], { cwd: b });
  for (let i = 1; i <= 3; i++) {
    const w = json(["ticket", "new", `Tried by user ${i}`, "--milestone", `M${i}`], { cwd: b }).data.item;
    json(["ticket", "move", w, "in-review", "--waits", "user", "--why", "only the owner can try it live"], { cwd: b });
  }
  const freeB = json(["ticket", "new", "Free work in milestone 4", "--milestone", "M4"], { cwd: b }).data.item;
  assert.equal(json(["next", "--peek"], { cwd: b }).data.item, freeB);
  // The limit only orders the work: with no free ticket in the 3 milestones in work, the oldest free
  // ticket of another milestone comes, with a line that says so.
  const c = board(3).dir;
  for (let i = 1; i <= 3; i++) {
    json(["done", `F00${2 * i - 1}`], { cwd: c });
    json(["start", `F00${2 * i}`], { cwd: c });
    json(["ticket", "wait", `F00${2 * i}`, `Q${i}? - default: x`, "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: c });
  }
  const nc = json(["next", "--peek"], { cwd: c }).data;
  assert.equal(nc.action, "implement");
  assert.equal(nc.item, "F007");
});

test("F143: in a project with a brief, a new ticket names its line or says outside with a reason", () => {
  const dir = project();
  json(["brief", "set", "A user can pay with a card\nA user gets a receipt"], { cwd: dir });
  const none = json(["ticket", "new", "Card form"], { cwd: dir });
  assert.equal(none.code, 2);
  assert.equal(none.data.error.code, "needs-serves");
  assert.match(none.data.error.message, /The lines: R1\. A user can pay with a card; R2\. A user gets a receipt/);
  assert.equal(json(["ticket", "new", "Card form", "--serves", "outside"], { cwd: dir }).code, 2, "outside needs a reason");
  const out = json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "the team asked for it"], { cwd: dir });
  assert.equal(out.code, 0);
  assert.match(fs.readFileSync(path.join(dir, out.data.path), "utf8"), /^outside-why: the team asked for it$/m);
  assert.equal(json(["ticket", "new", "Card form", "--serves", "R1"], { cwd: dir }).code, 0);
});

test("F143: a line of the brief that fits each ticket gets a warning when it is written", () => {
  const dir = project();
  const set = json(["brief", "set", "A user can pay with a card\nFinish every open ticket"], { cwd: dir }).data;
  assert.match(set.warning, /R2 fits each ticket: "Finish every open ticket"\. A line of the brief says what must work for the user\./);
  const add = json(["brief", "add", "Close the backlog before the release"], { cwd: dir }).data;
  assert.match(add.catchAll[0], /^R3 fits each ticket/);
  // Fix 9: a product sentence gets no warning, only a line about the work items of the project.
  for (const line of ["A user sees each item of the cart", "Any task can be shared", "The board shows the status of each order", "A user can export the list"]) {
    assert.equal(json(["brief", "add", line], { cwd: dir }).data.catchAll, undefined, line);
  }
  assert.match(spawnSync(process.execPath, [CLI, "brief", "add", "All tickets close before the release"], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout, /warning: R8 fits each ticket/);
});

test("F143: the 3 first lines name each line of the brief that has no ticket", () => {
  const dir = project();
  json(["brief", "set", "A user can pay\nA user gets a receipt\nA user sees the history"], { cwd: dir });
  json(["ticket", "new", "Card form", "--serves", "R1"], { cwd: dir });
  const where = json(["status"], { cwd: dir }).data.where;
  assert.deepEqual(where.briefNoTicket, ["R2", "R3"]);
  assert.match(where.left, /R2, R3 of the brief have no ticket\./);
});
