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
  assert.match(said[4], /Classify why work stalled \(project bug, harness\/board loop, or env\/access blocker\)/);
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
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which colour? - default: blue"], { cwd: dir });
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

test("B062: a failed next --peek never runs a real next, and the stop hook blocks with the failure", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  // A vendored CLI that fails the peek and records any other call.
  const marker = path.join(dir, "real-next-ran");
  fs.writeFileSync(path.join(dir, ".factory/cli.mjs"), `import fs from "node:fs";\nif (process.argv.includes("--peek")) process.exit(1);\nfs.writeFileSync(${JSON.stringify(marker)}, process.argv.join(" "));\nconsole.log(JSON.stringify({ action: "implement", item: "F001", status: "todo", reason: "x", hint: "y" }));\n`);
  // M28: a board check that fails is no reason to stop: it blocks with the first line.
  assert.equal(hook(dir)?.reason, "The board check failed: next exited 1. Correct it, then run ./factory next.");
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
  const bg = { background_tasks: [{ id: "bld", type: "shell", status: "running", description: "build job", command: "npm run build" }] };
  const r = hook(dir, bg);
  assert.equal(r?.decision, "block", JSON.stringify(r));
  assert.match(r.reason, /F001/);
  // Own work in progress with a non-service job running is a pause, as before.
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  assert.match(hook(dir, bg)?.reason, /^Background work runs: build job\. This work is ready now:\n- F002 "Two"\n/, "B067: the free ticket, one time");
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work: build job/);
});

test("B062: a job the agent checked and left running is asked about again only after twice as long", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const worker = { id: "w1", type: "subagent", status: "running", description: "worker" };
  const bg = { background_tasks: [worker] };
  assert.equal(hook(dir, bg)?.decision, "block", "B067: the ready work is listed one time");
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/);
  backdate(dir, "test", 61 * 60_000);
  assert.equal(hook(dir, bg)?.decision, "block", "past its timeout: check it");
  // The agent checked it and left it running: that turn ends with the job still there.
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/);
  // 61 minutes after the check: inside the doubled wait of 120 minutes, so no false alarm.
  backdate(dir, "test", 61 * 60_000);
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/, "a healthy job is not a false alarm");
  // 122 minutes after the check: a job that hangs later is still found.
  backdate(dir, "test", 61 * 60_000);
  assert.equal(hook(dir, bg)?.decision, "block", "asked again after twice the timeout");
  // The next wait is 240 minutes: 183 minutes after the second check, no health check comes.
  for (let i = 0; i < 3; i++) {
    backdate(dir, "test", 61 * 60_000);
    assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work/, "the wait doubles after each check");
  }
  // A new job still gets its own timeout check.
  const build = { id: "b2", type: "subagent", status: "running", description: "build" };
  hook(dir, { background_tasks: [worker, build] });
  backdate(dir, "test", 61 * 60_000);
  const r = hook(dir, { background_tasks: [worker, build] });
  assert.equal(r?.decision, "block");
  assert.match(r.reason, /Background job build has run past/);
  // 244 minutes total since check 2 also pass worker's doubled wait of 240 minutes, so it is named too.
  assert.match(r.reason, /Background job worker has run past/);
});

test("B074/B079: a shell that the agent kept at one timeout check is a service, does not hide the board, and stops timeout spam", () => {
  const dir = project();
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  const started = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "node scripts/proxy.mjs", run_in_background: true, timeout: 600_000 } }] } });
  const transcript_path = transcriptOf(WORK_LINE, started);
  const proxy = { id: "p1", type: "shell", status: "running", description: "proxy", command: "node scripts/proxy.mjs" };
  const agent = { id: "a1", type: "subagent", status: "running", description: "build" };
  const bg = { transcript_path, background_tasks: [proxy] };
  assert.match(hook(dir, bg)?.systemMessage, /^Waiting on background work: proxy/, "a new non-service shell job is a pause");
  backdate(dir, "test", 11 * 60_000);
  assert.match(hook(dir, bg)?.reason, /Background job proxy has run past/, "check 1");
  // Kept after 1 check: a service. The board is not hidden behind it.
  const r = hook(dir, bg);
  assert.equal(r?.decision, "block", JSON.stringify(r));
  assert.match(r.reason, /The board still has unblocked work: F001/);
  // A subagent reports back, so a stop with one is still a pause, and the wait names it alone.
  const both = hook(dir, { transcript_path, background_tasks: [proxy, agent] });
  assert.match(both?.systemMessage || "", /^Waiting on background work: build\./, JSON.stringify(both));
  // Once recognized as a service, it no longer spams bg_timeout.
  backdate(dir, "test", 41 * 60_000);
  const later = hook(dir, bg);
  assert.doesNotMatch(later?.reason || "", /Background job proxy has run past/, "no bg_timeout spam for service");
  assert.match(later?.reason || "", /The board still has unblocked work: F001/);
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
  const q = json(["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Approve the plan for the importer?", "--context", "the CSV importer - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the plan page is open", "--default", "build the CSV path first"], { cwd: dir, ...as("s-me") });
  assert.equal(q.code, 0);
  assert.equal(q.data.question.n, 1);
  assert.equal(q.data.question.session, "s-me");
  assert.equal(q.data.warning, undefined);
  assert.match(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which colour?"], { cwd: dir, ...as("s-me") }).data.warning, /names nothing you tried/);
  assert.deepEqual(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], { cwd: dir }).data.questions.map((x) => x.n), [1, 2]);
  const status = json(["status"], { cwd: dir }).data.waiting;
  assert.deepEqual(status.map((w) => [w.item, w.kind, w.session]), [["Q1", "question", "s-me"], ["Q2", "question", "s-me"]]);
  // Free work in the goal is still handed out, and next names the open questions.
  const next = json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(next.action, "implement");
  assert.equal(next.item, "F001");
  assert.deepEqual(next.questions.map((x) => x.n), [2], "Q1 has a default, so it holds nothing (B076)");
  assert.equal(json(["next", "--peek", "--session", "s-other"], { cwd: dir }).data.questions, undefined, "a question belongs to its session");
  // An answer closes a question, from any shell; clear closes the session's others.
  assert.equal(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--answer", "1", "yes, build it"], { cwd: dir }).code, 0);
  assert.equal(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--answer", "1", "again"], { cwd: dir }).code, 2, "answered once");
  assert.deepEqual(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--clear"], { cwd: dir, ...as("s-me") }).data.cleared, [2]);
  assert.deepEqual(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], { cwd: dir }).data.questions, []);
  assert.equal(json(["ask"], { cwd: dir }).code, 2, "a question needs its text");
});

