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
  assert.match(after, /- `verify` - /, "and the remaining skills are listed");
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
    fs.writeFileSync(file, text.replace(/^(menu|order|harness|optional):.*\n/gm, "") + "\n# project edit\n");
  }
  const listed = json(["skills", "list", "--project", dir]).data.skills;
  // verify, lint-practices and session-review lose their harness: true stamp -> yours; the 14 verbatim vendored
  // skills keep their manifest ownership and become edited -> kept-yours on update.
  assert.equal(listed.filter((s) => s.yours).length, 3);
  const r = json(["update", dir]);
  assert.deepEqual(r.data.skills, [], "nothing rewritten");
  assert.equal(r.data.kept.filter((k) => k.startsWith(".claude/skills/")).length, 17, "and every one named");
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
  assert.equal(hook(dir, { background_tasks: [{ id: "b1" }] })?.decision, "block", "B067: the ready work is listed one time");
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
  assert.match(hook(dir, { background_tasks: [{ id: "b1", type: "subagent", description: "build F001" }] })?.reason, /^Background work runs: build F001\. This work is ready now:\n- F002 "Free"/, "B067: the free ticket, one time");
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
  // M28: a ticket in review from before review-waits keeps the soft note of the gates.
  const inReview = path.join(dir, json(["ticket", "show", "F001"], { cwd: dir }).data.path);
  fs.writeFileSync(inReview, fs.readFileSync(inReview, "utf8").replace(/^(?:review-(?:waits|why|since)|made):.*\n/gm, ""));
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
  assert.doesNotMatch(text, /Try it yourself/, "F100: its place is .factory/verify.md");
  const shown = json(["memory", "show", "d001"], { cwd: dir }).data;
  assert.equal(shown.title, "The CLI never gates");
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 2);
  assert.equal(run(["memory", "add"], { cwd: dir }).code, 2, "a title is required");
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
  assert.equal(run(["memory", "supersede", "D001", "Again"], { cwd: dir }).code, 2, "an entry is superseded once");
  assert.equal(run(["memory", "supersede", "D099", "Nothing"], { cwd: dir }).code, 2);
});

function seedDecisions(dir, count) {
  const memDir = path.join(dir, ".factory/memory");
  fs.mkdirSync(memDir, { recursive: true });
  for (let i = 1; i <= count; i++) {
    const id = `D${String(i).padStart(3, "0")}`;
    fs.writeFileSync(
      path.join(memDir, `${id}-decision-${i}.md`),
      `### ${id} - 2026-01-01 - Decision ${i}\n\nBody ${i}.\n`
    );
  }
  assert.equal(json(["memory", "index"], { cwd: dir }).code, 0);
}

test("memory retire takes a decision out of the index, keeps its text in the archive, and frees a line", () => {
  const dir = project();
  seedDecisions(dir, 119);
  assert.equal(json(["memory", "add", "Decision 120", "Body 120."], { cwd: dir }).code, 0);
  const full = run(["memory", "add", "One more", "--json"], { cwd: dir });
  assert.equal(full.code, 0, "an add above the target still writes");
  assert.match(full.stdout, /memory retire/, "the warning names retire");
  assert.equal(run(["memory", "retire", "D007"], { cwd: dir }).code, 2, "a reason is required");
  const r = json(["memory", "retire", "d007", "The M7 work is finished."], { cwd: dir });
  assert.equal(r.data.id, "D007");
  assert.equal(r.data.index, 120);
  const text = fs.readFileSync(path.join(dir, ".factory/memory.md"), "utf8");
  assert.doesNotMatch(text, /D007/);
  const archive = fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8");
  assert.match(archive, /^# Memory archive$/m);
  assert.match(archive, /### D007 - .* - Decision 7\n\nBody 7\.\n\nRetired: \d{4}-\d{2}-\d{2} - The M7 work is finished\./);
  assert.equal(json(["memory", "show", "D007"], { cwd: dir }).data.retired, true);
  assert.equal(run(["memory", "retire", "D007", "again"], { cwd: dir }).code, 2, "an entry is retired once");
  assert.equal(run(["memory", "supersede", "D007", "Revived"], { cwd: dir }).code, 2, "a retired entry is not superseded");
  assert.equal(run(["memory", "retire", "D999", "missing"], { cwd: dir }).code, 2);
  assert.equal(json(["memory", "add", "And one more"], { cwd: dir }).data.id, "D122", "ids keep counting after a retire");
  json(["memory", "index"], { cwd: dir });
  assert.match(fs.readFileSync(path.join(dir, ".factory/memory-archive.md"), "utf8"), /### D007 /, "a rebuild keeps the archive");
});


// B060: an agent can always record a decision. 120 is a target, and the CLI warns above it.
test("the memory index warns from 100 lines, and at 120 it still writes and names memory retire", () => {
  const dir = project();
  seedDecisions(dir, 98);
  const r99 = json(["memory", "add", "Decision 99"], { cwd: dir });
  assert.equal(r99.code, 0);
  assert.equal(r99.data.warning, undefined);
  const r100 = json(["memory", "add", "Decision 100"], { cwd: dir });
  assert.equal(r100.code, 0);
  assert.match(r100.data.warning, /target is 120/);
  seedDecisions(dir, 118);
  const r119 = json(["memory", "add", "Decision 119"], { cwd: dir });
  assert.equal(r119.code, 0);
  assert.match(r119.data.warning, /target is 120/);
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
  assert.equal(run(["goal", "done"], { cwd: dir }).code, 2);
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

