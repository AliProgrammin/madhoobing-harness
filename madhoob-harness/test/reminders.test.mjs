// The evidence-carrying reminder: .factory/hooks/verify-reminder.mjs and the pre-push hook
// that runs it. What is asserted here is that the note is derived from git and the board
// rather than from anybody's opinion, that it appears only at a real boundary, and that it
// can hold nothing up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../bin/factory.mjs");

function factory(args, cwd) {
  return execFileSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

let goldenReminder = null;
/** A project with the harness in it, a git repository, one covered source file and one test
 *  that names it, all committed. */
function project() {
  if (!goldenReminder) {
    const base = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "reminder-golden-")), "app");
    factory(["create", base, "--json"]);
    const g = (...a) => execFileSync("git", a, { cwd: base, stdio: "pipe", encoding: "utf8" });
    g("init", "-q", "-b", "main");
    g("config", "user.email", "test@example.com");
    g("config", "user.name", "Test");
    g("config", "core.hooksPath", ".githooks");
    for (const d of ["src", "test"]) fs.mkdirSync(path.join(base, d), { recursive: true });
    fs.writeFileSync(path.join(base, "src/add.js"), "export const add = (a, b) => a + b;\n");
    fs.writeFileSync(path.join(base, "test/add.test.mjs"), "// covers add.js\n");
    g("add", "-A");
    g("commit", "-qm", "F000 initial");
    goldenReminder = base;
    process.on("exit", () => fs.rmSync(path.dirname(base), { recursive: true, force: true }));
  }
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "reminder-test-")), "app");
  fs.cpSync(goldenReminder, dir, { recursive: true, verbatimSymlinks: true });
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  return { dir, git };
}

/** One tool call in a Claude Code transcript. */
const bash = (command) => ({ type: "tool_use", name: "Bash", input: { command } });
const edit = (file_path, name = "Edit") =>
  ({ type: "tool_use", name, input: name === "NotebookEdit" ? { notebook_path: file_path } : { file_path } });

/** A session's transcript, one assistant line for each tool call. */
function transcript(...calls) {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "reminder-transcript-")), "t.jsonl");
  fs.writeFileSync(p, calls.map((c) => JSON.stringify({ type: "assistant", message: { content: [c] } })).join("\n") + "\n");
  return p;
}

/** A session that moved the given tickets and edited the given files (paths relative to dir).
 *  The reminder speaks only to a session that moved a ticket. */
function work(dir, ids = [], files = []) {
  return transcript(bash("./factory next"), ...ids.map((id) => bash(`./factory ticket move ${id} done --json`)),
    ...files.map((f) => edit(path.join(dir, f), "Write")));
}

/** Run the hook the way Claude Code runs a Stop hook, and give back what it said. */
function stop(dir, session = "S1", transcript_path = transcript(bash("./factory next"))) {
  const out = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/verify-reminder.mjs")], {
    cwd: dir,
    encoding: "utf8",
    input: JSON.stringify({ session_id: session, cwd: dir, transcript_path }),
  });
  return out.trim() ? JSON.parse(out).hookSpecificOutput.additionalContext : "";
}

/** And the way the pre-push hook runs it: a warning on stderr, nothing on stdout. */
function pushNote(dir) {
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/verify-reminder.mjs"), "--push"], {
    cwd: dir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  assert.equal(r, "", "the push note goes to stderr, never stdout");
  return "";
}

function verified(dir, git, id = "F001") {
  const revision = git("rev-parse", "HEAD").trim();
  fs.writeFileSync(path.join(dir, `.factory/artifacts/verify-${id}.json`), JSON.stringify({ scope: "repository", revision, result: "pass", environment: "test fixture", checks: [{ command: "fixture check", exitCode: 0 }] }));
  git("add", "-A");
  git("commit", "-qm", `${id} verify report`);
}

