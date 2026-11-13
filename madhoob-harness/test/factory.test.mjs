import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const SKILLS_MARKER = "<!-- factory:skills -->";
const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../bin/factory.mjs");
// The harness version this CLI carries. Read from the file, so a bump does not break tests.
const VERSION = fs.readFileSync(CLI, "utf8").match(/^const VERSION = "(\d+)";/m)[1];

// The suite may itself run inside an agent session, and the CLI reads the session id from
// the environment. A test's session is the one it names, never the terminal's.
function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) if (!(k in extra)) delete env[k];
  return env;
}

function run(args, opts = {}) {
  try {
    const stdout = execFileSync(process.execPath, [CLI, ...args], {
      encoding: "utf8",
      cwd: opts.cwd,
      env: cleanEnv(opts.env),
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout };
  } catch (e) {
    return { code: e.status, stdout: e.stdout || "", stderr: e.stderr || "" };
  }
}

function json(args, opts) {
  const r = run([...args, "--json"], opts);
  return { ...r, data: JSON.parse(r.stdout) };
}

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "factory-test-"));
}

function project() {
  const dir = path.join(tmp(), "app");
  const r = json(["create", dir]);
  assert.equal(r.code, 0);
  return dir;
}

/** Turn a directory into a git repository with everything in it staged, under an identity
 *  that does not depend on whoever runs the suite. */
function gitRepo(dir) {
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", "-A");
  return dir;
}

function hashTree(dir) {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      // A link, such as .agents/skills, is its target and not the files behind it.
      else if (e.isSymbolicLink()) files.push(path.relative(dir, full) + "->" + fs.readlinkSync(full));
      else files.push(path.relative(dir, full) + ":" + crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex"));
    }
  };
  walk(dir);
  return files.join("\n");
}

// ─────────────────────────────────────────── step 2: contract

test("help --json is valid JSON on stdout", () => {
  const { code, data } = json(["help"]);
  assert.equal(code, 0);
  assert.equal(data.status, "ok");
  assert.ok(data.commands.length >= 5);
  assert.deepEqual(data.statuses, ["todo", "in-progress", "in-review", "done"]);
});

test("bare factory prints help, exit 0", () => {
  assert.equal(run([]).code, 0);
});

test("every command has help detail", () => {
  for (const c of ["create", "next", "ticket", "milestone"]) {
    const { code, data } = json(["help", c]);
    assert.equal(code, 0, c);
    assert.ok(data.usage && data.summary, c);
  }
});

test("unknown flag exits 2", () => {
  const r = run(["help", "--nope"]);
  assert.equal(r.code, 2);
});

test("unknown command exits 2", () => {
  assert.equal(run(["frobnicate"]).code, 2);
});

test("not a factory project exits 3", () => {
  const r = json(["next"], { cwd: tmp() });
  assert.equal(r.code, 3);
  assert.equal(r.data.error.code, "not-a-project");
});

test("human errors go to stderr, not stdout", () => {
  const r = run(["frobnicate"]);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /error:/);
});

// ─────────────────────────────────────────── step 3: create

test("create writes the whole template", () => {
  const dir = project();
  for (const f of [
    "AGENTS.md",
    ".factory/memory.md",
    "package.json",
    ".gitignore",
    ".factory/hooks/engine.mjs",
    ".factory/hooks/claude.mjs",
    ".factory/hooks/codex.mjs",
    ".codex/hooks.json",
    ".factory/hooks/cursor.mjs",
    ".cursor/hooks.json",
    ".opencode/plugins/keep-going.js",
    ".opencode/opencode.json",
    ".claude/settings.json",
    ".factory/hooks/board-commit.mjs",
    ".factory/hooks/context-recovery.mjs",
    ".factory/hooks/cloud-question.mjs",
    ".factory/hooks/cloud-guard.mjs",
    ".factory/config",
    ".githooks/commit-msg",
    ".claude/skills/grill/SKILL.md",
    ".claude/skills/frontend-design/SKILL.md",
    ".claude/skills/design-mock/SKILL.md",
    ".claude/skills/verify/SKILL.md",
    ".claude/skills/adopt/SKILL.md",
    ".claude/skills/plan-review/SKILL.md",
    ".claude/skills/harness-cli/SKILL.md",
    ".claude/skills/harness-cli/FORMATS.md",
    ".claude/skills/browser-qa/SKILL.md",
  ]) {
    assert.ok(fs.existsSync(path.join(dir, f)), `missing ${f}`);
  }
  for (const s of ["todo", "in-progress", "in-review", "done"]) {
    assert.ok(fs.statSync(path.join(dir, ".factory", "tickets", s)).isDirectory(), `missing tickets/${s}`);
  }
  assert.ok(fs.statSync(path.join(dir, ".factory", "milestones")).isDirectory());
});

test("the CLI travels with the project, nothing installed globally", () => {
  const dir = project();
  assert.ok(fs.existsSync(path.join(dir, ".factory/cli.mjs")), "bin/factory.mjs missing");
  assert.ok(fs.existsSync(path.join(dir, "factory")), "./factory shim missing");
  assert.ok(fs.statSync(path.join(dir, "factory")).mode & 0o111, "./factory is not executable");

  // the shim drives the real thing, from inside the project only
  const outText = execFileSync("./factory", ["next"], { cwd: dir, encoding: "utf8" });
  assert.match(outText, /plan/);
});

test("the copied CLI is byte-identical to the source", () => {
  const dir = project();
  assert.equal(
    fs.readFileSync(path.join(dir, ".factory/cli.mjs"), "utf8"),
    fs.readFileSync(CLI, "utf8"),
  );
});

test("create restores the dot on gitignore", () => {
  const dir = project();
  assert.ok(fs.existsSync(path.join(dir, ".gitignore")));
  assert.ok(!fs.existsSync(path.join(dir, "gitignore")));
});

test("create refuses a non-empty directory", () => {
  const dir = path.join(tmp(), "app");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "keep.txt"), "x");
  const r = json(["create", dir]);
  assert.equal(r.code, 2);
  assert.equal(fs.readFileSync(path.join(dir, "keep.txt"), "utf8"), "x");
});

test("a created project passes its own checks", () => {
  const dir = project();
  execFileSync("npm", ["test"], { cwd: dir, stdio: "ignore" });
});

// ─────────────────────────────────────────── step 4: ticket new

test("ticket new lands in todo with a unique padded id", () => {
  const dir = project();
  const a = json(["ticket", "new", "Add login"], { cwd: dir });
  const b = json(["ticket", "new", "Add logout"], { cwd: dir });
  assert.equal(a.data.item, "F001");
  assert.equal(b.data.item, "F002");
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/todo/F001-add-login.md")));
});

test("ids are allocated per type letter", () => {
  const dir = project();
  json(["ticket", "new", "A feature"], { cwd: dir });
  const bug = json(["ticket", "new", "A bug", "--type", "bug"], { cwd: dir });
  const chore = json(["ticket", "new", "A chore", "--type", "chore"], { cwd: dir });
  assert.equal(bug.data.item, "B001");
  assert.equal(chore.data.item, "C001");
});

test("ids keep climbing after a ticket moves out of todo", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const next = json(["ticket", "new", "Two"], { cwd: dir });
  assert.equal(next.data.item, "F002");
});

test("bad --type exits 2", () => {
  const dir = project();
  assert.equal(run(["ticket", "new", "X", "--type", "epic"], { cwd: dir }).code, 2);
});

test("blocked-by must reference a real ticket", () => {
  const dir = project();
  const r = json(["ticket", "new", "X", "--blocked-by", "F999"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "unknown-blocker");
});

// ─────────────────────────────────────────── step 5: move and show

test("move is a pure file move, contents untouched", () => {
  const dir = project();
  json(["ticket", "new", "Add login"], { cwd: dir });
  const before = fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-add-login.md"), "utf8");

  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  const after = fs.readFileSync(path.join(dir, ".factory/tickets/in-progress/F001-add-login.md"), "utf8");

  assert.equal(after, before);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/tickets/todo/F001-add-login.md")));
});

test("move walks the whole path to done", () => {
  const dir = project();
  json(["ticket", "new", "Ship it"], { cwd: dir });
  for (const s of ["in-progress", "in-review", "done"]) {
    const r = json(["ticket", "move", "F001", s], { cwd: dir });
    assert.equal(r.code, 0);
    assert.equal(r.data.to, s);
  }
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/done/F001-ship-it.md")));
});

test("move resolves by id even when the slug is renamed", () => {
  const dir = project();
  json(["ticket", "new", "Old title"], { cwd: dir });
  fs.renameSync(
    path.join(dir, ".factory/tickets/todo/F001-old-title.md"),
    path.join(dir, ".factory/tickets/todo/F001-completely-different.md"),
  );
  const r = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/done/F001-completely-different.md")));
});

test("bad status exits 2", () => {
  const dir = project();
  json(["ticket", "new", "X"], { cwd: dir });
  assert.equal(run(["ticket", "move", "F001", "shipped"], { cwd: dir }).code, 2);
});

test("unknown id exits 2", () => {
  const dir = project();
  assert.equal(run(["ticket", "move", "F404", "done"], { cwd: dir }).code, 2);
});

test("list filters by status and milestone", () => {
  const dir = project();
  json(["milestone", "new", "One"], { cwd: dir });
  json(["milestone", "new", "Two"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M2"], { cwd: dir });
  json(["ticket", "move", "F002", "done"], { cwd: dir });

  assert.equal(json(["ticket", "list"], { cwd: dir }).data.count, 2);
  assert.equal(json(["ticket", "list", "--status", "done"], { cwd: dir }).data.count, 1);
  assert.equal(json(["ticket", "list", "--milestone", "M1"], { cwd: dir }).data.count, 1);
});

test("show returns the file contents", () => {
  const dir = project();
  json(["ticket", "new", "Add login"], { cwd: dir });
  const { data } = json(["ticket", "show", "F001"], { cwd: dir });
  assert.equal(data.id, "F001");
  assert.match(data.contents, /## Done when/);
});

test("closing the last ticket of a milestone reports it, once", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M1"], { cwd: dir });

  const first = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.ok(!first.data.milestoneComplete, "must not fire while work remains");

  const last = json(["ticket", "move", "F002", "done"], { cwd: dir });
  assert.equal(last.data.milestoneComplete, "M1");
  // the CLI names the moment and suggests; the agent picks whether to take it
  assert.match(last.data.hint, /verify/i);
  assert.doesNotMatch(last.data.hint, /must|before starting the next one/i);
});

test("a milestone-less ticket never reports a milestone", () => {
  const dir = project();
  json(["ticket", "new", "Ad hoc"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.ok(!r.data.milestoneComplete);
});

// A done move is where sessions drift into reporting and stopping, so it is the one move
// that must never come back silent: the hint says the board is still full and names the
// exact next command.
test("a done move with open work left carries a keep-going hint", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.match(r.data.hint, /1 ticket still open/);
  assert.match(r.data.hint, /\.\/factory next/);
});

test("a done move that empties the board says so and points at next", () => {
  const dir = project();
  json(["ticket", "new", "Only one"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.match(r.data.hint, /board is empty/i);
  assert.match(r.data.hint, /\.\/factory next/);
});

test("a move recreates a status folder git dropped", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  fs.rmSync(path.join(dir, ".factory/tickets/in-review"), { recursive: true, force: true });
  const r = json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.equal(r.data.to, "in-review");
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/in-review", path.basename(r.data.path))));
});

test("a non-done move stays hintless", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.ok(!r.data.hint);
});

test("another milestone still open does not suppress the signal", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M2"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(r.data.milestoneComplete, "M1");
});

// ─────────────────────────────────────────── step 6: milestones

test("milestone new and list", () => {
  const dir = project();
  const a = json(["milestone", "new", "First release"], { cwd: dir });
  const b = json(["milestone", "new", "Second release"], { cwd: dir });
  assert.equal(a.data.item, "M1");
  assert.equal(b.data.item, "M2");

  const list = json(["milestone", "list"], { cwd: dir });
  assert.equal(list.data.count, 2);
  assert.equal(list.data.milestones[0].title, "First release");
});

test("milestone new hands back the file to write the goal in", () => {
  const dir = project();
  const r = json(["milestone", "new", "First release"], { cwd: dir });
  assert.match(r.data.hint, /\.factory\/milestones\/M1-first-release\.md/);
  assert.match(r.data.hint, /Ships when/);
  assert.match(
    run(["milestone", "new", "Second release"], { cwd: dir }).stdout,
    /\.factory\/milestones\/M2-second-release\.md/,
  );
});

test("milestone list counts tickets and marks an unwritten goal undefined", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Loose"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });

  const before = json(["milestone", "list"], { cwd: dir });
  assert.deepEqual(before.data.milestones[0].tickets, { total: 2, done: 1 });
  assert.equal(before.data.milestones[0].goalUndefined, true);
  assert.match(run(["milestone", "list"], { cwd: dir }).stdout, /1\/2 done {2}undefined/);

  const file = path.join(dir, ".factory", "milestones", "M1-first-release.md");
  fs.writeFileSync(
    file,
    fs.readFileSync(file, "utf8").replace("One sentence on what shipping this gets us.", "Users can log in."),
  );

  const after = json(["milestone", "list"], { cwd: dir });
  assert.equal(after.data.milestones[0].goal, "Users can log in.");
  assert.equal(after.data.milestones[0].goalUndefined, false);
  assert.doesNotMatch(run(["milestone", "list"], { cwd: dir }).stdout, /undefined/);
});

test("milestone show groups the tickets by status", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Three", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Elsewhere"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir });

  const { code, data } = json(["milestone", "show", "m1"], { cwd: dir });
  assert.equal(code, 0);
  assert.equal(data.id, "M1");
  assert.deepEqual(data.counts, { total: 3, done: 1 });
  const by = Object.fromEntries(data.groups.map((g) => [g.status, g.tickets]));
  assert.deepEqual(by.todo, [{ id: "F003", title: "Three" }]);
  assert.deepEqual(by["in-progress"], [{ id: "F002", title: "Two" }]);
  assert.deepEqual(by["in-review"], []);
  assert.deepEqual(by.done, [{ id: "F001", title: "One" }]);
  assert.match(data.hint, /no Goal/);

  const human = run(["milestone", "show", "M1"], { cwd: dir }).stdout;
  assert.match(human, /## Ships when/);
  assert.match(human, /in-progress \(1\)\n {2}F002 {3}Two/);
  assert.match(human, /1\/3 done/);
  assert.doesNotMatch(human, /Elsewhere/);
});

test("milestone show refuses an id that does not exist", () => {
  const dir = project();
  const r = json(["milestone", "show", "M9"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "no-such-milestone");
  assert.match(r.data.next.command, /milestone list/);
});

// ─────────────────────────────────────────── step 7: next

test("next tells an empty project to plan, never leaving the agent idle", () => {
  const dir = project();
  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "plan");
  assert.equal(data.item, null);
  assert.match(data.hint, /ticket new/);
});

test("next asks for a new batch once everything is done", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "plan");
  assert.match(data.reason, /done/);
});

test("every next result carries an actionable hint", () => {
  const dir = project();
  assert.ok(json(["next"], { cwd: dir }).data.hint);
  json(["ticket", "new", "One"], { cwd: dir });
  const impl = json(["next"], { cwd: dir }).data;
  assert.equal(impl.hint, "./factory ticket move F001 in-progress");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });

  // in-progress waits on the build; in-review waits on nobody - the agent verifies
  // and closes it itself, and the hint only mentions the user where gates are on
  const taken = json(["next"], { cwd: dir }).data.hint;
  assert.match(taken, /waiting on/);
  assert.match(taken, /\.\/factory ticket move F001 in-review/);

  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const review = json(["next"], { cwd: dir }).data.hint;
  assert.match(review, /Review F001 against its Done when list/);
  assert.match(review, /\.\/factory ticket move F001 done/);
  assert.match(review, /Nothing on this board waits on the user/, "no gates in a fresh project");

  json(["skills", "enable", "review-gates", "--project", dir]);
  assert.match(json(["next"], { cwd: dir }).data.hint, /Only at a review gate/);
});

test("unknown milestone is refused with the command that fixes it", () => {
  const dir = project();
  const r = json(["ticket", "new", "X", "--milestone", "M9"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "unknown-milestone");
  assert.match(r.data.next.command, /milestone new/);
});

test("a milestone that exists is accepted", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  const r = json(["ticket", "new", "X", "--milestone", "M1"], { cwd: dir });
  assert.equal(r.code, 0);
});

test("next returns the only unblocked item", () => {
  const dir = project();
  json(["ticket", "new", "Add login"], { cwd: dir });
  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "implement");
  assert.equal(data.item, "F001");
  assert.equal(data.path, ".factory/tickets/todo/F001-add-login.md");
  assert.ok(data.reason.length > 0);
});

test("next skips a blocked item and returns it once the blocker is done", () => {
  const dir = project();
  json(["ticket", "new", "Base"], { cwd: dir });
  json(["ticket", "new", "Depends", "--blocked-by", "F001"], { cwd: dir });

  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  // in-review is not done, so F002 is still blocked and F001 is resumed first
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001");

  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F002");
});

test("next stops when everything left is blocked", () => {
  const dir = project();
  json(["ticket", "new", "Base"], { cwd: dir });
  json(["ticket", "new", "Depends", "--blocked-by", "F001"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  json(["ticket", "new", "Third", "--blocked-by", "F002"], { cwd: dir });
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir });
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  json(["ticket", "move", "F003", "done"], { cwd: dir });

  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "plan");
  assert.match(data.reason, /done/);
});

test("next resumes unfinished work before starting new work", () => {
  const dir = project();
  json(["ticket", "new", "First"], { cwd: dir });
  json(["ticket", "new", "Second"], { cwd: dir });
  json(["ticket", "move", "F002", "in-progress"], { cwd: dir });

  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.item, "F002");
  assert.match(data.reason, /already in in-progress/);
});

test("next orders by id, so a milestone does not jump the queue", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "Made first", "--milestone", "M2"], { cwd: dir });
  json(["ticket", "new", "Made second", "--milestone", "M1"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001");
});

test("an ad-hoc ticket is not parked behind milestone work", () => {
  const dir = project();
  json(["milestone", "new", "Big epic"], { cwd: dir });
  json(["ticket", "new", "Epic part one", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Epic part two", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  // an urgent rename, no milestone, created last
  json(["ticket", "new", "Rename the button", "--type", "chore"], { cwd: dir });
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.item, "C001");
  assert.equal(data.milestone, null);
});

test("a ticket needs no milestone at all", () => {
  const dir = project();
  const r = json(["ticket", "new", "Just fix the typo", "--type", "chore"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(json(["next"], { cwd: dir }).data.item, "C001");
});

test("an empty board hands back an instruction, not a verdict about the project", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "TODO.md"), "- add pagination\n");
  json(["init", dir]);

  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "plan");
  // the CLI never claims to know what TODO.md is; it tells the agent to go look
  assert.match(data.hint, /somewhere other than \.factory\/tickets/);
  assert.match(data.hint, /adopt skill/);
  assert.ok(!("found" in data), "the CLI must not report findings it inferred");
  assert.match(data.hint, /\.factory\/memory\.md/, "the agent must be told where decisions go");
});

test("the CLI tells the agent where everything lives", () => {
  const { data } = json(["help"]);
  assert.deepEqual(data.layout, {
    home: ".factory/",
    tickets: ".factory/tickets/{todo,in-progress,in-review,done}/",
    milestones: ".factory/milestones/",
    memory: ".factory/memory.md",
    brief: ".factory/brief.md",
    artifacts: ".factory/artifacts/",
    plans: ".factory/plans/",
    agents: ".factory/agents/",
    config: ".factory/config",
    targets: ".factory/targets/",
  });
});

test("create and init both report the layout", () => {
  assert.ok(json(["create", path.join(tmp(), "a")]).data.layout.memory.endsWith("memory.md"));
  const brown = tmp();
  assert.ok(json(["init", brown]).data.layout.memory.endsWith("memory.md"));
});

test("the project root stays the project's own", () => {
  const dir = project();
  const atRoot = fs.readdirSync(dir).sort();
  // only the shim, the agreement, the import that makes Claude Code read it, each host's
  // own wiring folder, the git hooks git will not read from anywhere else, the folder Codex
  // reads skills from, and the project's own files
  assert.deepEqual(atRoot, [
    ".agents", ".claude", ".codex", ".cursor", ".factory", ".githooks", ".gitignore", ".opencode", "AGENTS.md", "CLAUDE.md",
    "factory", "package.json", "test",
  ]);
});

test("a board with work never mentions adopting", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "TODO.md"), "- add pagination\n");
  json(["init", dir]);
  json(["ticket", "new", "Add pagination"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement");
});

test("a finished board asks for the next batch, not for adopting", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "plan");
  assert.ok(!data.hint.includes("adopt skill"));
});

// ─────────────────────────────────────────── init: brownfield

test("init adds the harness to an existing repository", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "package.json"), '{"name":"legacy"}');
  fs.mkdirSync(path.join(dir, "src"));

  const r = json(["init", dir]);
  assert.equal(r.code, 0);
  for (const f of [".factory/memory.md", "factory", ".factory/cli.mjs", ".claude/skills/adopt/SKILL.md"]) {
    assert.ok(fs.existsSync(path.join(dir, f)), `missing ${f}`);
  }
  for (const s of ["todo", "in-progress", "in-review", "done"]) {
    assert.ok(fs.statSync(path.join(dir, ".factory", "tickets", s)).isDirectory());
  }
  // their own files survive untouched
  assert.equal(fs.readFileSync(path.join(dir, "package.json"), "utf8"), '{"name":"legacy"}');
});

test("init never overwrites a file the project already has", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# my own rules");
  const r = json(["init", dir]);
  assert.equal(r.code, 0);
  // Not overwritten, but appended to, so it is named as a file this run changed rather
  // than as one left alone - the same way settings.json and CLAUDE.md are reported.
  assert.ok(!r.data.skipped.includes("AGENTS.md"));
  assert.ok(r.data.added.some((f) => f.startsWith("AGENTS.md")));

  // Their words survive exactly. The only addition is one line saying where the harness
  // agreement is, because an agreement no agent is told about reaches nobody.
  const after = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(after.startsWith("# my own rules"));
  assert.match(after, /working-agreement\.md/);
  assert.equal(after.replace(/\n\nWorking with the board[^\n]*\n$/, ""), "# my own rules");
});

// Init used to delete an optional skill the repository already had - the folder came from
// the template's catalogue by name, so dropUnwanted took it back out - and print it in the
// "left alone" list on the way out. A folder standing here before the harness arrived is
// the project's own, whatever the template happens to call it.
test("init leaves an optional skill the repository already had", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".claude/skills/unslop"), { recursive: true });
  const skill = path.join(dir, ".claude/skills/unslop/SKILL.md");
  fs.writeFileSync(skill, "# their unslop\n");

  assert.equal(json(["init", dir]).code, 0);
  assert.ok(fs.existsSync(skill), "their optional skill is still on disk");
  assert.equal(fs.readFileSync(skill, "utf8"), "# their unslop\n", "and word for word theirs");

  // The agreement's region lists the harness's skills. Their unslop is theirs, so it is not
  // described there in the harness's words - and the skills list says the same: yours.
  assert.ok(!/- `unslop` - /.test(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")));
  assert.equal(json(["skills", "list", "--project", dir]).data.skills.find((s) => s.name === "unslop").yours, true);
});

// The other half of that: on a repository that never had the skill, an optional one still
// stays out. Keeping the project's own folders must not turn --with into a formality.
test("init still leaves out an optional skill the repository never had", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "package.json"), '{"name":"legacy"}');
  json(["init", dir]);
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/unslop")), "optional, and never theirs");
});

// The deletion was invisible because the report was trusted: init said "left alone" about a
// file it had just removed. So the list is checked against the disk, not against the intent.
test("init's report names only files that are still there", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# their rules\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# theirs\n");
  fs.mkdirSync(path.join(dir, ".claude/skills/unslop"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude/skills/unslop/SKILL.md"), "# their unslop\n");

  const r = json(["init", dir]);
  assert.ok(r.data.skipped.includes(".claude/skills/unslop"), "the skill is reported, whole");
  for (const rel of r.data.skipped) {
    assert.ok(fs.existsSync(path.join(dir, rel)), `reported as left alone but not on disk: ${rel}`);
  }
  assert.equal(r.data.gone, undefined, "and nothing the project brought was removed");

  // the same rule the other way round: init copies .claude/ in folder by folder and then
  // takes the optional skills back out, and used to report the copy of one it had removed
  for (const rel of r.data.added.filter((f) => f.startsWith(".claude/skills/"))) {
    assert.ok(fs.existsSync(path.join(dir, rel)), `reported as added but not on disk: ${rel}`);
  }
});

test("a file init appends to is not reported as left alone", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# their rules\n");

  const r = json(["init", dir]);
  const body = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(body.startsWith("# their rules"), "their file is kept");
  assert.ok(body.length > "# their rules\n".length, "and init appended a pointer to it");
  assert.ok(
    !r.data.skipped.includes("AGENTS.md"),
    "a file this run edited must not sit under 'left alone'",
  );
  assert.ok(
    r.data.added.some((f) => f.startsWith("AGENTS.md")),
    "it is named as a file the run changed, like settings.json and CLAUDE.md",
  );
});

test("init refuses a project that already has the harness", () => {
  const dir = project();
  const r = json(["init", dir]);
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "already-a-project");
});

test("the loop works in an initialised repository", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "package.json"), '{"name":"legacy"}');
  json(["init", dir]);
  json(["ticket", "new", "Adopted work"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001");
});

