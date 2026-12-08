import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  here,
  CLI,
  TEMPLATE,
  FIXTURES,
  cleanEnv,
  json,
  as,
  project,
  gitRepo,
  WORK_LINE,
  HANDOFF_LINE,
  transcriptOf,
  hook,
  engine,
  INPUT,
  backdate,
  bash,
  KILLS,
  CODEX_WORK,
  codexStop,
  handoffBoard,
  ticketText,
  legacyWait,
} from "./_stop-hook-helpers.mjs";

// ─────────────────────────────────────────── B030: stop only when nothing can be built

test("H1: in a pushed turn, a board move does not allow the next stop while next returns implement", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  assert.equal(hook(dir).decision, "block");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const r = hook(dir, { stop_hook_active: true });
  assert.equal(r?.decision, "block", "F002 is still buildable");
  assert.match(r.reason, /F002/);
});

test("H2: goal done with no session does not release a named session, and plain next clears that marker", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const decide = await engine(dir);
  assert.equal(json(["goal", "done", "finished"], { cwd: dir }).code, 0);
  assert.equal(decide({ ...INPUT, cwd: dir, sessionId: "s-named" }).kind, "push", "an unnamed marker is not this session's");
  // A host whose shell carries no session id writes the shared marker, and that host says so.
  assert.equal(decide({ ...INPUT, cwd: dir, sessionId: "oc-1", sharedGoalMarker: true }).kind, "allow");
  json(["next"], { cwd: dir });
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/goal-done-session")));
  assert.equal(decide({ ...INPUT, cwd: dir, sessionId: "oc-1", sharedGoalMarker: true }).kind, "push");
});

test("M1: own in-progress work with no background job is pushed", () => {
  const dir = project();
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  for (let i = 0; i < 3; i++) {
    const r = hook(dir);
    assert.equal(r?.decision, "block", `stop ${i + 1} is pushed`);
    assert.match(r.reason, /F001/);
  }
});

