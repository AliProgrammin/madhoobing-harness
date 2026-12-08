// F141 F142: no command waits on itself. The board lock is re-entrant in one process, and next,
// next --peek, status and questions finish on boards that mix each state of the milestone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CLI, cleanEnv, gitRepo, json, project } from "./_stop-hook-helpers.mjs";

test("F141: a second take of the board lock in the same process runs at once, and the lock is free after", () => {
  // The lock function as built into the CLI, run in a child process with a hard time limit.
  const src = fs.readFileSync(CLI, "utf8");
  const held = src.match(/^const LOCKS_HELD = new Set\(\);$/m)?.[0];
  const start = src.indexOf("function withDirLock(");
  const body = src.slice(start, src.indexOf("\n}\n", start) + 2);
  assert.ok(held && start > 0, "the CLI has the lock function");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lock-"));
  const script = [
    "const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');",
    "const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };",
    "const LOCK_STALE_MS = 10000;",
    held,
    body,
    `const lock = path.join(${JSON.stringify(dir)}, 'board.lock');`,
    "const inner = withDirLock(lock, () => withDirLock(lock, () => withDirLock(lock, () => 42)));",
    "process.stdout.write(JSON.stringify({ inner, left: fs.existsSync(lock) }));",
  ].join("\n");
  const r = spawnSync(process.execPath, ["-e", script], { encoding: "utf8", timeout: 10_000, killSignal: "SIGKILL" });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.notEqual(r.error?.code, "ETIMEDOUT", "a nested take must not wait on itself");
  assert.deepEqual(JSON.parse(r.stdout), { inner: 42, left: false });
});

/** A project whose AWS login check reads a file: "ok" passes, anything else fails. */
function withLogin(dir) {
  const rules = path.join(dir, ".factory/project.md");
  const flag = path.join(dir, "aws-state");
  fs.writeFileSync(flag, "expired");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^- <login>:.*$/m, `- AWS: expires daily, renews by aws sso login, check: \`grep -q ok ${flag}\``));
  return flag;
}

const strip = (dir, id) => {
  const f = path.join(dir, json(["ticket", "show", id], { cwd: dir }).data.path);
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^(?:review-(?:waits|why|since)|made):.*\n/gm, ""));
};

// Each state of the milestone, as a step on a board. Each step makes its own tickets.
const STATES = {
  proof: (d, n) => json(["ticket", "move", n("Proof"), "in-review"], { cwd: d }),
  user: (d, n) => json(["ticket", "move", n("Try"), "in-review", "--waits", "user", "--why", "only the owner can try the phone app"], { cwd: d }),
  login: (d, n) => json(["ticket", "wait", n("Login"), "--login", "AWS"], { cwd: d }),
  question: (d, n) => json(["ticket", "wait", n("Question"), "Which plan name? - default: Pro", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I keep Pro"], { cwd: d }),
  blocked: (d, n) => json(["ticket", "block", n("Behind"), n("Blocker")], { cwd: d }),
  later: (d, n) => json(["ticket", "later", n("Later"), "not for this goal"], { cwd: d }),
  old: (d, n) => {
    const id = n("Old");
    json(["ticket", "move", id, "in-review"], { cwd: d });
    strip(d, id);
  },
  // The login works again, and its saved result is old: the case that held the lock twice.
  loginStale: (d, n, flag) => {
    json(["ticket", "wait", n("Stale login"), "--login", "AWS"], { cwd: d });
    fs.writeFileSync(flag, "ok");
    const access = path.join(d, ".factory/state/access.json");
    const s = JSON.parse(fs.readFileSync(access, "utf8"));
    s.AWS.checked = new Date(Date.now() - 31 * 60_000).toISOString();
    fs.writeFileSync(access, JSON.stringify(s));
  },
  cancelLater: (d, n) => {
    const blocker = n("Dropped");
    json(["ticket", "block", n("Behind dropped"), blocker], { cwd: d });
    json(["ticket", "move", blocker, "cancelled"], { cwd: d });
  },
  outside: (d, n) => json(["ticket", "move", n("Outside"), "blocked"], { cwd: d }),
  live: (d) => json(["ticket", "new", "Sign-in is down", "--type", "bug", "--breaks-live"], { cwd: d }),
  duplicate: (d, n) => {
    const f = path.join(d, json(["ticket", "show", n("Twin")], { cwd: d }).data.path);
    fs.writeFileSync(f.replace(/\.md$/, "-copy.md"), fs.readFileSync(f, "utf8"));
  },
};
const NAMES = Object.keys(STATES);

test("F141 F142: next, next --peek, status and questions finish in 10 seconds on 12 boards that mix each state", { timeout: 600_000 }, () => {
  for (let b = 0; b < 12; b++) {
    const d = project();
    if (b % 2 === 0) gitRepo(d);
    const flag = withLogin(d);
    let k = 0;
    const n = (title) => json(["ticket", "new", `${title} ${b}-${k++}`], { cwd: d }).data.item;
    // Board b takes 6 states, from a rotating start, and the duplicate id only on boards 5 and 11.
    const picks = Array.from({ length: 6 }, (_, i) => NAMES[(b * 5 + i * 3) % (NAMES.length - 1)]);
    if (b % 6 === 5) picks.push("duplicate");
    for (const s of new Set(picks)) STATES[s](d, n, flag);
    for (const args of [["next"], ["next", "--peek"], ["status"], ["questions"]]) {
      const r = spawnSync(process.execPath, [CLI, ...args, "--json"], { cwd: d, encoding: "utf8", env: cleanEnv({ FACTORY_SESSION: `s${b}` }), timeout: 10_000, killSignal: "SIGKILL" });
      assert.notEqual(r.error?.code, "ETIMEDOUT", `board ${b} (${[...new Set(picks)].join(", ")}): ${args.join(" ")} did not finish in 10 s`);
      assert.ok([0, 2].includes(r.status), `board ${b}: ${args.join(" ")} exit ${r.status} ${r.stdout.slice(0, 200)}`);
    }
  }
});