test("action is one of implement, plan, stop", () => {
  const dir = project();
  assert.equal(json(["next"], { cwd: dir }).data.action, "plan");
  json(["ticket", "new", "X"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement");
});

test("a duplicate id is refused rather than silently resolved", () => {
  const dir = project();
  json(["ticket", "new", "Real ticket"], { cwd: dir });
  // a hand-written copy in another folder, which is how this happens in practice
  fs.copyFileSync(
    path.join(dir, ".factory/tickets/todo/F001-real-ticket.md"),
    path.join(dir, ".factory/tickets/done/F001-real-ticket-copy.md"),
  );

  for (const cmd of [["next"], ["ticket", "list"], ["ticket", "move", "F001", "done"], ["ticket", "show", "F001"]]) {
    const r = json(cmd, { cwd: dir });
    assert.equal(r.code, 2, cmd.join(" "));
    assert.equal(r.data.error.code, "duplicate-id", cmd.join(" "));
    assert.match(r.data.error.message, /tickets\/todo.*tickets\/done|tickets\/done.*tickets\/todo/);
  }
});

test("the stop hook lets the turn end when the board is ambiguous", () => {
  const dir = project();
  json(["ticket", "new", "Real ticket"], { cwd: dir });
  fs.copyFileSync(
    path.join(dir, ".factory/tickets/todo/F001-real-ticket.md"),
    path.join(dir, ".factory/tickets/done/F001-copy.md"),
  );
  assert.equal(hook(dir), null, "a broken board must not trap the session");
});

// ─────────────────────────────────────────── reaching every agent

test("a new project is readable by Claude Code, not only by Codex", () => {
  const dir = project();
  const claude = fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8");
  // Claude Code loads CLAUDE.md and never AGENTS.md, so without this import the working
  // agreement reaches every other agent and nothing at all reaches Claude.
  assert.match(claude, /^@AGENTS\.md$/m);
});

test("init links an existing repository's CLAUDE.md instead of replacing it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brown-"));
  fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Their rules\n\nUse pnpm.\n");
  json(["init", dir]);

  const claude = fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8");
  assert.match(claude, /Use pnpm/, "their instructions survive");
  assert.match(claude, /^@AGENTS\.md$/m, "and the agreement is imported");
});

test("a repository with its own AGENTS.md keeps it and gets the agreement beside the board", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brown2-"));
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Their agreement\n\nTheir rules.\n");
  json(["init", dir]);

  const theirs = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(theirs, /Their rules/, "their file is not overwritten");
  assert.match(theirs, /working-agreement\.md/, "and points at the harness agreement");
  assert.ok(fs.existsSync(path.join(dir, ".factory/working-agreement.md")));
  assert.match(
    fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8"),
    /^@\.factory\/working-agreement\.md$/m,
  );
});

test("linking twice leaves one import and one pointer", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brown3-"));
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Theirs\n");
  json(["init", dir]);
  fs.rmSync(path.join(dir, ".factory/tickets/todo"), { recursive: true });
  json(["init", dir]);

  const claude = fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8");
  const theirs = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.equal(claude.split("@.factory/working-agreement.md").length - 1, 1);
  assert.equal(theirs.split("working-agreement.md").length - 1, 1);
});

// ─────────────────────────────────────────── taking it back out

test("uninstall refuses without --force and says what it would take", () => {
  const dir = project();
  const r = json(["uninstall", dir]);
  assert.equal(r.data.status, "refused");
  assert.ok(r.data.wouldRemove.includes(".factory"));
  assert.ok(fs.existsSync(path.join(dir, ".factory")), "and nothing is gone yet");
});

test("uninstall leaves a greenfield project with only its own files", () => {
  const dir = project();
  json(["uninstall", dir, "--force"]);
  assert.deepEqual(fs.readdirSync(dir).sort(), [".gitignore", "package.json", "test"].sort());
});

// Uninstall has to take back everything the harness put there. A .githooks folder left
// behind, or a core.hooksPath still naming it, is a project pointed at a hook that is gone.
test("uninstall takes the durability hooks and the hooksPath back out", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "README.md"), "# mine\n");
  gitRepo(dir);
  json(["init", dir]);
  assert.ok(fs.existsSync(path.join(dir, ".githooks/commit-msg")));

  const r = json(["uninstall", dir]);
  assert.ok(r.data.wouldRemove.includes(".githooks/commit-msg"), "it says so before it does it");

  json(["uninstall", dir, "--force"]);
  assert.ok(!fs.existsSync(path.join(dir, ".githooks")), "the empty folder goes too");
  assert.equal(
    spawnSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: dir }).status,
    1,
    "and git no longer points at it",
  );
});

test("uninstall leaves a hooksPath the project set for itself", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "README.md"), "# mine\n");
  gitRepo(dir);
  execFileSync("git", ["config", "--local", "core.hooksPath", ".husky"], { cwd: dir });
  json(["init", dir]);
  json(["uninstall", dir, "--force"]);
  assert.equal(
    execFileSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: dir, encoding: "utf8" }).trim(),
    ".husky",
  );
});

test("uninstall never deletes a file the project wrote", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "un-"));
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Their agreement\n\nTheir rules.\n");
  fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Their rules\n\nUse pnpm.\n");
  fs.mkdirSync(path.join(dir, ".claude/skills/theirs"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude/skills/theirs/SKILL.md"), "x\n");
  json(["init", dir]);
  json(["uninstall", dir, "--force"]);

  // Their words, and only their words: the lines the harness added are stripped back out.
  assert.equal(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), "# Their agreement\n\nTheir rules.\n");
  assert.equal(fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8"), "# Their rules\n\nUse pnpm.\n");
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/theirs")), "their skill survives");
  assert.ok(!fs.existsSync(path.join(dir, ".factory")));
  assert.ok(!fs.existsSync(path.join(dir, "factory")));
});

test("a project can be uninstalled and adopted again", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "again-"));
  fs.writeFileSync(path.join(dir, "README.md"), "# theirs\n");
  json(["init", dir]);
  json(["uninstall", dir, "--force"]);
  const r = json(["init", dir]);

  assert.equal(r.code, 0, "re-adopting works");
  assert.match(fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8"), /^@AGENTS\.md$/m);
  assert.equal(json(["next"], { cwd: dir }).data.action, "plan", "on a fresh board");
});

// ─────────────────────────────────────────── catching an old project up

// What an adopted project's CLI looks like when it predates a command.
const OLD_CLI =
  "#!/usr/bin/env node\nprocess.stderr.write(`error: no command '${process.argv[2]}'\\n`);\nprocess.exit(2);\n";

function vendored(dir, args) {
  try {
    return { code: 0, stdout: execFileSync(process.execPath, [path.join(dir, ".factory/cli.mjs"), ...args], {
      encoding: "utf8",
      cwd: dir,
      stdio: ["ignore", "pipe", "pipe"],
    }) };
  } catch (e) {
    return { code: e.status, stdout: e.stdout || "", stderr: e.stderr || "" };
  }
}

test("update gives a project adopted before a command the command", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/cli.mjs"), OLD_CLI);
  fs.writeFileSync(path.join(dir, ".factory/version"), "0\n");
  assert.equal(vendored(dir, ["skills", "list"]).code, 2, "the old copy has no skills command");

  const r = json(["update", dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.updated, true);
  assert.equal(fs.readFileSync(path.join(dir, ".factory/version"), "utf8"), VERSION + "\n");

  const after = vendored(dir, ["skills", "list"]);
  assert.equal(after.code, 0);
  assert.match(after.stdout, /verify/);
});

// A current CLI with no ./factory in front of it is still a project nobody can run a
// command in, so "already current" has to mean the whole install, not one file.
test("update restores a deleted shim", () => {
  const dir = project();
  fs.rmSync(path.join(dir, "factory"));

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);

  const shim = execFileSync(path.join(dir, "factory"), ["skills", "list"], { cwd: dir, encoding: "utf8" });
  assert.match(shim, /verify/);
});

test("update on a current project writes nothing", () => {
  const dir = project();
  // Dated back, so a rewrite with identical bytes still shows up as a new mtime.
  // AGENTS.md is here so an unconditional rewrite of the skills region cannot pass either.
  const files = [".factory/cli.mjs", ".factory/version", "factory", ".claude/skills/verify/SKILL.md", "AGENTS.md"];
  const old = new Date("2020-01-01T00:00:00Z");
  for (const f of files) fs.utimesSync(path.join(dir, f), old, old);

  const r = json(["update", dir]);
  assert.equal(r.data.updated, false);
  for (const f of files) {
    assert.equal(fs.statSync(path.join(dir, f)).mtime.getTime(), old.getTime(), `${f} was rewritten`);
  }
});

test("update outside a project refuses and says so", () => {
  const r = run(["update", tmp()]);
  assert.equal(r.code, 3);
  assert.match(r.stderr, /not a factory project/);
});

// A skill fix shipped in the templates has to reach the projects that already exist, or it
// only ever reaches the ones created after it.
test("update rewrites a skill that has drifted from the template", () => {
  const dir = project();
  const skill = path.join(dir, ".claude/skills/plan-review/SKILL.md");
  const template = fs.readFileSync(skill, "utf8");
  fs.writeFileSync(skill, "---\nname: plan-review\nharness: true\n---\n\nthe old text\n");
  // A file the project added inside a harness skill goes with the rest of the old copy.
  fs.writeFileSync(path.join(dir, ".claude/skills/plan-review/STALE.md"), "left over\n");

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  assert.deepEqual(r.data.skills, ["plan-review"]);
  assert.match(r.stdout, /\.claude\/skills\/plan-review/);
  assert.equal(fs.readFileSync(skill, "utf8"), template, "the template text is back");
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/plan-review/STALE.md")));
  assert.ok(r.data.agreement, "and the agreement's skills region was rewritten");
});

// Every file of a skill, not just its SKILL.md.
test("update rewrites the other files a skill carries", () => {
  const dir = project();
  const formats = path.join(dir, ".claude/skills/harness-cli/FORMATS.md");
  const template = fs.readFileSync(formats, "utf8");
  fs.writeFileSync(formats, "stale\n");

  const r = json(["update", dir]);
  assert.deepEqual(r.data.skills, ["harness-cli"], "the skill that drifted is the one named");
  assert.equal(fs.readFileSync(formats, "utf8"), template);
});

test("update leaves a skill the project wrote itself byte-identical", () => {
  const dir = project();
  fs.mkdirSync(path.join(dir, ".claude/skills/theirs"));
  fs.writeFileSync(path.join(dir, ".claude/skills/theirs/SKILL.md"), "theirs\n");
  const before = hashTree(path.join(dir, ".claude/skills/theirs"));
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "---\nharness: true\n---\nstale\n");

  const r = json(["update", dir]);
  assert.deepEqual(r.data.skills, ["verify"], "only the harness's own is named");
  assert.equal(hashTree(path.join(dir, ".claude/skills/theirs")), before);
});

// A skill is the harness's when its own frontmatter says so. A folder that shares a name with
// one the harness ships, and carries no stamp, is the project's - whatever it is called.
// B004: update used to answer ownership by folder name and rewrote the project's unslop.
function ownSkill(dir, name) {
  const at = path.join(dir, ".claude/skills", name);
  fs.rmSync(at, { recursive: true, force: true });
  fs.mkdirSync(at, { recursive: true });
  fs.writeFileSync(path.join(at, "SKILL.md"), `---\nname: ${name}\ndescription: the project's own\n---\n\nnot the harness's text\n`);
  return at;
}

test("update leaves the project's own skill alone when it shares a harness name", () => {
  const dir = project();
  const own = ownSkill(dir, "unslop");
  const before = hashTree(own);
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "---\nharness: true\n---\nstale\n");

  const r = json(["update", dir]);
  assert.deepEqual(r.data.skills, ["verify"], "the project's unslop is not named as refreshed");
  assert.ok(r.data.kept.includes(".claude/skills/unslop"), "and is reported as kept");
  assert.equal(hashTree(own), before, "byte-identical");
});

// The same for a harness skill whose stamp is gone: the file no longer says it is ours, so
// it is not. Reported, so an old copy is not silently frozen.
test("update keeps a same-named skill with no stamp, even a required one", () => {
  const dir = project();
  const own = ownSkill(dir, "verify");
  const before = hashTree(own);

  const r = json(["update", dir]);
  assert.ok(!r.data.skills?.includes("verify"));
  assert.ok(r.data.kept.includes(".claude/skills/verify"));
  assert.equal(hashTree(own), before);
});

test("uninstall leaves the project's own same-named skill on disk", () => {
  const dir = project();
  const own = ownSkill(dir, "unslop");
  const before = hashTree(own);

  const r = json(["uninstall", dir]);
  assert.ok(!r.data.wouldRemove.includes(".claude/skills/unslop"));
  json(["uninstall", dir, "--force"]);
  assert.ok(fs.existsSync(own), "still there");
  assert.equal(hashTree(own), before);
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/verify")), "while the harness's own went");
});

test("skills list says yours for the project's own same-named skill, and the agreement agrees", () => {
  const dir = project();
  ownSkill(dir, "unslop");
  json(["update", dir]);

  const r = json(["skills", "list", "--project", dir]);
  const unslop = r.data.skills.find((s) => s.name === "unslop");
  assert.equal(unslop.installed, false);
  assert.equal(unslop.yours, true);
  assert.match(run(["skills", "list", "--project", dir]).stdout, /yours unslop/);
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(!/^- `unslop`/m.test(agreement), "the agreement lists harness skills, not the project's");
});

test("skills enable and disable refuse to touch the project's own same-named skill", () => {
  const dir = project();
  const own = ownSkill(dir, "unslop");
  const before = hashTree(own);

  const off = json(["skills", "disable", "unslop", "--project", dir]);
  assert.equal(off.data.error.code, "yours");
  const on = json(["skills", "enable", "unslop", "--project", dir]);
  assert.equal(on.data.error.code, "yours");
  assert.equal(hashTree(own), before);
});

// A skill the project owns is owned whole: init neither adds the template's other files
// into it nor stamps a folder that held only the project's files.
test("init does not walk into the project's own same-named skill folder", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "README.md"), "# mine\n");
  const own = ownSkill(dir, "simple-english");
  const bare = path.join(dir, ".claude/skills/unslop");
  fs.mkdirSync(bare, { recursive: true });
  fs.writeFileSync(path.join(bare, "README.md"), "theirs\n");
  const before = [hashTree(own), hashTree(bare)];

  const r = json(["init", dir]);
  assert.deepEqual([hashTree(own), hashTree(bare)], before, "both folders byte-identical");
  assert.ok(r.data.skipped.includes(".claude/skills/simple-english"), "and reported left alone, whole");
  assert.ok(!r.data.added.some((f) => f.startsWith(".claude/skills/simple-english/")));
  json(["uninstall", dir, "--force"]);
  assert.ok(fs.existsSync(path.join(bare, "README.md")), "and uninstall leaves their folder");
});

test("init keeps the project's own same-named skill by its stamp, not by a keep-list", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "README.md"), "# mine\n");
  const own = ownSkill(dir, "unslop");
  const before = hashTree(own);

  json(["init", dir]);
  assert.equal(hashTree(own), before);
});

test("update does not install a skill the project turned off", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir]);
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/unslop")), "optional, so absent");
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "stale\n");

  json(["update", dir]);
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/unslop")), "and still absent");
});

// The copy inside a project has no templates beside it, so it can say the CLI is current but
// must not claim the same about skills it cannot see.
test("update from a project's own copy says the skills were left alone", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "stale\n");

  const r = vendored(dir, ["update", "--json"]);
  assert.equal(r.code, 0);
  const data = JSON.parse(r.stdout);
  assert.equal(data.updated, false);
  assert.equal(data.skills, null, "unknown, not empty");
  assert.match(data.note, /no copy of them/);
  assert.equal(fs.readFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "utf8"), "stale\n");
});

/** Every hook file the template ships, read from the template folders with the same rules
 *  the CLI applies. The vendored copy names these from a list of its own, and this is what
 *  holds that list to the folders. */
function templateHooks() {
  const root = path.resolve(path.dirname(CLI), "../templates/basic");
  const dirs = [
    [".factory/hooks", (f) => f.endsWith(".mjs")],
    [".codex", (f) => f === "hooks.json"],
    [".cursor", (f) => f === "hooks.json"],
    [".opencode/plugins", (f) => f === "keep-going.js"],
    [".githooks", (f) => !f.startsWith(".")],
  ];
  return dirs.flatMap(([rel, keep]) =>
    fs.readdirSync(path.join(root, rel)).filter(keep).sort().map((f) => `${rel}/${f}`));
}

function hooksPath(dir) {
  const r = spawnSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: dir, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

// The copy inside a project cannot write hooks, settings or the agreement either. When the
// hooks are gone it must say so, file by file, and not call the project updated.
test("update from a project's own copy names every hook it could not put back", () => {
  const dir = gitRepo(project());
  execFileSync("git", ["config", "--local", "core.hooksPath", ".githooks"], { cwd: dir });
  const hooks = templateHooks();
  assert.equal(hooks.length, 15, "the template ships fifteen hook files");
  for (const rel of hooks) fs.rmSync(path.join(dir, rel));
  fs.rmSync(path.join(dir, ".githooks"), { recursive: true });
  execFileSync("git", ["config", "--local", "--unset", "core.hooksPath"], { cwd: dir });
  assert.equal(hooksPath(dir), null);

  const r = vendored(dir, ["update", "--json"]);
  assert.equal(r.code, 0);
  const data = JSON.parse(r.stdout);
  assert.equal(data.updated, false);
  assert.deepEqual(data.notRefreshed, ["skills", "agents", "hooks", "outputStyles", "settings", "agreement"]);
  assert.match(data.note, /hooks, output styles, settings and the agreement were left alone/);
  assert.deepEqual([...data.missing].sort(), [...hooks, "core.hooksPath"].sort());
  for (const rel of hooks) assert.ok(!fs.existsSync(path.join(dir, rel)), `${rel} was not created`);
  assert.equal(hooksPath(dir), null, "core.hooksPath is still unset");

  const text = vendored(dir, ["update"]).stdout;
  assert.match(text, /still missing on disk/);
  for (const rel of hooks) assert.ok(text.includes(rel), `text names ${rel}`);
  assert.match(text, /core\.hooksPath/);
  assert.match(text, /run factory update from the harness, or reopen the project in the app/);
});

// A refreshed CLI is still not an updated project while its hooks are gone.
test("update from a project's own copy does not say updated alone while hooks are missing", () => {
  const dir = gitRepo(project());
  const hooks = templateHooks();
  for (const rel of hooks) fs.rmSync(path.join(dir, rel));
  fs.rmSync(path.join(dir, ".githooks"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".factory/version"), "0\n");

  const text = vendored(dir, ["update"]).stdout;
  assert.match(text, /^updated what \.factory\/cli\.mjs can refresh in /);
  assert.match(text, /still missing on disk/);
  for (const rel of hooks) assert.ok(text.includes(rel), `text names ${rel}`);
  assert.equal(fs.readFileSync(path.join(dir, ".factory/version"), "utf8"), VERSION + "\n", "the CLI was refreshed");
  for (const rel of hooks) assert.ok(!fs.existsSync(path.join(dir, rel)), `${rel} was not created`);

  // The same run from the harness puts every one of them back.
  json(["update", dir]);
  for (const rel of hooks) assert.ok(fs.existsSync(path.join(dir, rel)), `${rel} restored`);
  assert.equal(hooksPath(dir), ".githooks");
  assert.deepEqual(JSON.parse(vendored(dir, ["update", "--json"]).stdout).missing, []);
});

// ─────────────────────────────────────────── the stop hook

// One transcript line as Claude Code writes them: prose is message text, work is a tool
// call. The hook must tell the difference - the agreement's own prose contains the words
// "ticket move", so only a tool call may count as having taken work.
const PROSE_LINE = JSON.stringify({
  message: { content: [{ type: "text", text: "carry it to done: ticket move and factory next live in the loop." }] },
});
const WORK_LINE = JSON.stringify({
  message: { content: [{ type: "tool_use", input: { command: "./factory next --json" } }] },
});

function transcriptOf(...lines) {
  const p = path.join(tmp(), "transcript.jsonl");
  fs.writeFileSync(p, lines.join("\n") + "\n");
  return p;
}

function hook(dir, input) {
  // The default caller is a session that took work: that is the case every pre-existing
  // test means, and the question-session tests pass their own transcript instead.
  const transcript_path = input?.transcript_path ?? transcriptOf(PROSE_LINE, WORK_LINE);
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path, ...input }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  return r.trim() ? JSON.parse(r) : null;
}

test("settings.json matches the hook schema Claude Code requires", () => {
  const dir = project();
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));

  for (const [event, entries] of Object.entries(cfg.hooks)) {
    assert.ok(Array.isArray(entries), `hooks.${event} must be an array`);
    for (const entry of entries) {
      // the nested hooks array is what a flat {type, command} entry gets wrong,
      // and a malformed settings file silently disables every setting in it
      assert.ok(Array.isArray(entry.hooks), `each ${event} entry needs a hooks array`);
      for (const h of entry.hooks) {
        assert.equal(h.type, "command");
        // every command names a script the template actually ships
        const named = h.command.match(/[\w-]+\.mjs/)?.[0];
        assert.ok(named, `${event} command names no script: ${h.command}`);
        assert.ok(
          fs.existsSync(path.join(dir, h.command.includes("/.factory/") ? ".factory/hooks" : ".claude/hooks", named)),
          `${event} points at a script that is not there: ${named}`,
        );
      }
    }
  }
});

// The three durability hooks. Each one only earns its place if it is registered on the
// right event, so the wiring is asserted beside the file.
test("a fresh project has the durability hooks and their wiring", () => {
  const dir = project();
  for (const f of [
    ".factory/hooks/board-commit.mjs",
    ".factory/hooks/context-recovery.mjs",
    ".githooks/commit-msg",
  ]) {
    assert.ok(fs.existsSync(path.join(dir, f)), `missing ${f}`);
  }
  assert.ok(fs.statSync(path.join(dir, ".githooks/commit-msg")).mode & 0o111, "git runs commit-msg itself");
  assert.ok(fs.statSync(path.join(dir, ".factory/agents")).isDirectory(), "agent start needs a home");
  assert.ok(fs.existsSync(path.join(dir, ".factory/agents/.gitkeep")), "and git has to keep it");

  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  const stop = cfg.hooks.Stop.flatMap((e) => e.hooks.map((h) => h.command));
  assert.ok(stop.some((c) => c.includes("board-commit.mjs")), "the board commits itself on Stop");
  assert.ok(stop.some((c) => c.includes("claude.mjs")), "and the stop hook is still there");

  const recovery = cfg.hooks.SessionStart.filter((e) => e.matcher === "compact");
  assert.equal(recovery.length, 1, "recovery runs on a compaction and nothing else");
  assert.ok(recovery[0].hooks.some((h) => h.command.includes("context-recovery.mjs")));
});

// A Stop hook that printed anything on stdout would wake the agent again, and one that
// exited non-zero would hold the session open. Neither is allowed, ever.
test("the board-commit hook commits the board and only the board", () => {
  const dir = project();
  gitRepo(dir);
  execFileSync("git", ["commit", "-qm", "F001 initial"], { cwd: dir });

  json(["ticket", "new", "Add login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, "src.js"), "// code the hook must not commit\n");

  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(r, "", "a Stop hook that prints wakes the agent again");

  const subject = execFileSync("git", ["log", "-1", "--format=%s"], { cwd: dir, encoding: "utf8" }).trim();
  assert.match(subject, /^board: F001 new$/, "the message is read off the staged diff");
  const touched = execFileSync("git", ["show", "--name-only", "--format=", "HEAD"], { cwd: dir, encoding: "utf8" });
  assert.match(touched, /\.factory\/tickets\/todo\/F001/);
  assert.ok(!touched.includes("src.js"), "code is never in a board commit");
  assert.match(
    execFileSync("git", ["status", "--porcelain"], { cwd: dir, encoding: "utf8" }),
    /src\.js/,
    "and it is left exactly as the user had it",
  );
});

test("the board-commit hook is silent and exits 0 on a clean board", () => {
  const dir = project();
  gitRepo(dir);
  execFileSync("git", ["commit", "-qm", "C001 initial"], { cwd: dir });
  const before = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" });
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(r, "");
  assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }), before);
});

// A pathspec commit is refused outright during a merge ("cannot do a partial commit during
// a merge"), the hook swallows stderr and exits 0, and the board files it staged then ride
// silently into whatever the user commits next. HEAD is still a branch all through a merge,
// so `symbolic-ref` alone never saw this.
test("the board-commit hook stays out of a merge in flight", () => {
  const dir = project();
  gitRepo(dir);
  const git = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", stdio: "pipe" });
  git("commit", "-qm", "F001 initial");
  fs.writeFileSync(path.join(dir, "conflict.txt"), "ours\n");
  git("add", "-A");
  git("commit", "-qm", "F001 ours");
  git("checkout", "-q", "-b", "side", "HEAD~1");
  fs.writeFileSync(path.join(dir, "conflict.txt"), "theirs\n");
  git("add", "-A");
  git("commit", "-qm", "F001 theirs");
  git("checkout", "-q", "main");

  assert.notEqual(spawnSync("git", ["merge", "side"], { cwd: dir }).status, 0, "the merge stops on a conflict");
  assert.ok(fs.existsSync(path.join(dir, ".git/MERGE_HEAD")), "and stands there");
  assert.equal(spawnSync("git", ["symbolic-ref", "-q", "HEAD"], { cwd: dir }).status, 0, "with HEAD still a branch");

  const head = git("rev-parse", "HEAD").trim();
  fs.writeFileSync(path.join(dir, ".factory/plans/mid-merge.md"), "# a plan\n");
  assert.equal(execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], { cwd: dir, encoding: "utf8" }), "");
  assert.equal(git("rev-parse", "HEAD").trim(), head, "nothing was committed");
  assert.ok(
    !git("diff", "--cached", "--name-only").includes(".factory/"),
    "and nothing of the board is staged to ride the merge commit the user makes next",
  );
  // The work is not lost - it rides the Stop after the merge is finished.
  git("checkout", "--theirs", "conflict.txt");
  git("add", "conflict.txt");
  git("commit", "-qm", "F001 merge side");
  execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], { cwd: dir });
  assert.match(git("show", "--name-only", "--format=", "HEAD"), /mid-merge\.md/);
});

// Outside a repository there is nothing to commit to. The hook must not care.
test("the board-commit hook exits 0 where there is no repository", () => {
  const dir = project();
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(r, "");
});