test("a fresh project ships the reminder and the push hook that runs it", () => {
  const { dir } = project();
  assert.ok(fs.existsSync(path.join(dir, ".factory/hooks/verify-reminder.mjs")));
  assert.ok(fs.existsSync(path.join(dir, ".githooks/pre-push")));
  assert.ok(fs.statSync(path.join(dir, ".githooks/pre-push")).mode & 0o111, "git runs pre-push itself");

  // The Stop boundary is wired through the single stop-runner entry.
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  const stopHooks = cfg.hooks.Stop.flatMap((e) => e.hooks.map((h) => h.command));
  assert.ok(stopHooks.some((c) => c.includes("stop-runner.mjs")), "the reminder runs at a stop");
});

// The whole point of the ticket: the note has to name what the work touched, and it can only
// know that from git.
test("the milestone note names the tickets, the files, and what no test covers", () => {
  const { dir, git } = project();
  verified(dir, git);

  factory(["milestone", "new", "first", "--json"], dir);
  factory(["ticket", "new", "login", "--milestone", "M1", "--json"], dir);
  factory(["ticket", "new", "logout", "--milestone", "M1", "--json"], dir);

  // The first stop of a session records where things stand. A milestone that closed
  // yesterday is not news.
  assert.equal(stop(dir), "", "the first stop of a session seeds and says nothing");

  fs.writeFileSync(path.join(dir, "src/add.js"), "export const add = (a, b) => a + b;\nexport const sub = (a, b) => a - b;\n");
  fs.writeFileSync(path.join(dir, "src/session.js"), "export const now = () => Date.now();\n");
  git("add", "src"); // an untracked file is no pile; a new file counts once git knows it
  for (const id of ["F001", "F002"])
    for (const to of ["in-progress", "in-review", "done"]) factory(["ticket", "move", id, to, "--json"], dir);

  const note = stop(dir, "S1", work(dir, ["F001", "F002"], ["src/add.js", "src/session.js"]));
  assert.match(note, /^M1 closed\./, "the boundary is named first");
  assert.match(note, /2 tickets changed/, "the tickets that rode in the pile are counted");
  assert.match(note, /src\/session\.js/, "and the files are named");
  assert.match(note, /1 changed file no test names: src\/session\.js\./, "the uncovered file is singled out");
  assert.ok(!/no test names:.*add\.js/.test(note), "add.js is named by a test, so it is not in that list");

  assert.equal(stop(dir, "S1", work(dir, ["F001", "F002"], ["src/add.js", "src/session.js"])), "", "and it is said once, not every turn");
});

test("the board running out of open work is a boundary too", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["ticket", "new", "some work", "--json"], dir);
  factory(["ticket", "move", "F001", "in-progress", "--json"], dir);
  assert.equal(stop(dir, "S2"), "", "seeded while work is open");

  fs.writeFileSync(path.join(dir, "src/token.js"), "export const token = () => 't';\n");
  git("add", "src");
  for (const to of ["in-review", "done"]) factory(["ticket", "move", "F001", to, "--json"], dir);
  assert.match(stop(dir, "S2", work(dir, ["F001"], ["src/token.js"])), /^The board has no open work left\./);
});

test("a targeted green check cannot hide code from boundary verification", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["ticket", "new", "some work", "--json"], dir);
  fs.writeFileSync(path.join(dir, "src/token.js"), "export const token = () => 't';\n");
  git("add", "-A");
  git("commit", "-qm", "F001 token");
  assert.match(stop(dir, "S3"), /^$/, "seeded");

  factory(["ticket", "checks", "F001", "npm test"], dir);
  git("add", "-A");
  git("commit", "-qm", "F001 checks");
  for (const to of ["in-progress", "in-review", "done"]) factory(["ticket", "move", "F001", to, "--json"], dir);
  assert.match(stop(dir, "S3", work(dir, ["F001"])), /src\/token\.js/, "the ticket check does not verify the repository");
});