test("M2: another session's in-review ticket is not pushed", () => {
  const dir = project();
  json(["ticket", "new", "Theirs"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s-other") });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir, ...as("s-other") });
  assert.equal(hook(dir), null);
  const next = json(["next", "--session", "test"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  assert.match(next.reason, /F001 is in review under another session, s-other/);
  assert.equal(json(["next", "--session", "s-other"], { cwd: dir }).data.item, "F001", "the owner still gets it");
});

test("M3: a next call before 256 KB of tool output still counts as taking work", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const output = JSON.stringify({ message: { content: [{ type: "tool_result", content: "x".repeat(64 * 1024) }] } });
  const transcript = transcriptOf(WORK_LINE, ...Array(8).fill(output));
  assert.ok(fs.statSync(transcript).size > 256 * 1024);
  assert.equal(hook(dir, { transcript_path: transcript })?.decision, "block");
});

// F135: a milestone that this version made holds goal done until its check passes. These tests are
// about the goal scope, so their milestones are from before that version.
function oldMilestones(dir) {
  const folder = path.join(dir, ".factory/milestones");
  for (const f of fs.readdirSync(folder)) fs.writeFileSync(path.join(folder, f), fs.readFileSync(path.join(folder, f), "utf8").replace(/^made: .*\n/m, ""));
  const config = path.join(dir, ".factory/config");
  fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace(/^checks-from:.*\n/m, ""));
}

test("D108: after continue the goal covers all active milestones, and goal done is refused while work in them is open", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  oldMilestones(dir);
  json(["ticket", "new", "Built", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Unreviewed", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Later", "--milestone", "M2"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s-me") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("s-me") });
  json(["ticket", "move", "F002", "in-review"], { cwd: dir });

  // The same milestone: an open in-review ticket refuses goal done, continue or not.
  const refused = json(["goal", "done", "M1 is built"], { cwd: dir, ...as("s-me") });
  assert.notEqual(refused.code, 0);
  assert.equal(refused.data.error.code, "goal-open");
  assert.match(refused.data.error.message, /F002/);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/goal-done-s-me")));

  // Without continue, M2 is another goal's work.
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  assert.equal(json(["goal", "done", "M1 is built"], { cwd: dir, ...as("s-me") }).code, 0);

  // After continue, it is this goal's work.
  json(["next"], { cwd: dir, ...as("s-me") });
  assert.equal(json(["goal", "continue"], { cwd: dir, ...as("s-me") }).code, 0);
  const all = json(["goal", "done", "M1 is built"], { cwd: dir, ...as("s-me") });
  assert.equal(all.data.error.code, "goal-open");
  assert.match(all.data.error.message, /F003/);
  assert.match(all.data.error.message, /sets the order, not a stop/);
  // Version 72: the user's own words can end the goal before the open work.
  const limited = json(["goal", "done", "M1 is built", "--limit", "build M1, then stop and report"], { cwd: dir, ...as("s-me") });
  assert.equal(limited.code, 0);
  assert.deepEqual(limited.data.left, ["F003"]);
  assert.match(fs.readFileSync(path.join(dir, ".factory/progress.md"), "utf8"), /The user set the limit: "build M1, then stop and report"\. Left open: F003\./);
  json(["next"], { cwd: dir, ...as("s-me") });
  json(["goal", "continue"], { cwd: dir, ...as("s-me") });
  json(["ticket", "move", "F003", "in-progress"], { cwd: dir, ...as("s-me") });
  json(["ticket", "move", "F003", "done"], { cwd: dir, ...as("s-me") });
  assert.equal(json(["goal", "done", "every milestone is built"], { cwd: dir, ...as("s-me") }).code, 0);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/goal-all-s-me")), "a finished goal ends the continue scope");
});

test("the push text says order, priority and reversible choices are not blockers", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const d = (await engine(dir))({ ...INPUT, cwd: dir });
  assert.equal(d.kind, "push");
  assert.match(d.reason, /Order, priority and reversible choices are not blockers/);
  assert.match(d.reason, /\.\/factory memory add/);
});

// ─────────────────────────────────────────── F046: background jobs have a timeout

test("a running background job is owned work, pushed again once its stated timeout passes", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const started = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "npm run e2e", run_in_background: true, timeout: 600_000 } }] } });
  const transcript_path = transcriptOf(WORK_LINE, started);
  const bg = { transcript_path, background_tasks: [{ id: "b1", type: "shell", status: "running", description: "e2e tests", command: "npm run e2e" }] };

  assert.equal(hook(dir, bg)?.decision, "block", "B067: the ready work is listed one time");
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/, "a running job is a pause");
  backdate(dir, "test", 5 * 60_000);
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/, "inside its 10 minute timeout");
  backdate(dir, "test", 6 * 60_000);
  const r = hook(dir, bg);
  assert.equal(r?.decision, "block", "past its stated timeout");
  assert.match(r.reason, /e2e tests/);
  assert.match(r.reason, /10 min/);
  const after = hook(dir, bg);
  assert.doesNotMatch(after?.reason || "", /has run past its timeout/, "the push restarts the clock and promotes the kept shell, so it is not a timeout loop");
  assert.match(after?.reason || "", /The board still has unblocked work: F001/, "B079: a shell kept after 1 check becomes a service");
});

test("a background job with no stated timeout gets the default one", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const bg = { background_tasks: [{ id: "a1", type: "subagent", status: "running", description: "build F001" }] };
  assert.equal(hook(dir, bg)?.decision, "block", "B067: the ready work is listed one time");
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/);
  backdate(dir, "test", 59 * 60_000);
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/);
  backdate(dir, "test", 2 * 60_000);
  assert.equal(hook(dir, bg)?.decision, "block");
});

