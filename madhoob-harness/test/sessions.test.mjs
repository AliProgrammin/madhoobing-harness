// One ticket is built by one session, the orchestrator sees what else can start, and the board
// costs fewer calls and commits. Found by the audit of 2026-11-10: two live sessions built one
// ticket, a build agent stopped another agent's tests with `pkill -f`, and 94 of 322 commits
// were board commits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, "../bin/factory.mjs");

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) if (!(k in extra)) delete env[k];
  return env;
}

function run(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: opts.cwd, encoding: "utf8", env: cleanEnv(opts.env) });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function json(args, opts = {}) {
  const r = run([...args, "--json"], opts);
  return { ...r, data: JSON.parse(r.stdout) };
}

const as = (id) => ({ env: { FACTORY_SESSION: id } });

let goldenSessions = null;
function project() {
  if (!goldenSessions) {
    const base = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sessions-golden-")), "app");
    assert.equal(json(["create", base]).code, 0);
    goldenSessions = base;
    process.on("exit", () => fs.rmSync(path.dirname(base), { recursive: true, force: true }));
  }
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sessions-test-")), "app");
  fs.cpSync(goldenSessions, dir, { recursive: true, verbatimSymlinks: true });
  return dir;
}

function gitRepo(dir) {
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false");
  git("add", "-A");
  git("commit", "-qm", "F000 initial");
  return git;
}

function age(file, minutes) {
  const old = new Date(Date.now() - minutes * 60_000);
  fs.utimesSync(file, old, old);
}

// ─────────────────────────────────────────── a live session's ticket

test("a live session's ticket is not moved by another session without --take", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") });
  for (const status of ["in-progress", "in-review", "done"]) {
    const r = run(["ticket", "move", "F001", status], { cwd: dir, ...as("s2") });
    assert.equal(r.code, 2, `${status} is refused`);
    assert.match(r.stderr, /F001 is held by session s1/);
    assert.match(r.stderr, /--take/);
    assert.match(r.stderr, /try: \.\/factory next/);
  }
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/in-progress/F001-one.md")), "nothing moved");

  const took = json(["ticket", "move", "F001", "in-review", "--take"], { cwd: dir, ...as("s2") });
  assert.equal(took.code, 0);
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/in-review/F001-one.md"), "utf8"), /^session: s2$/m, "the taker holds it now");
  // The old holder hears it at its next command, once.
  const told = run(["ticket", "list"], { cwd: dir, ...as("s1") });
  assert.match(told.stderr, /F001 was taken by s2/);
  assert.doesNotMatch(run(["ticket", "list"], { cwd: dir, ...as("s1") }).stderr, /taken/);
  // And s1 cannot move it back without --take.
  assert.equal(run(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") }).code, 2);
});

test("a dead session's ticket is free as before", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") });
  age(path.join(dir, ".factory/state/heartbeat/s1"), 31);
  const r = json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s2") });
  assert.equal(r.code, 0);
  assert.equal(r.data.previousSession, "s1");
  assert.match(run(["ticket", "list"], { cwd: dir, ...as("s1") }).stderr, /F001 was taken by s2/, "a session that wakes up hears it");
});

test("ticket release gives a held ticket back", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") });
  assert.equal(json(["next"], { cwd: dir, ...as("s2") }).data.action, "stop");
  assert.equal(run(["ticket", "release", "F001"], { cwd: dir, ...as("s2") }).code, 2, "only the holder releases it");
  const r = json(["ticket", "release", "F001"], { cwd: dir, ...as("s1") });
  assert.equal(r.code, 0);
  assert.equal(r.data.released, true);
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/in-progress/F001-one.md"), "utf8"), /^session:\s*$/m);
  assert.equal(json(["next"], { cwd: dir, ...as("s2") }).data.item, "F001", "the next session gets it");
});

test("a child agent moves its parent's ticket; a person and the app pass a name with --as", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "parent" } });
  // A Codex child inside the Claude session: its own id, and the parent's id beside it.
  const child = { env: { CODEX_SESSION_ID: "child", CLAUDE_CODE_SESSION_ID: "parent" } };
  assert.equal(json(["ticket", "move", "F001", "in-review"], { cwd: dir, ...child }).code, 0);
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/in-review/F001-one.md"), "utf8"), /^session: parent$/m, "the parent still holds it");
  assert.equal(json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "parent" } }).code, 0, "and the parent moves it on");

  // A name with --as is a holder like a session.
  assert.equal(run(["ticket", "move", "F001", "done", "--as", "ali"], { cwd: dir }).code, 2);
  assert.equal(json(["ticket", "move", "F002", "in-progress", "--as", "ali"], { cwd: dir }).data.session, "ali");
  assert.equal(run(["ticket", "move", "F002", "in-review"], { cwd: dir, ...as("s9") }).code, 2, "the app's ticket is held too");
  // No name at all is a person at a terminal: the move goes through, and the holder hears it.
  const person = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(person.code, 0);
  assert.equal(person.data.takenFrom, "parent");
});

