// B070, round 2: the Critical, High and Medium findings of the review of 11 Nov that were still
// open after version 46, the small ones, and the roll-out with --hosts claude,codex.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = process.env.FACTORY_TEST_CLI || path.resolve(HERE, "../bin/factory.mjs");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
const has = (dir, rel) => {
  try {
    fs.lstatSync(path.join(dir, rel));
    return true;
  } catch {
    return false;
  }
};

function tmp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-round2-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function env(extra = {}) {
  const e = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION", "FACTORY_HEAVY_LOCK"]) if (!(k in extra)) delete e[k];
  return e;
}

const run = (dir, args, extra) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, env: env(extra), encoding: "utf8" });
function json(dir, args, extra) {
  const r = run(dir, [...args, "--json"], extra);
  return { code: r.status, data: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
}

/** A PATH with the system folders and fake host commands. */
function machine(t, commands) {
  const bin = path.join(tmp(t), "bin");
  fs.mkdirSync(bin);
  for (const name of commands) fs.writeFileSync(path.join(bin, name), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  return [bin, "/usr/bin", "/bin"].join(path.delimiter);
}

const g = (dir, ...a) => spawnSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", ...a], { cwd: dir, encoding: "utf8", env: env() });

function project(t, { git = false, hosts = "codex" } = {}) {
  const dir = path.join(tmp(t), "app");
  assert.equal(json(path.dirname(dir), ["create", dir, "--hosts", hosts]).code, 0);
  if (git) {
    g(dir, "init", "-q", "-b", "main");
    g(dir, "add", "-A");
    g(dir, "commit", "-qm", "F000 initial");
  }
  return dir;
}

// ─────────────────────────────────────────── update

test("B070 UPD-C2: the settings merge keeps a project command in a harness group and a script whose name ends like a hook", (t) => {
  const dir = project(t);
  const file = path.join(dir, ".claude/settings.json");
  const cfg = JSON.parse(read(file));
  cfg.hooks.Stop[0].hooks.push({ type: "command", command: "node scripts/my-own-stop-check.mjs" });
  cfg.hooks.Stop.push({ hooks: [{ type: "command", command: "node tools/notify-claude.mjs" }] });
  cfg.hooks.Stop[0].hooks[0].timeout = 99;
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");
  assert.equal(json(dir, ["update", dir]).code, 0);
  const after = JSON.stringify(JSON.parse(read(file)).hooks.Stop);
  assert.match(after, /my-own-stop-check\.mjs/);
  assert.match(after, /tools\/notify-claude\.mjs/);
  assert.match(after, /"timeout":60/, "the harness entry is current again");
  assert.equal(json(dir, ["update", dir]).data.surfaces.settings, "already-current", "a second update changes nothing");
});

test("B070 UPD-C4: update keeps a harness skill folder that holds an edit, and names the files", (t) => {
  const dir = project(t);
  fs.appendFileSync(path.join(dir, ".claude/skills/grilling/SKILL.md"), "\nOur own rule.\n");
  fs.writeFileSync(path.join(dir, ".claude/skills/grilling/team-notes.md"), "Notes.\n");
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), read(dir, ".claude/skills/verify/SKILL.md").replace("# Verify", "# Verify (old)"));
  const r = json(dir, ["update", dir]);
  assert.equal(r.code, 0);
  assert.match(read(dir, ".claude/skills/grilling/SKILL.md"), /Our own rule/);
  assert.equal(read(dir, ".claude/skills/grilling/team-notes.md"), "Notes.\n");
  for (const f of [".claude/skills/grilling/SKILL.md", ".claude/skills/grilling/team-notes.md"]) assert.ok(r.data.kept.includes(f), `${f} is named`);
  assert.ok(!(r.data.skills || []).includes("grilling"), "the folder is not rewritten");
});