test("verify run uses caffeinate -i on macOS and runs the command unchanged elsewhere", () => {
  const dir = project();
  gitRepo(dir);
  if (process.platform === "darwin") {
    // A stub named caffeinate, first on PATH, records its arguments and runs the command. The
    // real caffeinate registers its sleep assertion after the shell starts, so a read of
    // `pmset -g assertions` from inside the check failed by chance under load (audit R6).
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), "stop-hook-caffeinate-"));
    const record = path.join(bin, "args");
    fs.writeFileSync(path.join(bin, "caffeinate"), `#!/bin/sh\nprintf '%s\\n' "$@" > "${record}"\nshift\nexec "$@"\n`, { mode: 0o755 });
    const r = json(["verify", "run", "--label", "awake", "echo $0"], { cwd: dir, env: { PATH: `${bin}:${process.env.PATH}` } });
    assert.equal(r.code, 0);
    assert.deepEqual(fs.readFileSync(record, "utf8").trimEnd().split("\n"), ["-i", "/bin/sh", "-c", "echo $0"], "the check runs under caffeinate -i");
    assert.equal(r.data.receipt.checks[0].tail, "/bin/sh", "and the command runs unchanged");
  } else {
    const r = json(["verify", "run", "--label", "plain", "echo $0"], { cwd: dir });
    assert.equal(r.code, 0);
    assert.equal(r.data.receipt.checks[0].tail, "/bin/sh", "the shell runs the command as before");
  }
  const failing = json(["verify", "run", "--label", "fails", "exit 3"], { cwd: dir });
  assert.equal(failing.data.receipt.checks[0].exitCode, 3, "the exit code passes through");
});

// ─────────────────────────────────────────── B035: quieter hooks

function reminder(dir, transcript_path = transcriptOf(WORK_LINE)) {
  const out = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/verify-reminder.mjs")], {
    cwd: dir, encoding: "utf8", input: JSON.stringify({ session_id: "S1", cwd: dir, transcript_path }),
  });
  return out.trim() ? JSON.parse(out).hookSpecificOutput.additionalContext : "";
}