test("next gives a ticket to one session only", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir, ...as("s1") }).data.item, "F001");
  assert.equal(json(["next"], { cwd: dir, ...as("s2") }).data.item, "F002", "the second session gets the next free ticket");
  const third = json(["next"], { cwd: dir, ...as("s3") }).data;
  assert.equal(third.action, "stop");
  assert.match(third.reason, /F001 was handed to another session, s1/);
  assert.equal(json(["next"], { cwd: dir, ...as("s1") }).data.item, "F001", "the session gets its own ticket again");
  assert.equal(run(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s2") }).code, 2, "a ticket next handed out is held");
  assert.equal(json(["next", "--peek"], { cwd: dir, ...as("s4") }).data.action, "stop", "peek reads the claims");
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/claims/F003.json")));
  // A claim by next that no move followed holds nothing after 30 minutes.
  const claim = path.join(dir, ".factory/state/claims/F001.json");
  const old = JSON.parse(fs.readFileSync(claim, "utf8"));
  fs.writeFileSync(claim, JSON.stringify({ ...old, at: new Date(Date.now() - 31 * 60_000).toISOString() }));
  assert.equal(json(["next"], { cwd: dir, ...as("s3") }).data.item, "F001");
});

test("a claim in one git worktree is seen in another", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  const git = gitRepo(dir);
  const wt = path.join(path.dirname(dir), "wt");
  git("worktree", "add", "-q", "-b", "side", wt);
  assert.equal(json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") }).code, 0);
  // In the worktree F001 is still in todo, and the claim says s1 builds it.
  assert.ok(fs.existsSync(path.join(wt, ".factory/tickets/todo/F001-one.md")));
  const n = json(["next"], { cwd: wt, ...as("s2") }).data;
  assert.equal(n.item, "F002");
  assert.deepEqual(n.heldElsewhere, [{ item: "F001", session: "s1" }]);
  assert.equal(run(["ticket", "move", "F001", "in-progress"], { cwd: wt, ...as("s2") }).code, 2);
  // And the other way: the next in the worktree holds F002 for the main checkout too.
  assert.equal(json(["next"], { cwd: dir, ...as("s3") }).data.action, "stop");
  // No state of the claim is in a tracked file of the worktree.
  assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd: wt, encoding: "utf8" }), "");
});

// ─────────────────────────────────────────── what can start now

test("next names the other free tickets of the goal, with a line to start agents for them", () => {
  const dir = project();
  for (const t of ["One", "Two", "Three"]) json(["ticket", "new", t], { cwd: dir });
  const r = json(["next"], { cwd: dir, ...as("s1") }).data;
  assert.equal(r.item, "F001");
  assert.deepEqual(r.alsoReady, [{ item: "F002", title: "Two" }, { item: "F003", title: "Three" }]);
  assert.match(r.parallel, /Start an agent for each one that touches other files than F001, and take a slot for each: \.\/factory slot take --as <name>/);
  const text = run(["next", "--peek"], { cwd: dir, ...as("s1") }).stdout;
  assert.match(text, /also ready: F002 Two, F003 Three/);
  assert.match(text, /slot take --as <name>/);
});

// ─────────────────────────────────────────── less record keeping

test("ticket done records the checks and moves the ticket to done, with the same warnings", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") });
  const r = json(["ticket", "done", "F001", "npm test", "npm run lint"], { cwd: dir, ...as("s1") });
  assert.equal(r.code, 0);
  assert.equal(r.data.command, "ticket done");
  assert.equal(r.data.to, "done");
  assert.deepEqual(r.data.checks, ["npm test", "npm run lint"]);
  assert.match(r.data.hint, /Report once for the goal/);
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/done/F001-one.md"), "utf8"), /## Checks\n\n- \d{4}-\d\d-\d\d green: npm test, npm run lint/);
  // With no check named, the warning of a move to done comes back.
  const bare = json(["ticket", "done", "F002"], { cwd: dir, ...as("s1") });
  assert.equal(bare.data.checksMissing, true);
  // It is held like a move.
  json(["ticket", "new", "Three"], { cwd: dir });
  json(["ticket", "move", "F003", "in-progress"], { cwd: dir, ...as("s1") });
  assert.equal(run(["ticket", "done", "F003", "npm test"], { cwd: dir, ...as("s2") }).code, 2);
});