test("B070 UPD-H2: status and next say that the agreement is kept at an old version", (t) => {
  const dir = project(t);
  fs.appendFileSync(path.join(dir, "AGENTS.md"), "\nOur own rule that the harness never shipped.\n");
  assert.match(json(dir, ["status"]).data.install.join("\n"), /AGENTS\.md is kept at an old version: it has 1 line/);
  assert.match(run(dir, ["next"]).stdout, /install: AGENTS\.md is kept at an old version/);
});

test("B070 UPD-M1: update runs, and keeps ./factory, when ./factory is a folder of the project", (t) => {
  const dir = project(t);
  fs.rmSync(path.join(dir, "factory"));
  fs.mkdirSync(path.join(dir, "factory"));
  fs.writeFileSync(path.join(dir, "factory/main.go"), "package main\n");
  fs.appendFileSync(path.join(dir, ".factory/cli.mjs"), "\n// older\n");
  const r = json(dir, ["update", dir]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(read(dir, "factory/main.go"), "package main\n");
  assert.equal(json(dir, ["update", dir]).code, 0, "a second run is fine too");
});

test("B070 UPD-L1 and L4: create copies no scratch state, and a dry run names the agreement once", (t) => {
  const dir = project(t);
  assert.deepEqual(fs.readdirSync(path.join(dir, ".factory/state")).filter((f) => ![".gitkeep", "source"].includes(f)), []);
  // Version 44: an older verify and an older agreement, both as the harness shipped them.
  const old = (rel) => spawnSync("git", ["show", `940b888:madhoob-harness/templates/basic/${rel}`], { cwd: HERE, encoding: "utf8" }).stdout;
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), old(".claude/skills/verify/SKILL.md"));
  fs.writeFileSync(path.join(dir, "AGENTS.md"), old("AGENTS.md"));
  const dry = run(dir, ["update", dir, "--dry-run"]).stdout;
  assert.match(dry, /\.claude\/skills\/verify/);
  assert.equal((dry.match(/^ {2}AGENTS\.md/gm) || []).length, 1, dry);
});

test("B070 UPD-L6: next and status say when git does not run .githooks", (t) => {
  const dir = project(t, { git: true });
  assert.match(json(dir, ["status"]).data.install.join("\n"), /git does not run \.githooks/);
  g(dir, "config", "core.hooksPath", ".githooks");
  assert.equal(json(dir, ["status"]).data.install, undefined);
});

test("B070 review 2d.3: status lists a hook that differs from every shipped version", (t) => {
  const dir = project(t);
  fs.appendFileSync(path.join(dir, ".factory/hooks/engine.mjs"), "\n// changed here\n");
  assert.match(json(dir, ["status"]).data.install.join("\n"), /hooks that differ from the harness: \.factory\/hooks\/engine\.mjs/);
});

// ─────────────────────────────────────────── cli

test("B070 CLI-M4: two verify runs in one minute keep two receipts", (t) => {
  const dir = project(t, { git: true });
  const a = json(dir, ["verify", "run", "true"]);
  const b = json(dir, ["verify", "run", "exit 7"]);
  assert.notEqual(a.data.receipt || a.data.path || a.data.file, b.data.receipt || b.data.path || b.data.file);
  assert.equal(fs.readdirSync(path.join(dir, ".factory/artifacts")).filter((f) => /^verify-.*\.json$/.test(f)).length, 2);
});

test("B070 CLI-M5: a board lock that a killed process left is taken over at once", (t) => {
  const dir = project(t);
  const dead = Number(spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" }).stdout);
  const lock = path.join(dir, ".factory/state/board.lock");
  fs.mkdirSync(lock, { recursive: true });
  fs.writeFileSync(path.join(lock, "owner"), `${dead} x`);
  const began = Date.now();
  assert.equal(json(dir, ["ticket", "new", "A"]).code, 0);
  assert.ok(Date.now() - began < 5000, `it waited ${Date.now() - began} ms`);
  assert.ok(!fs.existsSync(lock), "and the lock is released");
});

test("B070 CLI-M7: a move writes the session and the folder of a ticket, and leaves no temp file", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "x - default: y", "--tried", "z"]);
  assert.equal(json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s1" }).code, 0);
  const folder = path.join(dir, ".factory/tickets/in-progress");
  assert.deepEqual(fs.readdirSync(folder).filter((f) => f !== ".gitkeep").map((f) => f.replace(/-.*/, "")), ["F001"]);
  const text = read(folder, fs.readdirSync(folder).find((f) => f.startsWith("F001")));
  assert.match(text, /^session: s1$/m);
  assert.match(text, /^waiting-on:$/m);
  assert.equal(fs.readdirSync(path.join(dir, ".factory/tickets/todo")).filter((f) => f.startsWith("F001")).length, 0);
});