test("the recovery hook reads the board and the briefs back after a compaction", () => {
  const dir = project();
  json(["ticket", "new", "Add login"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  json(["agent", "start", "checker", "--ticket", "F001", "--brief", "Check the login flow end to end"], { cwd: dir });
  json(["ticket", "checks", "F001", "npm test"], { cwd: dir });

  const raw = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    input: JSON.stringify({ source: "compact", cwd: dir }),
    encoding: "utf8",
  });
  const said = JSON.parse(raw).hookSpecificOutput;
  assert.equal(said.hookEventName, "SessionStart");
  assert.match(said.additionalContext, /in-progress\s+F001/, "the board is printed");
  assert.match(said.additionalContext, /checker/, "and the agent still in flight");
  assert.match(said.additionalContext, /Check the login flow end to end/, "with the brief it was given");
  assert.match(said.additionalContext, /npm test/, "and the last recorded green check run");
});

test("the recovery hook says nothing when the session did not come from a compaction", () => {
  const dir = project();
  const raw = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    input: JSON.stringify({ source: "startup", cwd: dir }),
    encoding: "utf8",
  });
  assert.equal(raw, "");
});

test("the commit-msg hook warns on a message with no ticket id, and never blocks", () => {
  const dir = project();
  const file = path.join(dir, "msg.txt");
  const check = (text) => {
    fs.writeFileSync(file, text);
    const r = spawnSync(path.join(dir, ".githooks/commit-msg"), [file], { encoding: "utf8" });
    return { code: r.status, warned: /no ticket id/.test(r.stderr) };
  };
  assert.deepEqual(check("tidy up the parser\n"), { code: 0, warned: true });
  assert.deepEqual(check("F012 tidy up the parser\n"), { code: 0, warned: false });
  // The board hook's own commits name no ticket by design and must not be nagged about.
  assert.deepEqual(check("board: F012 to in-review\n"), { code: 0, warned: false });

  // `git commit -v` puts the whole diff in git's comment block. A changed file whose path
  // happens to hold a ticket id is not a message that names one, and grepping the file read
  // it as one - so the warning went quiet exactly where the message was worst.
  const verbose =
    "\n# Please enter the commit message for your changes.\n#\n# Changes to be committed:\n" +
    "#\tmodified:   .factory/tickets/done/F031-add-login.md\n";
  assert.deepEqual(check("tidy up the parser\n" + verbose), { code: 0, warned: true });
  // and an id in the subject still counts, comment block or not
  assert.deepEqual(check("F031 tidy up the parser\n" + verbose), { code: 0, warned: false });
  assert.deepEqual(check("board: F031 new\n" + verbose), { code: 0, warned: false });
});

test("the stop hook lets the turn end when there is no work", () => {
  const dir = project();
  assert.equal(hook(dir), null);
});

// The hook's closing line points at the review gates, which are a per-project switch. With
// the skill off, the line must not send the agent to gates the agreement no longer has.
test("the hook only names the review gates while they are on", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  json(["ticket", "new", "Still to do"], { cwd: dir });
  assert.match(hook(dir).reason, /review gate/);

  fs.rmSync(path.join(dir, ".claude/skills/review-gates"), { recursive: true, force: true });
  const off = hook(dir);
  assert.equal(off.decision, "block", "the loop itself still holds");
  assert.ok(!/review gate/.test(off.reason));
});

test("the stop hook blocks the turn ending while work is unblocked", () => {
  const dir = project();
  json(["ticket", "new", "Still to do"], { cwd: dir });
  const r = hook(dir);
  assert.equal(r.decision, "block");
  assert.match(r.reason, /F001/);
  assert.match(r.reason, /ticket move F001 in-progress/);
});

test("the stop hook lets the turn end while work is in flight", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  json(["ticket", "new", "Delegated"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "todo work must still block");

  // a delegated agent is building it, or a long check is running: the turn ends so
  // that result can wake the agent. The running job is what says so, not the status alone.
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.match(hook(dir, { background_tasks: [{ id: "b1", type: "subagent", description: "build F001" }] })?.systemMessage, /^Waiting on background work/, "in-progress work with a job running must not trap the turn");
  assert.equal(hook(dir).decision, "block", "with no job running it is work to finish");

  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.notEqual(hook(dir)?.decision, "block", "with gates on, in-review may be parked for the user");
});

// With the gates off, nothing on the board waits on the user - in-review is work the
// agent finishes itself (verify, then done), so the hook pushes it like todo work.
test("with review gates off, in-review work is pushed, not parked", () => {
  const dir = project();
  json(["ticket", "new", "Built, unverified"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });

  const r = hook(dir);
  assert.equal(r.decision, "block");
  assert.match(r.reason, /Review F001 against its Done when list/);
  assert.match(r.reason, /Nothing on this board waits on the user/);
});

test("the reminder is said once and then the hook goes quiet", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  json(["ticket", "new", "With the user"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });

  // any output at all wakes the agent again, so repeating the reminder is a loop:
  // 162 identical nudges over half an hour is what this test exists to prevent
  assert.match(hook(dir).hookSpecificOutput.additionalContext, /F001/, "say it once");
  for (let i = 0; i < 20; i++) assert.equal(hook(dir), null, "then hold");

  // a changed situation is worth saying again
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.match(hook(dir).reason, /F001 is already in in-progress/);
});

test("the spent budget is announced once rather than every turn", () => {
  const dir = project();
  json(["ticket", "new", "Endless"], { cwd: dir });
  for (let i = 0; i < 6; i++) hook(dir);

  const note = hook(dir).hookSpecificOutput.additionalContext;
  assert.match(note, /automatic continuations are spent/);
  assert.match(note, /collect owned jobs/);
  for (let i = 0; i < 10; i++) assert.equal(hook(dir), null, "the hook must stop pushing, not repeat its note");
});

test("waiting on in-flight work does not spend the continuation budget", () => {
  const dir = project();
  json(["ticket", "new", "Delegated"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  for (let i = 0; i < 30; i++) hook(dir, { background_tasks: [{ id: "b1", type: "subagent", description: "build F001" }] });

  // budget intact: the moment real todo work appears it still blocks
  json(["ticket", "new", "Startable"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(hook(dir).decision, "block");
});

test("the stop hook never holds a subagent open", () => {
  const dir = project();
  json(["ticket", "new", "Still to do"], { cwd: dir });
  assert.equal(hook(dir, { agent_id: "sub-1" }), null, "a subagent must be able to return");
});

test("the stop hook ignores directories that are not factory projects", () => {
  assert.equal(hook(project(), { cwd: os.tmpdir() }), null);
});

test("the stop hook gives control back after its continuation budget", () => {
  const dir = project();
  json(["ticket", "new", "Endless"], { cwd: dir });

  let blocked = 0;
  for (let i = 0; i < 30; i++) if (hook(dir)?.decision === "block") blocked++;
  assert.equal(blocked, 6, "must stop blocking at the cap and stay stopped");

  // spent budget stays spent: no single release then blocking again
  assert.equal(hook(dir)?.decision, undefined);
});

test("draining the board resets the continuation budget", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  for (let i = 0; i < 8; i++) hook(dir);
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(hook(dir), null);

  json(["ticket", "new", "Two"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "new work after a drain blocks again");
});

// ─────────────────────────────────────────── read-only guarantees

// Plain `next` keeps a record in .factory/state (the stall signal and the pause resume),
// so its writes stay inside that one folder; --peek and the read commands write nothing.
test("next writes only under .factory/state, and the read paths write nothing", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two", "--blocked-by", "F001"], { cwd: dir });

  const before = hashTree(dir);
  json(["next", "--peek"], { cwd: dir });
  json(["ticket", "list"], { cwd: dir });
  json(["ticket", "show", "F001"], { cwd: dir });
  json(["milestone", "list"], { cwd: dir });
  assert.equal(hashTree(dir), before);

  const noState = (s) => s.split("\n").filter((l) => !l.startsWith(".factory/state/")).join("\n");
  json(["next"], { cwd: dir });
  assert.equal(noState(hashTree(dir)), noState(before));
});

test("factory works from a subdirectory of the project", () => {
  const dir = project();
  json(["ticket", "new", "Deep"], { cwd: dir });
  const sub = path.join(dir, "src", "nested");
  fs.mkdirSync(sub, { recursive: true });
  assert.equal(json(["next"], { cwd: sub }).data.item, "F001");
});

// ─────────────────────────────────────────── a stale install

// An agreement naming a skill the project has not got is how an agent ends up improvising a
// substitute an hour into the work. The CLI is asked what to do far earlier than that.
test("next reports skills the agreement names but the project lacks", () => {
  const dir = project();
  fs.rmSync(path.join(dir, ".claude/skills/plan-review"), { recursive: true });
  const r = json(["next"], { cwd: dir });
  assert.deepEqual(r.data.stale.missing, ["plan-review"]);
  assert.match(r.data.stale.message, /stale/);
});

test("help reports it too, since that is the call the agreement asks for first", () => {
  const dir = project();
  fs.rmSync(path.join(dir, ".claude/skills/verify"), { recursive: true });
  assert.deepEqual(json(["help"], { cwd: dir }).data.stale.missing, ["verify"]);
});

test("a complete install says nothing about staleness", () => {
  const dir = project();
  assert.equal(json(["next"], { cwd: dir }).data.stale, undefined);
  assert.equal(json(["help"], { cwd: dir }).data.stale, undefined);
});

// ─────────────────────────────────────────── the progress report

// F012: the user reads a few plain bullets, not the tickets. The report is printed and kept,
// newest on top, and every move to done/ names the command.
test("report prints the bullets and keeps them at the top of progress.md", () => {
  const dir = project();
  const first = json(["report", "--ticket", "F001", "sign-in with email", "Sign-in works.", "Password reset is next."], { cwd: dir });
  assert.equal(first.code, 0);
  assert.equal(first.data.path, ".factory/progress.md");
  assert.match(first.data.text, /^## \d{4}-\d{2}-\d{2} \d{2}:\d{2} - F001\nYou asked for: sign-in with email\n- Sign-in works.\n- Password reset is next.\n$/);
  const second = json(["report", "password reset", "Reset works."], { cwd: dir });
  const file = fs.readFileSync(path.join(dir, ".factory/progress.md"), "utf8");
  assert.ok(file.startsWith("# Progress\n"));
  assert.ok(file.indexOf("You asked for: password reset") < file.indexOf("You asked for: sign-in with email"), "newest first");
  assert.ok(file.includes(first.data.text) && file.includes(second.data.text), "both kept, as printed");
  const text = run(["report", "x", "y"], { cwd: dir }).stdout;
  assert.match(text, /kept in \.factory\/progress\.md/);
  assert.match(text, /put these bullets in your reply/, "B008: the output tells the agent the user cannot see it");
  assert.match(second.data.hint, /put these bullets in your reply/);
});

test("report refuses with nothing to say", () => {
  const dir = project();
  const r = json(["report", "only the ask"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "bad-args");
});

test("a move to done names the report in its hint", () => {
  const dir = project();
  const id = json(["ticket", "new", "Sign in"], { cwd: dir }).data.item;
  json(["ticket", "new", "Sign out"], { cwd: dir });
  json(["ticket", "move", id, "in-progress"], { cwd: dir });
  const r = json(["ticket", "move", id, "done"], { cwd: dir });
  // One report for the goal, not one for each ticket.
  assert.match(r.data.hint, /Report once for the goal, not for each ticket: when the goal is done, run \.\/factory report "/);
  assert.doesNotMatch(r.data.hint, /--ticket/);
  assert.match(r.data.hint, /then put those bullets in your reply/);
});

// ─────────────────────────────────────────── a harness that moved on

// F009: on 2026-09-01 every project on the machine ran an old harness and none said so. The
// copy inside a project cannot diff itself against templates it does not have, so it keeps the
// path it was installed from and asks that harness's VERSION.
test("next and help say when the project's harness is behind, and what is behind", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  fs.rmSync(path.join(dir, ".factory/hooks/board-commit.mjs"));

  for (const r of [json(["next"], { cwd: dir }), JSON.parse(vendored(dir, ["next", "--json"]).stdout)]) {
    assert.equal(r.behind?.have ?? r.data?.behind?.have, 1);
  }
  const r = JSON.parse(vendored(dir, ["next", "--json"]).stdout);
  assert.equal(r.behind.latest, Number(VERSION));
  assert.match(r.behind.message, new RegExp(`version 1 and the harness is on ${VERSION}`));
  assert.match(r.behind.message, /durability hooks/, "says what arrived since");
  assert.deepEqual(r.behind.missing, [".factory/hooks/board-commit.mjs"], "and what is not on disk");
  assert.match(r.behind.message, /factory update/, "and names the fix");
  assert.equal(vendored(dir, ["next"]).code, 0, "warns, never refuses");
  assert.match(vendored(dir, ["next"]).stdout, /harness behind: this project is on harness version 1/);
  assert.equal(JSON.parse(vendored(dir, ["help", "--json"]).stdout).behind.have, 1);
});

test("a project with no version file is told it predates version 1", () => {
  const dir = project();
  fs.rmSync(path.join(dir, ".factory/version"));
  const r = JSON.parse(vendored(dir, ["next", "--json"]).stdout);
  assert.equal(r.behind.have, null);
  assert.match(r.behind.message, /no \.factory\/version/);
});

// Audit H1: versions are numbers. As text, 10 sorts before 2.
test("what is behind is listed in version order, not in text order", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  const since = json(["next"], { cwd: dir }).data.behind.since;
  assert.ok(since.length > 9);
  assert.match(since[0], /durability hooks/, "version 2 comes first");
});

// B061 (audit H1): a version 26 harness set a version 30 project to 26 with exit 0, and then
// commands that the agreement names were gone.
test("an older harness refuses update and skills changes on a newer project, and writes nothing", () => {
  const dir = project();
  const newer = String(Number(VERSION) + 1);
  fs.writeFileSync(path.join(dir, ".factory/version"), newer + "\n");
  fs.rmSync(path.join(dir, ".factory/hooks/board-commit.mjs"));
  const before = hashTree(dir);
  for (const args of [["update", dir], ["update", dir, "--dry-run"], ["skills", "sync", "--project", dir], ["skills", "enable", "judge", "--project", dir], ["skills", "disable", "judge", "--project", dir]]) {
    const r = json(args);
    assert.equal(r.code, 2, args.join(" "));
    assert.equal(r.data.error.code, "harness-older");
    assert.match(r.data.error.message, new RegExp(`version ${newer}\\b.*version ${VERSION}\\b`), "names both versions");
    assert.match(r.data.error.message, /newer harness/, "and says what to do");
    assert.equal(hashTree(dir), before, `${args.join(" ")} wrote nothing`);
  }
  assert.match(run(["update", dir]).stderr, /newer harness/);
  assert.equal(json(["skills", "list", "--project", dir]).code, 0, "reading is not refused");
});

test("a project on the same or a lower version updates as before", () => {
  for (const version of [VERSION, String(Number(VERSION) - 1)]) {
    const dir = project();
    fs.writeFileSync(path.join(dir, ".factory/version"), version + "\n");
    fs.rmSync(path.join(dir, ".factory/hooks/board-commit.mjs"));
    const r = json(["update", dir]);
    assert.equal(r.code, 0);
    assert.equal(r.data.updated, true);
    assert.equal(fs.readFileSync(path.join(dir, ".factory/version"), "utf8"), VERSION + "\n");
    assert.ok(fs.existsSync(path.join(dir, ".factory/hooks/board-commit.mjs")));
    assert.equal(json(["skills", "sync", "--project", dir]).code, 0);
    assert.equal(json(["skills", "enable", "judge", "--project", dir]).code, 0);
  }
});

test("a current project says nothing about being behind", () => {
  const dir = project();
  assert.equal(json(["next"], { cwd: dir }).data.behind, undefined);
  assert.equal(JSON.parse(vendored(dir, ["next", "--json"]).stdout).behind, undefined);
  assert.equal(json(["help"], { cwd: dir }).data.behind, undefined);
});

test("a vendored copy with no record of its harness stays silent rather than guessing", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  fs.rmSync(path.join(dir, ".factory/state/source"));
  assert.equal(JSON.parse(vendored(dir, ["next", "--json"]).stdout).behind, undefined);
});

// The version is only a signal while it moves with the template. The lock ties them: a
// template change with no VERSION change fails here, with the way to fix it in the message.
test("VERSION rises whenever the template changes", async () => {
  const lock = await import("./template-lock.mjs");
  const [version, hash] = fs.readFileSync(lock.LOCK, "utf8").trim().split(" ");
  assert.equal(lock.cliVersion(), version, "VERSION in bin/factory.mjs and test/template.lock disagree - raise VERSION, add a VERSION_NOTES line, then run: node test/template-lock.mjs");
  assert.equal(lock.templateHash(), hash, "templates/basic changed since VERSION " + version + " - raise VERSION in bin/factory.mjs, add a VERSION_NOTES line, then run: node test/template-lock.mjs");
});

// This is how a project ends up with an agreement naming skills it has not got: adopting a
// repository that already keeps its own .claude/ used to skip the whole directory.
test("init installs the skills even when the project already has a .claude", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".claude/skills/theirs"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude/skills/theirs/SKILL.md"), "theirs\n");
  fs.writeFileSync(path.join(dir, ".claude/settings.json"), '{"theirs":true}\n');
  json(["init", dir]);

  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/plan-review/SKILL.md")));
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/theirs/SKILL.md")), "and theirs stays");
  assert.deepEqual(json(["next"], { cwd: dir }).data.stale, undefined, "so nothing is stale");

  // A project with its own settings.json used to be handed the harness and none of the
  // things settings.json turns on: no stop hook, no output style. It is merged instead,
  // additively, so their keys survive and the harness works.
  const settings = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.equal(settings.theirs, true, "their own keys survive");
  assert.equal(settings.outputStyle, "simple-english", "and the harness's output style arrives");
  assert.match(JSON.stringify(settings.hooks), /hooks\/claude\.mjs/, "and the stop hook is registered");
});

// init merges the hook and the output style into a settings.json the project owns, so
// uninstall has to take exactly those back out. Leaving them would point Claude Code at a
// hook script uninstall has just deleted.
test("uninstall takes our entries out of a settings.json the project wrote", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".claude"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude/settings.json"), '{"theirs":true}\n');
  json(["init", dir]);
  json(["uninstall", dir, "--force"]);
  const after = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.deepEqual(after, { theirs: true }, "their file, and nothing of ours left in it");
});

// A hook the project registered itself is not ours to remove, even from the same event.
test("uninstall keeps a hook the project registered itself", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".claude"), { recursive: true });
  const mine = { hooks: { Stop: [{ hooks: [{ type: "command", command: "echo mine" }] }] } };
  fs.writeFileSync(path.join(dir, ".claude/settings.json"), JSON.stringify(mine) + "\n");
  json(["init", dir]);
  assert.match(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"), /hooks\/claude\.mjs/);
  json(["uninstall", dir, "--force"]);
  const after = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.deepEqual(after, mine, "theirs survives untouched");
});

// ─────────────────────────────────────────── skills a project chooses

// An optional skill is a folder AND a section of the agreement. Turning it off has to take
// both, or an agent is told to do something the project did not sign up for.
test("a new project has no optional skill unless it asks for one", () => {
  const dir = project();
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")));
  assert.ok(!/## Review gates/.test(agreement), "and nothing about it in the agreement");
  assert.ok(!/`review-gates`/.test(agreement), "nor in the skills list");
  assert.ok(/`grill`/.test(agreement), "while the rest are still listed");

  // An unchecked skill is unmentionable: a scaffold that name-drops one sends the agent
  // reaching for something the project has not got. Sweep everything the harness wrote.
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
      const full = path.join(d, e.name);
      return e.isDirectory() ? walk(full) : /\.(md|mjs|json)$/.test(e.name) ? [full] : [];
    });
  for (const file of walk(dir)) {
    const text = fs.readFileSync(file, "utf8");
    assert.ok(
      !/Stop and say so plainly|## Review gates/.test(text),
      `${path.relative(dir, file)} carries review-gates words without the skill`,
    );
    // And nothing anywhere still teaches a tool the harness retired.
    assert.ok(
      /\.factory\/cli\.mjs$/.test(file) || !/Automic|av inject|av save/i.test(text),
      `${path.relative(dir, file)} teaches a retired tool`,
    );
  }
});

test("--with installs an optional skill and the words that go with it", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir, "--with", "review-gates"]);
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/review-gates/SKILL.md")));
  assert.match(agreement, /## Review gates/);
  assert.match(agreement, /- `review-gates` - /);
});

// B005: --with written twice installed only the last one and reported success, and a name
// the harness does not ship was accepted in silence.
test("--with said twice is one list, and agrees with the comma form", () => {
  const twice = path.join(tmp(), "app");
  json(["create", twice, "--with", "unslop", "--with", "review-gates"]);
  const comma = path.join(tmp(), "app");
  json(["create", comma, "--with", "unslop,review-gates"]);
  for (const dir of [twice, comma]) {
    assert.ok(fs.existsSync(path.join(dir, ".claude/skills/unslop/SKILL.md")), `unslop in ${dir}`);
    assert.ok(fs.existsSync(path.join(dir, ".claude/skills/review-gates/SKILL.md")), `review-gates in ${dir}`);
  }
  assert.equal(
    fs.readFileSync(path.join(twice, "AGENTS.md"), "utf8"),
    fs.readFileSync(path.join(comma, "AGENTS.md"), "utf8"),
    "the same agreement either way",
  );
});

test("--with a skill the harness does not ship is refused before anything is written", () => {
  const dir = path.join(tmp(), "app");
  const r = json(["create", dir, "--with", "nope-not-a-skill"]);
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "no-such-skill");
  assert.match(r.data.error.message, /nope-not-a-skill/);
  assert.ok(!fs.existsSync(dir), "nothing created");

  const legacy = tmp();
  fs.writeFileSync(path.join(legacy, "README.md"), "# mine\n");
  const i = json(["init", legacy, "--with", "unslop,nope-not-a-skill"]);
  assert.equal(i.data.error.code, "no-such-skill");
  assert.deepEqual(fs.readdirSync(legacy), ["README.md"], "init wrote nothing");
});

test("enable and disable rewrite the agreement both ways", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /## Review gates/);
  assert.deepEqual(json(["next"], { cwd: dir }).data.stale, undefined);

  json(["skills", "disable", "review-gates", "--project", dir]);
  const after = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(!/## Review gates/.test(after));
  assert.ok(!/`review-gates`/.test(after));
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")));
  assert.deepEqual(json(["next"], { cwd: dir }).data.stale, undefined, "and nothing is stale");
});

// The review gates are agreement text carried by a skill, so on/off is the same switch as
// every other optional skill, and like every other one it starts off. A new project's agent
// pushes, deploys and decides without stopping; a user who wants to be asked enables it.
test("a new project has no review gates", () => {
  const dir = project();
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")));
  assert.ok(!/## Review gates/.test(agreement));
  assert.ok(!/Stop and say so plainly/.test(agreement));
  const listed = json(["skills", "list", "--project", dir]).data.skills.find((s) => s.name === "review-gates");
  assert.deepEqual(
    { optional: listed.optional, default: listed.default, installed: listed.installed },
    { optional: true, default: false, installed: false },
  );

  // and --with is how a project that wants them says so
  const asked = path.join(tmp(), "gated");
  json(["create", asked, "--with", "review-gates"]);
  assert.match(fs.readFileSync(path.join(asked, "AGENTS.md"), "utf8"), /Stop and say so plainly for/);
});

test("disabling review-gates takes the stop-and-ask words out of the agreement", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  json(["skills", "disable", "review-gates", "--project", dir]);
  const after = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(!/Stop and say so plainly/.test(after));
  assert.ok(!/`review-gates`/.test(after));
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")));
  assert.deepEqual(json(["next"], { cwd: dir }).data.stale, undefined, "and nothing is stale");

  json(["skills", "enable", "review-gates", "--project", dir]);
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /Stop and say so plainly for/);
});

// A skill's keywords live in its own frontmatter, so deleting the folder deletes the record
// of what it taught - and a project still naming the tool goes quiet at the moment it most
// needs telling. RETIRED is that record, and it is what makes drift outlive the skill.
test("drift names what a project still teaches after a skill is retired", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir]);
  fs.appendFileSync(path.join(dir, ".factory/memory.md"), "\n- the password is behind `av inject`.\n");
  json(["ticket", "new", "Needs staging login"], { cwd: dir });
  const ticket = fs.readdirSync(path.join(dir, ".factory/tickets/todo")).find((f) => f.endsWith(".md"));
  fs.appendFileSync(path.join(dir, ".factory/tickets/todo", ticket), "\nRun av bless on the script first.\n");

  const r = json(["skills", "drift", "--project", dir]).data;
  assert.equal(r.drift.length, 1);
  assert.equal(r.drift[0].skill, "secrets");
  assert.deepEqual(r.drift[0].lingering.sort(), [".factory/memory.md", `.factory/tickets/todo/${ticket}`]);
  assert.match(r.drift[0].reconcile, /was retired from the harness/);
  assert.match(r.drift[0].reconcile, /What replaces it:/, "or the agent invents a replacement");
  assert.match(r.drift[0].reconcile, /Done when:/);
});

// The scan runs on demand, because a project that drifted before the scan existed is the
// common case - it never gets a toggle to hang the report off.
test("drift is quiet on a project that teaches nothing retired", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir]);
  assert.deepEqual(json(["skills", "drift", "--project", dir]).data.drift, []);
});

// Bringing a project current is exactly where a retired tool still taught should surface,
// and it is the one thing update cannot fix by copying a folder.
test("update names a retired tool the project still teaches", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir]);
  fs.appendFileSync(path.join(dir, ".factory/memory.md"), "\n- run `av inject` for the password.\n");
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "stale\n");

  const r = json(["update", dir]).data;
  assert.deepEqual(r.surfaces.drift, [{ skill: "secrets", lingering: [".factory/memory.md"] }]);
});

// An installed skill naming its own tool is the skill working, not drift.
test("drift refuses a skill this project has installed", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  const r = json(["skills", "drift", "review-gates", "--project", dir]);
  assert.equal(r.data.error.code, "no-such-skill");
  assert.match(r.data.error.message, /is installed here/);
});

