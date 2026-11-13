// C038: a project carries only the harness parts it uses. Host wiring only for the hosts on the
// machine or in the project, the browser skill merged into browser-qa, adopt optional.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const HARNESS = path.resolve(HERE, "..");
const BASIC = path.resolve(HERE, "../templates/basic");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
const has = (dir, rel) => fs.existsSync(path.join(dir, rel)) || Boolean(lstat(path.join(dir, rel)));
const lstat = (file) => {
  try {
    return fs.lstatSync(file);
  } catch {
    return null;
  }
};

const CODEX = [".codex/hooks.json", ".factory/hooks/codex.mjs"];
const CURSOR = [".cursor/hooks.json", ".factory/hooks/cursor.mjs"];
const OPENCODE = [".opencode/opencode.json", ".opencode/plugins/keep-going.js"];

function tmp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-lean-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A PATH with only the system folders and a folder of fake host commands. */
function machine(t, commands) {
  const bin = path.join(tmp(t), "bin");
  fs.mkdirSync(bin);
  for (const name of commands) {
    fs.writeFileSync(path.join(bin, name), "#!/bin/sh\nexit 0\n");
    fs.chmodSync(path.join(bin, name), 0o755);
  }
  return [bin, "/usr/bin", "/bin"].join(path.delimiter);
}

function factory(args, { cwd, PATH } = {}) {
  const env = { ...process.env, ...(PATH ? { PATH } : {}) };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) delete env[k];
  const r = spawnSync(process.execPath, [CLI, ...args, "--json"], { cwd, env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
}

function create(t, PATH, ...flags) {
  const dir = path.join(tmp(t), "app");
  const r = factory(["create", dir, ...flags], { PATH });
  return { dir, r };
}

// ─────────────────────────────────────────── host wiring

test("C038: create on a machine with Claude Code only writes no wiring of another host", (t) => {
  const { dir, r } = create(t, machine(t, ["claude"]));
  for (const rel of [...CODEX, ...CURSOR, ...OPENCODE]) assert.ok(!has(dir, rel), `${rel} is not written`);
  assert.ok(has(dir, ".agents/skills"), "the skills link is not wiring of one host");
  for (const folder of [".codex", ".cursor", ".opencode"]) assert.ok(!has(dir, folder), `${folder} is not made`);
  assert.ok(has(dir, ".claude/settings.json") && has(dir, ".factory/hooks/claude.mjs"), "Claude Code is wired");
  assert.match(read(dir, ".factory/config"), /^hosts: claude$/m, "the choice is recorded");
  assert.ok(!r.files.some((f) => f.startsWith(".cursor") || f.startsWith(".opencode")), "the report names no such file");
});

test("C038: create wires a host whose command is on the PATH, and --hosts sets it by hand", (t) => {
  const codex = create(t, machine(t, ["codex"])).dir;
  for (const rel of [...CODEX, ".agents/skills"]) assert.ok(has(codex, rel), `${rel} is written`);
  for (const rel of [...CURSOR, ...OPENCODE]) assert.ok(!has(codex, rel), `${rel} is not written`);
  assert.match(read(codex, ".factory/config"), /^hosts: claude, codex$/m);

  const byHand = create(t, machine(t, ["codex"]), "--hosts", "cursor,opencode").dir;
  for (const rel of [...CURSOR, ...OPENCODE]) assert.ok(has(byHand, rel), `${rel} is written`);
  for (const rel of CODEX) assert.ok(!has(byHand, rel), `${rel} is not written`);
  assert.match(read(byHand, ".factory/config"), /^hosts: claude, cursor, opencode$/m, "Claude Code is always in the list");

  const dir = path.join(tmp(t), "bad");
  const r = spawnSync(process.execPath, [CLI, "create", dir, "--hosts", "vim", "--json"], { encoding: "utf8" });
  assert.equal(r.status, 2, "an unknown host is refused before anything is written");
  assert.ok(!fs.existsSync(dir));
});

test("C038: init wires a host that the project already uses, with no command on the PATH", (t) => {
  const dir = tmp(t);
  fs.mkdirSync(path.join(dir, ".cursor/rules"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".cursor/rules/style.mdc"), "Use tabs.\n");
  factory(["init", dir], { PATH: machine(t, []) });
  for (const rel of CURSOR) assert.ok(has(dir, rel), `${rel} is written`);
  for (const rel of [...CODEX, ...OPENCODE]) assert.ok(!has(dir, rel), `${rel} is not written`);
  assert.equal(read(dir, ".cursor/rules/style.mdc"), "Use tabs.\n");
  assert.match(read(dir, ".factory/config"), /^hosts: claude, cursor$/m);
  assert.match(read(dir, ".factory/config"), /^mode: local$/m, "the config is still the shipped one");
});

test("C038: update removes the unchanged wiring of a host that is not chosen, and keeps a changed one", (t) => {
  const all = machine(t, ["codex", "cursor-agent", "opencode"]);
  const { dir } = create(t, all);
  for (const rel of [...CODEX, ...CURSOR, ...OPENCODE]) assert.ok(has(dir, rel));
  // The project changed its Cursor wiring. Its OpenCode wiring is the harness's copy.
  const cursor = JSON.parse(read(dir, ".cursor/hooks.json"));
  cursor.hooks.stop.push({ command: "echo mine" });
  fs.writeFileSync(path.join(dir, ".cursor/hooks.json"), JSON.stringify(cursor, null, 2) + "\n");

  const dry = factory(["update", dir, "--hosts", "claude,codex", "--dry-run"]);
  assert.deepEqual(dry.surfaces.hosts.removed.sort(), [...OPENCODE].sort(), "a dry run names the removal");
  for (const rel of OPENCODE) assert.ok(has(dir, rel), "and removes nothing");

  const r = factory(["update", dir, "--hosts", "claude,codex"]);
  assert.deepEqual(r.surfaces.hosts.chosen, ["claude", "codex"]);
  assert.deepEqual(r.surfaces.hosts.removed.sort(), [...OPENCODE].sort());
  for (const rel of OPENCODE) assert.ok(!has(dir, rel), `${rel} is removed`);
  assert.ok(!has(dir, ".opencode"), "and the empty folder with it");
  for (const rel of CURSOR) assert.ok(has(dir, rel), `${rel} stays: one file of the host is changed`);
  assert.deepEqual(r.surfaces.hosts.kept, [".cursor/hooks.json"], "the changed file is named");
  assert.ok(r.kept.includes(".cursor/hooks.json"));
  for (const rel of [...CODEX, ".agents/skills"]) assert.ok(has(dir, rel), `${rel} stays: codex is chosen`);
  assert.match(read(dir, ".factory/config"), /^hosts: claude, codex$/m);
  assert.ok(has(dir, ".factory/tickets/todo") && has(dir, ".factory/memory.md") && has(dir, ".factory/project.md"), "the board, memory and rules stay");
});

test("C038: a recorded choice does not flip on a machine with other hosts", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  const r = factory(["update", dir], { PATH: machine(t, ["codex", "cursor-agent", "opencode"]) });
  assert.deepEqual(r.surfaces.hosts.chosen, ["claude"]);
  for (const rel of [...CODEX, ...CURSOR, ...OPENCODE]) assert.ok(!has(dir, rel), `${rel} is not written`);
});