test("todo and blocked tickets prevent a drained board reminder", () => {
  for (const lane of ["todo", "blocked"]) {
    const { dir, git } = project();
    verified(dir, git);
    factory(["ticket", "new", "first"], dir);
    factory(["ticket", "new", "still open"], dir);
    if (lane === "blocked") factory(["ticket", "move", "F002", lane], dir);
    factory(["ticket", "move", "F001", "in-progress"], dir);
    stop(dir);
    fs.writeFileSync(path.join(dir, "src/pending.js"), "export const pending = 1;\n");
    factory(["ticket", "move", "F001", "done"], dir);
    assert.equal(stop(dir, "S1", work(dir, ["F001"], ["src/pending.js"])), "", lane);
  }
});

test("milestone boundaries use required tickets and excuse person-owned work", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["milestone", "new", "first"], dir);
  for (const title of ["required", "optional", "human"]) factory(["ticket", "new", title, "--milestone", "M1"], dir);
  factory(["ticket", "own", "F003", "Ali"], dir);
  factory(["milestone", "requires", "M1", "F001", "F003"], dir);
  stop(dir);
  fs.writeFileSync(path.join(dir, "src/required.js"), "export const required = true;\n");
  git("add", "src");
  factory(["ticket", "move", "F001", "done"], dir);
  assert.match(stop(dir, "S1", work(dir, ["F001"], ["src/required.js"])), /^M1 closed\./);
});

test("a scoped or failed report cannot hide repository changes", () => {
  for (const fields of [{ scope: "M1", result: "pass" }, { scope: "repository", result: "fail" }]) {
    const { dir, git } = project();
    verified(dir, git);
    factory(["ticket", "new", "work"], dir);
    stop(dir);
    fs.writeFileSync(path.join(dir, "src/unverified.js"), "export const unverified = true;\n");
    git("add", "-A");
    git("commit", "-qm", "F001 code");
    fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-M1.json"), JSON.stringify({ ...fields, revision: git("rev-parse", "HEAD").trim(), environment: "test fixture", checks: [{ command: "fixture check", exitCode: 0 }] }));
    git("add", "-A");
    git("commit", "-qm", "F001 scoped report");
    factory(["ticket", "move", "F001", "done"], dir);
    assert.match(stop(dir, "S1", work(dir, ["F001"])), /src\/unverified\.js/);
  }
});

test("the tested revision, not the report commit, anchors the diff", () => {
  const { dir, git } = project();
  factory(["ticket", "new", "work"], dir);
  stop(dir);
  fs.writeFileSync(path.join(dir, "src/after-check.js"), "export const changed = true;\n");
  // The helper records HEAD but commits the receipt alongside this later source edit.
  verified(dir, git);
  factory(["ticket", "move", "F001", "done"], dir);
  assert.match(stop(dir, "S1", work(dir, ["F001"])), /src\/after-check\.js/);
});

test("a blocked required ticket prevents a milestone-close reminder", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["milestone", "new", "first"], dir);
  for (const title of ["ready", "blocked"]) factory(["ticket", "new", title, "--milestone", "M1"], dir);
  factory(["ticket", "move", "F002", "blocked"], dir);
  stop(dir);
  fs.writeFileSync(path.join(dir, "src/partial.js"), "export const partial = true;\n");
  factory(["ticket", "move", "F001", "done"], dir);
  assert.equal(stop(dir, "S1", work(dir, ["F001"], ["src/partial.js"])), "");
});

test("it stays silent when there is nothing to say", () => {
  const { dir, git } = project();
  factory(["milestone", "new", "first", "--json"], dir);
  factory(["ticket", "new", "login", "--milestone", "M1", "--json"], dir);
  verified(dir, git);
  assert.equal(stop(dir, "S4"), "", "seeded");

  // A ticket moving over no code at all leaves nothing to verify.
  for (const to of ["in-progress", "in-review", "done"]) factory(["ticket", "move", "F001", to, "--json"], dir);
  assert.equal(stop(dir, "S4", work(dir, ["F001"])), "", "board movement with no code change earns no note");

  // Nor does a subagent's turn, or a paused loop.
  fs.writeFileSync(path.join(dir, "src/loose.js"), "export const loose = 1;\n");
  const sub = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/verify-reminder.mjs")], {
    cwd: dir,
    encoding: "utf8",
    input: JSON.stringify({ session_id: "S5", agent_id: "a1", cwd: dir }),
  });
  assert.equal(sub, "", "a subagent's boundaries are not the main thread's");

  fs.writeFileSync(path.join(dir, ".factory/state/hook-pause"), "");
  assert.equal(stop(dir, "S6"), "", "a paused loop is silent");
});

