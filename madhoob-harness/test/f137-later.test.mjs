// F137: a Later list before To do - work that is not for now, and a check that old work is still wanted.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { json, project } from "./_stop-hook-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("F137: ticket later takes a ticket out of the work of now, next never gives it, and ticket now brings it back", () => {
  const dir = project();
  json(["ticket", "new", "Dark mode"], { cwd: dir });
  json(["ticket", "new", "Sign-in page"], { cwd: dir });
  const r = json(["ticket", "later", "F001", "the user wants the sign-in first"], { cwd: dir, env: { FACTORY_NOW: "2026-10-01T09:00:00.000Z" } });
  assert.equal(r.code, 0);
  assert.equal(r.data.since, "2026-10-01T09:00:00.000Z");
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F002");
  json(["ticket", "move", "F002", "cancelled"], { cwd: dir });
  const stop = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(stop.action, "stop");
  assert.deepEqual(stop.later, ["F001"]);
  assert.match(stop.reason, /F001 is in Later: not for now\./);
  // goal done does not count it as open work.
  assert.equal(json(["goal", "continue"], { cwd: dir }).code, 0);
  assert.equal(json(["goal", "done", "the sign-in"], { cwd: dir }).code, 0);
  assert.equal(json(["ticket", "later", "F001"], { cwd: dir }).code, 2, "a reason is needed");
  assert.equal(json(["ticket", "now", "F001"], { cwd: dir }).code, 0);
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F001");
  assert.equal(json(["ticket", "now", "F001"], { cwd: dir }).data.error.code, "not-later");
  assert.doesNotMatch(fs.readFileSync(path.join(dir, json(["ticket", "show", "F001"], { cwd: dir }).data.path), "utf8"), /^later/m);
});

test("F137: status --json has later with the reason and the date of each item, and a parked ticket in the same list", () => {
  const dir = project();
  json(["ticket", "new", "Dark mode"], { cwd: dir });
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  json(["ticket", "later", "F001", "not for this goal"], { cwd: dir, env: { FACTORY_NOW: "2026-10-01T09:00:00.000Z" } });
  json(["people", "set", "Beyon IT", "the network", "--state", "not-yet"], { cwd: dir });
  json(["ticket", "wait", "F002", "May I open the port? - default: closed", "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I open it", "--blocker", "Beyon IT"], { cwd: dir });
  const later = json(["status"], { cwd: dir }).data.later;
  assert.deepEqual(later[0], { item: "F001", title: "Dark mode", why: "not for this goal", since: "2026-10-01T09:00:00.000Z", kind: "later", question: null, blocker: null });
  assert.equal(later[1].item, "F002");
  assert.equal(later[1].kind, "parked");
  assert.equal(later[1].blocker, "Beyon IT");
  assert.equal(later[1].question, "May I open the port?");
  assert.equal(later[1].why, "Beyon IT is not available yet");
  // The existing parked field stays as it is.
  assert.equal(json(["status"], { cwd: dir }).data.parked[0].item, "F002");
  // A start brings Later work back.
  json(["start", "F001"], { cwd: dir });
  assert.equal(json(["status"], { cwd: dir }).data.later.filter((l) => l.kind === "later").length, 0);
});

test("F137: the dream skill lists each Later item older than 30 days as one group card: keep, or cancel", () => {
  const skill = fs.readFileSync(path.resolve(HERE, "../../.claude/skills/harness-dream/SKILL.md"), "utf8");
  assert.match(skill, /each item of\s+`later` whose `since` is older than 30 days/);
  assert.match(skill, /Old work in Later: Do we keep these items, or cancel them\?/);
  assert.match(skill, /- \[ \] Keep all/);
  assert.match(skill, /- \[ \] Cancel all/);
});

test("F137 fix 2: ticket later respects the hold of a live session as a move does", () => {
  const dir = project();
  json(["ticket", "new", "Search"], { cwd: dir });
  json(["start", "F001"], { cwd: dir, env: { FACTORY_SESSION: "other-live" } });
  const refused = json(["ticket", "later", "F001", "not now"], { cwd: dir, env: { FACTORY_SESSION: "me" } });
  assert.equal(refused.code, 2);
  assert.equal(refused.data.error.code, "held");
  assert.match(refused.data.error.message, /^F001 is held by session other-live/);
  assert.equal(json(["ticket", "later", "F001", "not now", "--take"], { cwd: dir, env: { FACTORY_SESSION: "me" } }).code, 0);
  assert.equal(json(["ticket", "later", "F001", "again"], { cwd: dir, env: { FACTORY_SESSION: "other-live" } }).code, 0, "the holder itself may");
});

test("F137 fix 9: a parked ticket with a Later mark shows one time, as parked, with its Later reason", () => {
  const dir = project();
  json(["ticket", "new", "Pay"], { cwd: dir });
  json(["people", "set", "Finance", "card provider", "--state", "not-yet"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider? - default: none", "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "Stripe", "--blocker", "Finance"], { cwd: dir });
  json(["ticket", "later", "F001", "after the launch"], { cwd: dir });
  const later = json(["status"], { cwd: dir }).data.later;
  assert.deepEqual(later.map((l) => [l.item, l.kind, l.why]), [["F001", "parked", "after the launch"]]);
});
