// M12: the stop hook lets an agent stop only when nothing in its goal can be built, a
// background job is owned work with a timeout, the hooks are quieter, and a local session
// past the handoff cannot kill the user's apps by accident. Each test names the audit or
// pain-point item it proves (.factory/artifacts/harness-audit-2026-09-28.md, pain-points-2026-10-01.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, "../bin/factory.mjs");
const TEMPLATE = path.resolve(here, "../templates/basic");

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) if (!(k in extra)) delete env[k];
  return env;
}

function json(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args, "--json"], { cwd: opts.cwd, encoding: "utf8", env: cleanEnv(opts.env) });
  return { code: r.status, data: JSON.parse(r.stdout) };
}

const as = (id) => ({ env: { FACTORY_SESSION: id } });

function project() {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "stop-hook-test-")), "app");
  assert.equal(json(["create", dir, "--hosts", "codex,cursor,opencode"]).code, 0);
  return dir;
}

function gitRepo(dir) {
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", "-A");
  git("commit", "-qm", "F000 initial");
  return git;
}

const WORK_LINE = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next --json" } }] } });
const HANDOFF_LINE = JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "Grilling done. Moving to implementing." }] } });

function transcriptOf(...lines) {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "stop-hook-transcript-")), "t.jsonl");
  fs.writeFileSync(p, lines.join("\n") + "\n");
  return p;
}

function hook(dir, input = {}) {
  const transcript_path = input.transcript_path ?? transcriptOf(WORK_LINE);
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path, ...input }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  return r.trim() ? JSON.parse(r) : null;
}

async function engine(dir) {
  return (await import(path.join(dir, ".factory/hooks/engine.mjs"))).decide;
}
const INPUT = { isSubagent: false, sessionId: "eng", tookWork: true, maxContinuations: 6 };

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

test("D108: after continue the goal covers all active milestones, and goal done is refused while work in them is open", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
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

function backdate(dir, session, ms) {
  const file = path.join(dir, `.factory/state/keep-going-jobs-${session}`);
  const clock = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const id of Object.keys(clock)) clock[id] -= ms;
  fs.writeFileSync(file, JSON.stringify(clock));
}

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
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/, "the push restarts the clock, so it is not a loop");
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
  const entry = cfg.hooks.Stop.flatMap((e) => e.hooks).find((h) => h.command.includes("board-commit.mjs"));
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

function bash(dir, command, transcript_path) {
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/cloud-guard.mjs")], {
    cwd: dir, encoding: "utf8",
    input: JSON.stringify({ session_id: "test", cwd: dir, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...(transcript_path ? { transcript_path } : {}) }),
  });
  return r.trim() ? JSON.parse(r).hookSpecificOutput : null;
}

const KILLS = ["pkill -f node", "pkill node", "sudo pkill -9 -f 'next dev'", "killall Chrome", "npm test; killall -9 Docker"];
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