test("B070 CLI-L1 and L2: a target case the output leaves out is no regression, and a quoted argument stays", (t) => {
  const dir = project(t, { git: true });
  const ms = json(dir, ["milestone", "new", "Climb"]).data.path;
  fs.writeFileSync(path.join(dir, "score.mjs"), 'import fs from "node:fs";\nconsole.log(fs.readFileSync(process.argv[2], "utf8").trim());\n');
  fs.writeFileSync(path.join(dir, "score one.json"), '{"score": 0.5, "cases": {"a": true}}\n');
  const file = path.join(dir, ms);
  fs.writeFileSync(file, read(file).replace("requires: []\n", 'requires: []\ntarget:\n  command: node score.mjs "score one.json"\n  threshold: 0.9\n'));
  const first = json(dir, ["target", "run", "M1"], { FACTORY_HEAVY_LOCK_FILE: path.join(tmp(t), "h.lock") });
  assert.equal(first.code, 0, JSON.stringify(first.data));
  fs.writeFileSync(path.join(dir, "score one.json"), '{"score": 0.6, "cases": {"b": true}}\n');
  const second = json(dir, ["target", "run", "M1"], { FACTORY_HEAVY_LOCK_FILE: path.join(tmp(t), "h.lock") });
  assert.equal(second.code, 0, JSON.stringify(second.data));
  assert.deepEqual(second.data.regressions, []);
});

test("B070 CLI-L14: a second agent start under a name in flight says that it replaces the brief", (t) => {
  const dir = project(t);
  json(dir, ["agent", "start", "a1", "brief one"]);
  const r = json(dir, ["agent", "start", "a1", "brief two"]);
  assert.equal(r.data.replaced, true);
  json(dir, ["agent", "done", "a1"]);
  assert.equal(json(dir, ["agent", "start", "a1", "brief three"]).data.replaced, undefined);
});

test("B070 CLI-L15: a hand-off note shows only while no session took the ticket since", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s1" });
  json(dir, ["session", "limited", "--session", "s1"]);
  assert.ok(json(dir, ["next"], { FACTORY_SESSION: "s2" }).data.handoff, "the freed ticket comes with its note");
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s2" });
  json(dir, ["ticket", "release", "F001"], { FACTORY_SESSION: "s2" });
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s2" });
  const later = json(dir, ["next", "--session", "s3"], { FACTORY_SESSION: "s3" });
  assert.equal(later.data.handoff, undefined);
});

test("B070 CLI-L17: the duplicate-id hint names both copies", (t) => {
  const dir = project(t);
  const todo = path.join(dir, ".factory/tickets/todo");
  fs.writeFileSync(path.join(todo, "F004-copy.md"), "---\nid: F004\ntitle: copy\n---\n");
  fs.writeFileSync(path.join(todo, "F004-x.md"), "---\nid: F004\ntitle: x\n---\n");
  const r = json(dir, ["next"]);
  assert.match(r.data.next.command, /F004-copy\.md or .*F004-x\.md/);
});

// ─────────────────────────────────────────── hooks

const claudeLine = (command) => JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command } }] } });
function claudeStop(t, dir, commands) {
  const transcript = path.join(tmp(t), "t.jsonl");
  fs.writeFileSync(transcript, commands.map(claudeLine).join("\n") + "\n");
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    cwd: dir, encoding: "utf8", env: env(), input: JSON.stringify({ session_id: "s-read", cwd: dir, hook_event_name: "Stop", transcript_path: transcript }),
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

test("B070 HOOK-M5: a grep, a cat or a peek that names the board commands is not board work", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  assert.equal(claudeStop(t, dir, ["./factory next --peek --json", "grep -rn 'factory next' AGENTS.md", "cat docs.md # see ./factory ticket move usage"]), "");
  assert.match(claudeStop(t, dir, ["./factory next --json"]), /block/, "a real next is work");
});