test("a new ticket is the goal line, the parts for the owner and the done-when list, with no empty section", () => {
  const dir = project();
  const r = json(["ticket", "new", "One"], { cwd: dir });
  const text = fs.readFileSync(path.join(dir, r.data.path), "utf8");
  // F132: "For whom and why" and "How to try it" come between the goal and the done-when list.
  assert.match(text, /## Goal\n\nOne sentence on what has to become true\.\n\n## For whom and why\n\n.+\n\n## How to try it\n\n.+\n\n## Done when\n\n- \[ \] /);
  assert.doesNotMatch(text, /## Notes/);
  // F101: the short steps of its kind follow the list.
  assert.match(text, /- \[ \] Another one\n\n## Steps\n\n- \[ \] Build the smallest slice that runs\n/);
});

function boardCommit(dir, session) {
  return execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], {
    cwd: dir, encoding: "utf8", env: cleanEnv(), input: session === undefined ? "" : JSON.stringify({ session_id: session, hook_event_name: "Stop" }),
  });
}
const subjects = (git) => git("log", "--format=%s").trim().split("\n");

test("the board-commit hook folds the stops of one session into one board commit", () => {
  const dir = project();
  const git = gitRepo(dir);
  json(["ticket", "new", "One"], { cwd: dir });
  assert.equal(boardCommit(dir, "s1"), "");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") });
  json(["memory", "add", "Plain files", "The board stays plain text."], { cwd: dir });
  boardCommit(dir, "s1");
  assert.deepEqual(subjects(git), ["board: memory, F001 new", "F000 initial"], "one commit, with the message of both stops");
  assert.equal(git("status", "--porcelain", "--", ".factory"), "");

  // Another session makes its own commit.
  json(["ticket", "new", "Two"], { cwd: dir });
  boardCommit(dir, "s2");
  assert.equal(subjects(git).length, 3);

  // A commit of code after it ends the fold.
  fs.writeFileSync(path.join(dir, "a.txt"), "a\n");
  git("add", "a.txt");
  git("commit", "-qm", "F001 code");
  json(["ticket", "new", "Three"], { cwd: dir });
  boardCommit(dir, "s2");
  assert.deepEqual(subjects(git).slice(0, 2), ["board: F003 new", "F001 code"]);

  // No session id in the payload: a new commit.
  json(["ticket", "new", "Four"], { cwd: dir });
  boardCommit(dir, "s2");
  json(["ticket", "new", "Five"], { cwd: dir });
  boardCommit(dir);
  assert.deepEqual(subjects(git).slice(0, 2), ["board: F005 new", "board: F003 new, F004 new"]);
});

test("the board-commit hook never rewrites a pushed commit, a person's commit or a commit with other files", () => {
  const dir = project();
  const git = gitRepo(dir);
  const remote = path.join(path.dirname(dir), "remote.git");
  execFileSync("git", ["init", "-q", "--bare", remote]);
  git("remote", "add", "origin", remote);

  // Pushed.
  json(["ticket", "new", "One"], { cwd: dir });
  boardCommit(dir, "s1");
  git("push", "-q", "origin", "main");
  const pushed = git("rev-parse", "HEAD").trim();
  json(["ticket", "new", "Two"], { cwd: dir });
  boardCommit(dir, "s1");
  assert.equal(git("rev-parse", "HEAD~1").trim(), pushed, "the pushed commit stays");

  // A person's commit with a board subject, made after the hook's own.
  json(["ticket", "new", "Three"], { cwd: dir });
  git("add", "-A", ".factory");
  git("commit", "-qm", "board: by hand");
  const person = git("rev-parse", "HEAD").trim();
  json(["ticket", "new", "Four"], { cwd: dir });
  boardCommit(dir, "s1");
  assert.equal(git("rev-parse", "HEAD~1").trim(), person, "the person's commit stays");

  // The hook's own commit, amended by a person to hold a code file.
  json(["ticket", "new", "Five"], { cwd: dir });
  boardCommit(dir, "s1");
  const own = git("rev-parse", "HEAD").trim();
  fs.writeFileSync(path.join(dir, "code.txt"), "x\n");
  git("add", "code.txt");
  git("commit", "-q", "--amend", "--no-edit");
  fs.writeFileSync(path.join(dir, ".factory/state-free.md"), "x\n");
  json(["ticket", "new", "Six"], { cwd: dir });
  boardCommit(dir, "s1");
  assert.notEqual(git("rev-parse", "HEAD~1").trim(), own);
  assert.match(git("show", "--name-only", "--format=", "HEAD~1"), /code\.txt/, "the commit with code stays as it is");
  assert.doesNotMatch(git("show", "--name-only", "--format=", "HEAD"), /code\.txt/);
});

test("the scripted journey needs 30% fewer factory calls and 50% fewer board commits than version 36", () => {
  // Version 36 measured 20 calls and 11 board commits on the classic journey.
  const r = JSON.parse(execFileSync(process.execPath, [path.resolve(here, "../scripts/measure-records.mjs"), "--journey", "short"], { encoding: "utf8", env: cleanEnv() }));
  assert.ok(r.factoryCalls <= 14, `factory calls: ${r.factoryCalls}`);
  assert.ok(r.boardCommits <= 5, `board commits: ${r.boardCommits}`);
  assert.equal(r.clean, true, "the board is committed");
});

// ─────────────────────────────────────────── F099: a ticket names the folders it changes

const V42 = "fee1fb7";
/** A file of harness version 42, from the git history of this repository. */
function v42(rel, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, execFileSync("git", ["show", `${V42}:madhoob-harness/${rel}`], { cwd: here, encoding: "utf8", maxBuffer: 1 << 26 }));
  return to;
}