test("C038 B072: update on a project with no recorded choice keeps each host it has, and records them", (t) => {
  const { dir } = create(t, machine(t, ["codex", "cursor-agent", "opencode"]));
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: local\n");
  const r = factory(["update", dir], { PATH: machine(t, ["codex"]) });
  // Detection only adds or keeps: the app can run update with a PATH that misses a host.
  assert.deepEqual(r.surfaces.hosts.chosen, ["claude", "codex", "cursor", "opencode"]);
  assert.deepEqual(r.surfaces.hosts.removed, []);
  for (const rel of [...CURSOR, ...OPENCODE]) assert.ok(has(dir, rel), `${rel} stays`);
  assert.match(read(dir, ".factory/config"), /^mode: local\nhosts: claude, codex, cursor, opencode\n$/);
});

// ─────────────────────────────────────────── two skills less

test("C038: update removes the unchanged browser skill, keeps a changed one, and browser-qa hands a page over", (t) => {
  const old = read(HERE, "fixtures", "browser-v44.md");
  const { dir } = create(t, machine(t, ["claude"]));
  assert.ok(!has(dir, ".claude/skills/browser"), "create writes no browser skill");
  assert.match(read(dir, ".claude/skills/browser-qa/SKILL.md"), /\.factory\/state\/browser\.url/);
  fs.mkdirSync(path.join(dir, ".claude/skills/browser"));
  fs.writeFileSync(path.join(dir, ".claude/skills/browser/SKILL.md"), old);
  fs.appendFileSync(path.join(dir, "AGENTS.md"), "");

  const r = factory(["update", dir]);
  assert.deepEqual(r.retired, [".claude/skills/browser"]);
  assert.ok(!has(dir, ".claude/skills/browser"), "the harness copy is removed");
  assert.doesNotMatch(read(dir, "AGENTS.md"), /^- `browser` - /m, "and the agreement no longer lists it");

  fs.mkdirSync(path.join(dir, ".claude/skills/browser"));
  fs.writeFileSync(path.join(dir, ".claude/skills/browser/SKILL.md"), old + "\nOur own note.\n");
  const again = factory(["update", dir]);
  assert.ok(again.kept.includes(".claude/skills/browser"), "a changed copy is named");
  assert.match(read(dir, ".claude/skills/browser/SKILL.md"), /Our own note/, "and stays");
});

