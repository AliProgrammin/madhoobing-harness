// F136: a mode for a known scope - one plan, no stop between scopes, a budget for each scope.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { json, project } from "./_stop-hook-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(HERE, "../templates/basic/.claude/skills");
const lockEnv = () => ({ FACTORY_HEAVY_LOCK_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "f136-lock-")), "heavy.lock") });

test("F136: goal mode records the mode, status --json shows it, and goal done clears it", () => {
  const dir = project();
  assert.equal(json(["status"], { cwd: dir }).data.mode, "steps");
  assert.equal(json(["goal", "mode", "known"], { cwd: dir }).data.mode, "known");
  assert.equal(json(["status"], { cwd: dir }).data.mode, "known");
  assert.equal(json(["goal", "mode", "fast"], { cwd: dir }).code, 2);
  json(["goal", "done", "finished"], { cwd: dir });
  assert.equal(json(["status"], { cwd: dir }).data.mode, "steps");
});

test("F136: in the known mode next says that a normal-risk ticket needs its green checks only, and the review comes at the milestone check", () => {
  const dir = project();
  json(["milestone", "new", "Checkout"], { cwd: dir });
  json(["ticket", "new", "Card payment", "--milestone", "M1"], { cwd: dir });
  const steps = json(["next"], { cwd: dir }).data;
  assert.doesNotMatch(steps.hint, /Known mode/);
  json(["goal", "mode", "known"], { cwd: dir });
  json(["start", "F001"], { cwd: dir });
  const known = json(["next"], { cwd: dir }).data;
  assert.equal(known.mode, "known");
  assert.match(known.hint, /Known mode: a normal-risk ticket needs its green checks only\. For this goal, this replaces the review for each ticket that the agreement names\. The one review comes at \.\/factory milestone check M1\./);
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const review = json(["next"], { cwd: dir }).data;
  assert.doesNotMatch(review.hint, /green checks and one review/);
  // M28: a ticket in review waits for a live proof; the known-mode line follows it.
  assert.match(review.hint, /^F001 waits for a live proof\.[^\n]* Known mode: a normal-risk ticket needs its green checks only\./);
  // The texts that the agent follows say the same.
  assert.match(fs.readFileSync(path.join(SKILLS, "verify/SKILL.md"), "utf8"), /In the known mode \(`\.\/factory goal mode known`\), a normal-risk ticket needs its green checks only/);
  assert.match(fs.readFileSync(path.join(SKILLS, "grilling/SKILL.md"), "utf8"), /Mode: How do I build this goal\?/);
});

