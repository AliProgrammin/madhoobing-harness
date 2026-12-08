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

// ─────────────────────────────────────────── same-folder duplicates

test("a same-folder duplicate names both paths and the free id for one of them", () => {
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
  // B070 CLI-L17: the CLI cannot tell the copy from the original, so it names both.
  assert.match(r.data.next.command, /^give the copy - \.factory\/tickets\/todo\/F001-copy\.md or \.factory\/tickets\/todo\/F001-real\.md - the free id F002: change its id: line and its file name$/);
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
  assert.match(third.hint, /start F001/, "the hint names the pending move");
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
  assert.equal(json(["next"], { cwd: dir }).data.hint, "./factory start F001");

  const sub = path.join(dir, "src", "nested");
  fs.mkdirSync(sub, { recursive: true });
  const hint = json(["next"], { cwd: sub }).data.hint;
  assert.equal(hint, "../../factory start F001");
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
  assert.match(agreement, /The loop runs on `grilling`, `product-discovery`, `spec`, `impeccable`, `\.\/factory review` \(Interrogator\), and `verify`/);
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
  assert.ok(commands.some((c) => c.includes("stop-runner.mjs")), "the combined stop runner is registered");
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
  assert.equal(stop.filter((c) => c.includes("stop-runner.mjs")).length, 1, "one entry for the new hook");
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
  assert.ok(commands.some((c) => c.includes("hooks/stop-runner.mjs")), "the factory entry is back");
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
  assert.match(after, /- `verify` - /, "and the skills region is re-rendered");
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
  const prior = agreementV11();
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
  assert.match(after, /Wait and collect each child agent and background job before your final reply/);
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

  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "an admin token from /settings/api-tokens"], { cwd: dir });
  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.action, "stop", "nothing here is the agent's to take");
  assert.match(next.reason, /F001 waits on you: an admin token/);
  assert.deepEqual(next.waiting, [{ item: "F001", on: "an admin token from /settings/api-tokens", context: "The test needs a context of twelve words or more, so this line gives it." }]);
});

// A flag nothing clears parks work forever, so the move that answers the wait clears it.
test("moving a waiting ticket clears what it waited on", () => {
  const dir = project();
  json(["ticket", "new", "Needs a token"], { cwd: dir });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "a token"], { cwd: dir });
  const moved = json(["ticket", "move", "F001", "in-progress"], { cwd: dir }).data;
  assert.equal(moved.waitingOnCleared, "a token");
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement", "and it is work again");

  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "--clear"], { cwd: dir });
  assert.equal(json(["next"], { cwd: dir }).data.action, "implement");
});

// The whole point is that the stop hook can now tell a real human dependency from an
// agent talking itself out of work, without reading a word of prose.
test("the stop hook lets the turn end once the wait is on the ticket", () => {
  const dir = project();
  json(["ticket", "new", "Needs a token"], { cwd: dir });
  assert.equal(hook(dir).decision, "block", "unrecorded, the stop is refused");

  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "an admin token"], { cwd: dir });
  assert.notEqual(hook(dir)?.decision, "block", "recorded, the stop is legitimate");
});

// It said this while a ticket on the same board said the opposite.
test("next never claims nothing waits on the user while something does", () => {
  const dir = project();
  json(["ticket", "new", "Parked"], { cwd: dir });
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F002", "in-review"], { cwd: dir });
  assert.match(json(["next"], { cwd: dir }).data.hint, /Nothing on this board waits on the user/);

  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "a decision"], { cwd: dir });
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
  fs.rmSync(path.join(dir, ".claude/skills/verify"), { recursive: true, force: true });
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")), "optional, never asked for");

  const r = json(["update", dir]).data;
  assert.ok(r.skills.includes("verify"), r.skills?.join(", "));
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/verify/SKILL.md")));
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/review-gates")), "and the optional one stays off");
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /- `verify` -/);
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

