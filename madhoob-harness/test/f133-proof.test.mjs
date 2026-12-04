// F133: a screenshot or a video in the ticket, when the user asks for it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { json, project } from "./_stop-hook-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(HERE, "../templates/basic/.claude/skills");
const front = (dir, id) => fs.readFileSync(path.join(dir, json(["ticket", "show", id], { cwd: dir }).data.path), "utf8");

test("F133: ticket proof records the request, and done needs an image or a video file of the ticket on the disk", () => {
  const dir = project();
  json(["ticket", "new", "Reset form"], { cwd: dir });
  json(["ticket", "new", "Sign-up video"], { cwd: dir });
  assert.equal(json(["ticket", "proof", "F001", "screenshot"], { cwd: dir }).data.proof, "screenshot");
  assert.match(front(dir, "F001"), /^proof: screenshot$/m);
  const refused = json(["done", "F001"], { cwd: dir });
  assert.equal(refused.code, 2);
  assert.match(refused.data.error.message, /the user asked for a screenshot of this ticket, and no image file of it is on the disk/);
  assert.match(refused.data.error.message, /"No screen: <why>"/);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F001-form.png"), "png");
  const done = json(["done", "F001"], { cwd: dir });
  assert.equal(done.code, 0);
  assert.deepEqual(done.data.evidenceLinked, [".factory/artifacts/F001-form.png"]);

  json(["ticket", "proof", "F002", "video"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F002-still.png"), "png");
  assert.match(json(["done", "F002"], { cwd: dir }).data.error.message, /no video file of it/);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F002-sign-up.webm"), "webm");
  assert.equal(json(["done", "F002"], { cwd: dir }).code, 0);
  assert.equal(json(["ticket", "proof", "F002", "gif"], { cwd: dir }).code, 2);
});

test("F133: a ticket with no screen says so in one line; proof none clears the request", () => {
  const dir = project();
  json(["ticket", "new", "Nightly export job"], { cwd: dir });
  json(["ticket", "proof", "F001", "video"], { cwd: dir });
  const f = path.join(dir, json(["ticket", "show", "F001"], { cwd: dir }).data.path);
  fs.appendFileSync(f, "\nNo screen: the export job runs at night and has no page.\n");
  assert.equal(json(["done", "F001"], { cwd: dir }).code, 0);
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "proof", "F002", "screenshot"], { cwd: dir });
  json(["ticket", "proof", "F002", "none"], { cwd: dir });
  assert.match(front(dir, "F002"), /^proof:$/m);
  assert.equal(json(["done", "F002"], { cwd: dir }).code, 0);
});

test("F133: goal proof sets each open ticket of the goal with a screen, and each new ticket of the goal", () => {
  const dir = project();
  json(["ticket", "new", "Home page"], { cwd: dir });
  json(["ticket", "new", "Cron cleanup"], { cwd: dir });
  const cron = path.join(dir, json(["ticket", "show", "F002"], { cwd: dir }).data.path);
  fs.appendFileSync(cron, "\nNo screen: a cron job.\n");
  const r = json(["goal", "proof", "screenshot"], { cwd: dir }).data;
  assert.deepEqual(r.tickets, ["F001"]);
  assert.deepEqual(r.noScreen, ["F002"]);
  assert.match(front(dir, "F001"), /^proof: screenshot$/m);
  assert.doesNotMatch(front(dir, "F002"), /^proof:/m);
  json(["ticket", "new", "Settings page"], { cwd: dir });
  assert.match(front(dir, "F003"), /^proof: screenshot$/m);
  assert.deepEqual(json(["goal", "proof", "none"], { cwd: dir }).data.tickets, ["F001", "F003"]);
  json(["ticket", "new", "After"], { cwd: dir });
  assert.doesNotMatch(front(dir, "F004"), /^proof:/m);
});

test("F133: grilling asks one time for the full goal or the named features, and recommends one; browser-qa records the video", () => {
  const grilling = fs.readFileSync(path.join(SKILLS, "grilling/SKILL.md"), "utf8");
  assert.match(grilling, /Proof: For which features do you want a screenshot or a video in the ticket\?/);
  assert.match(grilling, /- \[ \] The full goal, screenshots/);
  assert.match(grilling, /- \[ \] Only <the features that you name>, videos/);
  assert.match(grilling, /- \[ \] None - no picture/);
  assert.match(grilling, /Recommended: <one option> - <the reason>/);
  assert.match(grilling, /\.\/factory goal proof screenshot\|video/);
  const qa = fs.readFileSync(path.join(SKILLS, "browser-qa/SKILL.md"), "utf8");
  assert.match(qa, /playwright-cli video-start/);
  assert.match(qa, /10 to 60\s+seconds/);
  assert.match(qa, /steps of "How to\s+try it"/);
  assert.match(qa, /on <environment>/);
});
