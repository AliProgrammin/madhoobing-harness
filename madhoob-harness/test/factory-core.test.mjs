import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  SKILLS_MARKER,
  CLI,
  VERSION,
  cleanEnv,
  run,
  json,
  tmp,
  project,
  gitRepo,
  agreementV11,
  hashTree,
  vendored,
  shippedV44,
  hooksPath,
  PROSE_LINE,
  WORK_LINE,
  transcriptOf,
  hook,
  OLD_MEMORY,
} from "./_factory-helpers.mjs";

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
  assert.match(run([]).stdout, /work +next, ticket/);
});

test("every command has help detail", () => {
  for (const c of json(["help"]).data.commands.map((x) => x.name)) {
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
    ".claude/output-styles/simple-english.md",
    ".claude/skills/grilling/SKILL.md",
    ".claude/skills/impeccable/SKILL.md",
    ".claude/skills/product-discovery/SKILL.md",
    ".claude/skills/spec/SKILL.md",
    ".claude/skills/verify/SKILL.md",
    ".factory/vendor-skills.json",
    ".factory/tools/architecture-diagrams/scripts/generate.py",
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
  // spawnSync, so the exit code is read and asserted, not only a throw.
  assert.equal(spawnSync("npm", ["test"], { cwd: dir, stdio: "ignore" }).status, 0);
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
  assert.equal(impl.hint, "./factory start F001");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir });

  // in-progress waits on the build; default 3-lane flow goes straight to done
  const taken = json(["next"], { cwd: dir }).data.hint;
  assert.match(taken, /waiting on/);
  assert.match(taken, /\.\/factory done F001/);

  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  const review = json(["next"], { cwd: dir }).data.hint;
  // F141: a move to in-review with no --waits records proof: the hint is the live proof.
  assert.match(review, /F001 waits for a live proof\. Prove each "Done when" line/);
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
    verify: ".factory/verify.md",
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

test("action is one of implement, plan, ask, climb, stop", () => {
  const dir = project();
  assert.equal(json(["next"], { cwd: dir }).data.action, "plan");
  json(["ticket", "new", "X"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement");
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the token - default: none", "--tried", "the API"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "stop");
  assert.match(json(["help", "next"]).data.detail, /'climb'/, "climb is named, and target.test runs it");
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

test("the stop hook blocks on an ambiguous board with the way out, within the push budget", () => {
  const dir = project();
  json(["ticket", "new", "Real ticket"], { cwd: dir });
  fs.copyFileSync(
    path.join(dir, ".factory/tickets/todo/F001-real-ticket.md"),
    path.join(dir, ".factory/tickets/done/F001-copy.md"),
  );
  // M28: one id on 2 tickets is no reason to stop: the agent corrects it.
  const r = hook(dir);
  assert.equal(r?.decision, "block");
  assert.equal(r.reason, "The board has one id on 2 tickets: F001. Correct it, then run ./factory next.");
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