// A hook that blocks a push is a hook that gets turned off.
test("pre-push warns and lets the push through", () => {
  const { dir, git } = project();
  verified(dir, git);
  fs.writeFileSync(path.join(dir, "src/session.js"), "export const now = () => Date.now();\n");
  git("add", "-A");
  git("commit", "-qm", "F001 session");
  pushNote(dir);

  const remote = fs.mkdtempSync(path.join(os.tmpdir(), "reminder-remote-"));
  execFileSync("git", ["init", "-q", "--bare", remote], { stdio: "pipe" });
  const out = execFileSync("git", ["push", "-q", remote, "HEAD:refs/heads/main"], {
    cwd: dir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  assert.equal(out, "");
  // The push landed, which is the only thing that matters about a warning hook.
  const there = execFileSync("git", ["rev-parse", "refs/heads/main"], { cwd: remote, encoding: "utf8" }).trim();
  const here = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  assert.equal(there, here);
});

test("outside a git repository, and with no board, it says nothing and exits 0", () => {
  const { dir } = project();
  const hook = path.join(dir, ".factory/hooks/verify-reminder.mjs");
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), "reminder-bare-"));
  for (const cwd of [bare, os.tmpdir()]) {
    const r = execFileSync(process.execPath, [hook, "--push"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    assert.equal(r, "");
  }
});

test("a committed receipt from verify run anchors the reminder at its revision", () => {
  const { dir, git } = project();
  factory(["ticket", "new", "work"], dir);
  stop(dir);
  // Code before the receipt is covered by it; code after is the pile.
  fs.writeFileSync(path.join(dir, "src/before.js"), "export const before = true;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 before");
  factory(["verify", "run", "--label", "M1", "node -e 0", "--json"], dir);
  git("add", "-A");
  git("commit", "-qm", "F001 receipt");
  fs.writeFileSync(path.join(dir, "src/after.js"), "export const after = true;\n");
  git("add", "src");
  factory(["ticket", "move", "F001", "done"], dir);
  const note = stop(dir, "S1", work(dir, ["F001"], ["src/after.js"]));
  assert.match(note, /Since the last verification/);
  assert.match(note, /src\/after\.js/);
  assert.ok(!/src\/before\.js/.test(note), "code the receipt covered is not in the pile");
});

test("a failing receipt from verify run never anchors the reminder", () => {
  const { dir, git } = project();
  factory(["ticket", "new", "work"], dir);
  stop(dir);
  fs.writeFileSync(path.join(dir, "src/unproved.js"), "export const unproved = true;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 code");
  assert.throws(() => factory(["verify", "run", "--label", "M1", "node -e \"process.exit(2)\"", "--json"], dir), /exit/i, "a failing check exits non-zero");
  git("add", "-A");
  git("commit", "-qm", "F001 failed receipt");
  factory(["ticket", "move", "F001", "done"], dir);
  assert.match(stop(dir, "S1", work(dir, ["F001"])), /No repository-wide verification receipt is recorded/);
});

// ─────────────────────────────────────────── B052: one session's work, in a project with several

test("B052: a session that moved no ticket gets no reminder when another session closes a milestone", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["milestone", "new", "first", "--json"], dir);
  factory(["ticket", "new", "login", "--milestone", "M1", "--json"], dir);
  const research = transcript(bash("./factory next --peek --json"), bash("./factory next"));
  assert.equal(stop(dir, "research", research), "", "seeded");
  assert.equal(stop(dir, "builder"), "", "seeded");
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/verify-reminder-research")), "the research session was seeded");

  fs.writeFileSync(path.join(dir, "src/login.js"), "export const login = () => true;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 login");
  factory(["ticket", "move", "F001", "done", "--json"], dir);

  assert.equal(stop(dir, "research", research), "", "the session that only read the board hears nothing");
  assert.match(stop(dir, "builder", work(dir, ["F001"])), /^M1 closed\./, "the session that moved the ticket hears it");
});