test("verify-reminder ignores markdown, skills, generated and untracked files", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".gitattributes"), "gen/** linguist-generated\n");
  const git = gitRepo(dir);
  // A passing repository receipt at HEAD, so the pile is only what changes below.
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-F000.json"), JSON.stringify({
    scope: "repository", revision: git("rev-parse", "HEAD").trim(), result: "pass", environment: "fixture", checks: [{ command: "fixture", exitCode: 0 }],
  }));
  git("add", "-A");
  git("commit", "-qm", "F000 verify receipt");
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "Docs", "--milestone", "M1"], { cwd: dir });
  assert.equal(reminder(dir), "", "the first stop seeds");

  fs.writeFileSync(path.join(dir, "NOTES.md"), "# notes\n");
  fs.mkdirSync(path.join(dir, ".claude/skills/deploy"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude/skills/deploy/run.mjs"), "export {};\n");
  fs.mkdirSync(path.join(dir, "gen"));
  fs.writeFileSync(path.join(dir, "gen/api.js"), "export {};\n");
  git("add", "-A");
  git("commit", "-qm", "F001 docs");
  fs.writeFileSync(path.join(dir, "scratch.js"), "untracked\n");
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(reminder(dir, transcriptOf(WORK_LINE, JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory ticket move F001 done" } }] } }))), "", "nothing that needs a test changed");

  json(["ticket", "new", "Code", "--milestone", "M1"], { cwd: dir });
  assert.equal(reminder(dir), "", "M1 is open again");
  fs.writeFileSync(path.join(dir, "app.js"), "export const x = 1;\n");
  git("add", "app.js");
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  const note = reminder(dir, transcriptOf(WORK_LINE, JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory ticket move F002 done" } }, { type: "tool_use", name: "Write", input: { file_path: path.join(dir, "app.js") } }] } })));
  assert.match(note, /app\.js/, "real code still gets the note");
  assert.doesNotMatch(note, /NOTES|skills|gen\/api|scratch/);
});

test("verify-reminder stays silent for a session that took no work", () => {
  const dir = project();
  const git = gitRepo(dir);
  const prose = transcriptOf(JSON.stringify({ message: { content: [{ type: "text", text: "run ./factory next" }] } }));
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "Code", "--milestone", "M1"], { cwd: dir });
  assert.equal(reminder(dir, prose), "");
  fs.writeFileSync(path.join(dir, "app.js"), "export const x = 1;\n");
  git("add", "app.js");
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(reminder(dir, prose), "");
});

test("board-commit unstages the board when the commit fails, and has a longer time limit", () => {
  const dir = project();
  const git = gitRepo(dir);
  fs.mkdirSync(path.join(dir, "hooks-fail"));
  fs.writeFileSync(path.join(dir, "hooks-fail/pre-commit"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  git("config", "core.hooksPath", "hooks-fail");
  json(["ticket", "new", "Board change"], { cwd: dir });
  execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], { cwd: dir, encoding: "utf8" });
  assert.equal(git("log", "--format=%s").trim(), "F000 initial", "the commit failed");
  assert.equal(git("diff", "--cached", "--name-only").trim(), "", "nothing stays staged");

  const cfg = JSON.parse(fs.readFileSync(path.join(TEMPLATE, ".claude/settings.json"), "utf8"));
  const entry = cfg.hooks.Stop.flatMap((e) => e.hooks).find((h) => h.command.includes("stop-runner.mjs"));
  assert.ok(entry.timeout >= 60);
});

test(".codex/hooks.json runs the hook from any subfolder", () => {
  const dir = project();
  gitRepo(dir);
  json(["ticket", "new", "Open work"], { cwd: dir });
  const sub = path.join(dir, "src/deep");
  fs.mkdirSync(sub, { recursive: true });
  const { command } = JSON.parse(fs.readFileSync(path.join(dir, ".codex/hooks.json"), "utf8")).hooks.Stop[0].hooks[0];
  const work = JSON.stringify({ type: "event_msg", payload: { type: "item_completed", item: { type: "CommandExecution", command: ["/bin/zsh", "-lc", "./factory next"] } } });
  const r = spawnSync("/bin/sh", ["-c", command], {
    cwd: sub, encoding: "utf8", env: cleanEnv(),
    input: JSON.stringify({ session_id: "cx", cwd: sub, hook_event_name: "Stop", transcript_path: transcriptOf(work) }),
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).decision, "block");
});

// ─────────────────────────────────────────── F050: a local guard after the handoff

const GUARDED = "psql -d demo_db -c 'delete from repos'";

test("local mode after the handoff refuses broad pkill and killall, and the guard: patterns in .factory/config", () => {
  const dir = project();
  fs.appendFileSync(path.join(dir, ".factory/config"), "guard: psql .*demo_db\n");
  const after = transcriptOf(WORK_LINE, HANDOFF_LINE);
  for (const command of [...KILLS, GUARDED]) {
    const r = bash(dir, command, after);
    assert.equal(r?.permissionDecision, "deny", `${command} must be refused`);
  }
  for (const command of ["kill 4242", "kill -9 $PID", "pkill -P 4242", "pgrep -f node", "npm test", "psql -d app_db -c 'select 1'"]) {
    assert.equal(bash(dir, command, after), null, `${command} must pass`);
  }
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/outbox.jsonl")), "local mode writes no outbox");
});

test("before the handoff line, local mode lets everything through except a kill by pattern", () => {
  const dir = project();
  fs.appendFileSync(path.join(dir, ".factory/config"), "guard: psql .*demo_db\n");
  const before = transcriptOf(WORK_LINE, JSON.stringify({ type: "user", message: { role: "user", content: "say Grilling done. Moving to implementing." } }));
  assert.equal(bash(dir, GUARDED, before), null, `${GUARDED} must pass`);
  // A kill by name reaches the processes of other agents, so it is refused in every mode.
  for (const command of KILLS) assert.equal(bash(dir, command, before)?.permissionDecision, "deny", `${command} must be refused`);
  assert.equal(bash(dir, "pkill -f node")?.permissionDecision, "deny", "no transcript, still refused");
});

test("F089: the guard sends a direct plannotator annotate to ./factory review", () => {
  const dir = project();
  assert.ok(fs.existsSync(path.join(dir, ".factory/cli.mjs")), "the project carries the harness CLI");
  for (const command of ["plannotator annotate .factory/plans/plan.md", "PLANNOTATOR_PORT=4390 plannotator annotate a.md b.md --gate", "cd docs && nice plannotator annotate plan.md"]) {
    const r = bash(dir, command);
    assert.equal(r?.permissionDecision, "deny", `${command} must be refused`);
    assert.match(r.permissionDecisionReason, /\.\/factory review <pages> --title/);
  }
  for (const command of ['./factory review .factory/plans/plan.md --title "Plan"', "plannotator --version", "plannotator update --check", 'git commit -m "use plannotator annotate"']) {
    assert.equal(bash(dir, command), null, `${command} must pass`);
  }
  fs.rmSync(path.join(dir, ".factory/cli.mjs"));
  assert.equal(bash(dir, "plannotator annotate plan.md"), null, "without the harness CLI, Plannotator runs directly");
});

test("B064: the guard refuses a kill by pattern through pgrep, and a kill by pid still passes", () => {
  const dir = project();
  for (const command of [
    "pgrep -f node | xargs kill",
    "pgrep node | xargs -n1 kill -9",
    "pgrep -f 'next dev' | xargs -I {} kill {}",
    "kill $(pgrep -f node)",
    'kill -9 "$(pgrep node)"',
    "kill `pgrep -f vite`",
    "npm test; kill $(pidof node)",
  ]) assert.equal(bash(dir, command)?.permissionDecision, "deny", `${command} must be refused`);
  for (const command of [
    "kill 4242",
    "kill -9 $PID",
    "kill $(cat .dev.pid)",
    "pgrep -f node",
    "pgrep -f node | wc -l",
    "kill $(pgrep -P 4242)",
    'git commit -m "Refuse kill $(pgrep -f x) and pgrep | xargs kill"',
    "git commit -m 'Refuse kill `pgrep x`'",
  ]) assert.equal(bash(dir, command), null, `${command} must pass`);
});

test("M5: cloud-guard allows text that only names SQL words, and still refuses real drops", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: cloud\n");
  for (const command of [
    'git commit -m "Truncate long titles"',
    "truncate -s 0 log.txt",
    'grep -rn "DROP TABLE" src/',
    'git log --grep "drop database" | head -5',
  ]) assert.equal(bash(dir, command), null, `${command} must pass`);
  for (const command of [
    "psql -c 'DROP TABLE users'",
    "psql -c 'TRUNCATE sessions'",
    'echo "DROP TABLE users" | psql',
    'grep "DROP TABLE" schema.sql | psql app',
    'git commit -m "$(psql -c \'DROP TABLE x\')"',
    "pkill -f node",
  ]) assert.equal(bash(dir, command)?.permissionDecision, "deny", `${command} must be refused`);
});

// ─────────────────────────────────────────── B040: a session id never names a path outside state

// Every file outside .factory/state and .git, with its text.
function snapshot(dir) {
  const files = {};
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = path.join(rel, e.name);
      if (r === ".git" || r === path.join(".factory", "state")) continue;
      if (e.isDirectory()) walk(r);
      // A link, such as .agents/skills, is its target and not the files behind it.
      else if (e.isSymbolicLink()) files[r] = `-> ${fs.readlinkSync(path.join(dir, r))}`;
      else files[r] = fs.readFileSync(path.join(dir, r), "utf8");
    }
  };
  walk("");
  return files;
}

