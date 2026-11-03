// The subagents the harness ships in .claude/agents/, and the .agents/skills link that lets
// Codex list the harness skills: Codex reads repo skills only from .agents/skills.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const BASIC = path.resolve(HERE, "../templates/basic");
const AGENT = ".claude/agents/red-team-reviewer.md";
const LINK = ".agents/skills";
const TARGET = "../.claude/skills";
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");

// A test's session is the one it names, never the terminal's.
function env() {
  const e = { ...process.env };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) delete e[k];
  return e;
}

function run(args, cwd, cli = CLI) {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return r.stdout;
}

const factory = (args, cwd, cli) => JSON.parse(run([...args, "--json"], cwd, cli));

function tmp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-agents-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function created(t) {
  const dir = path.join(tmp(t), "app");
  factory(["create", dir]);
  return dir;
}

/** A repository with files of its own, before init. */
function existing(t) {
  const dir = tmp(t);
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: dir }).status, 0);
  fs.writeFileSync(path.join(dir, "README.md"), "An existing project.\n");
  return dir;
}

const lstat = (file) => {
  try {
    return fs.lstatSync(file);
  } catch {
    return null;
  }
};

/** The link is the harness's: relative, to ../.claude/skills, and Codex sees every harness skill through it. */
function assertLinked(dir) {
  const link = path.join(dir, LINK);
  assert.ok(lstat(link)?.isSymbolicLink(), `${LINK} is a link`);
  assert.equal(fs.readlinkSync(link), TARGET);
  assert.deepEqual(fs.readdirSync(link).sort(), fs.readdirSync(path.join(dir, ".claude/skills")).sort());
  assert.ok(fs.existsSync(path.join(link, "red-team-review", "SKILL.md")), "Codex finds the red-team-review skill");
}

test("create ships .claude/agents/ and links .agents/skills to .claude/skills", (t) => {
  const dir = created(t);
  assert.equal(read(dir, AGENT), read(BASIC, AGENT));
  assertLinked(dir);
});

test("init ships .claude/agents/ and the link, and leaves the project's own .agents/ files alone", (t) => {
  const dir = existing(t);
  fs.mkdirSync(path.join(dir, ".agents"));
  fs.writeFileSync(path.join(dir, ".agents/product-context.md"), "Ours.\n");
  const data = factory(["init", dir], dir);
  assert.equal(read(dir, AGENT), read(BASIC, AGENT));
  assertLinked(dir);
  assert.equal(data.codexSkills, "linked");
  assert.equal(read(dir, ".agents/product-context.md"), "Ours.\n");
});

test("init keeps a .agents/skills folder of the project's own and says so", (t) => {
  const dir = existing(t);
  fs.mkdirSync(path.join(dir, ".agents/skills/mine"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".agents/skills/mine/SKILL.md"), "Mine.\n");
  const data = factory(["init", dir], dir);
  assert.equal(data.codexSkills, "kept-yours");
  assert.match(data.codexSkillsNote, /\.agents\/skills/);
  assert.ok(!lstat(path.join(dir, LINK)).isSymbolicLink());
  assert.equal(read(dir, ".agents/skills/mine/SKILL.md"), "Mine.\n");
});

test("update writes a missing shipped agent and the missing link", (t) => {
  const dir = created(t);
  fs.rmSync(path.join(dir, ".claude/agents"), { recursive: true });
  fs.rmSync(path.join(dir, ".agents"), { recursive: true });
  const data = factory(["update", dir]);
  assert.equal(data.updated, true);
  assert.equal(data.surfaces.agents[AGENT], "refreshed");
  assert.equal(data.surfaces.codexSkills, "linked");
  assert.ok(data.files.includes(AGENT) && data.files.includes(LINK));
  assert.equal(read(dir, AGENT), read(BASIC, AGENT));
  assertLinked(dir);

  const again = factory(["update", dir]);
  assert.equal(again.updated, false);
  assert.equal(again.surfaces.agents[AGENT], "already-current");
  assert.equal(again.surfaces.codexSkills, "already-current");
});

