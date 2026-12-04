// F138: a session that stopped by an error with work left shows on the board.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { as, hook, json, project, transcriptOf } from "./_stop-hook-helpers.mjs";

const beatFile = (dir, session) => path.join(dir, ".factory/state/heartbeat", session);
const age = (file, minutes) => {
  const t = new Date(Date.now() - minutes * 60_000);
  fs.utimesSync(file, t, t);
};

test("F138: status --json has stalled: a session with work in progress, no sign of life for 10 minutes, and no allowed stop", () => {
  const dir = project();
  json(["ticket", "new", "Card payment"], { cwd: dir });
  json(["ticket", "new", "Receipt"], { cwd: dir });
  json(["start", "F001"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "s1" } });
  json(["start", "F002"], { cwd: dir, ...as("s2") });
  age(beatFile(dir, "s2"), 3);
  age(beatFile(dir, "s1"), 25);
  const stalled = json(["status"], { cwd: dir }).data.stalled;
  assert.equal(stalled.length, 1, "a session seen 3 minutes ago is not stalled");
  assert.equal(stalled[0].session, "s1");
  assert.equal(stalled[0].host, "claude");
  assert.deepEqual(stalled[0].tickets, ["F001"]);
  assert.ok(stalled[0].minutes >= 24 && stalled[0].minutes <= 26);
  assert.ok(Math.abs(Date.parse(stalled[0].since) - (Date.now() - 25 * 60_000)) < 60_000);
  age(beatFile(dir, "s2"), 40);
  const both = json(["status"], { cwd: dir }).data.stalled;
  assert.deepEqual(both.map((s) => [s.session, s.host]), [["s1", "claude"], ["s2", "unknown"]]);
});

test("F138: the stop check records each allowed stop, so a normal stop is never in the list", () => {
  const dir = project();
  json(["ticket", "new", "Card payment"], { cwd: dir });
  json(["start", "F001"], { cwd: dir, ...as("s1") });
  age(beatFile(dir, "s1"), 30);
  assert.equal(json(["status"], { cwd: dir }).data.stalled.length, 1);
  // A session that took no work in this transcript ends its turn: the stop check allows it.
  const r = hook(dir, { session_id: "s1", transcript_path: transcriptOf("{}") });
  assert.equal(r, null, "an allowed stop with no line");
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/keep-going-turn-s1")));
  assert.deepEqual(json(["status"], { cwd: dir }).data.stalled, []);
});

test("F138 fix 10: a heartbeat up to 30 seconds after the allowed stop is the same stop; later is a new turn", () => {
  const dir = project();
  json(["ticket", "new", "Card payment"], { cwd: dir });
  json(["start", "F001"], { cwd: dir, ...as("s1") });
  age(beatFile(dir, "s1"), 30);
  const lastBeat = fs.statSync(beatFile(dir, "s1")).mtimeMs;
  const turn = path.join(dir, ".factory/state/keep-going-turn-s1");
  fs.writeFileSync(turn, new Date(lastBeat - 20_000).toISOString() + "\n");
  assert.deepEqual(json(["status"], { cwd: dir }).data.stalled, [], "a parallel stop hook beat 20 s after the mark");
  fs.writeFileSync(turn, new Date(lastBeat - 90_000).toISOString() + "\n");
  assert.deepEqual(json(["status"], { cwd: dir }).data.stalled.map((s) => s.session), ["s1"]);
});