test("a skill the agreement depends on cannot be turned off", () => {
  const dir = project();
  const r = json(["skills", "disable", "grill", "--project", dir]);
  assert.equal(r.data.error.code, "not-optional");
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/grill")));
});

test("the generated region leaves the rest of the agreement alone", () => {
  const dir = project();
  const before = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  const mine = before.replace("# Working Agreement", "# Working Agreement\n\nWe use pnpm here.");
  fs.writeFileSync(path.join(dir, "AGENTS.md"), mine);
  json(["skills", "enable", "review-gates", "--project", dir]);
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /We use pnpm here\./);
});

test("taking over a repo never writes the region into their AGENTS.md", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Their agreement\n\nTheir rules.\n");
  json(["init", dir]);
  const theirs = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(!theirs.includes("factory:skills"), "their file only gains the pointer line");
  assert.match(fs.readFileSync(path.join(dir, ".factory/working-agreement.md"), "utf8"), /`grill`/);
});

// ─────────────────────────────────────────── the user's own credentials

test("a new project ignores its credentials file", () => {
  const dir = project();
  assert.match(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), /\.factory\/credentials\.md/);
  assert.ok(fs.existsSync(path.join(dir, ".factory/credentials.md")), "and ships one to write in");
});

// An adopted repo has its own .gitignore, and a credentials file that is not ignored is a
// credentials file in someone's history.
test("taking over a repo adds the ignore rule to the one they have", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n");
  json(["init", dir]);
  const ignore = fs.readFileSync(path.join(dir, ".gitignore"), "utf8");
  assert.match(ignore, /\.factory\/credentials\.md/);
  assert.match(ignore, /node_modules\//, "and keeps what they had");
});

test("a repo with no .gitignore gets one", () => {
  const dir = tmp();
  json(["init", dir]);
  assert.match(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), /\.factory\/credentials\.md/);
});

// ─────────────────────────────────────────── what git is told to ignore

/** Ask git itself, because a rule that reads right and matches nothing is the failure mode
 *  here. --no-index, so a file already in the index still answers about the rules. */
function ignoredIn(dir) {
  return (rel) => spawnSync("git", ["check-ignore", "-q", "--no-index", "--", rel], { cwd: dir }).status === 0;
}

const BOARD_TEXT = [
  ".factory/tickets/todo/F001-x.md",
  ".factory/milestones/M1-x.md",
  ".factory/memory.md",
  ".factory/plans/a-plan.md",
  ".factory/artifacts/verify-F001.md",
  ".factory/agents/checker.md",
];
const BOARD_OUT = [
  ".factory/state/next.json",
  ".factory/credentials.md",
  ".factory/artifacts/design/home.png",
  ".factory/artifacts/shot.jpg",
  ".factory/artifacts/deck.pptx",
];

// The gitignore two templates ago hid the board's own text - plans, verify reports, every
// artifact but a design mock. Those are the harness's own lines, so update takes them back
// out; a project that shipped with them had a Stop hook committing nothing at all.
const OLD_TEMPLATE_GITIGNORE = `node_modules/
dist/
build/
coverage/
.env
.env.*
!.env.example

# Harness evidence and scratch: useful in the moment, not source.
# Contents, not the directory itself - git cannot re-include a file whose
# parent directory is excluded, and design/ below needs re-including.
.factory/artifacts/*
.factory/plans/
.factory/state/

# The values behind the "Try it yourself" notes. Yours, on this machine only: memory.md
# names the account and the url, and this file is where the password may sit.
.factory/credentials.md

# Except agreed design mocks. Each agreed screen becomes a "Done when" line,
# so a mock is requirement material and belongs in history.
!.factory/artifacts/design/

.DS_Store
*.log
`;

test("update frees a board a previous template's gitignore hid", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".gitignore"), OLD_TEMPLATE_GITIGNORE);
  gitRepo(dir);
  const ignored = ignoredIn(dir);
  assert.ok(ignored(".factory/plans/a-plan.md"), "the board really is buried before the fix runs");

  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.gitignore, "refreshed");
  assert.ok(r.data.files.includes(".gitignore"), "and the file is named as one this run wrote");
  assert.ok(!r.data.warning, "nothing is left to warn about");

  for (const rel of BOARD_TEXT) assert.ok(!ignored(rel), `${rel} is history and must be trackable`);
  for (const rel of BOARD_OUT) assert.ok(ignored(rel), `${rel} must stay out`);
  assert.match(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), /node_modules\//, "the project's own lines stay");

  // End to end: the Stop hook can only commit what git will take.
  execFileSync("git", ["commit", "-qm", "F001 initial"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/plans/a-plan.md"), "# a plan\n");
  execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], { cwd: dir });
  assert.match(
    execFileSync("git", ["show", "--name-only", "--format=", "HEAD"], { cwd: dir, encoding: "utf8" }),
    /\.factory\/plans\/a-plan\.md/,
    "and the board commit now carries the plan it used to drop",
  );
});

// The very first template shipped the artifacts directory itself, before the design/
// exception forced the contents form. A project adopted that early is the oldest one
// still out there, and its verify reports were the thing being dropped.
test("update frees a board the first template's gitignore hid", () => {
  const dir = project();
  fs.writeFileSync(
    path.join(dir, ".gitignore"),
    "node_modules/\n\n# Harness evidence and scratch: useful in the moment, not source.\n" +
      ".factory/artifacts/\n.factory/plans/\n.factory/state/\n",
  );
  gitRepo(dir);
  const ignored = ignoredIn(dir);
  assert.ok(ignored(".factory/artifacts/verify-a-report.md"), "the report really is buried first");

  const r = json(["update", dir]);
  assert.ok(!r.data.warning, "the rule was ours, so it is withdrawn rather than warned about");
  for (const rel of BOARD_TEXT) assert.ok(!ignored(rel), `${rel} is history and must be trackable`);
  for (const rel of BOARD_OUT) assert.ok(ignored(rel), `${rel} must stay out`);
});

// A rule the project wrote is not the harness's to rewrite, and guessing at what somebody
// meant by `.factory/` is how a tool destroys work. So it says so instead - loudly, in both
// the report that changed something and the one that had nothing to change.
test("update warns rather than reporting success over a board its own rules bury", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n.factory/\n");
  gitRepo(dir);

  const r = json(["update", dir]);
  assert.match(r.data.warning, /NOT durable/);
  const blocked = r.data.surfaces.boardIgnored;
  assert.ok(blocked.map((b) => b.path).includes(".factory/memory.md"), "and it names what git refuses");
  assert.ok(blocked.every((b) => b.rule === ".factory/"), "and the rule doing it");
  assert.match(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), /^\.factory\/$/m, "their rule is never rewritten");

  // Second run: every surface is current now, and the warning must still be the last thing
  // read. "already up to date" over a board git will not take is the failure B003 exists for.
  const again = json(["update", dir]);
  assert.equal(again.data.updated, false);
  assert.match(again.data.warning, /NOT durable/);
  assert.match(run(["update", dir]).stdout, /warning: the board is NOT durable/);
});

// `git check-ignore -v` also prints the rule that un-ignores a path. A `!` rule keeps the file
// in git, so it is not a reason to warn (B048, from Agentic-lab .gitignore line 157).
test("B048: a gitignore negation that keeps board files in git gives no durability warning", () => {
  const dir = project();
  fs.mkdirSync(path.join(dir, ".factory/artifacts/design"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-a-report.md"), "x\n");
  fs.writeFileSync(path.join(dir, ".gitignore"), "/.factory/artifacts/**\n!/.factory/artifacts/**/\n!/.factory/artifacts/**/*.md\n");
  gitRepo(dir);
  const r = json(["update", dir]);
  assert.equal(r.data.warning ?? null, null);
  assert.ok(!(r.data.surfaces.boardIgnored ?? []).length, "a negation is not a block");
});

// "See what changes first" is the option that earns trust: the same report, and not one
// byte on disk moved - not the CLI, not a hook, not .gitignore, not git's own config.
test("update --dry-run reports what the real run would write and writes none of it", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  fs.rmSync(path.join(dir, ".factory/hooks/board-commit.mjs"));
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n.factory/artifacts/\n.factory/\n");
  gitRepo(dir);
  const before = hashTree(dir);

  const dry = json(["update", dir, "--dry-run"]);
  assert.equal(dry.code, 0);
  assert.equal(dry.data.dryRun, true);
  assert.equal(dry.data.updated, true);
  assert.equal(hashTree(dir), before, "nothing on disk changed");
  assert.notEqual(spawnSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: dir }).status, 0, "git config untouched");
  for (const f of [".factory/cli.mjs", ".factory/version", ".factory/hooks/board-commit.mjs", ".gitignore"])
    assert.ok(dry.data.files.includes(f), `${f} is named as one the run would write`);
  assert.match(dry.data.warning, /NOT durable/, "the project's own rule is still warned about");
  assert.ok(dry.data.surfaces.boardIgnored.every((b) => b.rule === ".factory/"), "and the rule the run would withdraw is not");
  assert.match(run(["update", dir, "--dry-run"]).stdout, /would update .* - nothing written/);

  const real = json(["update", dir]);
  assert.equal(real.data.dryRun, undefined);
  assert.deepEqual(real.data.files, dry.data.files, "the real run writes exactly what the dry run named");
  assert.notEqual(hashTree(dir), before);
});

// init wrote one line into a project's .gitignore and nothing else, so an adopted repo
// committed its screenshots and its transient state from the day it was adopted.
test("init keeps an adopted repo's scratch state and screenshots out of git", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# mine\n");
  gitRepo(dir);
  const r = json(["init", dir]);
  assert.equal(r.data.gitignore, "refreshed");

  const ignored = ignoredIn(dir);
  for (const rel of BOARD_OUT) assert.ok(ignored(rel), `${rel} must stay out`);
  for (const rel of BOARD_TEXT) assert.ok(!ignored(rel), `${rel} is history and must be trackable`);
  assert.match(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), /node_modules\//, "and keeps what they had");
});

// An installer that drops empty directories is not a hypothetical: electron-builder did
// exactly that to the templates, and every project the packaged app made came out with no
// ticket tree. The scaffold makes its own directories, so a stripped template still works.
test("create builds the tree even from a template with no directories in it", () => {
  const stripped = path.join(tmp(), "harness");
  fs.cpSync(path.resolve(CLI, "../.."), stripped, {
    recursive: true,
    filter: (src) => !/node_modules|\.git\b/.test(src),
  });
  for (const d of ["tickets", "milestones", "artifacts", "plans", "agents", "state"]) {
    fs.rmSync(path.join(stripped, "templates/basic/.factory", d), { recursive: true, force: true });
  }

  // run() always uses this repo's CLI, and the point here is the stripped copy.
  const dir = path.join(tmp(), "app");
  execFileSync(process.execPath, [path.join(stripped, "bin/factory.mjs"), "create", dir, "--json"], {
    stdio: "pipe",
  });
  for (const d of ["tickets/todo", "tickets/done", "milestones", "artifacts", "plans", "agents", "state"]) {
    assert.ok(fs.existsSync(path.join(dir, ".factory", d)), `missing .factory/${d}`);
  }
  // And the CLI in it agrees that it is a project.
  const next = execFileSync(process.execPath, [path.join(dir, ".factory/cli.mjs"), "next", "--json"], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(JSON.parse(next).action, "plan");
});

// A project adopted before the markers has those sections written out by hand. Appending a
// region would leave two of everything, and the agent would read about a skill that is gone.
function preMarkerAgreement() {
  return [
    "# Working Agreement",
    "",
    "## The factory CLI",
    "`./factory` holds this project's work.",
    "",
    "## Our own rule",
    "We use pnpm here.",
    "",
    "## Secrets",
    "Never read, print, copy, or ask for a credential.",
    "",
    "## Test your work",
    "A check is green only when you ran it.",
    "",
    "## Skills",
    "`.claude/skills/` holds the working skills for this project.",
    "",
    "- `grill` - turning a vague requirement into buildable tickets",
    "- `review-gates` - the four cases that need the user's say-so before you act",
    "",
  ].join("\n");
}

test("turning a skill off on a pre-marker project takes its old words too", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  fs.writeFileSync(path.join(dir, "AGENTS.md"), preMarkerAgreement());

  json(["skills", "disable", "review-gates", "--project", dir]);
  const after = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");

  assert.ok(!/review-gates/.test(after), "no mention of the skill that was removed");
  assert.equal(after.split("## Skills").length - 1, 1, "exactly one Skills section");
  assert.equal(after.split(SKILLS_MARKER).length - 1, 1, "and one generated region");
  assert.match(after, /## Our own rule\nWe use pnpm here\./, "their own sections survive");
  assert.match(after, /## Test your work/);
  assert.match(after, /- `grill` - /, "and the remaining skills are listed");
  assert.equal(json(["next"], { cwd: dir }).data.stale, undefined);
});

test("the region lands where the old sections were, not tacked on the end", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, "AGENTS.md"), preMarkerAgreement());
  json(["skills", "enable", "review-gates", "--project", dir]);
  const after = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(
    after.indexOf(SKILLS_MARKER) < after.indexOf("## Test your work"),
    "the region takes the place of the first section it owns",
  );
  assert.match(after, /## Review gates/, "and the enabled skill brings its words back");
});

// A repository that wrote its own AGENTS.md keeps every word of it; the harness agreement
// lives beside it in .factory instead.
test("a project's own agreement is never rewritten", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Their agreement\n\n## Skills\n\nTheirs.\n");
  json(["init", dir]);
  json(["skills", "enable", "review-gates", "--project", dir]);
  assert.equal(
    fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8").split("## Skills").length - 1,
    1,
    "their Skills section is untouched",
  );
  assert.ok(!fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8").includes(SKILLS_MARKER));
  assert.match(fs.readFileSync(path.join(dir, ".factory/working-agreement.md"), "utf8"), /## Review gates/);
});

// A skill with no stamp is the project's, even under a harness name and even if an older
// harness wrote it. The stamp is the one ownership rule (B004), so such a copy is never
// rewritten - and never silently: update names every one as kept, and the list says yours.
test("skills with no stamp are the project's, and every command says so", () => {
  const dir = project();
  for (const name of fs.readdirSync(path.join(dir, ".claude/skills"))) {
    const file = path.join(dir, ".claude/skills", name, "SKILL.md");
    const text = fs.readFileSync(file, "utf8");
    fs.writeFileSync(file, text.replace(/^(menu|order|harness|optional):.*\n/gm, ""));
  }
  const listed = json(["skills", "list", "--project", dir]).data.skills;
  assert.equal(listed.filter((s) => s.installed).length, 0);
  assert.equal(listed.filter((s) => s.yours).length, 13);
  const r = json(["update", dir]);
  assert.deepEqual(r.data.skills, [], "nothing rewritten");
  assert.equal(r.data.kept.filter((k) => k.startsWith(".claude/skills/")).length, 13, "and every one named");
  assert.equal(json(["next"], { cwd: dir }).data.stale, undefined, "the folders are there, so nothing is missing");
});

// ─────────────────────────────────────────── the keep-going hook and session intent

test("the hook stays silent for a session that only answered questions", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.equal(hook(dir, { transcript_path: transcriptOf(PROSE_LINE) }), null);
});

test("the hook speaks for a session that took work and left the board full", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.equal(hook(dir).decision, "block");
});

test("factory pause quiets the hook and next lifts the pause", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const p = json(["pause"], { cwd: dir });
  assert.equal(p.code, 0);
  assert.equal(hook(dir), null);
  json(["next"], { cwd: dir });
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/hook-pause")));
  assert.equal(hook(dir).decision, "block");
});

test("progress resets the continuation budget, so a big build is never capped", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });

  // five fruitless pushes on an unchanged board: most of the budget is spent
  for (let i = 0; i < 5; i++) hook(dir);

  // real progress: this session moves a ticket, the board changes, the fuse rewinds
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("test") });
  json(["ticket", "move", "F001", "done"], { cwd: dir, ...asSession("test") });

  let blocked = 0;
  for (let i = 0; i < 10; i++) if (hook(dir)?.decision === "block") blocked++;
  assert.equal(blocked, 6, "a fresh budget after progress, not the tail of the old one");
});

test("the hook stays silent while background work runs", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.match(hook(dir, { background_tasks: [{ id: "b1" }] })?.systemMessage, /^Waiting on background work/);
});

// ─────────────────────────────────────────── session claims

// B001, measured on 2026-09-01: one session held C032 in in-progress all day. Every other
// session's hook was handed C032 by next, had already said its one line about it, and went
// silent while free work sat on the board. A claim is the session id on the ticket.
const asSession = (id) => ({ env: { FACTORY_SESSION: id } });

test("a move to in-progress records the session, a move to todo clears it", () => {
  const dir = project();
  json(["ticket", "new", "Held"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("s-other") });
  assert.equal(r.data.session, "s-other");
  const file = path.join(dir, ".factory/tickets/in-progress/F001-held.md");
  assert.match(fs.readFileSync(file, "utf8"), /^session: s-other$/m);

  json(["ticket", "move", "F001", "in-review"], { cwd: dir, ...asSession("s-other") });
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/in-review/F001-held.md"), "utf8"), /^session: s-other$/m, "review keeps the record of who built it");
  json(["ticket", "move", "F001", "todo"], { cwd: dir });
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-held.md"), "utf8"), /^session:\s*$/m, "back in the queue, nobody holds it");
});

test("next --session walks past a ticket another session is building and hands out free work", () => {
  const dir = project();
  json(["ticket", "new", "Held"], { cwd: dir });
  json(["ticket", "new", "Free"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("s-other") });

  assert.equal(json(["next"], { cwd: dir }).data.item, "F001", "a plain next still finishes what is started");
  assert.equal(json(["next", "--session", "s-other"], { cwd: dir }).data.item, "F001", "the holder gets its own ticket back");
  const mine = json(["next", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(mine.item, "F002", "another session is handed the free work");
  assert.deepEqual(mine.heldElsewhere, [{ item: "F001", session: "s-other" }]);

  json(["ticket", "move", "F002", "done"], { cwd: dir });
  const stop = json(["next", "--session", "s-me"], { cwd: dir }).data;
  assert.equal(stop.action, "stop");
  assert.match(stop.reason, /F001 is in progress under another session, s-other/);
  assert.match(stop.hint, /ticket move <id> in-progress --take/);
});

test("a session claim never changes what a milestone requires", () => {
  const dir = project();
  json(["milestone", "new", "M"], { cwd: dir });
  json(["ticket", "new", "Held", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Other", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("s-other") });
  const done = json(["ticket", "move", "F002", "done"], { cwd: dir, ...asSession("s-me") }).data;
  assert.equal(done.milestoneComplete, undefined, "F001 still counts, whoever holds it");
  const m = json(["milestone", "show", "M1"], { cwd: dir }).data;
  assert.deepEqual(m.standing.outstanding.map((o) => o.item), ["F001"]);
  assert.deepEqual(m.standing.excused, []);
});

test("taking a live session's ticket over needs --take, and says whose it was", () => {
  const dir = project();
  json(["ticket", "new", "Held"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("s-other") });
  const again = json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("s-other") }).data;
  assert.equal(again.claimed, undefined, "the holder moving it again is a no-op");
  const refused = json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("s-me") });
  assert.equal(refused.code, 2, "s-other is live: no silent takeover");
  const took = json(["ticket", "move", "F001", "in-progress", "--take"], { cwd: dir, ...asSession("s-me") }).data;
  assert.equal(took.claimed, true);
  assert.equal(took.previousSession, "s-other");
  assert.equal(json(["next", "--session", "s-me"], { cwd: dir }).data.item, "F001");
  assert.equal(json(["next", "--session", "s-other"], { cwd: dir }).data.action, "stop");
});

test("the hook pushes free work past a ticket another session holds, even with its nudge spent", () => {
  const dir = project();
  json(["ticket", "new", "Held"], { cwd: dir });
  json(["ticket", "new", "Free"], { cwd: dir });
  // The other session took F001 and this session, "test", has already been told about it once:
  // the spent-nudge state B001 found the hook in.
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("s-other") });
  fs.mkdirSync(path.join(dir, ".factory/state"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".factory/state/keep-going-said-test"), JSON.stringify({ "F001:in-progress": true }));

  const r = hook(dir);
  assert.equal(r?.decision, "block", "the hook speaks");
  assert.match(r.reason, /F002/, "and names work this session can take");
  assert.doesNotMatch(r.reason, /F001 is already in in-progress/);
});

// Audit M1: one soft note and then silence let a session stop on its own unfinished ticket.
// A build in flight is a background job; with none running, the ticket is work to finish.
test("the hook pushes a session's own in-progress ticket while no job runs", () => {
  const dir = project();
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "new", "Free"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("test") });
  assert.match(hook(dir).reason, /F001 is already in in-progress/);
  assert.equal(hook(dir)?.decision, "block", "pushed again, not one nudge and silence");
  assert.match(hook(dir, { background_tasks: [{ id: "b1", type: "subagent", description: "build F001" }] })?.systemMessage, /^Waiting on background work/, "a running build is a pause");
});

// B011: the note about background work is said in each host's own terms. Claude Code's
// background tasks report back into the session, so on that host waiting is right and the
// note says so; the engine's own words name no host's mechanism.
test("the background note is said in Claude's terms on Claude and neutrally elsewhere", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  const bg = { background_tasks: [{ id: "b1" }] };
  let note = null;
  for (let i = 0; i < 4 && !note?.hookSpecificOutput; i++) note = hook(dir, bg);
  assert.match(note.hookSpecificOutput.additionalContext, /its report is the wake-up/);

  const decide = await engine(dir);
  fs.rmSync(path.join(dir, ".factory/state/keep-going-bg-eng"), { force: true });
  let said = null;
  for (let i = 0; i < 4 && !said?.text; i++) said = decide({ ...ENGINE_INPUT, cwd: dir, backgroundJobs: [{ id: "b1" }] });
  assert.equal(said.kind, "say");
  assert.match(said.text, /^Background tasks are still running/);
  assert.doesNotMatch(said.text, /Claude/);
});

// ─────────────────────────────────────────── the Codex adapter

// One line of a Codex rollout transcript as codex 0.153.4 writes it: an executed command is an
// item_completed event carrying a CommandExecution item with the argv it ran. Prose that
// mentions the same words is a message item and must not count.
const CODEX_WORK_LINE = JSON.stringify({
  type: "event_msg",
  payload: { type: "item_completed", item: { type: "CommandExecution", command: ["/bin/zsh", "-lc", "./factory next --json"] } },
});
const CODEX_PROSE_LINE = JSON.stringify({
  type: "response_item",
  payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "next I run ./factory next and ticket move" }] },
});

function codexHook(dir, input) {
  const transcript_path = input?.transcript_path ?? transcriptOf(CODEX_PROSE_LINE, CODEX_WORK_LINE);
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/codex.mjs")], {
    input: JSON.stringify({
      session_id: "codex-test", turn_id: "t1", cwd: dir, hook_event_name: "Stop", model: "gpt-5.6",
      permission_mode: "bypassPermissions", stop_hook_active: false, last_assistant_message: "done",
      transcript_path, ...input,
    }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  return r.trim() ? JSON.parse(r) : null;
}

test("the Codex adapter pushes with decision:block and never emits hookSpecificOutput", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const r = codexHook(dir);
  assert.equal(r.decision, "block");
  assert.match(r.reason, /F001/);
  assert.deepEqual(Object.keys(r).sort(), ["decision", "reason"], "only the keys Codex's schema names");
});

test("the Codex adapter says a soft note as systemMessage, once", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir, ...asSession("codex-test") });
  const r = codexHook(dir);
  assert.deepEqual(Object.keys(r), ["systemMessage"]);
  assert.match(r.systemMessage, /F001 is in in-review/);
  assert.equal(codexHook(dir), null, "then silence");
});

test("the Codex adapter stays silent for a session whose transcript only talks about the board", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.equal(codexHook(dir, { transcript_path: transcriptOf(CODEX_PROSE_LINE) }), null);
});

test("a command run under Codex records CODEX_SESSION_ID as the session", () => {
  const dir = project();
  json(["ticket", "new", "Held"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { CODEX_SESSION_ID: "cdx-1", CLAUDE_CODE_SESSION_ID: "outer" } });
  assert.equal(r.data.session, "cdx-1", "the inner host wins over the Claude session that started it");
});

test(".codex/hooks.json wires Stop to the adapter and update puts it back", () => {
  const dir = project();
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".codex/hooks.json"), "utf8"));
  assert.match(cfg.hooks.Stop[0].hooks[0].command, /\.factory\/hooks\/codex\.mjs/);
  fs.rmSync(path.join(dir, ".codex"), { recursive: true });
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.hooks[".codex/hooks.json"], "refreshed");
  assert.ok(fs.existsSync(path.join(dir, ".codex/hooks.json")));
  json(["uninstall", dir, "--force"]);
  assert.ok(!fs.existsSync(path.join(dir, ".codex")), "and uninstall takes the folder away");
});

test("a command run under cursor-agent records CURSOR_CONVERSATION_ID as the session", () => {
  const dir = project();
  json(["ticket", "new", "Held"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { CURSOR_CONVERSATION_ID: "cur-1", CLAUDE_CODE_SESSION_ID: "outer" } });
  assert.equal(r.data.session, "cur-1", "the inner host wins over the Claude session that started it");
});

test(".cursor/hooks.json wires stop to the adapter below Cursor's loop limit, and update puts it back", () => {
  const dir = project();
  const [entry] = JSON.parse(fs.readFileSync(path.join(dir, ".cursor/hooks.json"), "utf8")).hooks.stop;
  assert.equal(entry.command, "node .factory/hooks/cursor.mjs");
  assert.equal(entry.loop_limit, 5);
  assert.match(fs.readFileSync(path.join(dir, ".factory/hooks/cursor.mjs"), "utf8"), /const LOOP_LIMIT = 5;/, "the adapter knows the same limit");
  fs.rmSync(path.join(dir, ".cursor"), { recursive: true });
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.hooks[".cursor/hooks.json"], "refreshed");
  assert.ok(fs.existsSync(path.join(dir, ".cursor/hooks.json")));
  json(["uninstall", dir, "--force"]);
  assert.ok(!fs.existsSync(path.join(dir, ".cursor")), "and uninstall takes the folder away");
});