test("update --dry-run writes neither the agent nor the link", (t) => {
  const dir = created(t);
  fs.rmSync(path.join(dir, ".claude/agents"), { recursive: true });
  fs.rmSync(path.join(dir, ".agents"), { recursive: true });
  const data = factory(["update", dir, "--dry-run"]);
  assert.equal(data.surfaces.agents[AGENT], "refreshed");
  assert.equal(data.surfaces.codexSkills, "linked");
  assert.ok(!fs.existsSync(path.join(dir, AGENT)));
  assert.equal(lstat(path.join(dir, ".agents")), null);
});

test("update keeps an agent the user edited and reports it as kept as yours", (t) => {
  const dir = created(t);
  fs.writeFileSync(path.join(dir, AGENT), "My reviewer.\n");
  const data = factory(["update", dir]);
  assert.equal(data.surfaces.agents[AGENT], "kept-yours");
  assert.ok(data.kept.includes(AGENT));
  assert.equal(read(dir, AGENT), "My reviewer.\n");
  assert.match(run(["update", dir]), new RegExp(`kept as yours: .*${AGENT.replace(/\./g, "\\.")}`));
});

test("update reports a .agents/skills folder or a different link, and touches neither", (t) => {
  for (const kind of ["folder", "link"]) {
    const dir = created(t);
    fs.rmSync(path.join(dir, LINK));
    if (kind === "folder") {
      fs.mkdirSync(path.join(dir, LINK, "mine"), { recursive: true });
      fs.writeFileSync(path.join(dir, LINK, "mine/SKILL.md"), "Mine.\n");
    } else {
      fs.mkdirSync(path.join(dir, "my-skills"));
      fs.symlinkSync("../my-skills", path.join(dir, LINK), "dir");
    }
    const data = factory(["update", dir]);
    assert.equal(data.surfaces.codexSkills, "kept-yours", kind);
    assert.ok(data.kept.includes(LINK), kind);
    assert.match(data.codexSkillsNote, kind === "folder" ? /folder/ : /my-skills/);
    assert.match(run(["update", dir]), /\.agents\/skills/);
    if (kind === "folder") assert.equal(read(dir, LINK, "mine/SKILL.md"), "Mine.\n");
    else assert.equal(fs.readlinkSync(path.join(dir, LINK)), "../my-skills");
  }
});

test("uninstall removes the shipped agent and the harness link, from the harness and from inside", (t) => {
  for (const inside of [false, true]) {
    const dir = created(t);
    fs.writeFileSync(path.join(dir, ".agents/product-context.md"), "Ours.\n");
    const data = inside
      ? factory(["uninstall", "--force"], dir, path.join(dir, ".factory/cli.mjs"))
      : factory(["uninstall", dir, "--force"]);
    assert.ok(data.removed.includes(LINK), `inside: ${inside}`);
    assert.ok(data.removed.includes(AGENT), `inside: ${inside}`);
    assert.equal(lstat(path.join(dir, LINK)), null);
    assert.ok(!fs.existsSync(path.join(dir, AGENT)));
    assert.equal(read(dir, ".agents/product-context.md"), "Ours.\n", "the project's own .agents/ file stays");
  }
});

test("uninstall leaves a .agents/skills link that is not the harness's", (t) => {
  const dir = created(t);
  fs.rmSync(path.join(dir, LINK));
  fs.mkdirSync(path.join(dir, "my-skills"));
  fs.writeFileSync(path.join(dir, "my-skills/keep.md"), "Keep.\n");
  fs.symlinkSync("../my-skills", path.join(dir, LINK), "dir");
  const data = factory(["uninstall", dir, "--force"]);
  assert.ok(!data.removed.includes(LINK));
  assert.equal(fs.readlinkSync(path.join(dir, LINK)), "../my-skills");
  assert.equal(read(dir, "my-skills/keep.md"), "Keep.\n");
});