test("F099: ticket new --touches and ticket touches write the line; a path out of the root is refused; a new path is fine", () => {
  const dir = project();
  const r = json(["ticket", "new", "Api", "--touches", "src/api/,docs/setup.md"], { cwd: dir });
  assert.equal(r.code, 0, r.stdout);
  assert.match(fs.readFileSync(path.join(dir, r.data.path), "utf8"), /^touches: \[src\/api\/, docs\/setup\.md\]$/m);
  json(["ticket", "new", "Web"], { cwd: dir });
  assert.doesNotMatch(fs.readFileSync(path.join(dir, ".factory/tickets/todo/F002-web.md"), "utf8"), /touches/, "no flag, no line");
  const set = json(["ticket", "touches", "F002", "web/not-yet/", "README.md"], { cwd: dir });
  assert.equal(set.code, 0);
  assert.deepEqual(set.data.touches, ["web/not-yet/", "README.md"]);
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/todo/F002-web.md"), "utf8"), /^touches: \[web\/not-yet\/, README\.md\]$/m);
  for (const bad of ["../other/", "/etc/", "src/../../x"]) {
    const no = json(["ticket", "touches", "F002", bad], { cwd: dir });
    assert.equal(no.code, 2);
    assert.equal(no.data.error.code, "bad-touches");
    assert.match(no.data.error.message, /leaves the project root/);
  }
  assert.equal(json(["ticket", "new", "Bad", "--touches", "../x"], { cwd: dir }).data.error.code, "bad-touches");
});

test("F099: next marks each ready ticket free, overlaps <ids> or unknown, free first, in plain words", () => {
  const dir = project();
  json(["ticket", "new", "Running", "--touches", "src/api/"], { cwd: dir });
  json(["ticket", "new", "Pick", "--touches", "web/"], { cwd: dir });
  json(["ticket", "new", "Inside running", "--touches", "src/api/users.ts"], { cwd: dir });
  json(["ticket", "new", "No line"], { cwd: dir });
  json(["ticket", "new", "Docs", "--touches", "docs/"], { cwd: dir });
  json(["ticket", "new", "Parent of pick", "--touches", "."], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("other") });
  const r = json(["next", "--peek"], { cwd: dir, ...as("s1") }).data;
  assert.equal(r.item, "F002");
  assert.equal(r.mark, "free");
  assert.deepEqual(r.alsoReady, [
    { item: "F005", title: "Docs", mark: "free" },
    { item: "F003", title: "Inside running", mark: "overlaps", overlaps: ["F001"] },
    { item: "F004", title: "No line", mark: "unknown" },
    { item: "F006", title: "Parent of pick", mark: "overlaps", overlaps: ["F001", "F002"] },
  ]);
  const text = run(["next", "--peek"], { cwd: dir, ...as("s1") }).stdout;
  assert.match(text, /\n {2}also ready:\n {4}F005 Docs - free: start it now\n {4}F003 Inside running - overlaps F001: it waits\n {4}F004 No line - names no files: you judge\n {4}F006 Parent of pick - overlaps F001, F002: it waits\n/);
  // A running ticket with no touches line is no conflict.
  json(["ticket", "new", "Unknown running"], { cwd: dir });
  json(["ticket", "move", "F007", "in-progress"], { cwd: dir, ...as("other") });
  assert.equal(json(["next", "--peek"], { cwd: dir, ...as("s1") }).data.alsoReady[0].mark, "free");
  // Nothing refuses work: an overlapping ticket moves.
  assert.equal(json(["ticket", "move", "F003", "in-progress"], { cwd: dir, ...as("s2") }).code, 0);
});