test("B040: no hook writes outside .factory/state because of a session id", () => {
  const dir = project();
  const git = gitRepo(dir);
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "Code", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M1"], { cwd: dir });
  fs.writeFileSync(path.join(dir, "app.js"), "export const x = 1;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 code");
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const hooks = [
    ["verify-reminder.mjs", transcriptOf(WORK_LINE)],
    ["claude.mjs", transcriptOf(WORK_LINE)],
    ["codex.mjs", transcriptOf(CODEX_WORK)],
    ["cloud-guard.mjs", transcriptOf(WORK_LINE)],
  ];
  for (const session_id of ["../../../memory.md", "../../../../AGENTS.md", "../../../escape", "a/b", "x\ny"]) {
    for (const [name, transcript_path] of hooks) {
      const before = snapshot(dir);
      spawnSync(process.execPath, [path.join(dir, ".factory/hooks", name)], {
        cwd: dir, encoding: "utf8", env: cleanEnv(),
        input: JSON.stringify({ session_id, cwd: dir, hook_event_name: "Stop", tool_name: "Bash", tool_input: { command: "ls" }, transcript_path }),
      });
      assert.deepEqual(snapshot(dir), before, `${name} with session ${JSON.stringify(session_id)}`);
    }
  }
});

// ─────────────────────────────────────────── B041: a live session keeps its heartbeat

