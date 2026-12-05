import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  TEMPLATE,
  cleanEnv,
  json,
  as,
  project,
  gitRepo,
  WORK_LINE,
  transcriptOf,
  legacyWait,
} from "./_stop-hook-helpers.mjs";
import { mergeStopOutputs } from "../templates/basic/.factory/hooks/stop-runner.mjs";
import { runBoardCommit } from "../templates/basic/.factory/hooks/board-commit.mjs";

const bash = (command) => ({ type: "tool_use", name: "Bash", input: { command } });
const writeEdit = (file_path) => ({ type: "tool_use", name: "Write", input: { file_path } });

function workTranscript(dir, movedIds = [], editedFiles = []) {
  const lines = [
    WORK_LINE,
    ...movedIds.map((id) =>
      JSON.stringify({ type: "assistant", message: { content: [bash(`./factory ticket move ${id} done --json`)] } }),
    ),
    ...editedFiles.map((f) =>
      JSON.stringify({ type: "assistant", message: { content: [writeEdit(path.join(dir, f))] } }),
    ),
  ];
  return transcriptOf(...lines);
}

function runStopRunnerCli(dir, payload, { cwd = dir, rawInput } = {}) {
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/stop-runner.mjs")], {
    cwd,
    encoding: "utf8",
    env: cleanEnv(),
    input: rawInput !== undefined ? rawInput : JSON.stringify(payload),
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

function writeVerifiedReceipt(dir, git, id = "F000") {
  const revision = git("rev-parse", "HEAD").trim();
  fs.writeFileSync(
    path.join(dir, `.factory/artifacts/verify-${id}.json`),
    JSON.stringify({
      scope: "repository",
      revision,
      result: "pass",
      environment: "test fixture",
      checks: [{ command: "fixture check", exitCode: 0 }],
    }),
  );
  git("add", "-A");
  git("commit", "-qm", `${id} verify receipt`);
}

test(".claude/settings.json has exactly 1 Stop hook pointing to stop-runner.mjs", () => {
  const dir = project();
  for (const file of [path.join(TEMPLATE, ".claude/settings.json"), path.join(dir, ".claude/settings.json")]) {
    const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(cfg.hooks.Stop.length, 1, `${file}: one Stop group`);
    assert.equal(cfg.hooks.Stop[0].hooks.length, 1, `${file}: one Stop hook command`);
    const entry = cfg.hooks.Stop[0].hooks[0];
    assert.equal(entry.command, 'node "${CLAUDE_PROJECT_DIR}/.factory/hooks/stop-runner.mjs"');
    assert.equal(entry.timeout, 60);
    assert.equal(entry.statusMessage, "Checking the board");
    const failureGroup = cfg.hooks.StopFailure?.find((g) => g.matcher === "rate_limit");
    assert.ok(failureGroup?.hooks.some((h) => h.command.includes("claude.mjs")), `${file}: StopFailure kept on claude.mjs`);
  }
});

test("mergeStopOutputs merges claudeOut and verifyText across all Stop output shapes", () => {
  assert.equal(mergeStopOutputs(null, ""), null);
  assert.deepEqual(mergeStopOutputs(null, "M1 closed."), {
    hookSpecificOutput: { hookEventName: "Stop", additionalContext: "M1 closed." },
  });
  assert.deepEqual(
    mergeStopOutputs(
      { hookSpecificOutput: { hookEventName: "Stop", additionalContext: "Budget spent." } },
      "M1 closed.",
    ),
    {
      hookSpecificOutput: { hookEventName: "Stop", additionalContext: "Budget spent.\n\nM1 closed." },
    },
  );
  assert.deepEqual(mergeStopOutputs({ decision: "block", reason: "F002 is open." }, "M1 closed."), {
    decision: "block",
    reason: "F002 is open.",
    hookSpecificOutput: { hookEventName: "Stop", additionalContext: "M1 closed." },
  });
  assert.deepEqual(mergeStopOutputs({ systemMessage: "Waiting on your answer." }, "M1 closed."), {
    systemMessage: "Waiting on your answer.",
    hookSpecificOutput: { hookEventName: "Stop", additionalContext: "M1 closed." },
  });
  assert.deepEqual(mergeStopOutputs({ decision: "block", reason: "F002 is open." }, ""), {
    decision: "block",
    reason: "F002 is open.",
  });
});

test("single stdin invocation commits dirty .factory/ files, pushes open work, and merges verify-reminder", () => {
  const dir = project();
  const git = gitRepo(dir);
  writeVerifiedReceipt(dir, git);

  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "Login", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Later", "--milestone", "M2"], { cwd: dir });
  git("add", "-A");
  git("commit", "-qm", "F001 seed board");

  // First stop seeds verify-reminder for session S1.
  const first = runStopRunnerCli(dir, {
    session_id: "S1",
    cwd: dir,
    transcript_path: workTranscript(dir),
  });
  assert.equal(first?.decision, "block");
  assert.match(first.reason, /F001/);
  assert.equal(first.hookSpecificOutput, undefined, "first stop only seeds verify-reminder");

  // Now close M1 with code change while M2 still has open F002. Leave .factory/ dirty.
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/login.js"), "export const login = () => true;\n");
  git("add", "src/login.js");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("S1") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("S1") });
  assert.ok(git("status", "--porcelain", "--", ".factory").trim().length > 0, ".factory/ is dirty before stop-runner");

  const out = runStopRunnerCli(dir, {
    session_id: "S1",
    cwd: dir,
    transcript_path: workTranscript(dir, ["F001"], ["src/login.js"]),
  });

  // 1) claude.mjs push preserved for remaining F002
  assert.equal(out?.decision, "block");
  assert.match(out.reason, /F002/);
  // 2) verify-reminder merged as hookSpecificOutput.additionalContext
  assert.equal(out.hookSpecificOutput?.hookEventName, "Stop");
  assert.match(out.hookSpecificOutput?.additionalContext, /^M1 closed\./);
  assert.match(out.hookSpecificOutput?.additionalContext, /src\/login\.js/);
  // 3) board-commit committed dirty .factory/ files
  assert.equal(git("status", "--porcelain", "--", ".factory").trim(), "", ".factory/ is clean after stop-runner");
  assert.match(git("log", "-1", "--format=%s"), /^board:/);
});