// ─────────────────────────────────────────── project skills: what a project taught its agent

const PROJECT_SKILL = `---
name: deploy-staging
description: How this project's staging deploy really goes.
scope: project
learned-from: F003, F007
menu: the staging deploy, with the migration step that the docs leave out
---

# Deploy to staging

Run the migration before the build, or the health check fails on the old schema.
`;

function writeProjectSkill(dir, name = "deploy-staging") {
  const folder = path.join(dir, ".claude/skills", name);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "SKILL.md"), PROJECT_SKILL.replace("deploy-staging", name));
  return folder;
}

test("a project skill is listed in the agreement under its own block, by sync and by a move to done", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  writeProjectSkill(dir);
  const s = json(["skills", "sync"], { cwd: dir });
  assert.deepEqual(s.data.learned, ["deploy-staging"]);
  let text = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(text, /^## Skills this project learned$/m);
  assert.match(text, /^- `deploy-staging` - the staging deploy, with the migration step that the docs leave out \(learned from F003, F007\)$/m);
  assert.ok(text.indexOf("## Skills this project learned") > text.indexOf("## Skills\n"), "after the harness skills");
  const list = json(["skills", "list"], { cwd: dir }).data;
  assert.deepEqual(list.learned, [{ name: "deploy-staging", summary: "the staging deploy, with the migration step that the docs leave out", learnedFrom: ["F003", "F007"] }]);
  // a second skill written on the way to done lands without sync
  writeProjectSkill(dir, "flaky-suite");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  const done = json(["ticket", "move", "F001", "done"], { cwd: dir }).data;
  assert.deepEqual(done.skillsSynced, ["flaky-suite"]);
  text = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(text, /^- `flaky-suite` - /m);
  assert.equal((text.match(/## Skills this project learned/g) || []).length, 1);
});

test("update and uninstall leave a project skill exactly as it is", () => {
  const dir = project();
  const folder = writeProjectSkill(dir);
  json(["skills", "sync"], { cwd: dir });
  const before = fs.readFileSync(path.join(folder, "SKILL.md"), "utf8");
  fs.writeFileSync(path.join(dir, ".factory/version"), "12\n");
  json(["update", dir]);
  assert.equal(fs.readFileSync(path.join(folder, "SKILL.md"), "utf8"), before);
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /^- `deploy-staging` - /m, "still listed after update");
  json(["uninstall", dir, "--force"]);
  assert.ok(fs.existsSync(path.join(folder, "SKILL.md")), "uninstall leaves the project's own skill");
});

// ─────────────────────────────────────────── memory: an index a session reads

const OLD_MEMORY = `# Product Decisions

Durable choices only: things that stay true after the task that produced them is finished.

- YYYY-MM-DD: <decision> - <why>

- 2026-08-19: **The CLI never gates.** It reports state and hands back a hint - the judging is the agent's.
  A second line of the same bullet, kept.
- 2026-08-20: Keep the board in git so a lost terminal costs nothing. Because files survive.

## 2026-09-05 - Harness repair: scope and guard rails

- Never touch the user's live projects.
- Every proof runs in a scratch folder.

# Try it yourself

- Staging: https://staging.example.test

## 2026-09-06 - Appended after the person's section

- A decision that landed in the wrong place.
`;

test("memory add writes an entry with the next id and rebuilds the index", () => {
  const dir = project();
  const a = json(["memory", "add", "The CLI never gates", "It reports state and hands back a hint."], { cwd: dir });
  assert.equal(a.data.id, "D001");
  const b = json(["memory", "add", "Keep the board in git"], { cwd: dir });
  assert.equal(b.data.id, "D002");
  assert.equal(b.data.index, 2);
  const text = fs.readFileSync(path.join(dir, ".factory/memory.md"), "utf8");
  assert.match(text, /^## Index$/m);
  assert.match(text, /^- D001 \d{4}-\d{2}-\d{2} - The CLI never gates$/m);
  assert.match(text, /^### D001 - \d{4}-\d{2}-\d{2} - The CLI never gates\n\nIt reports state and hands back a hint\./m);
  assert.match(text, /^# Try it yourself$/m, "the person's section stays");
  assert.ok(text.indexOf("## Entries") < text.indexOf("# Try it yourself"));
  const shown = json(["memory", "show", "d001"], { cwd: dir }).data;
  assert.equal(shown.title, "The CLI never gates");
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 2);
  assert.notEqual(run(["memory", "add"], { cwd: dir }).code, 0, "a title is required");
});

test("memory supersede retires the old line from the index and keeps its text", () => {
  const dir = project();
  json(["memory", "add", "Ship on Fridays", "Because releases were quiet."], { cwd: dir });
  const r = json(["memory", "supersede", "D001", "Ship on Tuesdays", "Fridays broke the weekend twice."], { cwd: dir });
  assert.equal(r.data.id, "D002");
  assert.equal(r.data.supersedes, "D001");
  const text = fs.readFileSync(path.join(dir, ".factory/memory.md"), "utf8");
  assert.doesNotMatch(text, /^- D001 /m, "the old line leaves the index");
  assert.match(text, /^- D002 .* - Ship on Tuesdays$/m);
  assert.doesNotMatch(text, /### D001 /, "the old entry leaves memory.md");
  const archive = fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8");
  assert.match(archive, /### D001 - .*\n\nBecause releases were quiet\.\n\nSuperseded by: D002/, "and keeps every word in the archive");
  assert.match(text, /### D002 - .*\n\nFridays broke the weekend twice\.\n\nSupersedes: D001/);
  assert.equal(json(["memory", "show", "D001"], { cwd: dir }).data.supersededBy, "D002", "show finds an archived entry");
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 1);
  assert.notEqual(run(["memory", "supersede", "D001", "Again"], { cwd: dir }).code, 0, "an entry is superseded once");
  assert.notEqual(run(["memory", "supersede", "D099", "Nothing"], { cwd: dir }).code, 0);
});

test("memory retire takes a decision out of the index, keeps its text in the archive, and frees a line", () => {
  const dir = project();
  for (let i = 1; i <= 120; i++) json(["memory", "add", `Decision ${i}`, `Body ${i}.`], { cwd: dir });
  const full = run(["memory", "add", "One more", "--json"], { cwd: dir });
  assert.equal(full.code, 0, "an add above the target still writes");
  assert.match(full.stdout, /memory retire/, "the warning names retire");
  assert.notEqual(run(["memory", "retire", "D007"], { cwd: dir }).code, 0, "a reason is required");
  const r = json(["memory", "retire", "d007", "The M7 work is finished."], { cwd: dir });
  assert.equal(r.data.id, "D007");
  assert.equal(r.data.index, 120);
  const text = fs.readFileSync(path.join(dir, ".factory/memory.md"), "utf8");
  assert.doesNotMatch(text, /D007/);
  const archive = fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8");
  assert.match(archive, /^# Memory archive$/m);
  assert.match(archive, /### D007 - .* - Decision 7\n\nBody 7\.\n\nRetired: \d{4}-\d{2}-\d{2} - The M7 work is finished\./);
  assert.equal(json(["memory", "show", "D007"], { cwd: dir }).data.retired, true);
  assert.notEqual(run(["memory", "retire", "D007", "again"], { cwd: dir }).code, 0, "an entry is retired once");
  assert.notEqual(run(["memory", "supersede", "D007", "Revived"], { cwd: dir }).code, 0, "a retired entry is not superseded");
  assert.notEqual(run(["memory", "retire", "D999", "missing"], { cwd: dir }).code, 0);
  assert.equal(json(["memory", "add", "And one more"], { cwd: dir }).data.id, "D122", "ids keep counting after a retire");
  json(["memory", "index"], { cwd: dir });
  assert.match(fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8"), /### D007 /, "a rebuild keeps the archive");
});

test("memory migrate moves superseded entries that a file before version 29 keeps inline", () => {
  const dir = project();
  json(["memory", "add", "Keep"], { cwd: dir });
  json(["memory", "add", "Old", "Old body."], { cwd: dir });
  const file = path.join(dir, ".factory/memory.md");
  const inline = fs.readFileSync(file, "utf8").replace(/^- D002 .*\n/m, "").replace("Old body.", "Old body.\n\nSuperseded by: D009");
  fs.writeFileSync(file, inline);
  fs.rmSync(path.join(dir, ".factory/memory-archive.md"), { force: true });
  const r = json(["memory", "migrate"], { cwd: dir });
  assert.equal(r.data.archived, 1);
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /### D002 /);
  assert.match(fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8"), /### D002 - .* - Old\n\nOld body\.\n\nSuperseded by: D009/);
  assert.equal(json(["memory", "migrate"], { cwd: dir }).data.migrated, false, "and once only");
});

// B060: an agent can always record a decision. 120 is a target, and the CLI warns above it.
test("the memory index warns from 100 lines, and at 120 it still writes and names memory retire", () => {
  const dir = project();
  for (let i = 1; i <= 119; i++) {
    const r = json(["memory", "add", `Decision ${i}`], { cwd: dir });
    assert.equal(r.code, 0);
    if (i >= 100) assert.match(r.data.warning, /target is 120/);
    else assert.equal(r.data.warning, undefined);
  }
  for (const [i, title] of [[120, "Decision 120"], [121, "One more"]]) {
    const r = json(["memory", "add", title], { cwd: dir });
    assert.equal(r.code, 0, "an add at the target still writes");
    assert.equal(r.data.index, i);
    assert.match(r.data.warning, /at or above the target of 120/);
    assert.match(r.data.warning, /memory retire/);
  }
  const plain = run(["memory", "add", "And one more"], { cwd: dir });
  assert.equal(plain.code, 0);
  assert.match(plain.stdout, /warning: .*memory retire/);
  const sup = json(["memory", "supersede", "D001", "Decision 1, revised"], { cwd: dir });
  assert.equal(sup.code, 0);
  assert.match(sup.data.warning, /memory retire/);
  const list = json(["memory", "list"], { cwd: dir });
  assert.equal(list.data.count, 122);
  assert.equal(list.data.target, 120);
  assert.match(run(["memory", "list"], { cwd: dir }).stdout, /122 of a target of 120 index lines/);
});

test("memory migrate turns dated bullets and dated sections into entries, keeps every word, and is a no-op after", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/memory.md"), OLD_MEMORY);
  const refused = run(["memory", "add", "New", "--json"], { cwd: dir });
  assert.notEqual(refused.code, 0);
  assert.match(refused.stdout, /memory-old-shape/);
  const r = json(["memory", "migrate"], { cwd: dir });
  assert.equal(r.data.entries, 4);
  const text = fs.readFileSync(path.join(dir, ".factory/memory.md"), "utf8");
  assert.match(text, /^- D001 2026-08-19 - The CLI never gates$/m);
  assert.match(text, /^- D002 2026-08-20 - Keep the board in git so a lost terminal costs nothing$/m);
  assert.match(text, /^- D003 2026-09-05 - Harness repair: scope and guard rails$/m);
  assert.match(text, /A second line of the same bullet, kept\./, "continuation lines survive");
  assert.match(text, /Because files survive\./);
  assert.match(text, /- Never touch the user's live projects\.\n- Every proof runs in a scratch folder\./);
  assert.match(text, /^# Try it yourself\n\n- Staging: https:\/\/staging\.example\.test\n$/m);
  assert.match(text, /^- D004 2026-09-06 - Appended after the person's section$/m, "a dated section after the person's section is a decision block");
  assert.ok(text.indexOf("# Try it yourself") > text.indexOf("D004 - 2026-09-06"), "and the person's section is last again");
  assert.doesNotMatch(text, /YYYY-MM-DD/);
  const again = json(["memory", "migrate"], { cwd: dir });
  assert.equal(again.data.migrated, false);
  assert.equal(json(["memory", "add", "New one"], { cwd: dir }).data.id, "D005");
});

test("the recovery hook injects the memory index and never the entries", () => {
  const dir = project();
  json(["memory", "add", "The CLI never gates", "A long body that must not be injected."], { cwd: dir });
  json(["memory", "add", "Old one"], { cwd: dir });
  json(["memory", "supersede", "D002", "New one"], { cwd: dir });
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    input: JSON.stringify({ source: "compact", cwd: dir }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  const text = JSON.parse(r).hookSpecificOutput.additionalContext;
  assert.match(text, /The memory index/);
  assert.match(text, /D001 .* - The CLI never gates/);
  assert.match(text, /D003 .* - New one/);
  assert.doesNotMatch(text, /D002 /, "a superseded entry is not in the index");
  assert.doesNotMatch(text, /must not be injected/);
});

// ─────────────────────────────────────────── the OpenCode plugin

// A fake of the slice of OpenCode's SDK client the plugin touches: one session, its messages,
// and a record of every prompt the plugin sends.
function fakeOpenCode({ parentID, parts }) {
  const prompts = [];
  return {
    prompts,
    client: {
      session: {
        get: async () => ({ data: { id: "oc-1", directory: null, ...(parentID ? { parentID } : {}) } }),
        messages: async () => ({ data: [{ info: {}, parts }] }),
        prompt: async ({ body }) => {
          prompts.push(body.parts[0].text);
          return { data: {} };
        },
      },
    },
  };
}
const OC_WORK = [{ type: "tool", tool: "bash", state: { status: "completed", input: { command: "./factory next --json" } } }];
const OC_PROSE = [{ type: "text", text: "then I run ./factory next and ticket move" }];

async function openCodePlugin(dir, fake) {
  const mod = await import(path.join(dir, ".opencode/plugins/keep-going.js"));
  const hooks = await mod.KeepGoing({ client: fake.client, directory: dir });
  const idle = () => hooks.event({ event: { type: "session.idle", properties: { sessionID: "oc-1" } } });
  return idle;
}

test("the OpenCode plugin answers session.idle with the engine's push as a new prompt", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const fake = fakeOpenCode({ parts: OC_WORK });
  const idle = await openCodePlugin(dir, fake);
  await idle();
  assert.equal(fake.prompts.length, 1);
  assert.match(fake.prompts[0], /F001/);
});

test("the OpenCode plugin leaves a subagent session and a read-only session alone", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const child = fakeOpenCode({ parentID: "oc-parent", parts: OC_WORK });
  await (await openCodePlugin(dir, child))();
  assert.deepEqual(child.prompts, []);
  const prose = fakeOpenCode({ parts: OC_PROSE });
  await (await openCodePlugin(dir, prose))();
  assert.deepEqual(prose.prompts, []);
});

// OpenCode raises the idle that ends a pushed turn before the prompt call for that turn
// returns. Measured live on 2026-09-05: idle at 14:42:37.065, the prompt call back at .068. A
// plugin that waits for the call misses every continuation, so this one treats the event as
// the signal and never gates on the call.
test("the OpenCode plugin handles the idle that ends a pushed turn while the prompt call is still open", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const fake = fakeOpenCode({ parts: OC_WORK });
  const idle = await openCodePlugin(dir, fake);
  const prompt = fake.client.session.prompt;
  let nested = 0;
  fake.client.session.prompt = async (args) => {
    const r = await prompt(args);
    // the pushed turn runs, moves nothing, and goes idle before this call returns
    if (nested++ === 0) await idle();
    return r;
  };
  await idle();
  assert.equal(fake.prompts.length, 2, "the first push, then the push for the unmoved continuation");
});

test("the OpenCode plugin stops after the engine's budget, because the host caps nothing", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const fake = fakeOpenCode({ parts: OC_WORK });
  const idle = await openCodePlugin(dir, fake);
  for (let i = 0; i < 12; i++) await idle();
  // six pushes, one spent note, then silence
  assert.equal(fake.prompts.length, 7);
  assert.match(fake.prompts[6], /6 automatic continuations are spent/);
});

// F053: a limited session cannot work, so a prompt pushed into it only burns a turn. OpenCode
// says so with session.error: newer versions name the error provider.rate-limit or
// provider.quota, and 1.18 sends an APIError with status 429.
test("F053: the OpenCode plugin pushes no prompt into a session that hit its usage limit", async () => {
  const errors = [
    { type: "provider.rate-limit", message: "Rate limit reached" },
    { type: "provider.quota", message: "Quota exceeded" },
    { name: "APIError", data: { message: "Too Many Requests", statusCode: 429, isRetryable: true } },
  ];
  for (const error of errors) {
    const dir = project();
    json(["ticket", "new", "Open work"], { cwd: dir });
    const fake = fakeOpenCode({ parts: OC_WORK });
    const mod = await import(path.join(dir, ".opencode/plugins/keep-going.js"));
    const hooks = await mod.KeepGoing({ client: fake.client, directory: dir });
    await hooks.event({ event: { type: "session.error", properties: { sessionID: "oc-1", error } } });
    await hooks.event({ event: { type: "session.idle", properties: { sessionID: "oc-1" } } });
    assert.deepEqual(fake.prompts, [], JSON.stringify(error));
    // The user wakes the session after the reset: its next idle is pushed as usual.
    await hooks.event({ event: { type: "session.idle", properties: { sessionID: "oc-1" } } });
    assert.equal(fake.prompts.length, 1);
  }
});

// OpenCode reads a project plugin only when .opencode/opencode.json names it, so the config
// ships with the plugin and follows the settings.json rule: merged into a project's own file,
// added back by update, taken out by uninstall.
test("the OpenCode config names the plugin, is merged into a project's own, and comes out on uninstall", () => {
  const dir = project();
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".opencode/opencode.json"), "utf8"));
  assert.deepEqual(cfg.plugin, ["./.opencode/plugins/keep-going.js"]);

  const theirs = tmp();
  fs.mkdirSync(path.join(theirs, ".opencode"), { recursive: true });
  fs.writeFileSync(path.join(theirs, ".opencode/opencode.json"), JSON.stringify({ plugin: ["opencode-cmux"], model: "x/y" }) + "\n");
  json(["init", theirs]);
  let merged = JSON.parse(fs.readFileSync(path.join(theirs, ".opencode/opencode.json"), "utf8"));
  assert.deepEqual(merged.plugin, ["opencode-cmux", "./.opencode/plugins/keep-going.js"]);
  assert.equal(merged.model, "x/y", "their other keys stay");
  assert.equal(json(["update", theirs]).data.surfaces.opencode, "already-current");

  json(["uninstall", theirs, "--force"]);
  merged = JSON.parse(fs.readFileSync(path.join(theirs, ".opencode/opencode.json"), "utf8"));
  assert.deepEqual(merged, { plugin: ["opencode-cmux"], model: "x/y" }, "theirs survives, ours is gone");

  fs.rmSync(path.join(dir, ".opencode/opencode.json"));
  assert.equal(json(["update", dir]).data.surfaces.opencode, "refreshed");
  assert.ok(fs.existsSync(path.join(dir, ".opencode/opencode.json")));
});

// ─────────────────────────────────────────── the engine, with no host payload at all

// The decision is one engine that names no host. These drive it directly: no Stop payload,
// no transcript, no settings - the normalized input and the board alone.
async function engine(dir) {
  return (await import(path.join(dir, ".factory/hooks/engine.mjs"))).decide;
}
const ENGINE_INPUT = { isSubagent: false, sessionId: "eng", tookWork: true, maxContinuations: 6 };

test("the engine allows a stop for a session that took no work or is a subagent", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const decide = await engine(dir);
  assert.deepEqual(decide({ ...ENGINE_INPUT, cwd: dir, tookWork: false }), { kind: "allow" });
  assert.deepEqual(decide({ ...ENGINE_INPUT, cwd: dir, isSubagent: true }), { kind: "allow" });
});

test("the engine pushes open work, in-progress too, and spends its budget", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const decide = await engine(dir);
  const push = decide({ ...ENGINE_INPUT, cwd: dir });
  assert.equal(push.kind, "push");
  assert.match(push.reason, /F001/);

  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...asSession("eng") });
  assert.equal(decide({ ...ENGINE_INPUT, cwd: dir }).kind, "push", "own in-progress work with no job running is pushed");

  json(["ticket", "move", "F001", "todo"], { cwd: dir, ...asSession("eng") });
  const kinds = [];
  for (let i = 0; i < 9; i++) kinds.push(decide({ ...ENGINE_INPUT, cwd: dir, maxContinuations: 2 }).kind);
  assert.deepEqual(kinds, ["push", "push", "say", "allow", "allow", "allow", "allow", "allow", "allow"], "the budget the adapter passed in is the budget");
});

// Under OpenCode the engine runs inside OpenCode's own binary, where process.execPath is
// opencode itself. Measured live on 2026-09-05: both CLI spawns failed and every stop was
// allowed. The CLI is a node script, so anything that is not node or bun hands it to node.
test("the engine runs the CLI with node when the host runtime is not node or bun", async () => {
  const dir = project();
  const { jsRuntime } = await import(path.join(dir, ".factory/hooks/engine.mjs"));
  assert.equal(jsRuntime("/opt/homebrew/Cellar/opencode/1.18.27/bin/opencode"), "node");
  assert.equal(jsRuntime("/usr/local/bin/node"), "/usr/local/bin/node");
  assert.equal(jsRuntime("/Users/x/.bun/bin/bun"), "/Users/x/.bun/bin/bun");
});

// B012: on Codex and OpenCode the agent ended a push by running `factory pause`, the user's
// stop, because nothing else told the hook that its goal was over. `goal done` is that
// signal, per session; the pause carries a name so a misuse is visible.
test("goal done releases the session that declared it, and only that session", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const decide = await engine(dir);
  const r = json(["goal", "done", "the docs are written"], { cwd: dir, ...asSession("s-me") });
  assert.equal(r.code, 0);
  assert.equal(r.data.session, "s-me");
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/goal-done-s-me")));
  const progress = fs.readFileSync(path.join(dir, ".factory/progress.md"), "utf8");
  assert.match(progress, /goal done\nSession s-me finished its goal: the docs are written/);
  assert.equal(decide({ ...ENGINE_INPUT, cwd: dir, sessionId: "s-me" }).kind, "allow");
  assert.equal(decide({ ...ENGINE_INPUT, cwd: dir, sessionId: "s-other" }).kind, "push");
  // asking for work starts the next goal
  json(["next"], { cwd: dir, ...asSession("s-me") });
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/goal-done-s-me")));
  assert.equal(decide({ ...ENGINE_INPUT, cwd: dir, sessionId: "s-me" }).kind, "push");
});

test("goal done with no session name stands for every session of a host with no shell session id, and needs a summary", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const decide = await engine(dir);
  assert.notEqual(run(["goal", "done"], { cwd: dir }).code, 0);
  json(["goal", "done", "finished"], { cwd: dir });
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/goal-done-session")));
  assert.equal(decide({ ...ENGINE_INPUT, cwd: dir, sessionId: "oc-1", sharedGoalMarker: true }).kind, "allow");
  json(["next"], { cwd: dir });
  assert.equal(decide({ ...ENGINE_INPUT, cwd: dir, sessionId: "oc-1", sharedGoalMarker: true }).kind, "push");
});

test("pause records the session that set it, and the resume names it", () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const p = json(["pause"], { cwd: dir, ...asSession("s-me") });
  assert.equal(p.data.session, "s-me");
  assert.match(fs.readFileSync(path.join(dir, ".factory/state/hook-pause"), "utf8"), /^session: s-me$/m);
  const n = json(["next"], { cwd: dir });
  assert.equal(n.data.resumed, true);
  assert.equal(n.data.pausedBy, "s-me");
  const bare = json(["pause"], { cwd: dir });
  assert.equal(bare.data.session, undefined);
  assert.equal(json(["next"], { cwd: dir }).data.pausedBy, undefined);
});

test("the push text names goal done and says pause is the user's stop", async () => {
  const dir = project();
  json(["ticket", "new", "Open work"], { cwd: dir });
  const decide = await engine(dir);
  const d = decide({ ...ENGINE_INPUT, cwd: dir });
  assert.equal(d.kind, "push");
  assert.match(d.reason, /\.\/factory goal done "<what you finished>"/);
  assert.match(d.reason, /pause is the user's stop/);
});

test("the engine names no host", () => {
  const text = fs.readFileSync(path.join(path.dirname(CLI), "../templates/basic/.factory/hooks/engine.mjs"), "utf8");
  assert.doesNotMatch(text, /claude|hookSpecificOutput|CLAUDE_PROJECT_DIR|codex|opencode|cursor/i);
});

// ─────────────────────────────────────────── writers under one lock

test("8 parallel ticket new produce 8 distinct sequential ids", async () => {
  const dir = project();
  const runs = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      new Promise((resolve) =>
        execFile(process.execPath, [CLI, "ticket", "new", `Parallel ${i}`, "--json"], { cwd: dir }, (err, stdout) =>
          resolve({ err, stdout }),
        ),
      ),
    ),
  );
  for (const r of runs) assert.equal(r.err, null);
  const ids = runs.map((r) => JSON.parse(r.stdout).item).sort();
  assert.deepEqual(ids, ["F001", "F002", "F003", "F004", "F005", "F006", "F007", "F008"]);
  assert.equal(json(["ticket", "list"], { cwd: dir }).data.count, 8, "and the board reads back whole");
});