test("B041: a Claude Code tool call touches the session's heartbeat, so next elsewhere does not free its ticket", () => {
  const dir = project();
  json(["ticket", "new", "Held work"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("sess-a") });
  const beat = path.join(dir, ".factory/state/heartbeat/sess-a");
  const old = new Date(Date.now() - 31 * 60_000);
  fs.utimesSync(beat, old, old);
  // The wiring: the hook runs on every Bash call and every file edit the session makes.
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.ok(cfg.hooks.PreToolUse.find((g) => g.matcher === "Bash|Edit|MultiEdit|Write|NotebookEdit").hooks.some((h) => h.command.includes("cloud-guard.mjs")));
  execFileSync(process.execPath, [path.join(dir, ".factory/hooks/cloud-guard.mjs")], {
    cwd: dir, encoding: "utf8", env: cleanEnv(),
    input: JSON.stringify({ session_id: "sess-a", cwd: dir, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "npm test" } }),
  });
  assert.ok(Date.now() - fs.statSync(beat).mtimeMs < 60_000, "the heartbeat is fresh");
  const b = json(["next", "--session", "sess-b"], { cwd: dir }).data;
  assert.equal(b.action, "stop");
  assert.deepEqual(b.heldElsewhere, [{ item: "F001", session: "sess-a" }]);
});

test("B041: the Codex stop hook touches the session's heartbeat", () => {
  const dir = project();
  codexStop(dir, "cx-1");
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/heartbeat/cx-1")));
});

// ─────────────────────────────────────────── F047: an allowed stop on a wait says so in one line

test("F047: a stop allowed on a running job says what it waits on and that no action is needed", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  const r = hook(dir, { background_tasks: [{ id: "b1", type: "shell", status: "running", description: "e2e tests" }] });
  assert.equal(r?.decision, undefined, "the stop is allowed");
  assert.equal(r?.hookSpecificOutput, undefined, "nothing wakes the agent");
  assert.equal(r?.systemMessage, "Waiting on background work: e2e tests. No other action is needed.");
});

// F126: these waits are from before the gate (no reason), so the old wait line still names them.
// A wait with a reason goes on the question page: f126-questions.test.mjs.
test("F047: many waits make one short status line, not every question", () => {
  const dir = project();
  const long = "a long question that goes on and on about tenants, tokens and regions ".repeat(4);
  for (let i = 1; i <= 13; i++) {
    json(["ticket", "new", `Needs thing ${i}`], { cwd: dir });
    legacyWait(dir, `F${String(i).padStart(3, "0")}`, `${long} ${i}`);
  }
  const line = hook(dir)?.systemMessage;
  assert.equal(line, "Waiting on your answers to 13 tickets: F001, F002, F003 and 10 more. ./factory status lists them. No other action is needed.");
});