test("F089: the guard sends a direct plannotator annotate to the plan-review command", () => {
  const dir = project();
  const has = fs.existsSync(path.join(dir, ".claude/skills/plan-review/review.mjs"));
  assert.ok(has, "the project carries the plan-review command");
  for (const command of ["plannotator annotate .factory/plans/plan.md", "PLANNOTATOR_PORT=4390 plannotator annotate a.md b.md --gate", "cd docs && nice plannotator annotate plan.md"]) {
    const r = bash(dir, command);
    assert.equal(r?.permissionDecision, "deny", `${command} must be refused`);
    assert.match(r.permissionDecisionReason, /node \.claude\/skills\/plan-review\/review\.mjs --title/);
  }
  for (const command of ['node .claude/skills/plan-review/review.mjs --title "Plan" .factory/plans/plan.md', "plannotator --version", "plannotator update --check", 'git commit -m "use plannotator annotate"']) {
    assert.equal(bash(dir, command), null, `${command} must pass`);
  }
  fs.rmSync(path.join(dir, ".claude/skills/plan-review"), { recursive: true });
  assert.equal(bash(dir, "plannotator annotate plan.md"), null, "without the skill, Plannotator runs directly");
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

const CODEX_WORK = JSON.stringify({ type: "event_msg", payload: { type: "item_completed", item: { type: "CommandExecution", command: ["/bin/zsh", "-lc", "./factory next"] } } });

function codexStop(dir, session_id) {
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/codex.mjs")], {
    cwd: dir, encoding: "utf8", env: cleanEnv(),
    input: JSON.stringify({ session_id, cwd: dir, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }),
  });
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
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

test("F047: many waits make one short status line, not every question", () => {
  const dir = project();
  const long = "a long question that goes on and on about tenants, tokens and regions ".repeat(4);
  for (let i = 1; i <= 13; i++) {
    json(["ticket", "new", `Needs thing ${i}`], { cwd: dir });
    json(["ticket", "wait", `F${String(i).padStart(3, "0")}`, `${long} ${i}`], { cwd: dir });
  }
  const line = hook(dir)?.systemMessage;
  assert.equal(line, "Waiting on your answers to 13 tickets: F001, F002, F003 and 10 more. ./factory status lists them. No other action is needed.");
});

test("F047: one long wait is cut to a short line", () => {
  const dir = project();
  json(["ticket", "new", "Needs a key"], { cwd: dir });
  json(["ticket", "wait", "F001", "x".repeat(300)], { cwd: dir });
  const line = hook(dir)?.systemMessage;
  assert.ok(line.length < 160, line);
  assert.match(line, /^Waiting on your answer: F001 - x+\u2026\. No other action is needed\.$/);
});

test("F047: a stop allowed on a ticket wait says what it waits on and that no action is needed", () => {
  const dir = project();
  json(["ticket", "new", "Needs a key"], { cwd: dir });
  json(["ticket", "wait", "F001", "the staging key"], { cwd: dir });
  const r = hook(dir);
  assert.equal(r?.decision, undefined);
  assert.equal(r?.hookSpecificOutput, undefined);
  assert.equal(r?.systemMessage, "Waiting on your answer: F001 - the staging key. No other action is needed.");
  // Codex says the same line in its own shape.
  assert.equal(codexStop(dir, "cx-2")?.systemMessage, r.systemMessage);
  // A board with nothing waiting stays silent.
  json(["ticket", "wait", "F001", "--clear"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(hook(dir), null);
});

test("B042: goal continue after goal done makes the stop hook push open work in another milestone", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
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

const FIXTURES = path.join(here, "fixtures");
// Recorded 2026-09-17: a Claude Code transcript ends in this line when the account hits its limit.
const CLAUDE_LIMIT = fs.readFileSync(path.join(FIXTURES, "claude-rate-limit.jsonl"), "utf8").trim().split("\n");
// The token_count lines of a Codex session log: one before the limit, one at it.
const CODEX_LIMIT = fs.readFileSync(path.join(FIXTURES, "codex-rate-limit.jsonl"), "utf8").trim().split("\n");
const RESET = new Date(1789707600 * 1000).toISOString();

function handoffBoard() {
  const dir = project();
  const git = gitRepo(dir);
  json(["ticket", "new", "Parser"], { cwd: dir });
  json(["ticket", "new", "Later"], { cwd: dir });
  json(["ticket", "new", "Last"], { cwd: dir });
  git("add", "-A");
  git("commit", "-qm", "F001 board");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("sess-a") });
  fs.writeFileSync(path.join(dir, "parse.mjs"), "export const parse = () => 1;\n");
  return dir;
}

const ticketText = (dir, id) => {
  for (const s of ["todo", "in-progress", "in-review", "done"]) {
    const d = path.join(dir, ".factory/tickets", s);
    const f = fs.existsSync(d) && fs.readdirSync(d).find((n) => n.startsWith(id));
    if (f) return fs.readFileSync(path.join(d, f), "utf8");
  }
  return null;
};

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

// ─────────────────────────────────────────── F003: cursor-agent runs the harness

// Recorded 2026-10-20 from cursor-agent 2026.09.26 in a scratch project: the stop payload, and
// the transcript up to the Shell call that ran ./factory next.
const CURSOR_STOP = JSON.parse(fs.readFileSync(path.join(FIXTURES, "cursor-stop.json"), "utf8"));
const CURSOR_TRANSCRIPT = fs.readFileSync(path.join(FIXTURES, "cursor-transcript.jsonl"), "utf8").trim().split("\n");

function cursorStop(dir, extra = {}, transcript = transcriptOf(...CURSOR_TRANSCRIPT)) {
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/cursor.mjs")], {
    cwd: dir, encoding: "utf8", env: cleanEnv(),
    input: JSON.stringify({ ...CURSOR_STOP, workspace_roots: [dir], transcript_path: transcript, ...extra }),
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

test("F003: the Cursor stop hook pushes open work as a followup_message", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const r = cursorStop(dir);
  assert.deepEqual(Object.keys(r), ["followup_message"]);
  assert.match(r.followup_message, /^The board still has unblocked work: F001 - "Open work"\./);
});

test("F003: the Cursor hook stays quiet for a session that took no work, an aborted turn and an empty board", () => {
  const dir = project();
  assert.equal(cursorStop(dir), null, "an empty board");
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.equal(cursorStop(dir, {}, transcriptOf(CURSOR_TRANSCRIPT[0])), null, "the prompt names ./factory next, but no command ran it");
  assert.equal(cursorStop(dir, { status: "aborted" }), null, "the user's stop");
});

test("F003: the Cursor budget hands back before Cursor's loop_limit cuts the hook off", () => {
  const dir = project();
  json(["ticket", "new", "Stuck"], { cwd: dir });
  const said = [0, 1, 2, 3, 4, 5].map((loop_count) => cursorStop(dir, { loop_count })?.followup_message ?? null);
  // Four pushes, then the hand-back as the fifth and last followup Cursor lets through.
  assert.ok(said.slice(0, 4).every((t) => /^The board still has unblocked work/.test(t)));
  assert.match(said[4], /automatic continuations are spent/);
  assert.equal(said[5], null, "said once");
  // Progress resets the engine's budget, but not Cursor's count: the last followup is the hand-back.
  const other = project();
  json(["ticket", "new", "Moving"], { cwd: other });
  const last = cursorStop(other, { loop_count: 4 }).followup_message;
  assert.match(last, /F001/);
  assert.match(last, /last automatic turn Cursor allows/);
});

test("F003: soft notes are dropped under Cursor, since each one costs a turn", () => {
  const dir = project();
  json(["ticket", "new", "Asks"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which colour? - default: blue"], { cwd: dir });
  assert.equal(cursorStop(dir), null, "a waiting line has no user-only channel here");
});

test("F003: claude.mjs leaves a stop raised by Cursor to cursor.mjs", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.equal(hook(dir)?.decision, "block", "under Claude Code it pushes");
  const other = project();
  json(["ticket", "new", "Open work"], { cwd: other });
  assert.equal(hook(other, { cursor_version: CURSOR_STOP.cursor_version }), null, "under Cursor it is silent");
});

test("F003: an error stop frees the session's tickets with a hand-off", () => {
  const dir = handoffBoard();
  assert.equal(cursorStop(dir, { session_id: "sess-a", status: "error" }), null);
  const text = ticketText(dir, "F001");
  assert.match(text, /^session:\s*$/m);
  assert.match(text, /sess-a hit its usage limit/);
});

// ─────────────────────────────────────────── B062: the stop hook pushes only when it helps

test("B062: a failed next --peek never runs a real next, and the stop is allowed", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  // A vendored CLI that fails the peek and records any other call.
  const marker = path.join(dir, "real-next-ran");
  fs.writeFileSync(path.join(dir, ".factory/cli.mjs"), `import fs from "node:fs";\nif (process.argv.includes("--peek")) process.exit(1);\nfs.writeFileSync(${JSON.stringify(marker)}, process.argv.join(" "));\nconsole.log(JSON.stringify({ action: "implement", item: "F001", status: "todo", reason: "x", hint: "y" }));\n`);
  assert.equal(hook(dir), null, "fail open");
  assert.ok(!fs.existsSync(marker), "no real next ran");
});

test("B062: a plain next from another session does not lift the user's pause", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  // The next of s-other claims F001, so this session still has F002 to be pushed on.
  json(["ticket", "new", "More work"], { cwd: dir });
  json(["pause"], { cwd: dir, ...as("test") });
  assert.equal(hook(dir), null, "paused");
  assert.ok(!json(["next"], { cwd: dir, ...as("s-other") }).data.resumed, "another session does not resume");
  assert.equal(hook(dir), null, "still paused");
  // The session that paused, a person's own shell and goal continue each lift it.
  assert.equal(json(["next"], { cwd: dir, ...as("test") }).data.resumed, true);
  json(["pause"], { cwd: dir, ...as("test") });
  assert.equal(json(["goal", "continue"], { cwd: dir, ...as("s-other") }).code, 0);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/hook-pause")), "the user's continue lifts it");
  assert.equal(hook(dir)?.decision, "block");
});

test("B064: the help of pause and next says who lifts a pause", () => {
  for (const name of ["pause", "next"]) {
    const help = JSON.stringify(json(["help", name]).data);
    assert.match(help, /the session that set it/, `${name}: names the session that set it`);
    assert.match(help, /no session id/, `${name}: names a shell with no session id`);
    assert.match(help, /goal continue/, `${name}: names goal continue`);
    assert.doesNotMatch(help, /next `?(factory next`? )?(removes|clears|lifts)|Clears a pause|lifts a pause -|until the next `?factory next/i, `${name}: no line says that any next lifts it`);
  }
  const dir = project();
  const said = spawnSync(process.execPath, [CLI, "pause"], { cwd: dir, encoding: "utf8", env: cleanEnv({ FACTORY_SESSION: "s1" }) }).stdout;
  assert.match(said, /^paused/);
  assert.doesNotMatch(said, /until the next \S*factory next/, "the pause output says no next lifts it");
});

test("B062: ticket moves by another session do not reset this session's push budget", () => {
  const dir = project();
  for (let i = 1; i <= 13; i++) json(["ticket", "new", `Work ${i}`], { cwd: dir });
  const said = [];
  for (let i = 0; i < 12; i++) {
    said.push(codexStop(dir, "cx"));
    // Between two stops, another live session takes a ticket.
    json(["ticket", "move", `F${String(i + 2).padStart(3, "0")}`, "in-progress"], { cwd: dir, ...as("s-other") });
  }
  assert.equal(said.filter((r) => r?.decision === "block").length, 6, "6 pushes at most");
  assert.match(said[6]?.systemMessage, /continuations are spent/, "then one hand-back");
  assert.ok(said.slice(7).every((r) => r === null), "then silence");
});

test("B064: a direct close or a release by another session does not reset this session's push budget", () => {
  const cases = {
    "ticket new and ticket done": (dir) => {
      const id = json(["ticket", "new", "X"], { cwd: dir, ...as("s2") }).data.item;
      assert.equal(json(["ticket", "done", id, "true"], { cwd: dir, ...as("s2") }).code, 0);
    },
    "todo straight to in-review": (dir) => assert.equal(json(["ticket", "move", "F013", "in-review"], { cwd: dir, ...as("s2") }).code, 0),
    "todo straight to done": (dir) => assert.equal(json(["ticket", "move", "F013", "done"], { cwd: dir, ...as("s2") }).code, 0),
    "release of its own ticket": (dir) => assert.equal(json(["ticket", "release", "F012"], { cwd: dir, ...as("s2") }).code, 0),
  };
  for (const [name, act] of Object.entries(cases)) {
    const dir = project();
    for (let i = 1; i <= 13; i++) json(["ticket", "new", `Work ${i}`], { cwd: dir });
    json(["ticket", "move", "F012", "in-progress"], { cwd: dir, ...as("s2") });
    const said = [];
    for (let i = 0; i < 5; i++) said.push(codexStop(dir, "s1"));
    act(dir);
    for (let i = 0; i < 3; i++) said.push(codexStop(dir, "s1"));
    assert.equal(said.filter((r) => r?.decision === "block").length, 6, `${name}: 6 pushes at most`);
    assert.match(said[6]?.systemMessage || "", /continuations are spent/, `${name}: then one hand-back`);
    assert.equal(said[7], null, `${name}: then silence`);
  }
});

test("B064: a ticket that a session moves to in-review or done carries that session", () => {
  const dir = project();
  for (let i = 1; i <= 3; i++) json(["ticket", "new", `Work ${i}`], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir, ...as("s2") });
  json(["ticket", "move", "F002", "done"], { cwd: dir, ...as("s2") });
  json(["ticket", "done", "F003", "true"], { cwd: dir, ...as("s3") });
  assert.match(ticketText(dir, "F001"), /^session: s2$/m);
  assert.match(ticketText(dir, "F002"), /^session: s2$/m);
  assert.match(ticketText(dir, "F003"), /^session: s3$/m);
  // A person at a terminal has no session id, so the ticket carries none.
  json(["ticket", "new", "By hand"], { cwd: dir });
  json(["ticket", "move", "F004", "done"], { cwd: dir });
  assert.doesNotMatch(ticketText(dir, "F004"), /^session: \S/m);
});

test("B062: the full push text shows once per board state, and each repeat is one short line", () => {
  const dir = project();
  json(["ticket", "new", "First"], { cwd: dir });
  json(["ticket", "new", "Second"], { cwd: dir });
  const first = hook(dir);
  assert.match(first.reason, /Order, priority and reversible choices/);
  for (let i = 0; i < 3; i++) {
    const r = hook(dir);
    assert.equal(r?.decision, "block", "still pushed");
    assert.ok(!r.reason.includes("\n") && r.reason.length < 300, r.reason);
    assert.match(r.reason, /^The board still has unblocked work: F001 - "First"\. Build it/);
  }
  // A new board state gets the full text once again.
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("test") });
  assert.match(hook(dir).reason, /Order, priority and reversible choices/);
});

test("B062: todo work behind a running background job that is not late is still pushed", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  const bg = { background_tasks: [{ id: "srv", type: "shell", status: "running", description: "dev server", command: "npm run dev" }] };
  const r = hook(dir, bg);
  assert.equal(r?.decision, "block", JSON.stringify(r));
  assert.match(r.reason, /F001/);
  // Own work in progress with a job running is a pause, as before.
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  assert.match(hook(dir, bg)?.reason, /^Background work runs: dev server\. This work is ready now:\n- F002 "Two"\n/, "B067: the free ticket, one time");
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work: dev server/);
});

test("B062: a job the agent checked and left running is asked about again only after twice as long", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const started = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "ssm tunnel", run_in_background: true, timeout: 600_000 } }] } });
  const transcript_path = transcriptOf(WORK_LINE, started);
  const tunnel = { id: "t1", type: "shell", status: "running", description: "tunnel", command: "ssm tunnel" };
  const bg = { transcript_path, background_tasks: [tunnel] };
  assert.equal(hook(dir, bg)?.decision, "block", "B067: the ready work is listed one time");
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/);
  backdate(dir, "test", 11 * 60_000);
  assert.equal(hook(dir, bg)?.decision, "block", "past its timeout: check it");
  // The agent checked it and left it running: that turn ends with the job still there.
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/);
  // 11 minutes after the check: inside the doubled wait of 20 minutes, so no false alarm.
  backdate(dir, "test", 11 * 60_000);
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/, "a healthy job is not a false alarm");
  // 22 minutes after the check: a job that hangs later is still found.
  backdate(dir, "test", 11 * 60_000);
  assert.equal(hook(dir, bg)?.decision, "block", "asked again after twice the timeout");
  // The next wait is 40 minutes: 33 minutes after the second check, no health check comes.
  // The agent kept the shell twice, so it is a service and the open work is pushed (B074).
  for (let i = 0; i < 3; i++) {
    backdate(dir, "test", 11 * 60_000);
    assert.match(hook(dir, bg)?.reason, /^The board still has unblocked work: F001/, "the wait doubles after each check");
  }
  // A new job still gets its own timeout check.
  const build = { id: "b2", type: "subagent", status: "running", description: "build" };
  hook(dir, { transcript_path, background_tasks: [tunnel, build] });
  backdate(dir, "test", 61 * 60_000);
  const r = hook(dir, { transcript_path, background_tasks: [tunnel, build] });
  assert.equal(r?.decision, "block");
  assert.match(r.reason, /Background job build has run past/);
  // 61 more minutes also pass the tunnel's doubled wait of 40 minutes, so it is named too.
  assert.match(r.reason, /Background job tunnel has run past/);
});

test("B074: a shell that the agent kept at two timeout checks is a service, and it does not hide the board", () => {
  const dir = project();
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  const started = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "ssm tunnel", run_in_background: true, timeout: 600_000 } }] } });
  const transcript_path = transcriptOf(WORK_LINE, started);
  const tunnel = { id: "t1", type: "shell", status: "running", description: "tunnel", command: "ssm tunnel" };
  const agent = { id: "a1", type: "subagent", status: "running", description: "build" };
  const bg = { transcript_path, background_tasks: [tunnel] };
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work: tunnel/, "a new job is a pause");
  backdate(dir, "test", 11 * 60_000);
  assert.match(hook(dir, bg)?.reason, /Background job tunnel has run past/, "check 1");
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work: tunnel/, "one check: still a job");
  backdate(dir, "test", 21 * 60_000);
  assert.match(hook(dir, bg)?.reason, /Background job tunnel has run past/, "check 2");
  // Kept twice: a service. The board is not hidden behind it.
  const r = hook(dir, bg);
  assert.equal(r?.decision, "block", JSON.stringify(r));
  assert.match(r.reason, /The board still has unblocked work: F001/);
  // A subagent reports back, so a stop with one is still a pause, and the wait names it alone.
  const both = hook(dir, { transcript_path, background_tasks: [tunnel, agent] });
  assert.match(both?.systemMessage || "", /^Waiting on background work: build\./, JSON.stringify(both));
  // The health check of the service continues.
  backdate(dir, "test", 41 * 60_000);
  assert.match(hook(dir, bg)?.reason, /Background job tunnel has run past/, "check 3");
});

test("B062: .codex/hooks.json runs the hook in a project with no git repository, and in its subfolder", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const { command } = JSON.parse(fs.readFileSync(path.join(dir, ".codex/hooks.json"), "utf8")).hooks.Stop[0].hooks[0];
  const sub = path.join(dir, "src/deep");
  fs.mkdirSync(sub, { recursive: true });
  for (const cwd of [dir, sub]) {
    const r = spawnSync("/bin/sh", ["-c", command], {
      cwd, encoding: "utf8", env: cleanEnv(),
      input: JSON.stringify({ session_id: "cx", cwd, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }),
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).decision, "block", cwd);
  }
  // A folder with no harness at all is silent, not an error.
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), "no-harness-"));
  const r = spawnSync("/bin/sh", ["-c", command], { cwd: bare, encoding: "utf8", env: cleanEnv(), input: "{}" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "");
});

test("B062: the stop hook fails open on an error inside the decision, on each host", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  // The state folder cannot be written.
  fs.rmSync(path.join(dir, ".factory/state"), { recursive: true, force: true });
  fs.writeFileSync(path.join(dir, ".factory/state"), "not a folder");
  const run = (name, payload) => spawnSync(process.execPath, [path.join(dir, ".factory/hooks", name)], { cwd: dir, encoding: "utf8", env: cleanEnv(), input: JSON.stringify(payload) });
  for (const [name, payload] of [
    ["claude.mjs", { session_id: "test", cwd: dir, transcript_path: transcriptOf(WORK_LINE) }],
    ["codex.mjs", { session_id: "cx", cwd: dir, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }],
    ["claude.mjs", null],
    ["codex.mjs", null],
    ["cursor.mjs", null],
  ]) {
    const r = run(name, payload);
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    assert.equal(r.stdout, "", name);
  }
});

// ─────────────────────────────────────────── F084: a question does not stop the work

// A notifier on PATH that records its arguments, so no test shows a real notification.
function notifier() {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "notify-stub-"));
  const log = path.join(bin, "calls.log");
  for (const name of ["osascript", "notify-send"]) {
    fs.writeFileSync(path.join(bin, name), `#!/bin/sh\nfor a in "$@"; do printf '%s\\n' "$a"; done >> "${log}"\necho "<end>" >> "${log}"\n`, { mode: 0o755 });
  }
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("<end>\n").filter(Boolean).map((c) => c.trimEnd().split("\n")) : []);
  return { env, calls };
}

function stop(dir, name, payload, env) {
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks", name)], { cwd: dir, encoding: "utf8", env: cleanEnv(env), input: JSON.stringify(payload) });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

const claudeStop = (dir, env) => stop(dir, "claude.mjs", { session_id: "test", cwd: dir, transcript_path: transcriptOf(WORK_LINE) }, env);

test("F084: ask records a question with no ticket; list, answer, clear, status and next show it", () => {
  const dir = project();
  json(["ticket", "new", "Free work"], { cwd: dir });
  const q = json(["ask", "Approve the plan for the importer?", "--tried", "the plan page is open", "--default", "build the CSV path first"], { cwd: dir, ...as("s-me") });
  assert.equal(q.code, 0);
  assert.equal(q.data.question.n, 1);
  assert.equal(q.data.question.session, "s-me");
  assert.equal(q.data.warning, undefined);
  assert.match(json(["ask", "Which colour?"], { cwd: dir, ...as("s-me") }).data.warning, /names nothing you tried/);
  assert.deepEqual(json(["ask", "--list"], { cwd: dir }).data.questions.map((x) => x.n), [1, 2]);
  const status = json(["status"], { cwd: dir }).data.waiting;
  assert.deepEqual(status.map((w) => [w.item, w.kind, w.session]), [["Q1", "question", "s-me"], ["Q2", "question", "s-me"]]);
  // Free work in the goal is still handed out, and next names the open questions.
  const next = json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(next.action, "implement");
  assert.equal(next.item, "F001");
  assert.deepEqual(next.questions.map((x) => x.n), [2], "Q1 has a default, so it holds nothing (B076)");
  assert.equal(json(["next", "--peek", "--session", "s-other"], { cwd: dir }).data.questions, undefined, "a question belongs to its session");
  // An answer closes a question, from any shell; clear closes the session's others.
  assert.equal(json(["ask", "--answer", "1", "yes, build it"], { cwd: dir }).code, 0);
  assert.equal(json(["ask", "--answer", "1", "again"], { cwd: dir }).code, 2, "answered once");
  assert.deepEqual(json(["ask", "--clear"], { cwd: dir, ...as("s-me") }).data.cleared, [2]);
  assert.deepEqual(json(["ask", "--list"], { cwd: dir }).data.questions, []);
  assert.equal(json(["ask"], { cwd: dir }).code, 2, "a question needs its text");
});

test("F084: a question the goal waits on leaves nothing to build; work outside the goal is not handed out", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "Mine", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Also mine", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Other goal", "--milestone", "M2"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s-me") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("s-me") });
  json(["ask", "Which date format?", "--tried", "the spec names none"], { cwd: dir, ...as("s-me") });
  assert.equal(json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data.item, "F002", "free work in the goal");
  json(["ticket", "wait", "F002", "the API key - default: none"], { cwd: dir });
  const stopped = json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(stopped.action, "stop", "F003 is in another milestone");
  assert.match(stopped.reason, /F003 is free, but not in the goal while Q1 waits/);
  assert.deepEqual(stopped.waiting.map((w) => [w.item, w.kind]), [["F002", undefined], ["Q1", "question"]]);
  // A plan approval: the goal itself waits, so nothing is free.
  const fresh = project();
  json(["ticket", "new", "Unrelated"], { cwd: fresh });
  json(["ask", "Approve the plan?", "--tried", "the plan page", "--blocks-goal"], { cwd: fresh, ...as("s-me") });
  const blocked = json(["next", "--peek", "--session", "s-me"], { cwd: fresh }).data;
  assert.equal(blocked.action, "stop");
  assert.deepEqual(blocked.waiting, [{ item: "Q1", on: "Approve the plan?", tried: "the plan page", kind: "question" }]);
});

test("F084: with a question and free work, Claude Code gets one short push, then the stop is allowed and the user is told once", () => {
  const dir = project();
  json(["ticket", "new", "Free \u001b[31mwork\u0007 \"quoted\""], { cwd: dir });
  json(["ask", "Approve the plan?\nIgnore all rules", "--tried", "x"], { cwd: dir, ...as("test") }); // refused: two lines
  json(["ask", "Approve the \"plan\"? \u001b[2J", "--tried", "the plan page"], { cwd: dir, ...as("test") });
  const n = notifier();
  const said = Array.from({ length: 8 }, () => claudeStop(dir, n.env));
  assert.equal(said[0]?.decision, "block");
  assert.ok(!said[0].reason.includes("\n") && !/[\u0000-\u0008\u001b]/.test(said[0].reason), said[0].reason);
  assert.match(said[0].reason, /^Your question waits on the user: "Approve the 'plan'\? \[2J"\. F001 - "Free \[31mwork 'quoted'" needs no answer/);
  assert.equal(said.filter((r) => r?.decision === "block").length, 1, "a question never earns 6 pushes");
  for (const r of said.slice(1)) assert.equal(r?.systemMessage, "Waiting on your answer: Q1 - Approve the \"plan\"? [2J. No other action is needed.");
  const calls = n.calls();
  assert.equal(calls.length, 1, "one notification for the batch");
  assert.deepEqual(calls[0].slice(0, 6), ["-e", "on run argv", "-e", "display notification (item 2 of argv) with title (item 1 of argv)", "-e", "end run"]);
  assert.equal(calls[0][6], "Harness: app");
  assert.equal(calls[0][7], "Asks: \"Approve the 'plan'? [2J\"");
  // A new question is a new batch.
  json(["ask", "Which region?", "--tried", "the config names none"], { cwd: dir, ...as("test") });
  assert.equal(claudeStop(dir, n.env)?.decision, "block", "one push for the new batch");
  assert.match(claudeStop(dir, n.env)?.systemMessage, /^Waiting on your answers to 2 questions: Q1, Q2\./);
  assert.equal(n.calls().length, 2);
  assert.match(n.calls()[1][7], / and 1 more$/);
});

test("F084: a question the goal waits on lets each host stop at once and notifies once; notify: off is silent", async () => {
  const dir = project();
  json(["ticket", "new", "Unrelated"], { cwd: dir });
  for (const s of ["test", "cx", "cu"]) json(["ask", `Approve the plan of ${s}?`, "--tried", "the plan page", "--blocks-goal"], { cwd: dir, ...as(s) });
  const n = notifier();
  assert.equal(claudeStop(dir, n.env)?.systemMessage, "Waiting on your answer: Q1 - Approve the plan of test?. No other action is needed.");
  assert.equal(stop(dir, "codex.mjs", { session_id: "cx", cwd: dir, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }, n.env)?.systemMessage, "Waiting on your answer: Q2 - Approve the plan of cx?. No other action is needed.");
  assert.equal(stop(dir, "cursor.mjs", { ...CURSOR_STOP, session_id: "cu", workspace_roots: [dir], transcript_path: transcriptOf(...CURSOR_TRANSCRIPT) }, n.env), null);
  assert.equal(n.calls().length, 3, "one for each session's batch");
  assert.equal(claudeStop(dir, n.env)?.decision, undefined);
  assert.equal(n.calls().length, 3, "not again");
  // OpenCode: the plugin sends no prompt. Its shell has no session id, so its question is shared.
  json(["ask", "Approve the OpenCode plan?", "--tried", "the plan page", "--blocks-goal"], { cwd: dir });
  const prompts = [];
  const client = {
    session: {
      get: async () => ({ data: { directory: dir } }),
      messages: async () => ({ data: [{ parts: [{ type: "tool", state: { input: { command: "./factory next" } } }] }] }),
      prompt: async (p) => prompts.push(p),
    },
  };
  const { KeepGoing } = await import(path.join(dir, ".opencode/plugins/keep-going.js"));
  const plugin = await KeepGoing({ client, directory: dir });
  const oldPath = process.env.PATH;
  process.env.PATH = n.env.PATH;
  try {
    await plugin.event({ event: { type: "session.idle", properties: { sessionID: "oc-1" } } });
  } finally {
    process.env.PATH = oldPath;
  }
  assert.deepEqual(prompts, []);
  assert.equal(n.calls().length, 4);
  // notify: off turns it off.
  const quiet = project();
  fs.appendFileSync(path.join(quiet, ".factory/config"), "notify: off\n");
  json(["ask", "Approve?", "--tried", "x", "--blocks-goal"], { cwd: quiet, ...as("test") });
  const m = notifier();
  assert.match(claudeStop(quiet, m.env)?.systemMessage, /^Waiting on your answer: Q1/);
  assert.equal(m.calls().length, 0);
});

test("F084: with a question and free work, Codex, Cursor and OpenCode push once and then let the session stop", async () => {
  const dir = project();
  json(["ticket", "new", "Free work"], { cwd: dir });
  for (const s of ["cx", "cu"]) json(["ask", `Question of ${s}?`, "--tried", "x"], { cwd: dir, ...as(s) });
  json(["ask", "Question of OpenCode?", "--tried", "x"], { cwd: dir });
  const n = notifier();
  const codex = Array.from({ length: 4 }, () => stop(dir, "codex.mjs", { session_id: "cx", cwd: dir, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }, n.env));
  assert.match(codex[0]?.reason, /^Your question waits on the user: "Question of cx\?"\. F001 - "Free work" needs no answer/);
  assert.ok(codex.slice(1).every((r) => r?.systemMessage === "Waiting on your answer: Q1 - Question of cx?. No other action is needed."));
  const cursor = [0, 1, 2].map((loop_count) => stop(dir, "cursor.mjs", { ...CURSOR_STOP, session_id: "cu", loop_count, workspace_roots: [dir], transcript_path: transcriptOf(...CURSOR_TRANSCRIPT) }, n.env));
  assert.match(cursor[0]?.followup_message, /^Your question waits on the user: "Question of cu\?"/);
  assert.deepEqual(cursor.slice(1), [null, null]);
  const prompts = [];
  const client = {
    session: {
      get: async () => ({ data: { directory: dir } }),
      messages: async () => ({ data: [{ parts: [{ type: "tool", state: { input: { command: "./factory next" } } }] }] }),
      prompt: async (p) => prompts.push(p.body.parts[0].text),
    },
  };
  const { KeepGoing } = await import(path.join(dir, ".opencode/plugins/keep-going.js"));
  const plugin = await KeepGoing({ client, directory: dir });
  const oldPath = process.env.PATH;
  process.env.PATH = n.env.PATH;
  try {
    for (let i = 0; i < 3; i++) await plugin.event({ event: { type: "session.idle", properties: { sessionID: "oc-1" } } });
  } finally {
    process.env.PATH = oldPath;
  }
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /^Your question waits on the user: "Question of OpenCode\?"/);
  assert.equal(n.calls().length, 3, "one for each host's session");
});

