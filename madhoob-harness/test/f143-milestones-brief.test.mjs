// F143: a board that shows what matters - at most 3 milestones in work, and the link to the brief.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CLI, cleanEnv, json, project } from "./_stop-hook-helpers.mjs";

/** Milestones M1..Mn, each with one done ticket and one open ticket (in work), plus M(n+1) with a
 *  todo ticket only (not in work). */
function board(inWork) {
  const dir = project();
  for (let i = 1; i <= inWork + 1; i++) json(["milestone", "new", `Scope ${i}`], { cwd: dir });
  const ids = {};
  for (let i = 1; i <= inWork; i++) {
    const done = json(["ticket", "new", `Done ${i}`, "--milestone", `M${i}`], { cwd: dir }).data.item;
    json(["done", done], { cwd: dir });
    ids[`M${i}`] = json(["ticket", "new", `Open ${i}`, "--milestone", `M${i}`], { cwd: dir }).data.item;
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
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, ids.fresh, "a milestone that is done is no longer in work");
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
  for (const m of ["M2", "M3", "M4"]) assert.equal(json(["start", ids[m]], { cwd: dir }).code, 0, "nothing is refused");
});

test("F143: a bug that breaks live use is free of the limit, and next gives it first", () => {
  const { dir } = board(3);
  assert.equal(json(["ticket", "new", "Feature", "--breaks-live"], { cwd: dir }).code, 2, "bugs only");
  const bug = json(["ticket", "new", "Sign-in is down", "--type", "bug", "--milestone", "M4", "--breaks-live"], { cwd: dir }).data.item;
  assert.match(fs.readFileSync(path.join(dir, json(["ticket", "show", bug], { cwd: dir }).data.path), "utf8"), /^breaks-live: yes$/m);
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, bug);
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
  const add = json(["brief", "add", "Do everything on the backlog"], { cwd: dir }).data;
  assert.match(add.catchAll[0], /^R3 fits each ticket/);
  assert.equal(json(["brief", "add", "A user can export the list"], { cwd: dir }).data.catchAll, undefined);
  assert.match(spawnSync(process.execPath, [CLI, "brief", "add", "Close all tasks"], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout, /warning: R5 fits each ticket/);
});

test("F143: the 3 first lines name each line of the brief that has no ticket", () => {
  const dir = project();
  json(["brief", "set", "A user can pay\nA user gets a receipt\nA user sees the history"], { cwd: dir });
  json(["ticket", "new", "Card form", "--serves", "R1"], { cwd: dir });
  const where = json(["status"], { cwd: dir }).data.where;
  assert.deepEqual(where.briefNoTicket, ["R2", "R3"]);
  assert.match(where.left, /R2, R3 of the brief have no ticket\./);
});