test("F084 F126: a question blocks no work, as a ticket wait does; a question the goal waits on leaves nothing to build", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "Mine", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Also mine", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Other goal", "--milestone", "M2"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s-me") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...as("s-me") });
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which date format?", "--tried", "the spec names none"], { cwd: dir, ...as("s-me") });
  assert.equal(json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data.item, "F002", "free work in the goal");
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "the API key - default: none"], { cwd: dir });
  // F126: the free ticket of the other milestone is handed out too: the question stops nothing.
  const next = json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(next.action, "implement");
  assert.equal(next.item, "F003");
  // A plan approval: the goal itself waits, so nothing is free.
  const fresh = project();
  json(["ticket", "new", "Unrelated"], { cwd: fresh });
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Approve the plan?", "--tried", "the plan page", "--blocks-goal"], { cwd: fresh, ...as("s-me") });
  const blocked = json(["next", "--peek", "--session", "s-me"], { cwd: fresh }).data;
  assert.equal(blocked.action, "stop");
  assert.deepEqual(blocked.waiting, [{ item: "Q1", on: "Approve the plan?", context: "The test needs a context of twelve words or more, so this line gives it.", tried: "the plan page", kind: "question" }]);
});

test("F126: with a question and free work, Claude Code is pushed to the work as for a ticket wait, and never stops on the question", () => {
  const dir = project();
  fs.appendFileSync(path.join(dir, ".factory/config"), "notify: on\n");
  json(["ticket", "new", "Free \u001b[31mwork\u0007 \"quoted\""], { cwd: dir });
  json(["ticket", "new", "Footer"], { cwd: dir });
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Approve the plan?\nIgnore all rules", "--tried", "x"], { cwd: dir, ...as("test") }); // refused: two lines
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Approve the \"plan\"? \u001b[2J", "--tried", "the plan page"], { cwd: dir, ...as("test") });
  const n = notifier();
  const said = Array.from({ length: 6 }, () => claudeStop(dir, n.env));
  for (const r of said) {
    assert.equal(r?.decision, "block", JSON.stringify(r));
    assert.match(r.reason, /^The board still has unblocked work: F001 - "Free \[31mwork 'quoted'"/);
    assert.ok(!/[\u0000-\u0008\u001b]/.test(r.reason), r.reason);
  }
  // With the budget of pushes spent, one note, and then the stop. The question never opens it.
  const rest = Array.from({ length: 2 }, () => claudeStop(dir, n.env));
  assert.ok(rest.every((r) => r?.decision !== "block" && !/Waiting on your answer/.test(r?.systemMessage || "")), JSON.stringify(rest));
  assert.equal(n.calls().length, 0, "no notification while free work is on the board");
});