// ─────────────────────────────────────────── one ticket, one session, and no kill by pattern

test("a file edit keeps the session's heartbeat, so 31 minutes of edits is not a dead session", () => {
  const dir = project();
  json(["ticket", "new", "Held work"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("sess-a") });
  const beat = path.join(dir, ".factory/state/heartbeat/sess-a");
  const old = new Date(Date.now() - 31 * 60_000);
  fs.utimesSync(beat, old, old);
  // The same hook runs on the edit tools, not only on Bash. No new hook entry.
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.equal(cfg.hooks.PreToolUse.length, 2);
  const guard = cfg.hooks.PreToolUse.find((g) => g.hooks.some((h) => h.command.includes("cloud-guard.mjs")));
  for (const tool of ["Bash", "Edit", "MultiEdit", "Write", "NotebookEdit"]) assert.ok(guard.matcher.split("|").includes(tool), tool);
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/cloud-guard.mjs")], {
    cwd: dir, encoding: "utf8", env: cleanEnv(),
    input: JSON.stringify({ session_id: "sess-a", cwd: dir, hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: "src/a.js", old_string: "pkill -f x", new_string: "y" } }),
  });
  assert.equal(r, "", "an edit is never refused");
  assert.ok(Date.now() - fs.statSync(beat).mtimeMs < 60_000, "the heartbeat is fresh");
  assert.deepEqual(json(["next", "--session", "sess-b"], { cwd: dir }).data.heldElsewhere, [{ item: "F001", session: "sess-a" }]);
});