test("C038: adopt is optional, off at create and on at init", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  assert.ok(!has(dir, ".claude/skills/adopt"), "create leaves it off");
  const listed = factory(["skills", "list"], { cwd: dir }).skills.find((s) => s.name === "adopt");
  assert.equal(listed.optional, true);
  assert.equal(listed.installed, false);

  const adopted = tmp(t);
  factory(["init", adopted], { PATH: machine(t, ["claude"]) });
  assert.ok(has(adopted, ".claude/skills/adopt/SKILL.md"), "init turns it on: init is the takeover");
  assert.match(read(adopted, "AGENTS.md"), /^- `adopt` - /m);

  // A project that has it keeps it after an update.
  assert.ok(has(adopted, ".claude/skills/adopt") && factory(["update", adopted]).status === "ok");
  assert.ok(has(adopted, ".claude/skills/adopt/SKILL.md"));
});

test("C038: no template names the browser skill, and the agreement is at most 17,500 bytes", () => {
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      // The vendored marketing tool notes use the word for a click source, not the skill.
      if (e.isDirectory()) e.name !== "tools" && walk(full);
      else if (/`browser`|skills\/browser\//.test(fs.readFileSync(full, "utf8"))) hits.push(path.relative(HARNESS, full));
    }
  };
  walk(path.join(HARNESS, "templates"));
  assert.deepEqual(hits, []);
  assert.ok(Buffer.byteLength(read(BASIC, "AGENTS.md")) <= 17500, `AGENTS.md is ${Buffer.byteLength(read(BASIC, "AGENTS.md"))} bytes`);
});

// ─────────────────────────────────────────── F100: one file to start and drive the app

/** A ticket with a "Done when" list, written straight into the board. */
function ticket(dir, id, title, lines) {
  const file = path.join(dir, ".factory/tickets/todo", `${id}-ticket.md`);
  fs.writeFileSync(file, `---\nid: ${id}\ntitle: ${title}\nmilestone:\nblocked-by: []\nowner: agent\n---\n\n## Goal\n\nx\n\n## Done when\n\n${lines.map((l) => `- [x] ${l}`).join("\n")}\n`);
}

test("F100: create writes .factory/verify.md with the recipe and the feature map, and memory.md has no Try it yourself", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  const verify = read(dir, ".factory/verify.md");
  for (const part of ["## Recipe", "Start from zero", "Health check", "Drive", "Proof", "Stop and clean up", "## Feature map"])
    assert.ok(verify.includes(part), `verify.md has ${part}`);
  assert.doesNotMatch(read(dir, ".factory/memory.md"), /Try it yourself/);
  assert.equal(factory(["help"]).layout.verify, ".factory/verify.md", "help names the path");
  assert.match(read(BASIC, "AGENTS.md"), /`\.factory\/verify\.md` tells how to start and drive the app/);
  for (const skill of ["verify", "browser-qa"]) {
    const text = read(BASIC, ".claude/skills", skill, "SKILL.md").replace(/\s+/g, " ");
    assert.match(text, /Read `\.factory\/verify\.md` first/, `${skill} reads it first`);
    assert.match(text, /A recipe counts only after one real run from zero/, `${skill} says when a recipe counts`);
  }
  const cli = read(BASIC, ".claude/skills/harness-cli/SKILL.md");
  assert.match(cli, /A web app/);
  assert.match(cli, /A command line tool/);
});