test("a stale board lock is taken over", () => {
  const dir = project();
  const lock = path.join(dir, ".factory/state/board.lock");
  fs.mkdirSync(lock, { recursive: true });
  const old = new Date(Date.now() - 60_000);
  fs.utimesSync(lock, old, old);
  const r = json(["ticket", "new", "After a crash"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.ok(!fs.existsSync(lock), "and the lock is released after");
});

test("a filename collision errors loudly instead of overwriting", () => {
  const dir = project();
  // a hand-written file whose name claims F001 but whose frontmatter says otherwise
  const squatter = path.join(dir, ".factory/tickets/todo/F001-add-login.md");
  fs.writeFileSync(squatter, "---\nid: Z999\ntitle: squatter\n---\n");
  const r = json(["ticket", "new", "Add login"], { cwd: dir });
  assert.equal(r.code, 4);
  assert.equal(r.data.status, "error");
  assert.match(fs.readFileSync(squatter, "utf8"), /squatter/, "nothing was overwritten");
});

// ─────────────────────────────────────────── same-folder duplicates and renumber

test("a same-folder duplicate names both paths and the renumber repair", () => {
  const dir = project();
  json(["ticket", "new", "Real"], { cwd: dir });
  fs.copyFileSync(
    path.join(dir, ".factory/tickets/todo/F001-real.md"),
    path.join(dir, ".factory/tickets/todo/F001-copy.md"),
  );
  const r = json(["ticket", "list"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "duplicate-id");
  assert.match(r.data.error.message, /F001-copy\.md/);
  assert.match(r.data.error.message, /F001-real\.md/);
  assert.match(r.data.next.command, /ticket renumber/);
});

test("ticket renumber reallocates the id and heals the board", () => {
  const dir = project();
  json(["ticket", "new", "Real"], { cwd: dir });
  fs.copyFileSync(
    path.join(dir, ".factory/tickets/todo/F001-real.md"),
    path.join(dir, ".factory/tickets/todo/F001-copy.md"),
  );
  const r = json(["ticket", "renumber", ".factory/tickets/todo/F001-copy.md"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.item, "F002");
  const healed = path.join(dir, ".factory/tickets/todo/F002-copy.md");
  assert.ok(fs.existsSync(healed));
  assert.match(fs.readFileSync(healed, "utf8"), /^id: F002$/m);
  assert.equal(json(["ticket", "list"], { cwd: dir }).data.count, 2, "the board is readable again");
});

test("the cross-folder duplicate keeps the wrong-folder repair", () => {
  const dir = project();
  json(["ticket", "new", "Real"], { cwd: dir });
  fs.copyFileSync(
    path.join(dir, ".factory/tickets/todo/F001-real.md"),
    path.join(dir, ".factory/tickets/done/F001-copy.md"),
  );
  const r = json(["ticket", "list"], { cwd: dir });
  assert.match(r.data.next.command, /wrong folder/);
});

// ─────────────────────────────────────────── readers tolerate movers

test("a reader skips a file that vanishes mid-scan", () => {
  const dir = project();
  json(["ticket", "new", "Real"], { cwd: dir });
  // a dangling symlink is exactly what a file taken between readdir and read looks like
  fs.symlinkSync(path.join(dir, "nowhere"), path.join(dir, ".factory/tickets/todo/F999-gone.md"));
  const r = json(["ticket", "list"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.count, 1);
  assert.equal(json(["next"], { cwd: dir }).code, 0);
});

// ─────────────────────────────────────────── the stall signal and --peek

test("next flags the third identical answer as stalled", () => {
  const dir = project();
  json(["ticket", "new", "Stuck"], { cwd: dir });
  assert.ok(!json(["next"], { cwd: dir }).data.stalled);
  assert.ok(!json(["next"], { cwd: dir }).data.stalled);
  const third = json(["next"], { cwd: dir }).data;
  assert.deepEqual(
    { item: third.stalled.item, times: third.stalled.times },
    { item: "F001", times: 3 },
  );
  assert.ok(third.stalled.since);
  assert.match(third.hint, /without moving/);
  assert.match(third.hint, /ticket move F001 in-progress/, "the hint names the pending move");
  assert.equal(third.action, "implement", "reporting only - nothing is blocked");

  // moving the ticket resets the streak
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.ok(!json(["next"], { cwd: dir }).data.stalled);
});

test("next --peek mutates nothing; plain next reports the resume", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["pause"], { cwd: dir });

  const peek = json(["next", "--peek"], { cwd: dir });
  assert.equal(peek.data.item, "F001");
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/hook-pause")), "the pause survives a peek");
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/last-next")), "and nothing is recorded");
  assert.ok(!peek.data.resumed);

  const real = json(["next"], { cwd: dir });
  assert.equal(real.data.resumed, true, "clearing the pause is said out loud");
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/hook-pause")));
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/last-next")));
  assert.ok(!json(["next"], { cwd: dir }).data.resumed, "no pause, no resumed");
});

// ─────────────────────────────────────────── the next envelope and counts

test("next carries its command name and keeps status as the ticket's board status", () => {
  const dir = project();
  assert.equal(json(["next"], { cwd: dir }).data.command, "next");
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  const d = json(["next"], { cwd: dir }).data;
  assert.equal(d.command, "next");
  assert.equal(d.status, "in-progress", "the stop hook branches on this field");
});

test("ticket new and next carry open and done counts", () => {
  const dir = project();
  const a = json(["ticket", "new", "One"], { cwd: dir });
  assert.equal(a.data.open, 1);
  assert.equal(a.data.done, 0);
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const n = json(["next"], { cwd: dir }).data;
  assert.equal(n.open, 1);
  assert.equal(n.done, 1);
});

test("ticket new hints when the board grows while done stands still", () => {
  const dir = project();
  const first = json(["ticket", "new", "One"], { cwd: dir });
  assert.ok(!first.data.hint, "no recorded counts, no hint");
  json(["next"], { cwd: dir });
  const second = json(["ticket", "new", "Two"], { cwd: dir });
  assert.match(second.data.hint, /growing/);

  // done moving quiets it: the comparison is against the counts next recorded
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  json(["next"], { cwd: dir });
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  const after = json(["ticket", "new", "Three"], { cwd: dir });
  assert.ok(!after.data.hint);
});

// ─────────────────────────────────────────── hints that run from anywhere

test("hints run from a subdirectory of the project", () => {
  const dir = project();
  json(["ticket", "new", "Deep"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.hint, "./factory ticket move F001 in-progress");

  const sub = path.join(dir, "src", "nested");
  fs.mkdirSync(sub, { recursive: true });
  const hint = json(["next"], { cwd: sub }).data.hint;
  assert.equal(hint, "../../factory ticket move F001 in-progress");
  assert.ok(fs.existsSync(path.resolve(sub, hint.split(" ")[0])), "the command it names resolves");
});

// ─────────────────────────────────────────── milestone ids, any case

test("milestone ids are case-insensitive end to end", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  const t = json(["ticket", "new", "One", "--milestone", "m1"], { cwd: dir });
  assert.equal(t.code, 0);
  assert.match(fs.readFileSync(path.join(dir, t.data.path), "utf8"), /^milestone: M1$/m, "stored uppercased");
  assert.equal(json(["ticket", "list", "--milestone", "m1"], { cwd: dir }).data.count, 1);
  assert.deepEqual(json(["milestone", "list"], { cwd: dir }).data.milestones[0].tickets, { total: 1, done: 0 });
  assert.equal(json(["milestone", "show", "m1"], { cwd: dir }).data.counts.total, 1);

  // a hand-written lowercase milestone still counts everywhere
  const file = path.join(dir, t.data.path);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("milestone: M1", "milestone: m1"));
  assert.equal(json(["ticket", "list", "--milestone", "M1"], { cwd: dir }).data.count, 1);
  const done = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(done.data.milestoneComplete, "m1", "completion detection matches across case");
});

// ─────────────────────────────────────────── closing a milestone points at triage

test("closing a milestone points at triage, not an endless file-and-loop", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(r.data.milestoneComplete, "M1");
  assert.match(r.data.hint, /becomes a ticket/);
  assert.match(r.data.hint, /Parked findings/);
  assert.match(r.data.hint, /\.factory\/milestones\/M1-first-release\.md/, "parked findings go in the milestone's own file");
  assert.match(r.data.hint, /Proof rounds/);
  assert.doesNotMatch(r.data.hint, /File what verifying finds as tickets/);
});

// ─────────────────────────────────────────── unexpected errors keep the contract

test("an unexpected fs error emits the JSON error shape, not a stack", () => {
  const dir = project();
  fs.rmSync(path.join(dir, ".factory/tickets/in-progress"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".factory/tickets/in-progress"), "not a directory\n");
  const r = json(["ticket", "list"], { cwd: dir });
  assert.equal(r.code, 4);
  assert.equal(r.data.status, "error");
  assert.equal(r.data.error.code, "unexpected");

  const human = run(["ticket", "list"], { cwd: dir });
  assert.equal(human.code, 4);
  assert.equal(human.stdout, "");
  assert.match(human.stderr, /^error: /);
  assert.doesNotMatch(human.stderr, /at .*factory\.mjs:\d/, "no stack trace");
  assert.equal(json(["help"]).data.exitCodes["4"], "unexpected error");
});

// ─────────────────────────────────────────── the agreement names the loop

test("the agreement names the loop skills instead of a positional claim", () => {
  const dir = project();
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.doesNotMatch(agreement, /first four in order/i);
  assert.match(agreement, /The loop runs on `grill`, `plan-review`, `harness-cli` and `verify`/);
});

// ─────────────────────────────────────────── create reports each file once

test("create lists CLAUDE.md once", () => {
  const dir = path.join(tmp(), "app");
  const r = json(["create", dir]);
  assert.equal(r.data.files.filter((f) => f === "CLAUDE.md").length, 1);
  assert.equal(new Set(r.data.files).size, r.data.files.length, "no duplicates at all");
});

// ─────────────────────────────────────────── update's wider ownership sweep

// A harness copy whose templates or embedded hash lists can be doctored, for exercising
// the prior-version refresh path that a single release cannot reach on its own.
function harnessCopy(mutate) {
  const stripped = path.join(tmp(), "harness");
  fs.cpSync(path.resolve(CLI, "../.."), stripped, {
    recursive: true,
    filter: (src) => !/node_modules|\.git\b/.test(src),
  });
  mutate(stripped);
  return path.join(stripped, "bin", "factory.mjs");
}

function sha256Of(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

// Mirrors the CLI's own region-stripping, so a test can compute the same agreement hash.
function strippedAgreementOf(text) {
  const open = text.indexOf("<!-- factory:skills -->");
  const close = text.indexOf("<!-- /factory:skills -->");
  const body = open !== -1 && close > open ? text.slice(0, open) + text.slice(close + "<!-- /factory:skills -->".length) : text;
  return body.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
}

test("update refreshes a hook that matches a prior shipped version", () => {
  const dir = project();
  const rel = ".factory/hooks/claude.mjs";
  const hash = sha256Of(fs.readFileSync(path.join(dir, rel)));
  const cli2 = harnessCopy((h) => {
    fs.appendFileSync(path.join(h, "templates/basic", rel), "\n// a newer shipped hook\n");
    const bin = path.join(h, "bin/factory.mjs");
    fs.writeFileSync(
      bin,
      fs.readFileSync(bin, "utf8").replace(/const PRIOR_HOOK_HASHES = \[[^\]]*\];/, `const PRIOR_HOOK_HASHES = ["${hash}"];`),
    );
  });
  const r = JSON.parse(execFileSync(process.execPath, [cli2, "update", dir, "--json"], { encoding: "utf8" }));
  assert.equal(r.surfaces.hooks[rel], "refreshed");
  assert.match(fs.readFileSync(path.join(dir, rel), "utf8"), /a newer shipped hook/);
});

// The gap B003 was filed for: the durability set was proved in one project and never
// shipped, so a project that already existed had none of it. update is the only way it
// reaches those projects.
test("update carries the durability hooks into a project that has none", () => {
  const dir = project();
  const stripped = [".factory/hooks/board-commit.mjs", ".factory/hooks/context-recovery.mjs", ".githooks/commit-msg"];
  for (const rel of stripped) fs.rmSync(path.join(dir, rel));
  fs.rmSync(path.join(dir, ".factory/agents"), { recursive: true });
  const file = path.join(dir, ".claude/settings.json");
  fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "echo mine" }] }] } }, null, 2) + "\n");

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  for (const rel of stripped) {
    assert.equal(r.data.surfaces.hooks[rel], "refreshed", rel);
    assert.ok(fs.existsSync(path.join(dir, rel)), `missing ${rel}`);
  }
  assert.ok(fs.statSync(path.join(dir, ".githooks/commit-msg")).mode & 0o111, "and git can run it");
  assert.ok(fs.statSync(path.join(dir, ".factory/agents")).isDirectory(), "the agent home comes back too");

  const after = JSON.parse(fs.readFileSync(file, "utf8"));
  const commands = [...after.hooks.Stop, ...after.hooks.SessionStart].flatMap((e) => e.hooks.map((h) => h.command));
  assert.ok(commands.some((c) => c.includes("board-commit.mjs")), "the board hook is registered");
  assert.ok(commands.some((c) => c.includes("context-recovery.mjs")), "so is the recovery hook");
  assert.ok(commands.includes("echo mine"), "and the project's own entry survives");
});

// update made the agent home with mkdir and nothing else, so git - which carries files, not
// directories - did not have it, and it was gone from the next clone. create and init get it
// right only because they copy the template's .gitkeep.
test("update gives the agent home the .gitkeep that makes a clone keep it", () => {
  const dir = project();
  fs.rmSync(path.join(dir, ".factory/agents"), { recursive: true });
  json(["update", dir]);
  assert.ok(fs.existsSync(path.join(dir, ".factory/agents/.gitkeep")));

  gitRepo(dir);
  execFileSync("git", ["commit", "-qm", "C001 initial"], { cwd: dir });
  const clone = path.join(tmp(), "clone");
  execFileSync("git", ["clone", "-q", dir, clone], { stdio: "pipe" });
  assert.ok(fs.statSync(path.join(clone, ".factory/agents")).isDirectory(), "agent start needs a home here too");
});

test("update points git at the hooks, and leaves a hooksPath the project chose", () => {
  const mine = project();
  gitRepo(mine);
  assert.equal(json(["update", mine]).data.surfaces.gitHooks, "enabled");
  assert.equal(
    execFileSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: mine, encoding: "utf8" }).trim(),
    ".githooks",
  );
  // Running it twice is not a change.
  assert.equal(json(["update", mine]).data.surfaces.gitHooks, "already-current");

  const theirs = project();
  gitRepo(theirs);
  execFileSync("git", ["config", "--local", "core.hooksPath", ".husky"], { cwd: theirs });
  assert.equal(json(["update", theirs]).data.surfaces.gitHooks, "kept-yours");
  assert.equal(
    execFileSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: theirs, encoding: "utf8" }).trim(),
    ".husky",
  );
});

test("create ships the git hooks and says how to reach them", () => {
  const dir = path.join(tmp(), "app");
  const r = json(["create", dir]);
  // A directory that is not a repository yet cannot have core.hooksPath set, and a hook
  // nothing points at is a hook that silently never runs. So create says so.
  assert.equal(r.data.gitHooks, "pending");
  assert.match(run(["create", path.join(tmp(), "b")]).stdout, /git config core\.hooksPath \.githooks/);
});

test("init points an adopted repository at the git hooks", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "README.md"), "# mine\n");
  gitRepo(dir);
  const r = json(["init", dir]);
  assert.equal(r.data.gitHooks, "enabled");
  assert.ok(fs.existsSync(path.join(dir, ".githooks/commit-msg")));
  assert.equal(
    execFileSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: dir, encoding: "utf8" }).trim(),
    ".githooks",
  );
});

// C026: the board's text is project history and is tracked. What stays out is transient,
// private or regenerable. Asserted through git itself, because a rule that reads right and
// matches nothing is the whole failure mode here.
test("the shipped gitignore tracks the board's text and excludes only state, credentials and images", () => {
  const dir = project();
  gitRepo(dir);
  const ignored = (rel) =>
    spawnSync("git", ["check-ignore", "-q", rel], { cwd: dir }).status === 0;

  for (const rel of [
    ".factory/tickets/todo/F001-x.md",
    ".factory/milestones/M1-x.md",
    ".factory/memory.md",
    ".factory/plans/a-plan.md",
    ".factory/artifacts/verify-report.md",
    ".factory/agents/checker.md",
    ".factory/hooks/board-commit.mjs",
    ".githooks/commit-msg",
  ]) {
    assert.ok(!ignored(rel), `${rel} is project history and must be tracked`);
  }
  for (const rel of [
    ".factory/state/next.json",
    ".factory/credentials.md",
    ".factory/artifacts/design/home.png",
    ".factory/artifacts/shot.jpg",
    ".factory/artifacts/deck.pptx",
  ]) {
    assert.ok(ignored(rel), `${rel} must stay out`);
  }
});

test("update keeps an edited hook and reports it", () => {
  const dir = project();
  const hookFile = path.join(dir, ".factory/hooks/claude.mjs");
  fs.writeFileSync(hookFile, "// mine now\n");
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.hooks[".factory/hooks/claude.mjs"], "kept-yours");
  assert.ok(r.data.kept.includes(".factory/hooks/claude.mjs"), "and it is named in the report");
  assert.equal(fs.readFileSync(hookFile, "utf8"), "// mine now\n");
});

// The layout before version 13: the stop hook at .claude/hooks/keep-going.mjs, registered
// there, and no engine. update has to move such a project over whole - the new files in, the
// old file out, the Stop entry repointed rather than doubled - or the project runs two stop
// hooks at once, or none.
function oldLayout(dir) {
  const old = path.join(dir, ".claude/hooks/keep-going.mjs");
  fs.mkdirSync(path.dirname(old), { recursive: true });
  fs.copyFileSync(path.join(path.dirname(CLI), "../test/fixtures/keep-going-v12.mjs"), old);
  fs.rmSync(path.join(dir, ".factory/hooks/engine.mjs"));
  fs.rmSync(path.join(dir, ".factory/hooks/claude.mjs"));
  const file = path.join(dir, ".claude/settings.json");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(".factory/hooks/claude.mjs", ".claude/hooks/keep-going.mjs"));
  return dir;
}

test("update moves a project on the old stop hook to the engine and retires the old file", () => {
  const dir = oldLayout(project());
  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  assert.equal(r.data.surfaces.hooks[".factory/hooks/engine.mjs"], "refreshed");
  assert.equal(r.data.surfaces.hooks[".factory/hooks/claude.mjs"], "refreshed");
  assert.equal(r.data.surfaces.hooks[".claude/hooks/keep-going.mjs"], "retired");
  assert.deepEqual(r.data.retired, [".claude/hooks/keep-going.mjs"]);
  assert.ok(!fs.existsSync(path.join(dir, ".claude/hooks/keep-going.mjs")), "the old file is gone");
  assert.ok(fs.existsSync(path.join(dir, ".factory/hooks/engine.mjs")));

  const settings = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  const stop = settings.hooks.Stop.flatMap((e) => e.hooks.map((h) => h.command));
  assert.equal(stop.filter((c) => c.includes("claude.mjs")).length, 1, "one entry for the new hook");
  assert.ok(!stop.some((c) => c.includes("keep-going")), "and none for the retired one");
  assert.equal(hook(dir), null, "an empty board: the new hook is quiet");
  json(["ticket", "new", "Open work"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "and it pushes once there is work");

  assert.equal(json(["update", dir]).data.updated, false, "a second update finds nothing to do");
});

test("update keeps an edited old stop hook and says so", () => {
  const dir = oldLayout(project());
  fs.appendFileSync(path.join(dir, ".claude/hooks/keep-going.mjs"), "\n// mine\n");
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.hooks[".claude/hooks/keep-going.mjs"], "kept-yours");
  assert.ok(r.data.kept.includes(".claude/hooks/keep-going.mjs"));
  assert.ok(fs.existsSync(path.join(dir, ".claude/hooks/keep-going.mjs")));
});

test("uninstall takes the retired stop hook out too", () => {
  const dir = oldLayout(project());
  json(["uninstall", dir, "--force"]);
  assert.ok(!fs.existsSync(path.join(dir, ".claude")), "nothing of the harness is left under .claude");
  assert.ok(!fs.existsSync(path.join(dir, ".factory")));
});

// The layout through version 30: codex.mjs imported codex-lavish.mjs, which held a Codex stop
// open for a Lavish review. F078 retired it with Lavish. update takes the helper and the import
// out together, and touches nothing the project wrote.
function lavishLayout(dir) {
  const fixtures = path.join(path.dirname(CLI), "../test/fixtures");
  fs.copyFileSync(path.join(fixtures, "codex-lavish-v30.mjs"), path.join(dir, ".factory/hooks/codex-lavish.mjs"));
  fs.copyFileSync(path.join(fixtures, "codex-v30.mjs"), path.join(dir, ".factory/hooks/codex.mjs"));
  return dir;
}

function codexStopRuns(dir) {
  try {
    execFileSync(process.execPath, [path.join(dir, ".factory/hooks/codex.mjs")], {
      cwd: dir, env: cleanEnv(), stdio: ["pipe", "pipe", "pipe"],
      input: JSON.stringify({ session_id: "cx", cwd: dir, hook_event_name: "Stop", transcript_path: path.join(dir, "none.jsonl") }),
    });
    return true;
  } catch {
    return false;
  }
}

test("F078: update removes the Codex Lavish hook and its import, and leaves the project's own hooks alone", () => {
  const dir = lavishLayout(project());
  const mine = path.join(dir, ".factory/hooks/mine.mjs");
  fs.writeFileSync(mine, "// the project's own hook\n");
  const codexHooks = path.join(dir, ".codex/hooks.json");
  const own = JSON.parse(fs.readFileSync(codexHooks, "utf8"));
  own.hooks.Stop.push({ hooks: [{ type: "command", command: "echo mine" }] });
  fs.writeFileSync(codexHooks, JSON.stringify(own, null, 2) + "\n");
  const ownText = fs.readFileSync(codexHooks, "utf8");

  const dry = json(["update", dir, "--dry-run"]);
  assert.deepEqual(dry.data.retired, [".factory/hooks/codex-lavish.mjs"], "a dry run names the removal");
  assert.ok(fs.existsSync(path.join(dir, ".factory/hooks/codex-lavish.mjs")), "and removes nothing");

  const text = run(["update", dir]).stdout;
  assert.match(text, /\.factory\/hooks\/codex-lavish\.mjs removed - plan-review uses Plannotator, which needs no hook/);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/hooks/codex-lavish.mjs")), "the old file is gone");
  assert.doesNotMatch(fs.readFileSync(path.join(dir, ".factory/hooks/codex.mjs"), "utf8"), /lavish/i, "and so is its import");
  assert.ok(codexStopRuns(dir), "the Codex stop hook runs without the file");
  assert.equal(fs.readFileSync(mine, "utf8"), "// the project's own hook\n", "the project's own hook file is untouched");
  assert.equal(fs.readFileSync(codexHooks, "utf8"), ownText, "the project's own Codex wiring is untouched");
  assert.equal(json(["update", dir]).data.updated, false, "a second update finds nothing to do");
});

test("F078: update keeps an edited Codex Lavish hook and says so", () => {
  const dir = lavishLayout(project());
  fs.appendFileSync(path.join(dir, ".factory/hooks/codex-lavish.mjs"), "\n// mine\n");
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.hooks[".factory/hooks/codex-lavish.mjs"], "kept-yours");
  assert.ok(r.data.kept.includes(".factory/hooks/codex-lavish.mjs"));
  assert.ok(fs.existsSync(path.join(dir, ".factory/hooks/codex-lavish.mjs")));
});

test("F078: update keeps the Codex Lavish hook that an edited codex.mjs still imports", () => {
  const dir = lavishLayout(project());
  fs.appendFileSync(path.join(dir, ".factory/hooks/codex.mjs"), "\n// mine\n");
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.hooks[".factory/hooks/codex.mjs"], "kept-yours");
  assert.equal(r.data.surfaces.hooks[".factory/hooks/codex-lavish.mjs"], "kept-yours", "the import of the project's hook still resolves");
  assert.ok(r.data.kept.includes(".factory/hooks/codex-lavish.mjs"));
  assert.ok(codexStopRuns(dir), "the project's edited Codex hook still runs");
});

test("update merges settings additively", () => {
  const dir = project();
  const file = path.join(dir, ".claude/settings.json");
  const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
  // the user replaced the factory's Stop entry with their own
  cfg.hooks.Stop = [{ hooks: [{ type: "command", command: "echo mine" }] }];
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");

  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.settings, "refreshed");
  const after = JSON.parse(fs.readFileSync(file, "utf8"));
  const commands = after.hooks.Stop.flatMap((e) => e.hooks.map((h) => h.command));
  assert.ok(commands.some((c) => c.includes("hooks/claude.mjs")), "the factory entry is back");
  assert.ok(commands.includes("echo mine"), "and the user's entry survives");
});

test("update reports an unparseable settings.json and leaves it", () => {
  const dir = project();
  const file = path.join(dir, ".claude/settings.json");
  fs.writeFileSync(file, "{not json");
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.settings, "kept-yours");
  assert.equal(fs.readFileSync(file, "utf8"), "{not json");
});