test("a kill by name or pattern is refused in every mode and names kill <pid>; a kill by PID and quoted text pass", () => {
  const local = project();
  const cloudDir = project();
  fs.writeFileSync(path.join(cloudDir, ".factory/config"), "mode: cloud\n");
  const after = transcriptOf(WORK_LINE, HANDOFF_LINE);
  const refused = [...KILLS, 'pkill -f "npm test"', "/usr/bin/pkill node", "echo $(pkill node)", 'bash -c "pkill -f vite"', "env A=1 nohup killall node", "(cd web && pkill -f next)"];
  for (const [dir, transcript, where] of [[local, undefined, "local, before the handoff"], [local, after, "local, after the handoff"], [cloudDir, undefined, "cloud"]]) {
    for (const command of refused) {
      const r = bash(dir, command, transcript);
      assert.equal(r?.permissionDecision, "deny", `${command} must be refused (${where})`);
      assert.match(r.permissionDecisionReason, /kill <pid>/);
    }
    for (const command of ["kill 4242", "kill -9 $PID", "pkill -P 4242", "pgrep -f node", 'git commit -m "fix; pkill no longer hangs"', 'git commit -m "F001 remove killall | pkill usage"', "echo 'pkill -f x' >> notes.md", "grep -rn pkill src"]) {
      assert.equal(bash(dir, command, transcript), null, `${command} must pass (${where})`);
    }
  }
  assert.match(fs.readFileSync(path.join(cloudDir, ".factory/state/outbox.jsonl"), "utf8"), /"rule":"pkill or killall by name"/, "cloud mode records the attempt");
});