test("F100: update writes verify.md once and keeps the Try it yourself section of an existing project", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  fs.rmSync(path.join(dir, ".factory/verify.md"));
  fs.appendFileSync(path.join(dir, ".factory/memory.md"), "\n# Try it yourself\n\n- Staging: https://staging.example.com\n");
  const r = factory(["update", dir]);
  assert.ok(r.files.includes(".factory/verify.md"), "a project with no verify.md gets the scaffold");
  assert.match(read(dir, ".factory/memory.md"), /# Try it yourself\n\n- Staging: https:\/\/staging\.example\.com/, "update deletes no user text");
  fs.writeFileSync(path.join(dir, ".factory/verify.md"), "# Verify\n\nOurs.\n");
  factory(["update", dir]);
  assert.equal(read(dir, ".factory/verify.md"), "# Verify\n\nOurs.\n", "and never rewrites it");
});

test("F100: the first slice hint says to save the commands into the recipe", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  factory(["milestone", "new", "First"], { cwd: dir });
  factory(["ticket", "new", "Sign in", "--milestone", "M1"], { cwd: dir });
  const r = factory(["next"], { cwd: dir });
  assert.ok(r.firstSlice, "the milestone asks for the first slice");
  assert.match(r.hint, /Save the commands that started and drove it into the recipe of \.factory\/verify\.md/);
});

test("F100: a user-facing done move with no feature map entry warns, and never refuses", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  ticket(dir, "F001", "Password reset form", ["a user resets the password on staging"]);
  const r = factory(["ticket", "move", "F001", "done"], { cwd: dir });
  assert.equal(r.status, "ok");
  assert.match(r.featureMapMissing, /F001 is user-facing and \.factory\/verify\.md has no feature map entry for it/);
  assert.match(r.warning, /a second agent uses the feature through the feature map before done/, "the evidence warning names the second agent");
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/done/F001-ticket.md")), "the move happened");

  ticket(dir, "F002", "Password reset email", ["a user gets the reset email on staging"]);
  fs.appendFileSync(path.join(dir, ".factory/verify.md"), "\n### Password reset email\n- Get to it: the sign-in page, Forgot password\n");
  assert.equal(factory(["ticket", "move", "F002", "done"], { cwd: dir }).featureMapMissing, undefined, "an entry that names the feature is enough");

  ticket(dir, "F003", "Speed up the parser", ["the parser test runs in under 2 s"]);
  assert.equal(factory(["ticket", "move", "F003", "done"], { cwd: dir }).featureMapMissing, undefined, "a ticket with no user-facing line is quiet");
});

// ─────────────────────────────────────────── F101: rules with checks, steps by kind

test("F101: ticket new scaffolds the short step list of its kind", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  const steps = (type) => {
    const r = factory(["ticket", "new", `A ${type}`, "--type", type], { cwd: dir });
    const text = read(dir, r.path);
    const at = text.indexOf("## Steps");
    assert.ok(at > text.indexOf("## Done when"), `${type}: the steps follow the Done when list`);
    return text.slice(at).split("\n").filter((l) => l.startsWith("- [ ] "));
  };
  const bug = steps("bug");
  assert.equal(bug.length, 6);
  assert.match(bug[0], /Reproduce it as a user/);
  assert.match(bug.join("\n"), /test that failed before the fix/);
  assert.match(bug.at(-1), /Revert what a wrong guess added/);
  const feature = steps("feature");
  assert.equal(feature.length, 5);
  assert.match(feature[0], /smallest slice that runs/);
  assert.match(feature.join("\n"), /feature map in `\.factory\/verify\.md`/);
  assert.match(feature.at(-1), /Remove what the change orphaned/);
  const chore = steps("chore");
  assert.equal(chore.length, 3);
  assert.match(chore[0], /Say what must not change/);
  assert.match(chore.at(-1), /Run the checks that cover it/);
  const formats = read(BASIC, ".claude/skills/harness-cli/FORMATS.md");
  assert.match(formats, /^## Steps$/m);
  assert.match(formats, /skip: <reason>/);
});

test("F101: a ticket with no Steps section works as before", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  ticket(dir, "F001", "Old ticket", ["the page loads"]);
  assert.equal(factory(["next"], { cwd: dir }).item, "F001");
  assert.equal(factory(["ticket", "move", "F001", "done"], { cwd: dir }).status, "ok");
});

