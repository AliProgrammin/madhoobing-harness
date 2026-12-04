// F133: a screenshot or a video in the ticket, when the user asks for it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { CLI, cleanEnv, gitRepo, json, project } from "./_stop-hook-helpers.mjs";

// Real files: the proof check reads the first bytes.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00]);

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
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F001-form.png"), PNG);
  const done = json(["done", "F001"], { cwd: dir });
  assert.equal(done.code, 0);
  assert.deepEqual(done.data.evidenceLinked, [".factory/artifacts/F001-form.png"]);

  json(["ticket", "proof", "F002", "video"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F002-still.png"), PNG);
  assert.match(json(["done", "F002"], { cwd: dir }).data.error.message, /no video file of it/);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F002-sign-up.webm"), WEBM);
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

test("F133 fix 1: a proof file that git ignores counts in another checkout of the repository, and the move says where", () => {
  const dir = project();
  const git = gitRepo(dir);
  json(["ticket", "new", "Chart page"], { cwd: dir });
  json(["ticket", "proof", "F001", "screenshot"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F001-chart.png"), PNG);
  assert.equal(json(["ticket", "move", "F001", "in-review"], { cwd: dir }).code, 0);
  assert.notEqual(execFileSync("git", ["check-ignore", ".factory/artifacts/F001-chart.png"], { cwd: dir, encoding: "utf8" }).trim(), "");
  git("add", "-A");
  git("commit", "-qm", "F001: in review");
  const wt = `${dir}-wt`;
  git("worktree", "add", "-q", wt);
  const r = json(["done", "F001"], { cwd: wt });
  assert.equal(r.code, 0, JSON.stringify(r.data));
  assert.ok(r.data.unclear.some((u) => u === `the proof file .factory/artifacts/F001-chart.png is in the checkout ${fs.realpathSync(dir)}, not in this one.` || u.includes(`is in the checkout ${dir}`)), JSON.stringify(r.data.unclear));
  const s = json(["show", "F001", "--short"], { cwd: wt }).data;
  assert.equal(s.proof.files[0].exists, true);
});

test("F133 fix 1: goal done never deletes an old untracked file that an open or done ticket names as proof", () => {
  const dir = project();
  gitRepo(dir);
  json(["ticket", "new", "Chart page"], { cwd: dir });
  const file = path.join(dir, ".factory/artifacts/F001-chart.png");
  const loose = path.join(dir, ".factory/artifacts/nobody.png");
  for (const f of [file, loose]) {
    fs.writeFileSync(f, PNG);
    const old = new Date(Date.now() - 20 * 86_400_000);
    fs.utimesSync(f, old, old);
  }
  assert.equal(json(["goal", "done", "x"], { cwd: dir }).code, 0);
  assert.ok(fs.existsSync(file), "the proof of an open ticket stays, listed or not");
  assert.ok(!fs.existsSync(loose), "a file that nothing names still goes");
});

test("F133 fix 5: the proof file must be inside the project, not empty, and an image or a video by its first bytes", () => {
  const dir = project();
  json(["ticket", "new", "Table page"], { cwd: dir });
  json(["ticket", "proof", "F001", "screenshot"], { cwd: dir });
  const art = (name, bytes) => fs.writeFileSync(path.join(dir, ".factory/artifacts", name), bytes);
  art("F001-notes.txt", "hello");
  art("F001-empty.png", "");
  art("F001-text.png", "not an image at all");
  assert.match(json(["done", "F001"], { cwd: dir }).data.error.message, /no image file of it is on the disk: the first bytes of the file must be those of a png, jpg, gif or webp image/);
  assert.deepEqual(json(["show", "F001", "--short"], { cwd: dir }).data.proof.files.map((f) => [f.path.split("/").pop(), f.kind]), [["F001-empty.png", "other"], ["F001-notes.txt", "other"], ["F001-text.png", "other"]]);
  json(["ticket", "new", "Map page"], { cwd: dir });
  json(["ticket", "proof", "F002", "video"], { cwd: dir });
  art("F002-still.png", PNG);
  assert.equal(json(["done", "F002"], { cwd: dir }).code, 2, "an image does not answer a video request");
  art("F002-clip.mp4", Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]));
  assert.equal(json(["done", "F002"], { cwd: dir }).code, 0);
  // A hand-written evidence line outside the project is refused, and show never returns it.
  json(["ticket", "new", "List page"], { cwd: dir });
  const f = path.join(dir, json(["ticket", "show", "F003"], { cwd: dir }).data.path);
  fs.writeFileSync(path.join(path.dirname(dir), "outside.png"), PNG);
  fs.appendFileSync(f, "\n## Evidence\n\n- 2026-12-04 ../outside.png - shot\n");
  const r = json(["done", "F003"], { cwd: dir, env: { FACTORY_TICKET_CHECK: "" } });
  assert.match(r.data.error.message, /the proof file \.\.\/outside\.png is outside the project/);
  assert.deepEqual(json(["show", "F003", "--short"], { cwd: dir }).data.proof.files, []);
  // "No screen:" needs a reason, outside an HTML comment.
  json(["ticket", "new", "Log page"], { cwd: dir });
  json(["ticket", "proof", "F004", "screenshot"], { cwd: dir });
  const g = path.join(dir, json(["ticket", "show", "F004"], { cwd: dir }).data.path);
  fs.appendFileSync(g, "\nNo screen: -\n<!--\nNo screen: hidden in a comment\n-->\n");
  assert.equal(json(["done", "F004"], { cwd: dir }).code, 2);
  fs.appendFileSync(g, "No screen: the log is a file on the server\n");
  assert.equal(json(["done", "F004"], { cwd: dir }).code, 0);
});