test("F136: the milestone check holds the one review in the known mode, and asks one time what code can go", () => {
  const dir = project();
  json(["milestone", "new", "Checkout"], { cwd: dir });
  json(["ticket", "new", "Card payment", "--milestone", "M1"], { cwd: dir });
  json(["done", "F001"], { cwd: dir });
  const file = path.join(dir, ".factory/project.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^- Tests:.*$/m, "- Tests: true"));
  const steps = json(["milestone", "check", "M1"], { cwd: dir, env: lockEnv() }).data;
  assert.equal(steps.review, undefined);
  assert.match(steps.deleteQuestion, /^What code can we delete\?/);
  json(["goal", "mode", "known"], { cwd: dir });
  const known = json(["milestone", "check", "M1"], { cwd: dir, env: lockEnv() }).data;
  assert.match(known.review, /^Known mode: this is the one review of M1, and the check does not pass until you record it\./);
  // Fix round 1: in the known mode the check passes only with the review recorded, in 5 words or more.
  assert.equal(known.result, "failed");
  assert.equal(json(["milestone", "check", "M1", "--reviewed", "looked at it"], { cwd: dir, env: lockEnv() }).code, 2);
  const reviewed = json(["milestone", "check", "M1", "--reviewed", "read the card flow against its Done when list, no fault"], { cwd: dir, env: lockEnv() }).data;
  assert.equal(reviewed.result, "passed");
  assert.match(reviewed.review, /^Known mode: the review of M1 is recorded: \d{4}-\d{2}-\d{2} read the card flow/);
  assert.match(fs.readFileSync(path.join(dir, reviewed.path), "utf8"), /## Review\n\n- \d{4}-\d{2}-\d{2} read the card flow against its Done when list, no fault\n/);
  const answer = json(["milestone", "check", "M1", "--answer", "removed the old cart module"], { cwd: dir }).data;
  assert.equal(answer.deleted, "removed the old cart module");
  const after = json(["milestone", "check", "M1"], { cwd: dir, env: lockEnv() }).data;
  assert.equal(after.deleteQuestion, undefined);
  assert.match(after.deleted[0], /removed the old cart module$/);
  assert.match(fs.readFileSync(path.join(dir, after.path), "utf8"), /## Code to delete\n\n- \d{4}-\d{2}-\d{2} removed the old cart module\n/);
});

test("F136: a milestone budget starts at its first ticket in progress, and next says to record the rest and move on when the work passes it", () => {
  const dir = project();
  json(["milestone", "new", "Checkout"], { cwd: dir });
  json(["milestone", "new", "Reports"], { cwd: dir });
  json(["ticket", "new", "Card payment", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Receipt", "--milestone", "M1"], { cwd: dir });
  assert.equal(json(["milestone", "budget", "M1", "2h"], { cwd: dir }).data.budget, "2h");
  assert.equal(json(["milestone", "budget", "M1", "soon"], { cwd: dir }).code, 2);
  const start = "2026-12-04T08:00:00.000Z";
  json(["start", "F001"], { cwd: dir, env: { FACTORY_NOW: start } });
  const m1 = fs.readFileSync(path.join(dir, ".factory/milestones/M1-checkout.md"), "utf8");
  assert.match(m1, new RegExp(`^started: ${start}$`, "m"));
  assert.equal(json(["next", "--peek"], { cwd: dir, env: { FACTORY_NOW: "2026-12-04T09:00:00.000Z" } }).data.overBudget, undefined);
  const late = json(["next", "--peek"], { cwd: dir, env: { FACTORY_NOW: "2026-12-04T10:30:00.000Z" } }).data;
  assert.deepEqual(late.overBudget.milestone, "M1");
  assert.equal(late.overBudget.minutes, 150);
  assert.match(late.hint, /M1 passed its budget of 2h: 150 min since its first ticket started\. Record the rest that can wait: \.\/factory ticket later <id> "<why>"/);
});

test("F136: a budget set after work started starts its clock at the time it is set; done says the known-mode line", () => {
  const dir = project();
  json(["milestone", "new", "Checkout"], { cwd: dir });
  json(["ticket", "new", "Card payment", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Receipt", "--milestone", "M1"], { cwd: dir });
  json(["start", "F001"], { cwd: dir, env: { FACTORY_NOW: "2026-12-04T06:00:00.000Z" } });
  const set = json(["milestone", "budget", "M1", "2h"], { cwd: dir, env: { FACTORY_NOW: "2026-12-04T09:00:00.000Z" } }).data;
  assert.equal(set.started, "2026-12-04T09:00:00.000Z");
  assert.equal(json(["next", "--peek"], { cwd: dir, env: { FACTORY_NOW: "2026-12-04T10:00:00.000Z" } }).data.overBudget, undefined);
  assert.equal(json(["next", "--peek"], { cwd: dir, env: { FACTORY_NOW: "2026-12-04T11:30:00.000Z" } }).data.overBudget.minutes, 150);
  json(["goal", "mode", "known"], { cwd: dir });
  const done = json(["done", "F001"], { cwd: dir }).data;
  assert.match(done.knownMode, /For this goal, this replaces the review for each ticket that the agreement names\./);
});

test("F136: a question for the user works as in the steps mode", () => {
  const dir = project();
  json(["goal", "mode", "known"], { cwd: dir });
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "new", "Home layout"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider? - default: I wait", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I pay for it"], { cwd: dir });
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F002");
  json(["ticket", "move", "F002", "cancelled"], { cwd: dir });
  const stop = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(stop.action, "stop");
  assert.equal(stop.waiting[0].item, "F001");
});