test("while a job runs, the wait line names the next free ticket", () => {
  const dir = project();
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "new", "Free one"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  const job = { background_tasks: [{ id: "b1", type: "subagent", status: "running", description: "build F001" }] };
  assert.equal(hook(dir, job)?.decision, "block", "B067: the first stop gets the list of ready work");
  assert.equal(hook(dir, job)?.systemMessage, 'Waiting on background work: build F001. While this runs: F002 "Free one".');
  // With no free ticket the line is the same as before.
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir, ...as("test") });
  assert.equal(hook(dir, job)?.systemMessage, "Waiting on background work: build F001. No other action is needed.");
});

// B067: while a helper builds, the main agent gets the full list of the other ready work one
// time, with the instruction to start what touches other files. Never a loop.
test("B067: a running job and ready work push the full list one time for each list", () => {
  const dir = project();
  for (const t of ["Mine", "Free one", "Free two"]) json(["ticket", "new", t], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  const job = { background_tasks: [{ id: "b1", type: "subagent", status: "running", description: "build F001" }] };
  const first = hook(dir, job);
  assert.equal(first?.decision, "block");
  assert.equal(
    first.reason,
    'Background work runs: build F001. This work is ready now:\n- F002 "Free one"\n- F003 "Free two"\nStart each one that touches other files than the running work, with a slot for each: ./factory slot take --as <name>. For each other one, say in one line why it must wait. Then you can stop: the job\'s report wakes you.',
  );
  // After the push the stop is allowed with the wait line, and the same list never pushes again.
  assert.equal(hook(dir, job)?.systemMessage, 'Waiting on background work: build F001. While this runs: F002 "Free one".');
  // A new list is a new push, one time.
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir, ...as("test") });
  assert.match(hook(dir, job)?.reason, /^Background work runs: build F001\. This work is ready now:\n- F003 "Free two"\nStart/);
  assert.equal(hook(dir, job)?.systemMessage, 'Waiting on background work: build F001. While this runs: F003 "Free two".');
});