test("F047: one long wait is cut to a short line", () => {
  const dir = project();
  json(["ticket", "new", "Needs a key"], { cwd: dir });
  legacyWait(dir, "F001", "x".repeat(300));
  const line = hook(dir)?.systemMessage;
  assert.ok(line.length < 160, line);
  assert.match(line, /^Waiting on your answer: F001 - x+\u2026\. No other action is needed\.$/);
});

test("F047: a stop allowed on a ticket wait says what it waits on and that no action is needed", () => {
  const dir = project();
  json(["ticket", "new", "Needs a key"], { cwd: dir });
  legacyWait(dir, "F001", "the staging key");
  const r = hook(dir);
  assert.equal(r?.decision, undefined);
  assert.equal(r?.hookSpecificOutput, undefined);
  assert.equal(r?.systemMessage, "Waiting on your answer: F001 - the staging key. No other action is needed.");
  // Codex says the same line in its own shape. F126: its session is new, and the wait is of
  // another session, so its first stop gets the one push for old questions.
  assert.match(codexStop(dir, "cx-2")?.reason || "", /^These questions are old/);
  assert.equal(codexStop(dir, "cx-2")?.systemMessage, r.systemMessage);
  // A board with nothing waiting stays silent.
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "--clear"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(hook(dir), null);
});

test("B042: goal continue after goal done makes the stop hook push open work in another milestone", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  oldMilestones(dir);
  json(["ticket", "new", "Built", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Later", "--milestone", "M2"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("test") });
  assert.equal(json(["goal", "done", "M1"], { cwd: dir, ...as("test") }).code, 0);
  assert.equal(hook(dir), null, "the goal is done");
  assert.equal(json(["goal", "continue"], { cwd: dir, ...as("test") }).code, 0);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/goal-done-test")), "continue clears the goal-done marker");
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir, ...as("test") });
  const r = hook(dir);
  assert.equal(r?.decision, "block");
  assert.match(r.reason, /F002/);
});

// ─────────────────────────────────────────── F053: a usage limit hands the work on at once

// Recorded 2026-09-17: a Claude Code transcript ends in this line when the account hits its limit.
const CLAUDE_LIMIT = fs.readFileSync(path.join(FIXTURES, "claude-rate-limit.jsonl"), "utf8").trim().split("\n");
// The token_count lines of a Codex session log: one before the limit, one at it.
const CODEX_LIMIT = fs.readFileSync(path.join(FIXTURES, "codex-rate-limit.jsonl"), "utf8").trim().split("\n");
const RESET = new Date(1789707600 * 1000).toISOString();