test("update refreshes an agreement that matches a prior shipped version", () => {
  const dir = project();
  const hash = sha256Of(strippedAgreementOf(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")));
  const cli2 = harnessCopy((h) => {
    const t = path.join(h, "templates/basic/AGENTS.md");
    fs.writeFileSync(t, fs.readFileSync(t, "utf8").replace("# Working Agreement", "# Working Agreement\n\nA newer shipped line."));
    const bin = path.join(h, "bin/factory.mjs");
    fs.writeFileSync(
      bin,
      fs.readFileSync(bin, "utf8").replace(/const PRIOR_AGREEMENT_HASHES = \[[^\]]*\];/s, `const PRIOR_AGREEMENT_HASHES = ["${hash}"];`),
    );
  });
  const r = JSON.parse(execFileSync(process.execPath, [cli2, "update", dir, "--json"], { encoding: "utf8" }));
  assert.equal(r.surfaces.agreement, "refreshed");
  const after = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(after, /A newer shipped line\./);
  assert.match(after, /- `grill` - /, "and the skills region is re-rendered");
});

test("update keeps an edited agreement and reports the divergence", () => {
  const dir = project();
  const file = path.join(dir, "AGENTS.md");
  fs.writeFileSync(
    file,
    fs.readFileSync(file, "utf8").replace("# Working Agreement", "# Working Agreement\n\nWe use pnpm here."),
  );
  const before = fs.readFileSync(file, "utf8");
  const r = json(["update", dir]);
  assert.equal(r.data.surfaces.agreement, "kept-yours");
  assert.match(r.data.divergence, /AGENTS\.md/);
  assert.equal(fs.readFileSync(file, "utf8"), before, "never overwritten");
});

test("version 11 upgrades the owned-work wait rule and preserves edited agreements", () => {
  const prior = fs.readFileSync(new URL("./fixtures/agreement-v11.md", import.meta.url), "utf8");
  const dir = project();
  const file = path.join(dir, "AGENTS.md");
  fs.writeFileSync(file, prior);
  const dry = json(["update", dir, "--dry-run"]);
  assert.equal(dry.data.surfaces.agreement, "refreshed");
  assert.equal(fs.readFileSync(file, "utf8"), prior);
  const updated = json(["update", dir]);
  assert.equal(updated.code, 0);
  assert.equal(updated.data.surfaces.agreement, "refreshed");
  const after = fs.readFileSync(file, "utf8");
  assert.match(after, /A child agent or a running command is work in progress/);
  assert.doesNotMatch(after, /then end the turn - once/);
  assert.match(fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8"), /@AGENTS.md/);
  assert.equal(json(["update", dir]).data.surfaces.agreement, "already-current");
  const custom = prior + "\nProject rule: keep our deployment manual.\n";
  fs.writeFileSync(file, custom);
  assert.equal(json(["update", dir]).data.surfaces.agreement, "kept-yours");
  assert.equal(fs.readFileSync(file, "utf8"), custom);
});

test("update re-chmods a shim that lost its exec bit", () => {
  const dir = project();
  fs.chmodSync(path.join(dir, "factory"), 0o644);
  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  assert.ok(fs.statSync(path.join(dir, "factory")).mode & 0o111, "executable again");
});

test("update on a current project calls every surface already-current", () => {
  const dir = project();
  const r = json(["update", dir]);
  assert.equal(r.data.updated, false);
  assert.equal(r.data.surfaces.cli, "already-current");
  assert.equal(r.data.surfaces.skills, "already-current");
  assert.equal(r.data.surfaces.settings, "already-current");
  assert.equal(r.data.surfaces.agreement, "already-current");
  assert.equal(r.data.surfaces.hooks[".factory/hooks/claude.mjs"], "already-current");
});

// ─────────────────────────────────────────── waiting on a person

// `blocked-by` can only name another ticket, so a real human dependency - a credential,
// an account, a product decision - had nowhere to live. The agent expressed it by ending
// its turn with an explanation, and the stop hook fought it, because from the board's
// point of view nothing was in the way. Both were behaving correctly.
test("a ticket can wait on the user, and next stops instead of handing it out", () => {
  const dir = project();
  json(["ticket", "new", "Needs a token"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement");

  json(["ticket", "wait", "F001", "an admin token from /settings/api-tokens"], { cwd: dir });
  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "stop", "nothing here is the agent's to take");
  assert.match(next.reason, /F001 waits on you: an admin token/);
  assert.deepEqual(next.waiting, [{ item: "F001", on: "an admin token from /settings/api-tokens" }]);
});

// A flag nothing clears parks work forever, so the move that answers the wait clears it.
test("moving a waiting ticket clears what it waited on", () => {
  const dir = project();
  json(["ticket", "new", "Needs a token"], { cwd: dir });
  json(["ticket", "wait", "F001", "a token"], { cwd: dir });
  const moved = json(["ticket", "move", "F001", "in-progress"], { cwd: dir }).data;
  assert.equal(moved.waitingOnCleared, "a token");
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement", "and it is work again");

  json(["ticket", "wait", "F001", "--clear"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement");
});

// The whole point is that the stop hook can now tell a real human dependency from an
// agent talking itself out of work, without reading a word of prose.
test("the stop hook lets the turn end once the wait is on the ticket", () => {
  const dir = project();
  json(["ticket", "new", "Needs a token"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "unrecorded, the stop is refused");

  json(["ticket", "wait", "F001", "an admin token"], { cwd: dir });
  assert.notEqual(hook(dir)?.decision, "block", "recorded, the stop is legitimate");
});

// It said this while a ticket on the same board said the opposite.
test("next never claims nothing waits on the user while something does", () => {
  const dir = project();
  json(["ticket", "new", "Parked"], { cwd: dir });
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F002", "in-review"], { cwd: dir });
  assert.match(json(["next"], { cwd: dir }).data.hint, /Nothing on this board waits on the user/);

  json(["ticket", "wait", "F001", "a decision"], { cwd: dir });
  const hint = json(["next"], { cwd: dir }).data.hint;
  assert.ok(!/Nothing on this board waits on the user/.test(hint));
  assert.match(hint, /F001 waits on the user; F002 does not/);
});

// ─────────────────────────────────────────── an order that binds

// A ticket carrying "sequence this after B053" in its body, with blocked-by empty, is how
// an agent talks itself out of buildable work: it wrote the note, then obeyed it. next
// reads the field and never the prose, so the contradiction is reported where it is seen.
test("next reports a body that claims an order the field does not", () => {
  const dir = project();
  json(["ticket", "new", "First"], { cwd: dir });
  json(["ticket", "new", "Second"], { cwd: dir });
  const file = path.join(dir, ".factory/tickets/todo/F002-second.md");
  fs.appendFileSync(file, "\nSequence it after F001, for the same reason those are sequenced.\n");
  json(["ticket", "move", "F001", "done"], { cwd: dir });

  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.item, "F002");
  assert.deepEqual(next.ordering.names, ["F001"]);
  assert.match(next.ordering.message, /Prose blocks nobody/);
  assert.match(next.ordering.message, /ticket block F002 F001/);

  // and the fix the message names actually works
  json(["ticket", "block", "F002", "F001"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.ordering, undefined);
});

test("an ordinary body is not reported as an order", () => {
  const dir = project();
  json(["ticket", "new", "First"], { cwd: dir });
  fs.appendFileSync(path.join(dir, ".factory/tickets/todo/F001-first.md"), "\nThe cache is read before the database.\n");
  assert.equal(json(["next"], { cwd: dir }).data.ordering, undefined);
});

// ─────────────────────────────────────────── how the agent speaks

test("a new project ships the output style and asks Claude Code for it", () => {
  const dir = project();
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.equal(cfg.outputStyle, "simple-english");
  assert.ok(fs.existsSync(path.join(dir, ".claude/output-styles/simple-english.md")));
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /Simplified Technical English/);
});

test("the output style is refreshed like a hook, and an edited one is kept", () => {
  const dir = project();
  const rel = ".claude/output-styles/simple-english.md";
  fs.writeFileSync(path.join(dir, rel), "mine\n");
  const first = json(["update", dir]).data;
  assert.equal(first.surfaces.outputStyles[rel], "kept-yours");
  assert.equal(fs.readFileSync(path.join(dir, rel), "utf8"), "mine\n");

  fs.rmSync(path.join(dir, rel));
  const second = json(["update", dir]).data;
  assert.equal(second.surfaces.outputStyles[rel], "refreshed");
  assert.ok(fs.existsSync(path.join(dir, rel)));
});

test("a project that chose its own output style keeps it", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".claude"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude/settings.json"), '{"outputStyle":"mine"}\n');
  json(["init", dir]);
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.equal(cfg.outputStyle, "mine", "their choice is how this is turned off");
});

// ─────────────────────────────────────────── what a project still teaches

// The scan used to read memory and open tickets only. A README step and a script header
// are what an agent actually reads when it looks for how to do something, which is how a
// tool nobody sanctions kept getting used.
test("the scan reads the project's own files, not just the board", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir]);
  execFileSync("git", ["init", "-q", "."], { cwd: dir });
  fs.writeFileSync(path.join(dir, "README.md"), "Run `av inject -- pnpm verify` to check staging.\n");
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/verify.ts"), "// av inject -- pnpm verify\n");
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const found = json(["skills", "drift", "--project", dir]).data.drift[0];
  assert.ok(found.lingering.includes("README.md"), found.lingering?.join(", "));
  assert.ok(found.lingering.includes("src/verify.ts"));
  assert.ok(!found.lingering.some((f) => f.startsWith(".claude/skills/")), "not a skill's own files");
  assert.ok(!found.lingering.includes("AGENTS.md"), "nor the agreement the harness owns");

  // Naming the files is not fixing them, so it hands over something that can.
  assert.match(found.reconcile, /Done when:/);
  assert.match(found.reconcile, /README\.md, src\/verify\.ts/);
  assert.match(found.reconcile, /not as the boundary/, "or it fixes the two named and misses the third");
  assert.match(found.reconcile, /do not invent one/, "and does not make up a replacement");
});

// Turning a skill off is still the moment worth reporting at, even though the scan no
// longer depends on it.
test("disable reports drift at the moment the skill goes", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir, "--with", "review-gates"]);
  const r = json(["skills", "disable", "review-gates", "--project", dir]).data;
  assert.equal(r.lingering, undefined, "review-gates names no tool, so there is nothing to drift from");
  assert.equal(r.reconcile, undefined);
});

// The push used to be free to ignore once: stop_hook_active let every stop inside a
// continuation pass, so the pattern "stop, get pushed, do a little, stop again" was never
// challenged a second time. Then a stop that moved the board passed, so one push bought one
// ticket move (audit H1). Now a stop passes only when next has nothing left to build.
test("a stop inside a continuation is pushed while work is left, moved board or not", () => {
  const dir = project();
  json(["ticket", "new", "Real work"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "the first stop is pushed");

  const again = hook(dir, { stop_hook_active: true });
  assert.equal(again?.decision, "block", "and so is the same stop again");

  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  json(["ticket", "new", "More"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(hook(dir, { stop_hook_active: true })?.decision, "block", "F002 is still buildable");

  json(["ticket", "move", "F002", "done"], { cwd: dir });
  assert.equal(hook(dir, { stop_hook_active: true }), null, "nothing left to build: the stop passes");
});

// A hook that spends its whole budget pushing an agent that cannot move is a session the
// user never gets back, so the budget still has to run out.
test("the continuation budget still runs out inside a continuation", () => {
  const dir = project();
  json(["ticket", "new", "Stuck"], { cwd: dir });
  for (let i = 0; i < 8; i++) hook(dir, { stop_hook_active: true });
  const r = hook(dir, { stop_hook_active: true });
  assert.notEqual(r?.decision, "block", "the fuse blows and the turn is handed back");
});

// A skill the agreement leans on is not a choice, so a project adopted before the harness
// shipped one would read an agreement naming a folder that is not there - the stale-install
// failure. An optional skill that is absent is one the user turned off, and stays off.
test("update installs a required skill the project never had, and leaves an optional one off", () => {
  const dir = project();
  fs.rmSync(path.join(dir, ".claude/skills/simple-english"), { recursive: true, force: true });
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")), "optional, never asked for");

  const r = json(["update", dir]).data;
  assert.ok(r.skills.includes("simple-english"), r.skills?.join(", "));
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/simple-english/SKILL.md")));
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")), "and the optional one stays off");
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /Simplified Technical English/);
  assert.deepEqual(json(["next"], { cwd: dir }).data.stale, undefined, "and nothing is stale after");
});

// A repo that vendors the harness carries the whole RETIRED record, so it names every
// retired tool by design. Matching by content catches it under any filename.
test("drift never reports a copy of the CLI as drift", () => {
  const dir = path.join(tmp(), "app");
  json(["create", dir]);
  execFileSync("git", ["init", "-q", "."], { cwd: dir });
  fs.mkdirSync(path.join(dir, "resources/harness/bin"), { recursive: true });
  fs.copyFileSync(CLI, path.join(dir, "resources/harness/bin/factory.mjs"));
  fs.writeFileSync(path.join(dir, "README.md"), "Run `av inject -- pnpm verify`.\n");
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const found = json(["skills", "drift", "--project", dir]).data.drift[0];
  assert.deepEqual(found.lingering, ["README.md"], "the vendored CLI is the reporter, not the drift");
});

// The exit handler runs after the finally-release has already let the next writer in, so
// without an owner guard it deletes *their* lock and two processes allocate the same id.
// 24 writers, because the window is small and one round of 8 can miss it.
test("parallel writers never share an id, however many there are", async () => {
  const dir = project();
  const runs = await Promise.all(
    Array.from({ length: 24 }, (_, i) =>
      new Promise((resolve) =>
        execFile(process.execPath, [CLI, "ticket", "new", `Racer ${i}`, "--json"], { cwd: dir }, (err, stdout) =>
          resolve({ err, stdout }),
        ),
      ),
    ),
  );
  for (const r of runs) assert.equal(r.err, null, String(r.err).slice(0, 200));
  const ids = runs.map((r) => JSON.parse(r.stdout).item);
  assert.equal(new Set(ids).size, 24, "every writer got its own id");
  assert.equal(json(["ticket", "list"], { cwd: dir }).data.count, 24, "and the board reads back whole");
});

// ─────────────────────────────────────────── statuses off the flow

// Deleting the file was the only way to drop work, and that destroys the record of
// deciding to drop it - which is the part worth keeping.
test("a cancelled ticket leaves the queue and stays on the board", () => {
  const dir = project();
  json(["ticket", "new", "Not wanted"], { cwd: dir });
  json(["ticket", "new", "Wanted"], { cwd: dir });

  const moved = json(["ticket", "move", "F001", "cancelled"], { cwd: dir });
  assert.equal(moved.code, 0);
  assert.equal(moved.data.to, "cancelled");
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/cancelled/F001-not-wanted.md")), "the file is still there");

  assert.equal(json(["next"], { cwd: dir }).data.item, "F002", "next walks past it");
  assert.equal(json(["ticket", "list", "--status", "cancelled"], { cwd: dir }).data.count, 1, "and it is searchable");
  assert.equal(json(["ticket", "show", "F001"], { cwd: dir }).data.status, "cancelled");
});

test("blocked is open work next never hands out", () => {
  const dir = project();
  json(["ticket", "new", "Needs the vendor"], { cwd: dir });
  json(["ticket", "move", "F001", "blocked"], { cwd: dir });

  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  assert.deepEqual(next.blockedExternally, ["F001"]);
  assert.match(next.reason, /F001 is blocked on something outside this board/);
  assert.equal(next.open, 1, "it is still open work - it just cannot move");

  json(["ticket", "move", "F001", "todo"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001", "and it comes back when the outside change lands");
});

test("a cancelled ticket is in neither the open count nor the done count", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "move", "F001", "cancelled"], { cwd: dir });
  const n = json(["next"], { cwd: dir }).data;
  assert.equal(n.open, 1);
  assert.equal(n.done, 0);
  assert.equal(n.cancelled, 1);
});

test("move names every status it will take", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  const r = json(["ticket", "move", "F001", "abandoned"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "bad-status");
  assert.match(r.data.error.message, /cancelled/);
  assert.match(r.data.error.message, /blocked/);
});

// A cancelled blocker never reaches done/, so anything ordered behind it is parked for
// good. Silence there is how a board quietly stops having any buildable work.
test("cancelling names the tickets it strands", () => {
  const dir = project();
  json(["ticket", "new", "Base"], { cwd: dir });
  json(["ticket", "new", "Behind it", "--blocked-by", "F001"], { cwd: dir });

  const moved = json(["ticket", "move", "F001", "cancelled"], { cwd: dir }).data;
  assert.deepEqual(moved.blocking, ["F002"]);
  assert.match(moved.hint, /never reaches done/);

  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  assert.deepEqual(next.cancelledBlockers, ["F001"]);
  assert.match(next.reason, /can never unblock/);

  json(["ticket", "block", "F002", "--clear"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F002", "and the named fix works");
});

test("help says which folders are the flow and which are off it", () => {
  const { data } = json(["help"]);
  assert.deepEqual(data.statuses, ["todo", "in-progress", "in-review", "done"]);
  assert.deepEqual(data.parkedStatuses, ["cancelled", "blocked"]);
  assert.match(json(["help", "ticket"]).data.detail, /cancelled\/ is work no longer wanted/);
});

// ─────────────────────────────────────────── who holds a ticket

// Measured on 2026-08-31: one session claimed a ticket and held it all day, and every
// other session's next kept handing that same ticket back, because nothing recorded it.
test("a ticket owned by a person leaves the agent's queue", () => {
  const dir = project();
  json(["ticket", "new", "Theirs"], { cwd: dir });
  json(["ticket", "new", "Mine"], { cwd: dir });
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-theirs.md"), "utf8"), /^owner: agent$/m);

  const owned = json(["ticket", "own", "F001", "Ali"], { cwd: dir });
  assert.equal(owned.code, 0);
  assert.equal(owned.data.owner, "Ali");
  assert.equal(json(["next"], { cwd: dir }).data.item, "F002", "next skips it");

  json(["ticket", "move", "F002", "done"], { cwd: dir });
  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "stop");
  assert.deepEqual(next.ownedElsewhere, [{ item: "F001", owner: "Ali" }]);
  assert.match(next.reason, /F001 belongs to Ali, not to you/);
});

test("--clear hands a ticket back to the agent", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "own", "F001", "Ali"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "stop");

  const back = json(["ticket", "own", "F001", "--clear"], { cwd: dir }).data;
  assert.equal(back.owner, "agent");
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001");
});

// The half of the 2026-08-31 stall the board can fix: a session that claims work under
// its own name keeps it, and nobody else is handed it.
test("a session that claims a ticket still gets it back, and only it", () => {
  const dir = project();
  json(["ticket", "new", "Claimed"], { cwd: dir });
  json(["ticket", "own", "F001", "session-a"], { cwd: dir });

  assert.equal(json(["next", "--as", "session-a"], { cwd: dir }).data.item, "F001");
  assert.equal(json(["next", "--as", "session-b"], { cwd: dir }).data.action, "stop");
  assert.equal(json(["next"], { cwd: dir }).data.action, "stop");
  assert.match(json(["next"], { cwd: dir }).data.hint, /next --as <your name>/);
});

test("a ticket can be filed for somebody else at birth, and found again by owner", () => {
  const dir = project();
  const made = json(["ticket", "new", "For Ali", "--owner", "Ali"], { cwd: dir });
  assert.equal(made.data.owner, "Ali");
  json(["ticket", "new", "For the agent"], { cwd: dir });

  assert.equal(json(["next"], { cwd: dir }).data.item, "F002");
  assert.equal(json(["ticket", "list", "--owner", "Ali"], { cwd: dir }).data.count, 1);
  assert.equal(json(["ticket", "list", "--owner", "agent"], { cwd: dir }).data.count, 1);
  assert.match(run(["ticket", "list"], { cwd: dir }).stdout, /F001.*\(Ali\)/);
});

test("next carries the owner of what it hands out", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.owner, "agent");
});

// ─────────────────────────────────────────── a milestone's required outcomes

// "every ticket in done/" made a milestone permanently unfinishable the moment one of
// its tickets was cancelled or handed to a person.
test("cancelled and person-owned tickets do not hold a milestone open", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["One", "Dropped", "Ali's"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F002", "cancelled"], { cwd: dir });
  json(["ticket", "own", "F003", "Ali"], { cwd: dir });

  const done = json(["ticket", "move", "F001", "done"], { cwd: dir }).data;
  assert.equal(done.milestoneComplete, "M1");
  assert.deepEqual(done.milestoneStanding.required, ["F001"]);
  assert.deepEqual(done.milestoneStanding.excused.map((e) => e.item).sort(), ["F002", "F003"]);
  assert.equal(json(["milestone", "list"], { cwd: dir }).data.milestones[0].standing.complete, true);
});

test("a milestone names the tickets it will not ship without", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["Core", "Nice to have"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });

  const set = json(["milestone", "requires", "M1", "F001"], { cwd: dir });
  assert.equal(set.code, 0);
  assert.deepEqual(set.data.requires, ["F001"]);
  assert.match(fs.readFileSync(path.join(dir, ".factory/milestones/M1-first-release.md"), "utf8"), /^requires: \[F001\]$/m);

  const done = json(["ticket", "move", "F001", "done"], { cwd: dir }).data;
  assert.equal(done.milestoneComplete, "M1", "F002 is welcome, not required");
  assert.match(done.hint, /every ticket M1 requires is in done/);

  const show = json(["milestone", "show", "M1"], { cwd: dir }).data;
  assert.deepEqual(show.requires, ["F001"]);
  assert.equal(show.standing.complete, true);
  assert.deepEqual(show.standing.excused.map((e) => e.item), ["F002"]);
});

test("milestone requires refuses a ticket that is not in it, and --clear puts it back", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "In it", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Elsewhere"], { cwd: dir });

  assert.equal(json(["milestone", "requires", "M1", "F999"], { cwd: dir }).data.error.code, "no-such-ticket");
  assert.equal(json(["milestone", "requires", "M1", "F002"], { cwd: dir }).data.error.code, "wrong-milestone");

  json(["milestone", "requires", "M1", "F001"], { cwd: dir });
  const cleared = json(["milestone", "requires", "M1", "--clear"], { cwd: dir }).data;
  assert.deepEqual(cleared.requires, []);
  assert.equal(json(["milestone", "show", "M1"], { cwd: dir }).data.standing.declared, false);
});

test("milestone show says what is still outstanding", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Two", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });

  const { data } = json(["milestone", "show", "M1"], { cwd: dir });
  assert.equal(data.standing.complete, false);
  assert.deepEqual(data.standing.outstanding, [{ item: "F002", status: "todo", owner: "agent" }]);
  assert.match(run(["milestone", "show", "M1"], { cwd: dir }).stdout, /still outstanding: F002 \(todo\)/);
});

// `requires:` exists to stop one cancelled or handed-over ticket stranding a milestone for
// good. Naming a ticket in it used to put that trap straight back.
test("a named requirement that is cancelled or handed to a person still does not strand the milestone", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["Core", "Dropped", "Ali's"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  json(["milestone", "requires", "M1", "F001", "F002", "F003"], { cwd: dir });

  // Said where it happens: the milestone by name, and the command that repairs it.
  const cancelled = json(["ticket", "move", "F002", "cancelled"], { cwd: dir });
  assert.deepEqual(cancelled.data.excusedFrom, ["M1"]);
  const owned = json(["ticket", "own", "F003", "Ali"], { cwd: dir });
  assert.deepEqual(owned.data.excusedFrom, ["M1"]);
  assert.match(run(["ticket", "own", "F003", "Ali"], { cwd: dir }).stdout, /M1 requires F003.*factory milestone requires M1 <ids>/s);

  const done = json(["ticket", "move", "F001", "done"], { cwd: dir }).data;
  assert.equal(done.milestoneComplete, "M1");
  assert.deepEqual(done.milestoneStanding.required, ["F001"]);
  assert.deepEqual(done.milestoneStanding.stranded.map((s) => s.item).sort(), ["F002", "F003"]);
  assert.equal(json(["milestone", "show", "M1"], { cwd: dir }).data.standing.complete, true);
});

// Three false-report bugs were fixed here in one day. This hint claimed a done/ folder that
// anybody looking at the board could see was not full.
test("a milestone completed with excused work never claims every ticket is in done/", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  for (const t of ["Core", "Dropped"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F002", "cancelled"], { cwd: dir });

  const hint = json(["ticket", "move", "F001", "done"], { cwd: dir }).data.hint;
  assert.match(hint, /every ticket in it, less what is cancelled or owned by a person, is in done\//);
  assert.doesNotMatch(hint, /every ticket in it is in done\//);
});

test("a milestone held open only by a ghost requirement prints no empty outstanding list", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["ticket", "new", "One", "--milestone", "M1"], { cwd: dir });
  json(["milestone", "requires", "M1", "F001"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const file = path.join(dir, ".factory/milestones/M1-first.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: [F001]", "requires: [F001, F404]"));

  const shown = run(["milestone", "show", "M1"], { cwd: dir }).stdout;
  assert.equal(json(["milestone", "show", "M1"], { cwd: dir }).data.standing.complete, false);
  assert.doesNotMatch(shown, /still outstanding:\s*$/m);
  assert.match(shown, /requires F404, which is not on the board at all/);
});

// `milestone requires` refuses this with wrong-milestone; a hand-edited `requires:` used to
// report the ticket as absent, which it is not.
test("a required ticket that sits in another milestone is reported as elsewhere, not as absent", () => {
  const dir = project();
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  json(["ticket", "new", "Mine", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "new", "Theirs", "--milestone", "M2"], { cwd: dir });
  const file = path.join(dir, ".factory/milestones/M1-first.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: []", "requires: [F001, F002]"));

  const { data } = json(["milestone", "show", "M1"], { cwd: dir });
  assert.deepEqual(data.standing.elsewhere, [{ item: "F002", milestone: "M2" }]);
  const shown = run(["milestone", "show", "M1"], { cwd: dir }).stdout;
  assert.match(shown, /requires F002 \(in M2\), which is not in M1/);
  assert.doesNotMatch(shown, /not on the board at all/);
});

// ─────────────────────────────────────────── shape warnings, never refusals

test("a ticket four others wait on is called a hub, and still created", () => {
  const dir = project();
  json(["ticket", "new", "Foundation"], { cwd: dir });
  for (let i = 0; i < 3; i++) json(["ticket", "new", `Dependent ${i}`, "--blocked-by", "F001"], { cwd: dir });
  const fourth = json(["ticket", "new", "Dependent 3", "--blocked-by", "F001"], { cwd: dir });

  assert.equal(fourth.code, 0, "a warning is never a refusal");
  const hub = fourth.data.warnings.find((w) => w.kind === "hub");
  assert.equal(hub.item, "F001");
  assert.equal(hub.blocks.length, 4);
  assert.match(hub.message, /blocks 4 other tickets/);
  assert.match(run(["ticket", "new", "Dependent 4", "--blocked-by", "F001"], { cwd: dir }).stdout, /warning: F001 blocks 5/);
});

test("more than seven acceptance checks on one ticket is warned about when it is handed out", () => {
  const dir = project();
  json(["ticket", "new", "Everything"], { cwd: dir });
  const file = path.join(dir, ".factory/tickets/todo/F001-everything.md");
  const text = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, text.replace("- [ ] Another one", Array.from({ length: 8 }, (_, i) => `- [ ] Check ${i}`).join("\n")));

  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "implement", "a warning is never a refusal");
  const checks = next.warnings.find((w) => w.kind === "checks");
  assert.equal(checks.item, "F001");
  assert.equal(checks.checks, 9);
  assert.match(checks.message, /usually two/);
});

