// The judge skill: score.mjs turns judge files into the score line of a target, and the judge
// brief carries the rubric and the images only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(HERE, "../templates/basic/.claude/skills/judge");
const SCORE = path.join(SKILL, "score.mjs");
const STATES = ["trick-kickflip", "trick-heelflip", "menu"];

const run = (...args) => spawnSync(process.execPath, [SCORE, ...args], { encoding: "utf8" });

function fixture(t) {
  const refs = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "judge-test-")));
  t.after(() => fs.rmSync(refs, { recursive: true, force: true }));
  fs.mkdirSync(path.join(refs, "captures"));
  fs.mkdirSync(path.join(refs, "scores"));
  for (const s of STATES) {
    fs.writeFileSync(path.join(refs, `${s}.png`), "ref");
    fs.writeFileSync(path.join(refs, "captures", `${s}.png`), "cap");
  }
  fs.writeFileSync(path.join(refs, "rubric.md"), "# Rubric\n\n- 1.0 - Light matches.\n");
  return refs;
}

const judge = (refs, name, cases) =>
  fs.writeFileSync(path.join(refs, "scores", `${name}.json`), JSON.stringify({ cases }));

test("score.mjs prints one line with the median of each case and of the cases", (t) => {
  const refs = fixture(t);
  judge(refs, "a", { "trick-kickflip": 0.2, "trick-heelflip": { score: 0.9, why: "x" }, menu: 0.5 });
  judge(refs, "b", { "trick-kickflip": 0.4, "trick-heelflip": { score: 0.1, why: "y" }, menu: 0.6 });
  judge(refs, "c", { "trick-kickflip": 0.9, "trick-heelflip": { score: 0.7, why: "z" }, menu: 0.7 });
  const r = run(refs);
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trim().split("\n");
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), {
    score: 0.6,
    cases: { menu: 0.6, "trick-heelflip": 0.7, "trick-kickflip": 0.4 },
  });
});

test("an even panel takes the mean of the two middle scores", (t) => {
  const refs = fixture(t);
  judge(refs, "a", { "trick-kickflip": 0.2, "trick-heelflip": 0.2, menu: 0.2 });
  judge(refs, "b", { "trick-kickflip": 0.6, "trick-heelflip": 0.6, menu: 0.6 });
  assert.equal(JSON.parse(run(refs).stdout).score, 0.4);
});

test("score.mjs fails on a missing capture, a missing case and a stale judge file", (t) => {
  const refs = fixture(t);
  judge(refs, "a", { "trick-kickflip": 0.5, menu: 0.5 });
  let r = run(refs);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /"trick-heelflip"/);

  judge(refs, "a", { "trick-kickflip": 0.5, "trick-heelflip": 0.5, menu: 0.5 });
  const old = new Date(Date.now() - 60_000);
  fs.utimesSync(path.join(refs, "scores", "a.json"), old, old);
  r = run(refs);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /older than the images/);

  fs.rmSync(path.join(refs, "captures", "menu.png"));
  r = run(refs);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no capture for state "menu"/);
});

test("the judge brief holds the rubric and the images only", (t) => {
  const template = fs.readFileSync(path.join(SKILL, "judge-brief.md"), "utf8");
  const slots = [...template.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
  assert.deepEqual(slots, ["pairs", "rubric"]);
  assert.doesNotMatch(template, /\b(plan|diff|reasoning|ticket)\b/i);

  const refs = fixture(t);
  const r = run("brief", refs);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Light matches/);
  for (const s of STATES) {
    assert.ok(r.stdout.includes(`- ${s}: reference ${path.join(refs, `${s}.png`)} - capture ${path.join(refs, "captures", `${s}.png`)}`));
  }
  assert.doesNotMatch(r.stdout, /\{\{/);
});