test("F099: the one-time push of the stop hook names the free, the overlapping and the unknown tickets", () => {
  const dir = project();
  json(["ticket", "new", "Running", "--touches", "src/api/"], { cwd: dir });
  json(["ticket", "new", "Free", "--touches", "web/"], { cwd: dir });
  json(["ticket", "new", "Shares", "--touches", "src/api/x.ts"], { cwd: dir });
  json(["ticket", "new", "No line"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("test") });
  const hook = () => {
    const transcript = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "f099-")), "t.jsonl");
    fs.writeFileSync(transcript, JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next --json" } }] } }) + "\n");
    const out = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
      input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path: transcript, background_tasks: [{ id: "b1", type: "subagent", status: "running", description: "build F001" }] }),
      encoding: "utf8", env: cleanEnv(),
    });
    return out.trim() ? JSON.parse(out) : null;
  };
  assert.equal(hook().reason, [
    "Background work runs: build F001. This work is ready now:",
    "Start these now, with a slot for each: ./factory slot take --as <name>.",
    '- F002 "Free"',
    "These wait for the ticket whose files they share:",
    '- F003 "Shares" - waits for F001',
    "You judge these: they name no files. Start each one that touches other files than the running work, or say in one line why it waits.",
    '- F004 "No line"',
    "Then you can stop: the job's report wakes you.",
  ].join("\n"));
  assert.match(hook().systemMessage, /^Waiting on background work: build F001\./, "one push, then the wait line");
});

test("F099: a project with no touches line gets the same next and stop hook output as version 42", (t) => {
  try {
    execFileSync("git", ["cat-file", "-e", `${V42}^{commit}`], { cwd: here, stdio: "ignore" });
  } catch {
    return t.skip("the history of version 42 is not in this checkout");
  }
  const dir = project();
  for (const title of ["Mine", "Free one", "Free two"]) json(["ticket", "new", title], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("s1") });
  const old = v42("bin/factory.mjs", path.join(path.dirname(dir), "v42/bin/factory.mjs"));
  for (const args of [["next", "--peek"], ["next", "--peek", "--json"], ["next", "--peek", "--session", "s2"], ["next", "--peek", "--session", "s2", "--json"]]) {
    const now = run(args, { cwd: dir });
    const then = spawnSync(process.execPath, [old, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv() });
    const norm = (s) => s
      .replace('./factory start F002', './factory ticket move F002 in-progress')
      .replace('then ./factory done F001 --behavior \\"<what changed>\\" --where \\"<where>\\".', 'then ./factory ticket move F001 in-review.')
      .replace(' Rules: use slot ports, touch own files only, check worktree base, kill by PID only, never edit memory.md directly (use ./factory memory add).', '');
    assert.equal(norm(now.stdout), then.stdout, args.join(" "));
  }
  // The stop hook with a running job and no ready work: the hook files of version 42 beside the
  // ones of this version, run on the same board.
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir, ...as("test") });
  json(["ticket", "move", "F003", "in-progress"], { cwd: dir, ...as("test") });
  const hooks = path.join(dir, ".factory/hooks");
  const v42hooks = path.join(dir, ".factory/hooks-v42");
  for (const f of ["engine.mjs", "claude.mjs"]) v42(`templates/basic/.factory/hooks/${f}`, path.join(v42hooks, f));
  const stop = (folder) => {
    const transcript = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "f099-")), "t.jsonl");
    fs.writeFileSync(transcript, JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next --json" } }] } }) + "\n");
    for (const f of fs.readdirSync(path.join(dir, ".factory/state")).filter((n) => n.startsWith("keep-going"))) fs.rmSync(path.join(dir, ".factory/state", f));
    return execFileSync(process.execPath, [path.join(folder, "claude.mjs")], {
      input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path: transcript, background_tasks: [{ id: "b1", type: "subagent", status: "running", description: "build F001" }] }),
      encoding: "utf8", env: cleanEnv(),
    });
  };
  const now = stop(hooks);
  assert.equal(now, stop(v42hooks));
  assert.match(now, /Waiting on background work: build F001\. No other action is needed\./);
});

test("F099: parallel-agents says free is about files only", () => {
  const skill = (name) => fs.readFileSync(path.resolve(here, "../templates/basic/.claude/skills", name, "SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.match(skill("parallel-agents"), /`free` is about files only\. A shared deploy, a shared database migration or a shared port is still your judgement\./);
});