test("B070 HOOK-M8: context recovery gives the next step of its own session", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "new", "B"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s-other" });
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    cwd: dir, encoding: "utf8", env: env(), input: JSON.stringify({ session_id: "sess-a", cwd: dir, source: "compact", hook_event_name: "SessionStart" }),
  });
  assert.equal(r.status, 0, r.stderr);
  const text = r.stdout;
  assert.match(text, /F002/);
  assert.doesNotMatch(text, /ticket move F001 in-review/);
});

test("B070 HOOK-L6 and L14: verify-reminder stays quiet after goal done, and an old agent record is not in flight", (t) => {
  const dir = project(t, { git: true });
  fs.writeFileSync(path.join(dir, ".factory/agents/old.md"), "---\nagent: old\nticket:\nkind:\nstarted: 2026-08-01T00:00:00.000Z\nfinished:\n---\n\n## Brief\n\nOld work.\n");
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    cwd: dir, encoding: "utf8", env: env(), input: JSON.stringify({ session_id: "sa", cwd: dir, source: "compact" }),
  });
  assert.doesNotMatch(r.stdout, /Old work/);
  const reminder = (session) => spawnSync(process.execPath, [path.join(dir, ".factory/hooks/verify-reminder.mjs")], {
    cwd: dir, encoding: "utf8", env: env(), input: JSON.stringify({ session_id: session, cwd: dir, hook_event_name: "Stop" }),
  }).stdout;
  json(dir, ["milestone", "new", "M"]);
  json(dir, ["ticket", "new", "A", "--milestone", "M1"]);
  reminder("sg");
  json(dir, ["ticket", "move", "F001", "done"], { FACTORY_SESSION: "sg" });
  fs.writeFileSync(path.join(dir, ".factory/state/goal-done-sg"), "x\n");
  assert.equal(reminder("sg").trim(), "");
});

test("B070 HOOK-L10 and L11: a video stays out of a board commit, and a failed board commit keeps what the user staged", (t) => {
  const dir = project(t, { git: true });
  fs.writeFileSync(path.join(dir, ".factory/artifacts/film.mp4"), "video");
  json(dir, ["ticket", "new", "A"]);
  const hook = (extra) => spawnSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], { cwd: dir, encoding: "utf8", input: "", env: env(extra) });
  hook({ GIT_AUTHOR_NAME: "T", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "T", GIT_COMMITTER_EMAIL: "t@example.com" });
  const first = g(dir, "show", "--name-only", "--format=", "HEAD").stdout;
  assert.match(first, /F001/, "the hook committed the board");
  assert.doesNotMatch(first, /film\.mp4/);
  // A commit that fails: a pre-commit hook that refuses.
  fs.writeFileSync(path.join(dir, ".factory/plans/mine.md"), "mine\n");
  g(dir, "add", ".factory/plans/mine.md");
  json(dir, ["ticket", "new", "B"]);
  fs.mkdirSync(path.join(dir, "hooks-no"), { recursive: true });
  fs.writeFileSync(path.join(dir, "hooks-no/pre-commit"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  g(dir, "config", "core.hooksPath", "hooks-no");
  hook({ GIT_AUTHOR_NAME: "T", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "T", GIT_COMMITTER_EMAIL: "t@example.com" });
  const staged = g(dir, "diff", "--cached", "--name-only").stdout;
  assert.match(staged, /\.factory\/plans\/mine\.md/, "the user's staged file stays staged");
  assert.doesNotMatch(staged, /F002/, "the hook's own files go back to unstaged");
});