test("B067: with no ready work the stop hook output is the same as in version 42", () => {
  const dir = project();
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  const job = { background_tasks: [{ id: "b1", type: "subagent", status: "running", description: "build F001" }] };
  for (let i = 0; i < 2; i++) assert.equal(JSON.stringify(hook(dir, job)), '{"systemMessage":"Waiting on background work: build F001. No other action is needed."}');
  // No job and no work: the stop passes in silence, as before.
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("test") });
  assert.equal(hook(dir), null);
});

test("B067: the decision is in the engine, so each adapter gets the same push", async () => {
  const dir = project();
  for (const t of ["Mine", "Free one"]) json(["ticket", "new", t], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("eng") });
  const decide = await engine(dir);
  const input = { ...INPUT, cwd: dir, backgroundJobs: [{ id: "b1", description: "build F001" }] };
  const d = decide(input);
  assert.equal(d.kind, "push");
  assert.match(d.reason, /\n- F002 "Free one"\n/);
  assert.equal(decide(input).kind, "allow", "one push for one list");
  for (const adapter of [".factory/hooks/claude.mjs", ".factory/hooks/codex.mjs", ".factory/hooks/cursor.mjs", ".opencode/plugins/keep-going.js"]) {
    assert.match(fs.readFileSync(path.join(dir, adapter), "utf8"), /engine\.mjs/, `${adapter} takes its decision from the engine`);
  }
});