test("F101: project.md has the rules and their checks, and update leaves an existing project.md alone", (t) => {
  assert.match(read(BASIC, ".factory/project.md"), /^## Rules and their checks$/m);
  assert.match(read(BASIC, ".factory/project.md"), /^\| Rule \| Check \| Date \|$/m);
  const { dir } = create(t, machine(t, ["claude"]));
  fs.writeFileSync(path.join(dir, ".factory/project.md"), "# Project rules\n\nUse pnpm.\n");
  factory(["update", dir]);
  assert.equal(read(dir, ".factory/project.md"), "# Project rules\n\nUse pnpm.\n");
  const cli = read(BASIC, ".claude/skills/harness-cli/SKILL.md").replace(/\s+/g, " ");
  assert.match(cli, /corrects the same mistake a second time, add a check that fails on that mistake/);
  assert.match(cli, /Prove that it fails on the old state/);
});

// ─────────────────────────────────────────── F102: click paths, the new-user pass, search first

test("F102: the skills carry the click paths, the new-user pass, the Codex check and the search for an existing tool", () => {
  const flat = (name) => read(BASIC, ".claude/skills", name, "SKILL.md").replace(/\s+/g, " ");
  assert.match(flat("browser-qa"), /Follow each click path of the surface you changed, not only "the page loads"/);
  assert.match(flat("browser-qa"), /the first use, a second use, an undo, an error and a reload/);
  assert.match(flat("verify"), /## The new-user pass, at a milestone end/);
  assert.match(flat("verify"), /One fresh agent gets only the product and its README/);
  assert.match(flat("verify"), /Where Codex is installed \(`codex` on the PATH\), run the milestone-end check there too/);
  const grill = read(BASIC, ".claude/skills/grill/SKILL.md");
  const at = grill.indexOf("Before you plan a new part, look for one that exists");
  assert.ok(at !== -1);
  assert.ok(grill.slice(at).split("\n\n")[0].split("\n").length <= 3, "at most 3 lines");
});

test("F102: database-migrations ships optional and off by default", (t) => {
  const { dir } = create(t, machine(t, ["claude"]));
  assert.ok(!has(dir, ".claude/skills/database-migrations"), "create leaves it off");
  const listed = factory(["skills", "list"], { cwd: dir }).skills.find((s) => s.name === "database-migrations");
  assert.equal(listed.optional, true);
  assert.equal(listed.installed, false);
  const text = read(BASIC, ".claude/skills/database-migrations/SKILL.md");
  for (const part of [/expand, then contract/i, /Backfill in batches/, /rollback of each step/, /no downtime/]) assert.match(text, part);
  factory(["skills", "enable", "database-migrations", "--project", dir]);
  assert.ok(has(dir, ".claude/skills/database-migrations/SKILL.md"), "a project with a database turns it on");
});

// ─────────────────────────────────────────── F103: grade past sessions, test a rule

test("F103: verify grades past sessions and tests a rule, harness-cli bounds a learned skill, and the agreement did not grow", () => {
  const verify = read(BASIC, ".claude/skills/verify/SKILL.md");
  const flat = verify.replace(/\s+/g, " ");
  assert.match(verify, /^## Grade past sessions$/m);
  for (const where of ["~/.claude/projects/", "~/.codex/sessions/", "~/.cursor/chats/", "~/.local/share/opencode/"]) assert.ok(verify.includes(where), where);
  for (const mark of ["a wrong guess", "a false done", "work given to the user", "a repeated correction", "a repeated procedure with no skill"])
    assert.ok(flat.toLowerCase().includes(mark), mark);
  for (const output of ["Lessons that no agent wrote", "Learned skills to split or cut", "Skills that no session opened"]) assert.ok(flat.includes(output), output);
  assert.match(verify, /^## Test a rule$/m);
  assert.match(flat, /three times with the rule, three times without it, and three times with a dummy rule of the same length/);
  assert.match(flat, /A rule with no effect leaves the agreement/);
  const cli = read(BASIC, ".claude/skills/harness-cli/SKILL.md").replace(/\s+/g, " ");
  assert.match(cli, /One procedure, at most 40 lines, steps and not facts/);
  assert.match(cli, /A lesson that is only a fact goes to `\.factory\/memory\.md`/);
  assert.ok(Buffer.byteLength(read(BASIC, "AGENTS.md")) <= 17500, "the agreement stays at its limit");
  const names = factory(["help"]).commands.map((c) => c.name);
  assert.ok(!names.some((n) => /grade|session-grade/.test(n)), "no new command");
  assert.deepEqual(fs.readdirSync(path.join(BASIC, ".factory/hooks")).sort(),
    ["board-commit.mjs", "claude.mjs", "cloud-guard.mjs", "cloud-question.mjs", "codex.mjs", "context-recovery.mjs", "cursor.mjs", "engine.mjs", "verify-reminder.mjs"], "no new hook");
});