test("B070 HOOK-L13: the Codex hook allows the stop on a payload with a number as cwd", (t) => {
  const dir = project(t);
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/codex.mjs")], { cwd: dir, encoding: "utf8", env: env(), input: JSON.stringify({ cwd: 5 }) });
  assert.equal(r.status, 0, r.stderr);
});

// ─────────────────────────────────────────── the roll-out into a real project

test("B070: update --hosts claude,codex on a real-looking project removes only the unchanged Cursor and OpenCode files, and a later update keeps the choice", (t) => {
  const dir = path.join(tmp(t), "app");
  assert.equal(json(path.dirname(dir), ["create", dir, "--hosts", "codex,cursor,opencode"]).code, 0);
  // What a live project carries beside the harness.
  fs.mkdirSync(path.join(dir, ".claude/skills/deploy-staging"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude/skills/deploy-staging/SKILL.md"), "---\nname: deploy-staging\nscope: project\nlearned-from: F001\nmenu: deploy to staging\n---\n\nSteps.\n");
  const codex = JSON.parse(read(dir, ".codex/hooks.json"));
  codex.hooks.Stop.push({ hooks: [{ type: "command", command: "echo ours" }] });
  fs.writeFileSync(path.join(dir, ".codex/hooks.json"), JSON.stringify(codex, null, 2) + "\n");
  fs.writeFileSync(path.join(dir, ".codex/config.toml"), "model_reasoning_effort = \"high\"\n");
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "src/app.js"), "export {};\n");
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["memory", "add", "Keep it", "Why."]);
  g(dir, "init", "-q", "-b", "main");
  g(dir, "add", "-A");
  g(dir, "commit", "-qm", "F000 live");
  const before = new Set(g(dir, "ls-files").stdout.split("\n").filter(Boolean));

  const r = json(dir, ["update", dir, "--hosts", "claude,codex"]);
  assert.equal(r.code, 0, r.stderr);
  const removed = [".cursor/hooks.json", ".factory/hooks/cursor.mjs", ".opencode/opencode.json", ".opencode/plugins/keep-going.js"];
  assert.deepEqual([...r.data.surfaces.hosts.removed].sort(), [...removed].sort());
  for (const rel of removed) assert.ok(!has(dir, rel), `${rel} is removed`);
  const gone = [...before].filter((f) => !has(dir, f));
  assert.deepEqual(gone.sort(), removed.filter((f) => before.has(f)).sort(), "no other tracked file is gone");
  for (const rel of [".codex/hooks.json", ".codex/config.toml", ".factory/hooks/codex.mjs", ".agents/skills", ".githooks/pre-commit", ".githooks/commit-msg",
    ".claude/skills/deploy-staging/SKILL.md", "src/app.js", ".factory/memory.md", ".factory/project.md", ".factory/verify.md"]) assert.ok(has(dir, rel), `${rel} stays`);
  assert.match(read(dir, ".codex/hooks.json"), /echo ours/);
  assert.match(read(dir, ".factory/config"), /^hosts: claude, codex$/m);

  const later = json(dir, ["update", dir], { PATH: machine(t, ["codex", "cursor-agent", "cursor", "opencode"]) });
  assert.equal(later.code, 0);
  for (const rel of removed) assert.ok(!has(dir, rel), `${rel} does not come back`);
  assert.deepEqual(later.data.surfaces.hosts.chosen, ["claude", "codex"]);
});

test("B070: no host choice removes .agents or .githooks", (t) => {
  const dir = path.join(tmp(t), "app");
  json(path.dirname(dir), ["create", dir, "--hosts", "codex"]);
  fs.mkdirSync(path.join(dir, ".agents/notes"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".agents/notes/a.md"), "ours\n");
  const r = json(dir, ["update", dir, "--hosts", "claude"]);
  assert.equal(r.code, 0);
  assert.ok(has(dir, ".agents/skills"), "the skills link stays");
  assert.equal(read(dir, ".agents/notes/a.md"), "ours\n", ".agents and its other files stay");
  for (const f of ["commit-msg", "pre-commit", "pre-push"]) assert.ok(has(dir, `.githooks/${f}`), `.githooks/${f} stays`);
});