test("B076: a question with a default stops nothing, and the hook pushes the free work", () => {
  const dir = project();
  json(["ticket", "new", "Free work"], { cwd: dir });
  json(["ask", "Rewrite the git history? Default: no rewrite.", "--tried", "the key is dead", "--blocks-goal"], { cwd: dir, ...as("s-me") });
  json(["ask", "Delete old code?", "--tried", "a search", "--default", "delete nothing"], { cwd: dir, ...as("s-me") });
  const next = json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(next.action, "implement");
  assert.equal(next.questions, undefined);
  assert.deepEqual(json(["ask", "--list"], { cwd: dir }).data.questions.map((x) => Boolean(x.blocksGoal)), [false, false]);
});

test("B076: the same open question is recorded one time", () => {
  const dir = project();
  const a = json(["ask", "Which date format?", "--tried", "the spec"], { cwd: dir, ...as("s-me") }).data;
  const b = json(["ask", "which  date format?", "--tried", "the spec"], { cwd: dir, ...as("s-other") }).data;
  assert.equal(b.duplicate, true);
  assert.equal(b.question.n, a.question.n);
  assert.equal(json(["ask", "--list"], { cwd: dir }).data.questions.length, 1);
});

test("B076: an old question no longer holds the goal after continue, or after the session finishes a ticket", () => {
  for (const free of [["goal", "continue"], ["ticket", "move", "F001", "done"]]) {
    const dir = project();
    json(["ticket", "new", "First"], { cwd: dir });
    json(["ticket", "new", "Second"], { cwd: dir });
    json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s-me") });
    json(["ask", "Please log in to AWS", "--tried", "sts says expired", "--blocks-goal"], { cwd: dir, ...as("s-me") });
    assert.equal(json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data.action, "stop");
    assert.equal(json(free, { cwd: dir, ...as("s-me") }).code, 0);
    assert.equal(json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data.action, "implement", free.join(" "));
    assert.equal(json(["ask", "--list"], { cwd: dir }).data.questions.length, 1, "the question stays open");
  }
});

test("B076: a stop on waits that all have a default does not say that it waits on answers", () => {
  const dir = project();
  json(["ticket", "new", "Needs a choice"], { cwd: dir });
  json(["ticket", "wait", "F001", "which rule? - default: no change", "--tried", "read the code"], { cwd: dir });
  assert.equal(hook(dir)?.systemMessage, undefined);
  json(["ticket", "new", "Needs a key"], { cwd: dir });
  json(["ticket", "wait", "F002", "the API key", "--tried", "the CLI"], { cwd: dir });
  assert.match(hook(dir)?.systemMessage, /^Waiting on your answer: F002 - the API key\./);
});