test("B052: only a session that moved a ticket of a milestone hears that the milestone closed", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["milestone", "new", "thirty", "--json"], dir);
  factory(["milestone", "new", "thirty-one", "--json"], dir);
  factory(["ticket", "new", "a", "--milestone", "M1", "--json"], dir);
  factory(["ticket", "new", "b", "--milestone", "M2", "--json"], dir);
  factory(["ticket", "new", "c", "--milestone", "M2", "--json"], dir);
  assert.equal(stop(dir, "A"), "", "seeded");
  assert.equal(stop(dir, "B"), "", "seeded");

  fs.writeFileSync(path.join(dir, "src/a.js"), "export const a = 1;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 a");
  factory(["ticket", "move", "F001", "done", "--json"], dir);
  factory(["ticket", "move", "F002", "done", "--json"], dir);

  assert.equal(stop(dir, "B", work(dir, ["F002"])), "", "B moved only M2 work, and M2 is still open");
  assert.match(stop(dir, "A", work(dir, ["F001"])), /^M1 closed\./);
});

test("B052: an uncommitted file counts only when this session edited it; committed changes always count", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["milestone", "new", "first", "--json"], dir);
  factory(["ticket", "new", "work", "--milestone", "M1", "--json"], dir);
  stop(dir);

  fs.writeFileSync(path.join(dir, "src/z-committed.js"), "export const c = 1;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 committed");
  // Sorted first, so the note would name it if it were in the pile.
  fs.writeFileSync(path.join(dir, "src/a-other-session.d.ts"), "export {};\n");
  for (const f of ["edit", "write", "multi", "bash"]) fs.writeFileSync(path.join(dir, `src/m-${f}.js`), "export {};\n");
  git("add", "-A");
  factory(["ticket", "move", "F001", "done", "--json"], dir);

  const t = transcript(
    bash("./factory ticket move F001 done"),
    edit(path.join(dir, "src/m-edit.js"), "Edit"),
    edit(path.join(dir, "src/m-write.js"), "Write"),
    edit(path.join(dir, "src/m-multi.js"), "MultiEdit"),
    bash("printf 'export {};' > src/m-bash.js"),
  );
  const note = stop(dir, "S1", t);
  assert.match(note, /^M1 closed\. Since the last verification/);
  assert.doesNotMatch(note, /a-other-session/, "another session's uncommitted file is not this session's pile");
  assert.match(note, /1 ticket changed src\/m-bash\.js, src\/m-edit\.js, src\/m-multi\.js and 2 more\./,
    "the four edited files and the committed one are the pile");
});

test("B052: a file whose first lines say it is generated counts as generated", () => {
  const { dir, git } = project();
  verified(dir, git);
  factory(["milestone", "new", "first", "--json"], dir);
  factory(["ticket", "new", "work", "--milestone", "M1", "--json"], dir);
  stop(dir);

  fs.writeFileSync(path.join(dir, "sst-env.d.ts"), "/* This file is auto-generated by SST. Do not edit. */\n/* tslint:disable */\nexport {};\n");
  fs.writeFileSync(path.join(dir, "src/schema.js"), "// @generated\nexport {};\n");
  fs.writeFileSync(path.join(dir, "src/api.go"), "// Copyright\n\n// Code from protoc. DO NOT EDIT.\npackage api\n");
  fs.writeFileSync(path.join(dir, "src/client.js"), "// Generated by openapi-tool\nexport {};\n");
  fs.writeFileSync(path.join(dir, "src/real.js"), "export const real = 1;\n");
  git("add", "-A");
  git("commit", "-qm", "F001 code");
  factory(["ticket", "move", "F001", "done", "--json"], dir);

  const note = stop(dir, "S1", work(dir, ["F001"]));
  assert.match(note, /1 ticket changed src\/real\.js\./);
  assert.doesNotMatch(note, /sst-env|schema|api\.go|client/);
});