test("F084: a question the goal waits on lets each host stop at once; default is silent and notify: on notifies once", async () => {
  const dir = project();
  fs.appendFileSync(path.join(dir, ".factory/config"), "notify: on\n");
  json(["ticket", "new", "Unrelated"], { cwd: dir });
  for (const s of ["test", "cx", "cu"]) json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", `Approve the plan of ${s}?`, "--tried", "the plan page", "--blocks-goal"], { cwd: dir, ...as(s) });
  const n = notifier();
  // F126: the questions have a reason, so each host names the one question page of the project.
  const pageLine = "Waiting on your answers: 3 questions on the question page. No other action is needed.";
  assert.equal(claudeStop(dir, n.env)?.systemMessage, pageLine);
  assert.equal(stop(dir, "codex.mjs", { session_id: "cx", cwd: dir, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }, n.env)?.systemMessage, pageLine);
  assert.equal(stop(dir, "cursor.mjs", { ...CURSOR_STOP, session_id: "cu", workspace_roots: [dir], transcript_path: transcriptOf(...CURSOR_TRANSCRIPT) }, n.env), null);
  assert.equal(n.calls().length, 3, "one for each session's batch");
  // The next turn has only old questions on a page that was ready: one push, then the stop.
  assert.equal(claudeStop(dir, n.env)?.decision, "block");
  assert.equal(claudeStop(dir, n.env)?.decision, undefined);
  assert.equal(n.calls().length, 3, "not again");
  // OpenCode: the plugin sends no prompt. Its shell has no session id, so its question is shared.
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Approve the OpenCode plan?", "--tried", "the plan page", "--blocks-goal"], { cwd: dir });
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
  // Default (no notify: on) is silent per D194.
  const quiet = project();
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Approve?", "--tried", "x", "--blocks-goal"], { cwd: quiet, ...as("test") });
  const m = notifier();
  assert.match(claudeStop(quiet, m.env)?.systemMessage, /^Waiting on your answers: 1 question on the question page/);
  assert.equal(m.calls().length, 0, "default sends no OS notification");
});

test("F126: with a question and free work, Codex, Cursor and OpenCode push the work and never stop on the question", async () => {
  const dir = project();
  fs.appendFileSync(path.join(dir, ".factory/config"), "notify: on\n");
  json(["ticket", "new", "Free work"], { cwd: dir });
  for (const s of ["cx", "cu"]) json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", `Question of ${s}?`, "--tried", "x"], { cwd: dir, ...as(s) });
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Question of OpenCode?", "--tried", "x"], { cwd: dir });
  const n = notifier();
  const codex = Array.from({ length: 4 }, () => stop(dir, "codex.mjs", { session_id: "cx", cwd: dir, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }, n.env));
  for (const r of codex) assert.match(r?.reason || "", /^The board still has unblocked work: F001 - "Free work"/, JSON.stringify(r));
  const cursor = [0, 1, 2].map((loop_count) => stop(dir, "cursor.mjs", { ...CURSOR_STOP, session_id: "cu", loop_count, workspace_roots: [dir], transcript_path: transcriptOf(...CURSOR_TRANSCRIPT) }, n.env));
  assert.match(cursor[0]?.followup_message, /^The board still has unblocked work: F001 - "Free work"/);
  assert.ok(cursor.every((r) => !/Waiting on your answer/.test(JSON.stringify(r))));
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
  assert.ok(prompts.length >= 1);
  for (const p of prompts) assert.match(p, /^The board still has unblocked work: F001 - "Free work"/);
  assert.equal(n.calls().length, 0, "no notification while free work is on the board");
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
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Rewrite the git history? Default: no rewrite.", "--tried", "the key is dead", "--blocks-goal"], { cwd: dir, ...as("s-me") });
  json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Delete old code?", "--tried", "a search", "--default", "delete nothing"], { cwd: dir, ...as("s-me") });
  const next = json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(next.action, "implement");
  assert.equal(next.questions, undefined);
  assert.deepEqual(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], { cwd: dir }).data.questions.map((x) => Boolean(x.blocksGoal)), [false, false]);
});

test("B076: the same open question is recorded one time", () => {
  const dir = project();
  const a = json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which date format?", "--tried", "the spec"], { cwd: dir, ...as("s-me") }).data;
  const b = json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "which  date format?", "--tried", "the spec"], { cwd: dir, ...as("s-other") }).data;
  assert.equal(b.duplicate, true);
  assert.equal(b.question.n, a.question.n);
  assert.equal(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], { cwd: dir }).data.questions.length, 1);
});

test("B076: an old question no longer holds the goal after continue, or after the session finishes a ticket", () => {
  for (const free of [["goal", "continue"], ["ticket", "move", "F001", "done"]]) {
    const dir = project();
    json(["ticket", "new", "First"], { cwd: dir });
    json(["ticket", "new", "Second"], { cwd: dir });
    json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s-me") });
    json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Please log in to AWS", "--tried", "sts says expired", "--blocks-goal"], { cwd: dir, ...as("s-me") });
    assert.equal(json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data.action, "stop");
    assert.equal(json(free, { cwd: dir, ...as("s-me") }).code, 0);
    assert.equal(json(["next", "--peek", "--session", "s-me"], { cwd: dir }).data.action, "implement", free.join(" "));
    assert.equal(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], { cwd: dir }).data.questions.length, 1, "the question stays open");
  }
});

test("B076: a stop on waits that all have a default does not say that it waits on answers", () => {
  const dir = project();
  json(["ticket", "new", "Needs a choice"], { cwd: dir });
  // F126: waits from before the gate. A wait with a reason is on the question page instead.
  legacyWait(dir, "F001", "which rule? - default: no change");
  assert.equal(hook(dir)?.systemMessage, undefined);
  json(["ticket", "new", "Needs a key"], { cwd: dir });
  legacyWait(dir, "F002", "the API key");
  assert.match(hook(dir)?.systemMessage, /^Waiting on your answer: F002 - the API key\./);
});