test("single stdin invocation merges systemMessage and verify-reminder", () => {
  const dir = project();
  const git = gitRepo(dir);
  writeVerifiedReceipt(dir, git);

  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "Login", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Needs key"], { cwd: dir });
  legacyWait(dir, "F002", "the staging key", { session: "S2" });
  git("add", "-A");
  git("commit", "-qm", "F001 setup");

  // Seed verify-reminder on first stop.
  runStopRunnerCli(dir, { session_id: "S2", cwd: dir, transcript_path: workTranscript(dir) });

  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/auth.js"), "export const auth = () => true;\n");
  git("add", "src/auth.js");
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("S2") });

  const out = runStopRunnerCli(dir, {
    session_id: "S2",
    cwd: dir,
    transcript_path: workTranscript(dir, ["F001"], ["src/auth.js"]),
  });

  assert.equal(out?.decision, undefined);
  assert.equal(out?.systemMessage, "Waiting on your answer: F002 - the staging key. No other action is needed.");
  assert.equal(out?.hookSpecificOutput?.hookEventName, "Stop");
  assert.match(out?.hookSpecificOutput?.additionalContext, /^M1 closed\./);
  assert.match(out?.hookSpecificOutput?.additionalContext, /src\/auth\.js/);
});

test("single stdin invocation joins claude.mjs say additionalContext with verify-reminder using double newline", () => {
  const dir = project();
  const git = gitRepo(dir);
  writeVerifiedReceipt(dir, git);

  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "Login", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Blocked work", "--milestone", "M2"], { cwd: dir });
  git("add", "-A");
  git("commit", "-qm", "F001 setup");

  // Seed verify-reminder on first stop.
  runStopRunnerCli(dir, { session_id: "S3", cwd: dir, transcript_path: workTranscript(dir) });

  // Close M1 and write code, then exhaust the continuation counter so claude.mjs emits `say`.
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/service.js"), "export const run = () => true;\n");
  git("add", "src/service.js");
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("S3") });

  // Match the board signature and pre-set counter to 6 so the next stop emits the `say` budget-spent note.
  const stateDir = path.join(dir, ".factory/state");
  fs.mkdirSync(stateDir, { recursive: true });
  const doneFile = fs.readdirSync(path.join(dir, ".factory/tickets/done")).find((f) => f.startsWith("F001"));
  fs.writeFileSync(path.join(stateDir, "keep-going-board-S3"), `in-progress:|in-review:|done:${doneFile}`);
  fs.writeFileSync(path.join(stateDir, "keep-going-S3"), "6");

  const out = runStopRunnerCli(dir, {
    session_id: "S3",
    cwd: dir,
    transcript_path: workTranscript(dir, ["F001"], ["src/service.js"]),
  });

  assert.equal(out?.decision, undefined);
  assert.equal(out?.hookSpecificOutput?.hookEventName, "Stop");
  const parts = out.hookSpecificOutput.additionalContext.split("\n\n");
  assert.equal(parts.length, 2, "say text and verify-reminder joined with double newline");
  assert.match(parts[0], /6 automatic continuations are spent/);
  assert.match(parts[1], /^M1 closed\./);
  assert.match(parts[1], /src\/service\.js/);
});

test("cursor_version payload and empty/invalid stdin exit silently without running hooks", () => {
  const dir = project();
  const git = gitRepo(dir);
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.ok(git("status", "--porcelain", "--", ".factory").trim().length > 0, ".factory/ is dirty");

  const cursorOut = runStopRunnerCli(dir, {
    session_id: "S-cur",
    cwd: dir,
    cursor_version: "2026.09.26",
    transcript_path: workTranscript(dir),
  });
  assert.equal(cursorOut, null, "cursor_version produces no output");
  assert.ok(
    git("status", "--porcelain", "--", ".factory").trim().length > 0,
    "cursor_version does not commit .factory/ files",
  );
  assert.equal(git("log", "-1", "--format=%s").trim(), "F000 initial");

  assert.equal(runStopRunnerCli(dir, null, { rawInput: "" }), null, "empty stdin exits silently");
  assert.equal(runStopRunnerCli(dir, null, { rawInput: "{not json" }), null, "invalid JSON exits silently");
});

test("verify-reminder.mjs --push still works directly on stderr", () => {
  const dir = project();
  const git = gitRepo(dir);
  writeVerifiedReceipt(dir, git);
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/direct.js"), "export const x = 1;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 direct");

  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/verify-reminder.mjs"), "--push"], {
    cwd: dir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "", "push note never writes to stdout");
  assert.match(r.stderr, /^Pushing\./);
  assert.match(r.stderr, /src\/direct\.js/);
});

test("runBoardCommit restores process.cwd() after committing", () => {
  const dir = project();
  const git = gitRepo(dir);
  json(["ticket", "new", "Board change"], { cwd: dir });
  const beforeCwd = process.cwd();
  runBoardCommit({ session_id: "S-cwd", cwd: dir });
  assert.equal(process.cwd(), beforeCwd, "process.cwd() is restored");
  assert.match(git("log", "-1", "--format=%s"), /^board:/);
});