test("F053: session limited frees the session's tickets at once and writes a hand-off", () => {
  const dir = handoffBoard();
  const r = json(["session", "limited", "--until", "1789707600", "--note", "Next: the body tests"], { cwd: dir, ...as("sess-a") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.data.freed, ["F001"]);
  assert.equal(r.data.until, RESET);
  const text = ticketText(dir, "F001");
  assert.match(text, /^session:\s*$/m, "the session field is clear");
  assert.match(text, /## Hand-off/);
  assert.match(text, /sess-a hit its usage limit/);
  assert.ok(text.includes(RESET), "the reset time");
  assert.match(text, /Next: the body tests/);
  assert.match(text, /\?\? parse\.mjs/, "the changed files from git status");
  // The heartbeat is fresh, so only the limit frees the ticket - not the 30-minute rule.
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/limited/sess-a")));
  assert.equal(json(["status"], { cwd: dir }).data.limited[0].session, "sess-a");
  // Without a session there is nothing to free, and a bad time is a refusal.
  assert.equal(json(["session", "limited"], { cwd: dir }).code, 2);
  assert.equal(json(["session", "limited", "--until", "soon"], { cwd: dir, ...as("sess-a") }).code, 2);
});

test("F053: next from another session returns the freed ticket first, with its hand-off note", () => {
  const dir = handoffBoard();
  json(["session", "limited", "--note", "Next: the body tests"], { cwd: dir, ...as("sess-a") });
  const b = json(["next", "--session", "sess-b"], { cwd: dir }).data;
  assert.equal(b.action, "implement");
  assert.equal(b.item, "F001");
  assert.match(b.handoff, /Next: the body tests/);
  assert.match(b.hint, /Hand-off/);
  assert.doesNotMatch(json(["session", "limited", "--note", "x"], { cwd: dir, ...as("sess-a") }).data.freed.join(), /F001/, "a second call frees nothing new");
});

test("F053: a limited session that wakes after the reset takes other work, and the takeover stands", () => {
  const dir = handoffBoard();
  json(["session", "limited", "--until", "1789707600"], { cwd: dir, ...as("sess-a") });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("sess-b") });
  const a = json(["next", "--session", "sess-a"], { cwd: dir }).data;
  assert.equal(a.item, "F002", "free work, not the ticket it lost");
  assert.deepEqual(a.heldElsewhere, [{ item: "F001", session: "sess-b" }]);
  assert.match(ticketText(dir, "F001"), /^session: sess-b$/m);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/limited/sess-a")), "running again ends the limited mark");
});

test("F053: Claude Code's StopFailure on rate_limit frees the ticket with the reset time from the transcript", () => {
  const dir = handoffBoard();
  for (const cfg of [path.join(dir, ".claude/settings.json"), path.join(TEMPLATE, ".claude/settings.json")]) {
    const group = JSON.parse(fs.readFileSync(cfg, "utf8")).hooks.StopFailure?.find((g) => g.matcher === "rate_limit");
    assert.ok(group?.hooks.some((h) => h.command.includes("claude.mjs")), `${cfg} wires StopFailure`);
  }
  const out = hook(dir, {
    session_id: "sess-a",
    hook_event_name: "StopFailure",
    error: "rate_limit",
    error_details: "429",
    last_assistant_message: "You've hit your weekly limit · resets 8am (Asia/Bahrain)",
    transcript_path: transcriptOf(WORK_LINE, ...CLAUDE_LIMIT),
  });
  assert.equal(out, null, "the hook pushes nothing into a limited session");
  const text = ticketText(dir, "F001");
  assert.match(text, /^session:\s*$/m);
  assert.ok(text.includes(RESET), "quotaLimits.resetsAt");
  assert.match(text, /Next: the body tests in parse\.test\.mjs/, "the last message the agent wrote");
});

test("F053: the Codex Stop hook reads the limit from the session log and frees the ticket", () => {
  const dir = handoffBoard();
  const stop = (transcript) => {
    const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/codex.mjs")], {
      cwd: dir, encoding: "utf8", env: cleanEnv(),
      input: JSON.stringify({ session_id: "sess-a", cwd: dir, hook_event_name: "Stop", transcript_path: transcript, last_assistant_message: "Next: the body tests" }),
    });
    return r.stdout.trim() ? JSON.parse(r.stdout) : null;
  };
  // Below the limit: the normal stop decision runs and pushes the open work.
  assert.equal(stop(transcriptOf(CODEX_WORK, CODEX_LIMIT[0]))?.decision, "block");
  assert.match(ticketText(dir, "F001"), /^session: sess-a$/m);
  // At the limit: the ticket goes free with the reset time, and the session is not pushed.
  assert.equal(stop(transcriptOf(CODEX_WORK, ...CODEX_LIMIT)), null);
  const text = ticketText(dir, "F001");
  assert.match(text, /^session:\s*$/m);
  assert.ok(text.includes(RESET), "resets_at of the window at its limit");
  assert.match(text, /Next: the body tests/);
});