test("a milestone that is one long serial chain is named as one", () => {
  const dir = project();
  json(["milestone", "new", "Serial"], { cwd: dir });
  json(["ticket", "new", "Step 1", "--milestone", "M1"], { cwd: dir });
  for (let i = 2; i <= 4; i++)
    json(["ticket", "new", `Step ${i}`, "--milestone", "M1", "--blocked-by", `F00${i - 1}`], { cwd: dir });

  const chain = json(["next"], { cwd: dir }).data.warnings.find((w) => w.kind === "chain");
  assert.equal(chain.milestone, "M1");
  assert.deepEqual(chain.chain, ["F001", "F002", "F003", "F004"]);
  assert.match(chain.message, /one long serial chain/);
});

test("a healthy board is handed out without a word of warning", () => {
  const dir = project();
  json(["milestone", "new", "Wide"], { cwd: dir });
  for (const t of ["A", "B", "C"]) json(["ticket", "new", t, "--milestone", "M1"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.warnings, undefined);
  assert.equal(json(["ticket", "new", "D", "--milestone", "M1"], { cwd: dir }).data.warnings, undefined);
});

// blocked-by written by hand can name a cycle; the chain walk must not disappear into it.
test("a cycle in blocked-by does not hang the shape check", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  json(["ticket", "block", "F001", "F002"], { cwd: dir });
  json(["ticket", "block", "F002", "F001"], { cwd: dir });
  const r = json(["next"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.action, "stop");
});

// The one board state a session could not read its way out of: every ticket waits on
// another that is also waiting, so counting the blockers says nothing.
test("a cycle in blocked-by is called a cycle, and next names the way out", () => {
  const dir = project();
  for (let i = 1; i <= 5; i++) json(["ticket", "new", `Step ${i}`], { cwd: dir });
  for (let i = 1; i <= 5; i++) json(["ticket", "block", `F00${i}`, `F00${(i % 5) + 1}`], { cwd: dir });

  const { data } = json(["next"], { cwd: dir });
  assert.equal(data.action, "stop");
  assert.equal(data.cycles.length, 1);
  assert.deepEqual([...data.cycles[0]].sort(), ["F001", "F002", "F003", "F004", "F005"]);
  assert.match(data.reason, /is a cycle: each waits on the next/);
  assert.match(data.reason, /factory ticket block <id> --clear/);
  assert.match(data.hint, /--clear on one ticket of the cycle/);

  json(["ticket", "block", "F001", "--clear"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001");
});

// ─────────────────────────────────────────── evidence

const today = () => new Date().toISOString().slice(0, 10);

// The files that prove a ticket, named in the ticket itself, so a person can open the proof.
test("ticket evidence writes a dated line into the ticket's Evidence section", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/report.md"), "findings\n");

  const r = json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "blind verification, round 1"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.added, true);
  const text = fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8");
  assert.ok(text.includes(`## Evidence\n\n- ${today()} .factory/artifacts/report.md - blind verification, round 1\n`), text);
  assert.match(run(["ticket", "evidence", "F001", ".factory/artifacts/report.md"], { cwd: dir }).stdout, /already lists/);
});

test("ticket evidence refuses a path that does not exist", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  const r = json(["ticket", "evidence", "F001", ".factory/artifacts/nope.md"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "no-such-file");
  assert.ok(!fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8").includes("## Evidence"));
});

test("ticket evidence never lists the same path twice", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/report.md"), "findings\n");
  json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "first"], { cwd: dir });
  const again = json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "second"], { cwd: dir });
  assert.equal(again.code, 0);
  assert.equal(again.data.added, false);
  assert.equal(again.data.evidence.length, 1);
  assert.equal(again.data.evidence[0].note, "first");
  const text = fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8");
  assert.equal(text.split(".factory/artifacts/report.md").length, 2, "one line");
});

// The id is a whole token in the file name: F001-rail.png and verify-F001.md, never F0011.
test("a move to in-review or done links the artifacts named with the ticket id, and never a near miss", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  const art = path.join(dir, ".factory/artifacts");
  fs.mkdirSync(path.join(art, "shots"), { recursive: true });
  for (const f of ["verify-F001.md", "F001-rail.png", "shots/f001-markdown-parity.png", "F0011-other.png", "verify-F0011.md", "unrelated.md"])
    fs.writeFileSync(path.join(art, f), "x\n");

  const review = json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  assert.deepEqual(review.data.evidenceLinked, [
    ".factory/artifacts/F001-rail.png",
    ".factory/artifacts/shots/f001-markdown-parity.png",
    ".factory/artifacts/verify-F001.md",
  ]);
  assert.match(run(["ticket", "move", "F001", "in-progress"], { cwd: dir }).stdout, /^(?!.*evidence linked)/s);
  assert.match(run(["ticket", "move", "F001", "in-review"], { cwd: dir }).stdout, /^(?!.*evidence linked)/s, "nothing is linked twice");
  assert.ok(run(["ticket", "show", "F001"], { cwd: dir }).stdout.includes(`## Evidence\n\n- ${today()} .factory/artifacts/F001-rail.png\n`));

  // A file taken after the review is linked on the move to done.
  fs.writeFileSync(path.join(art, "F001-after-review.log"), "x\n");
  const done = json(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.deepEqual(done.data.evidenceLinked, [".factory/artifacts/F001-after-review.log"]);
  assert.match(run(["ticket", "move", "F001", "done"], { cwd: dir }).stdout, /already in done/);

  const evidence = json(["ticket", "show", "F001"], { cwd: dir }).data.evidence;
  assert.deepEqual(evidence.map((e) => e.path).sort(), [
    ".factory/artifacts/F001-after-review.log",
    ".factory/artifacts/F001-rail.png",
    ".factory/artifacts/shots/f001-markdown-parity.png",
    ".factory/artifacts/verify-F001.md",
  ]);
  assert.ok(evidence.every((e) => e.note === ""), "an auto-linked file carries no note");
});

test("a move to in-progress links nothing", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-F001.md"), "x\n");
  const r = json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.equal(r.data.evidenceLinked, undefined);
  assert.deepEqual(json(["ticket", "show", "F001"], { cwd: dir }).data.evidence, []);
});

test("evidence the repository ignores is marked local only", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  gitRepo(dir);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F001-shot.png"), "png\n");
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-F001.md"), "findings\n");
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });

  const text = fs.readFileSync(path.join(dir, ".factory/tickets/in-review/F001-login.md"), "utf8");
  assert.ok(text.includes(`- ${today()} .factory/artifacts/F001-shot.png (local only)\n`), text);
  assert.ok(text.includes(`- ${today()} .factory/artifacts/verify-F001.md\n`), text);
  const evidence = json(["ticket", "show", "F001"], { cwd: dir }).data.evidence;
  assert.equal(evidence.find((e) => e.path.endsWith(".png")).local, true);
  assert.equal(evidence.find((e) => e.path.endsWith(".md")).local, false);
});

test("ticket show --json returns evidence as date, path, note and local", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/report.md"), "findings\n");
  json(["ticket", "evidence", "F001", ".factory/artifacts/report.md", "what it shows"], { cwd: dir });
  const shown = json(["ticket", "show", "F001"], { cwd: dir });
  assert.deepEqual(shown.data.evidence, [{ date: today(), path: ".factory/artifacts/report.md", note: "what it shows", local: false }]);
  assert.ok(shown.data.contents.includes("## Evidence"), "the text is the file as it is");
});

test("a milestone carries its evidence the same way", () => {
  const dir = project();
  json(["milestone", "new", "First release"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/verify-M1.md"), "findings\n");

  assert.equal(json(["milestone", "evidence", "M1", ".factory/artifacts/nope.md"], { cwd: dir }).data.error.code, "no-such-file");
  const r = json(["milestone", "evidence", "M1", ".factory/artifacts/verify-M1.md", "proof round 1"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(json(["milestone", "evidence", "M1", ".factory/artifacts/verify-M1.md"], { cwd: dir }).data.added, false);

  const text = fs.readFileSync(path.join(dir, ".factory/milestones/M1-first-release.md"), "utf8");
  assert.ok(text.includes(`## Evidence\n\n- ${today()} .factory/artifacts/verify-M1.md - proof round 1\n`), text);
  assert.deepEqual(json(["milestone", "show", "M1"], { cwd: dir }).data.evidence, [
    { date: today(), path: ".factory/artifacts/verify-M1.md", note: "proof round 1", local: false },
  ]);
});

test("help ticket and help milestone mention evidence", () => {
  for (const c of ["ticket", "milestone"]) {
    const { data } = json(["help", c]);
    assert.match(data.usage, new RegExp(`factory ${c} evidence <id> <path>`));
    assert.match(data.detail, /## Evidence/);
  }
});

test("update carries the evidence skills into an existing project and leaves the agreement alone", () => {
  const dir = project();
  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  fs.writeFileSync(path.join(dir, ".factory/version"), "7\n");
  for (const s of ["verify", "browser-qa", "harness-cli"])
    fs.writeFileSync(path.join(dir, `.claude/skills/${s}/SKILL.md`), `---\nname: ${s}\nharness: true\n---\n\nthe old text\n`);

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  assert.deepEqual([...r.data.skills].sort(), ["browser-qa", "harness-cli", "verify"]);
  assert.match(fs.readFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "utf8"), /## Evidence/);
  assert.match(fs.readFileSync(path.join(dir, ".claude/skills/browser-qa/SKILL.md"), "utf8"), /## Evidence/);
  assert.match(fs.readFileSync(path.join(dir, ".claude/skills/harness-cli/FORMATS.md"), "utf8"), /## Evidence/);
  assert.equal(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), agreement, "the agreement did not change");
  assert.equal(fs.readFileSync(path.join(dir, ".factory/version"), "utf8").trim(), VERSION);
});

// ─────────────────────────────────────────── cloud mode

// The harness on a machine with nobody at the keyboard. One switch in .factory/config, and
// what would have been said to the user goes out through .factory/state/outbox.jsonl.
function cloud(dir) {
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: cloud\n");
}

function outbox(dir) {
  const f = path.join(dir, ".factory/state/outbox.jsonl");
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
}

/** Run a PreToolUse hook the way Claude Code runs it, and give back its decision or null. */
function preToolUse(dir, script, tool_name, tool_input, extra = {}) {
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks", script)], {
    cwd: dir,
    encoding: "utf8",
    input: JSON.stringify({ session_id: "test", cwd: dir, hook_event_name: "PreToolUse", tool_name, tool_input, ...extra }),
  });
  return r.trim() ? JSON.parse(r).hookSpecificOutput : null;
}

test("create and init write mode: local, and help names the file and the modes", () => {
  const dir = project();
  assert.match(fs.readFileSync(path.join(dir, ".factory/config"), "utf8"), /^mode: local$/m);

  const adopted = tmp();
  json(["init", adopted]);
  assert.match(fs.readFileSync(path.join(adopted, ".factory/config"), "utf8"), /^mode: local$/m);

  const help = json(["help"], { cwd: dir });
  assert.equal(help.data.layout.config, ".factory/config");
  assert.deepEqual(help.data.modes.values, ["local", "cloud"]);
  assert.match(run(["help"], { cwd: dir }).stdout, /\.factory\/config holds the mode: `mode: local`.*`mode: cloud`.*Missing means local/);
  assert.match(json(["help", "ticket"]).data.usage, /ticket wait <id> "<what you need from the user> - default: <what you do>" \[--tried "<what you tried>"\] \[--to requester\|admin\]/);
});

test("in local mode wait, report and moves write nothing to the outbox", () => {
  const dir = project();
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["ticket", "wait", "F001", "an admin token"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  json(["report", "--ticket", "F001", "login", "works"], { cwd: dir });
  assert.deepEqual(outbox(dir), []);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/outbox.jsonl")));
});

test("in cloud mode ticket wait sends the question, to the admin for access words", () => {
  const dir = project();
  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["ticket", "new", "Deploy"], { cwd: dir });

  const r = json(["ticket", "wait", "F001", "which colour for the button"], { cwd: dir });
  assert.equal(r.data.to, "requester");
  assert.equal(r.data.outbox, ".factory/state/outbox.jsonl");
  assert.match(run(["ticket", "wait", "F001", "which colour"], { cwd: dir }).stdout, /sent to the requester through \.factory\/state\/outbox\.jsonl/);
  assert.equal(json(["ticket", "wait", "F002", "an API token for the staging environment"], { cwd: dir }).data.to, "admin");
  assert.equal(json(["ticket", "wait", "F002", "a decision"], { cwd: dir, }).data.to, "requester");
  assert.equal(json(["ticket", "wait", "F002", "a decision", "--to", "admin"], { cwd: dir }).data.to, "admin");
  assert.equal(json(["ticket", "wait", "F002", "a decision", "--to", "boss"], { cwd: dir }).code, 2, "--to takes two names only");
  json(["ticket", "wait", "F002", "--clear"], { cwd: dir });

  const lines = outbox(dir);
  assert.deepEqual(lines.map((l) => [l.kind, l.to, l.ticket, l.text]), [
    ["question", "requester", "F001", "which colour for the button"],
    ["question", "requester", "F001", "which colour"],
    ["question", "admin", "F002", "an API token for the staging environment"],
    ["question", "requester", "F002", "a decision"],
    ["question", "admin", "F002", "a decision"],
  ]);
  assert.ok(lines.every((l) => !Number.isNaN(Date.parse(l.at))), "every line is stamped");
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/todo/F001-login.md"), "utf8"), /^waiting-on: which colour$/m, "the ticket still records the wait");
});

test("in cloud mode report and the moves to in-review and done go to the outbox", () => {
  const dir = project();
  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.equal(json(["ticket", "move", "F001", "in-review"], { cwd: dir }).data.outbox, ".factory/state/outbox.jsonl");
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  const r = json(["report", "--ticket", "F001", "a login page", "You can sign in now", "Password reset comes next"], { cwd: dir });
  assert.equal(r.data.outbox, ".factory/state/outbox.jsonl");
  assert.match(run(["report", "a login page", "works"], { cwd: dir }).stdout, /sent through \.factory\/state\/outbox\.jsonl/);

  const lines = outbox(dir);
  assert.deepEqual(lines.slice(0, 3).map(({ at, ...rest }) => rest), [
    { kind: "status", ticket: "F001", title: "Login", from: "in-progress", to: "in-review" },
    { kind: "status", ticket: "F001", title: "Login", from: "in-review", to: "done" },
    { kind: "report", ticket: "F001", asked: "a login page", bullets: ["You can sign in now", "Password reset comes next"] },
  ]);
  assert.equal(lines.length, 4);
});

test("the question hook does nothing in local mode and refuses the tool in cloud mode", () => {
  const dir = project();
  const ask = { questions: [{ question: "Which colour for the button?", header: "Colour", options: [] }] };
  assert.equal(preToolUse(dir, "cloud-question.mjs", "AskUserQuestion", ask), null, "local: no decision");
  assert.deepEqual(outbox(dir), []);

  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  json(["next"], { cwd: dir });
  const r = preToolUse(dir, "cloud-question.mjs", "AskUserQuestion", ask);
  assert.equal(r.hookEventName, "PreToolUse");
  assert.equal(r.permissionDecision, "deny");
  assert.match(r.permissionDecisionReason, /\.\/factory ticket wait F001 "<the question>" --to requester/);
  const [line] = outbox(dir);
  assert.equal(line.kind, "question");
  assert.equal(line.to, "requester");
  assert.equal(line.ticket, "F001", "the ticket next last handed out");
  assert.equal(line.text, "Which colour for the button?");
  assert.equal(preToolUse(dir, "cloud-question.mjs", "AskUserQuestion", ask, { cwd: os.tmpdir() }), null, "outside a project: no decision");
});

test("the guard hook lets everything through in local mode and refuses the dangerous list in cloud mode", () => {
  const dir = project();
  gitRepo(dir);
  execFileSync("git", ["commit", "-qm", "F000 initial"], { cwd: dir, stdio: "pipe" });
  const bash = (command) => preToolUse(dir, "cloud-guard.mjs", "Bash", { command });
  assert.equal(bash("git push --force origin main"), null, "local: no decision");
  assert.equal(bash("DROP TABLE users"), null);
  assert.deepEqual(outbox(dir), []);

  cloud(dir);
  const refused = [
    "git push --force",
    "git push -f origin feature",
    "rm -rf /tmp/anything",
    "rm -rf ../sibling",
    "rm -rf ~/Library",
    "rm -rf $HOME/x",
    "sudo rm -fr /",
    "psql -c 'DROP TABLE users'",
    "psql -c 'drop database app'",
    "psql -c 'TRUNCATE sessions'",
    "terraform destroy -auto-approve",
    "npx sst remove",
    "npx sst deploy --stage prod",
    "npx sst deploy --stage=production",
  ];
  for (const command of refused) {
    const r = bash(command);
    assert.equal(r?.permissionDecision, "deny", `${command} must be refused`);
    assert.match(r.permissionDecisionReason, /Cloud mode refuses this command/);
  }
  const allowed = [
    // A push to main is allowed: the user decided the branch is recoverable and the factory
    // has to be able to ship unattended. 2026-09-05, .factory/memory.md.
    "git push origin main",
    "git push origin HEAD:master",
    "git push",
    "npm test && git push origin HEAD",
    "git push origin feature-x",
    "git push -u origin feature/menu-fix",
    "git status",
    "rm -rf dist",
    "rm -rf ./node_modules/.cache",
    "rm dist/bundle.js",
    "npm test",
    "npx sst deploy --stage staging",
    "echo production ready",
    "grep -r truncated src/",
  ];
  for (const command of allowed) assert.equal(bash(command), null, `${command} must pass`);

  const lines = outbox(dir);
  assert.deepEqual(lines.map((l) => l.command), refused);
  assert.ok(lines.every((l) => l.kind === "refused" && l.rule && Date.parse(l.at)));
});

test("a git push is allowed on any branch in cloud mode, and a force push is still refused", () => {
  const dir = project();
  gitRepo(dir);
  cloud(dir);
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  const bash = (command) => preToolUse(dir, "cloud-guard.mjs", "Bash", { command });
  git("commit", "-qm", "F000 initial");
  git("checkout", "-qb", "feature");
  assert.equal(bash("git push -u origin feature"), null);
  assert.equal(bash("git push"), null, "the current branch is feature");
  git("checkout", "-q", "main");
  // The user decided the factory may ship to main unattended: a branch is recoverable.
  // 2026-09-05, .factory/memory.md.
  assert.equal(bash("git push"), null, "on main too");
  assert.equal(bash("git push origin main"), null);
  // A force push still goes: it is the one that loses history.
  assert.equal(bash("git push --force origin main")?.permissionDecision, "deny");
  assert.equal(bash("git push -f")?.permissionDecision, "deny");
  // And the destructive rules are untouched.
  assert.equal(bash("psql -c 'DROP DATABASE app'")?.permissionDecision, "deny");
  assert.equal(bash("rm -rf ~/Library")?.permissionDecision, "deny");
});

test("the stop hooks behave the same in cloud mode", () => {
  const dir = project();
  gitRepo(dir);
  cloud(dir);
  json(["ticket", "new", "Login"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "keep-going still pushes the board");
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], { cwd: dir, encoding: "utf8" });
  assert.equal(r, "", "board-commit still says nothing on stdout");
  assert.match(execFileSync("git", ["log", "-1", "--format=%s"], { cwd: dir, encoding: "utf8" }), /^board: .*F001 new/, "and still commits the board");
  assert.deepEqual(outbox(dir), [], "and neither writes to the outbox");
});

test("update brings the cloud hooks, their registration and the agreement paragraph to an older project", () => {
  const dir = project();
  for (const h of ["cloud-question.mjs", "cloud-guard.mjs"]) fs.rmSync(path.join(dir, `.factory/hooks/${h}`));
  const settings = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  delete settings.hooks.PreToolUse;
  settings.hooks.Stop.push({ hooks: [{ type: "command", command: "echo mine" }] });
  fs.writeFileSync(path.join(dir, ".claude/settings.json"), JSON.stringify(settings, null, 2) + "\n");
  // The agreement as the harness shipped it before cloud mode, with its skills region intact.
  const agreement = fs.readFileSync(new URL("./fixtures/agreement-v11.md", import.meta.url), "utf8");
  const [before, after] = agreement.split(/`\.factory\/config` says which mode[\s\S]*?\n\n/);
  assert.ok(after, "the paragraph is in a fresh agreement");
  fs.writeFileSync(path.join(dir, "AGENTS.md"), before + after);
  fs.writeFileSync(path.join(dir, ".factory/version"), "9\n");

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  for (const h of ["cloud-question.mjs", "cloud-guard.mjs"]) {
    assert.ok(fs.existsSync(path.join(dir, `.factory/hooks/${h}`)), `${h} is back`);
    assert.equal(r.data.surfaces.hooks[`.factory/hooks/${h}`], "refreshed");
  }
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.deepEqual(cfg.hooks.PreToolUse.map((e) => e.matcher), ["AskUserQuestion", "Bash|Edit|MultiEdit|Write|NotebookEdit"]);
  assert.ok(cfg.hooks.PreToolUse[0].hooks[0].command.includes("cloud-question.mjs"));
  assert.ok(cfg.hooks.PreToolUse[1].hooks[0].command.includes("cloud-guard.mjs"));
  assert.ok(cfg.hooks.Stop.some((e) => e.hooks[0].command === "echo mine"), "their own hook survives");
  assert.equal(r.data.surfaces.agreement, "refreshed", "the prior hash is listed, so the old agreement is recognised as ours");
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /`\.factory\/config` sets the work mode\. `mode: local` means direct work with the user/);
  assert.equal(fs.readFileSync(path.join(dir, ".factory/version"), "utf8").trim(), VERSION);
});

// ─────────────────────────────────────────── F072: a slot for each parallel agent

test("slot take gives each live agent its own number, the same one again, and frees a dead one", () => {
  const a = project();
  const b = project();
  const slots = tmp();
  const as = (session, extra = {}) => ({ env: { FACTORY_SESSION: session, FACTORY_SLOT_DIR: slots, ...extra } });
  const take = (dir, session, ...args) => json(["slot", "take", ...args], { cwd: dir, ...as(session) });
  assert.equal(take(a, "s1").data.slot, 1);
  assert.equal(take(a, "s1").data.again, true, "the same session and name get the same slot");
  assert.equal(take(a, "s1").data.slot, 1);
  assert.equal(take(a, "s1", "--as", "agent-b").data.slot, 2, "a second agent under one session gets its own slot");
  assert.equal(take(b, "s2").data.slot, 3, "slots are for the machine, across projects");
  const list = json(["slot", "list"], { cwd: a, ...as("s1") }).data.slots;
  assert.deepEqual(list.map((r) => [r.slot, r.name, r.live]), [[1, "main", true], [2, "agent-b", true], [3, "main", true]]);
  // s2's heartbeat is 31 minutes old: its slot is free for the next caller.
  const old = new Date(Date.now() - 31 * 60_000);
  fs.utimesSync(path.join(b, ".factory/state/heartbeat/s2"), old, old);
  assert.equal(take(a, "s3").data.slot, 3, "a dead session's slot goes to the next caller");
  assert.deepEqual(json(["slot", "free", "--as", "agent-b"], { cwd: a, ...as("s1") }).data.freed, [2]);
  assert.equal(take(b, "s4").data.slot, 2, "a freed slot is taken again");
  const none = run(["slot", "take", "--json"], { cwd: a, env: { FACTORY_SLOT_DIR: slots } });
  assert.notEqual(none.code, 0);
  assert.match(none.stdout, /no-session/);
  assert.match(run(["help", "slot"]).stdout, /3000 \+ slot \* 10/);
});

test("slot take never gives a dead slot to two live agents that ask at once", async () => {
  const dir = project();
  for (let round = 0; round < 8; round++) {
    const slots = tmp();
    // Several dead slots give the race more places to happen.
    for (const n of [1, 2, 3]) fs.writeFileSync(path.join(slots, `${n}.json`), JSON.stringify({ root: dir, session: "dead", name: "main" }));
    const takes = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        new Promise((resolve) =>
          execFile(process.execPath, [CLI, "slot", "take", "--json"], { cwd: dir, env: cleanEnv({ FACTORY_SESSION: `p${round}-${i}`, FACTORY_SLOT_DIR: slots }) }, (e, out) => resolve(JSON.parse(out).slot)),
        ),
      ),
    );
    assert.equal(new Set(takes).size, 8, `round ${round}: slots ${takes}`);
    assert.equal(fs.readdirSync(slots).filter((f) => f.endsWith(".json")).length, 8);
  }
});

test("a decision whose own text has a Retired or Superseded line stays live, and add refuses one that ends so", () => {
  const dir = project();
  json(["memory", "add", "Old API note", "Retired: the v1 API.\n\nWe keep v2."], { cwd: dir });
  json(["memory", "add", "Other", "Superseded by: D009 is how the old file said it.\n\nStill true."], { cwd: dir });
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 2);
  json(["memory", "index"], { cwd: dir });
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 2, "a rebuild keeps both");
  const r = run(["memory", "add", "Bad", "Retired: 2026-01-01 - x", "--json"], { cwd: dir });
  assert.notEqual(r.code, 0);
});

test("a supersede that crashed between the archive and memory.md loses no live decision", () => {
  const dir = project();
  json(["memory", "add", "A", "Alpha."], { cwd: dir });
  json(["memory", "add", "B", "Beta."], { cwd: dir });
  // The archive as a crashed `supersede D001` left it: D003 never reached memory.md.
  fs.writeFileSync(path.join(dir, ".factory/memory-archive.md"), "# Memory archive\n\n### D001 - 2026-11-08 - A\n\nAlpha.\n\nSuperseded by: D003\n");
  const list = json(["memory", "list"], { cwd: dir }).data;
  assert.deepEqual(list.index.map((e) => e.id), ["D001", "D002"]);
  json(["memory", "add", "Unrelated"], { cwd: dir });
  assert.equal(json(["memory", "show", "D001"], { cwd: dir }).data.supersededBy, null, "D001 does not point at the unrelated D003");
  assert.doesNotMatch(fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8"), /D001/);
});
