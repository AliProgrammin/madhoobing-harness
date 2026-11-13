// F106: the user learns at once that a feature is ready to try, and where.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = process.env.FACTORY_TEST_CLI || path.resolve(HERE, "../bin/factory.mjs");

function project(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-ready-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, "app");
  const e = { ...process.env };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) delete e[k];
  const run = (...args) => {
    const r = spawnSync(process.execPath, [CLI, ...args, "--json"], { cwd: fs.existsSync(dir) ? dir : base, env: e, encoding: "utf8" });
    return { code: r.status, data: r.stdout ? JSON.parse(r.stdout) : null };
  };
  assert.equal(run("create", dir, "--hosts", "claude").code, 0);
  const map = (text) => fs.appendFileSync(path.join(dir, ".factory/verify.md"), text);
  const ready = () => JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/ready.json"), "utf8"));
  return { dir, run, map, ready };
}
const entry = (name, where) => `\n### ${name}\n- Get to it: ${where}\n- Use it: click Vote\n- Traps: none\n`;

test("F106: a feature of the map is ready when its ticket is done, and the agent is told to say it at once", (t) => {
  const p = project(t);
  p.map(entry("Old feature", "http://localhost:3000/old"));
  p.run("ticket", "new", "Lunch vote");
  p.run("ticket", "new", "Other work");
  // The first done records what the map has, with no date: old, not news.
  const other = p.run("ticket", "move", "F002", "done");
  assert.equal(other.data.ready, undefined);
  assert.deepEqual(p.ready().map((r) => [r.feature, r.at]), [["Old feature", null]]);

  p.map(entry("Lunch vote (F001)", "open https://lunch.example.com/vote, sign in as a member"));
  p.map(entry("Not built (F003)", "nowhere"));
  p.run("ticket", "new", "Not built");
  assert.equal(p.run("ticket", "move", "F003", "in-progress").data.ready, undefined, "only done makes a feature ready");
  const done = p.run("ticket", "move", "F001", "done");
  assert.deepEqual(done.data.ready.map((r) => [r.feature, r.url]), [["Lunch vote (F001)", "https://lunch.example.com/vote"]], "the entry of an open ticket is not ready");
  assert.ok(done.data.ready[0].at);

  const human = spawnSync(process.execPath, [CLI, "status"], { cwd: p.dir, encoding: "utf8" }).stdout;
  assert.match(human, /ready to try:\n.*Lunch vote \(F001\) - open https:\/\/lunch\.example\.com\/vote/);
  assert.doesNotMatch(human, /Old feature/);
  assert.equal(p.run("ticket", "move", "F001", "done").data?.ready, undefined, "said one time");
});

test("F106: the report carries a feature that became ready since the last done", (t) => {
  const p = project(t);
  p.run("ticket", "new", "Lunch vote");
  p.run("ticket", "move", "F001", "done");
  p.map(entry("Lunch vote (F001)", "https://lunch.example.com/vote"));
  const r = spawnSync(process.execPath, [CLI, "report", "a vote", "the vote works"], { cwd: p.dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /- Ready to try: Lunch vote \(F001\) - https:\/\/lunch\.example\.com\/vote/);
  const again = spawnSync(process.execPath, [CLI, "report", "a vote", "the vote works"], { cwd: p.dir, encoding: "utf8" });
  assert.doesNotMatch(again.stdout.split("##")[1], /Ready to try/);
});

test("F106: the template entry of a new project is never a feature", (t) => {
  const p = project(t);
  p.run("ticket", "new", "Work");
  p.run("ticket", "move", "F001", "done");
  assert.deepEqual(p.ready(), []);
});
