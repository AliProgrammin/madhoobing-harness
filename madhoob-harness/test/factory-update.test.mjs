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

// ─────────────────────────────────────────── catching an old project up

// What an adopted project's CLI looks like when it predates a command.
const OLD_CLI =
  "#!/usr/bin/env node\nprocess.stderr.write(`error: no command '${process.argv[2]}'\\n`);\nprocess.exit(2);\n";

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
  const skill = path.join(dir, ".claude/skills/verify/SKILL.md");
  const template = fs.readFileSync(skill, "utf8");
  fs.writeFileSync(skill, shippedV44(".claude/skills/verify/SKILL.md"));

  const r = json(["update", dir]);
  assert.equal(r.data.updated, true);
  assert.deepEqual(r.data.skills, ["verify"]);
  assert.match(r.stdout, /\.claude\/skills\/verify/);
  assert.equal(fs.readFileSync(skill, "utf8"), template, "the template text is back");
  assert.ok(r.data.agreement, "and the agreement's skills region was rewritten");
});

// Every file of a skill, not just its SKILL.md.
test("update rewrites the other files a skill carries", () => {
  const dir = project();
  json(["skills", "enable", "harness-cli", "--project", dir]);
  const formats = path.join(dir, ".claude/skills/harness-cli/FORMATS.md");
  const template = fs.readFileSync(formats, "utf8");
  fs.writeFileSync(formats, shippedV44(".claude/skills/harness-cli/FORMATS.md"));

  const r = json(["update", dir]);
  assert.deepEqual(r.data.skills, ["harness-cli"], "the skill that drifted is the one named");
  assert.equal(fs.readFileSync(formats, "utf8"), template);
});

test("update leaves a skill the project wrote itself byte-identical", () => {
  const dir = project();
  fs.mkdirSync(path.join(dir, ".claude/skills/theirs"));
  fs.writeFileSync(path.join(dir, ".claude/skills/theirs/SKILL.md"), "theirs\n");
  const before = hashTree(path.join(dir, ".claude/skills/theirs"));
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), shippedV44(".claude/skills/verify/SKILL.md"));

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
  fs.writeFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), shippedV44(".claude/skills/verify/SKILL.md"));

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

// The copy inside a project cannot write hooks, settings or the agreement either. When the
// hooks are gone it must say so, file by file, and not call the project updated.
test("update from a project's own copy names every hook it could not put back", () => {
  const dir = gitRepo(project());
  execFileSync("git", ["config", "--local", "core.hooksPath", ".githooks"], { cwd: dir });
  const hooks = templateHooks();
  assert.equal(hooks.length, 20, "the template ships twenty hook files");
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
  assert.equal(stop.length, 1, "one combined Stop hook entry");
  assert.ok(stop.some((c) => c.includes("stop-runner.mjs")), "stop-runner runs board commit, stop decision, and verify reminder on Stop");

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

test("the recovery hook gives a session that did not come from a compaction the page rules only", () => {
  const dir = project();
  const raw = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    input: JSON.stringify({ source: "startup", cwd: dir }),
    encoding: "utf8",
  });
  // F141 (plans): each session reads where the user sees a plan. The board comes after a compaction only.
  const text = JSON.parse(raw).hookSpecificOutput.additionalContext;
  assert.match(text, /^A plan, a question for the user, or a status is never a new HTML page\./);
  assert.doesNotMatch(text, /The board:/);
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
  assert.match(r.reason, /start F001/);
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

  // M28: a ticket parked for the user says so: it waits for the owner's try.
  json(["ticket", "move", "F001", "in-review", "--waits", "user", "--why", "the owner tries the delegated result live"], { cwd: dir });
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
  // F141: a ticket in review that waits for a live proof is work: the push names the proof.
  assert.match(r.reason, /F001 waits for a live proof/);
  assert.match(r.reason, /Nothing on this board waits on the user/);
});

test("the reminder is said once and then the hook goes quiet", () => {
  const dir = project();
  json(["skills", "enable", "review-gates", "--project", dir]);
  json(["ticket", "new", "With the user"], { cwd: dir });
  json(["ticket", "move", "F001", "in-review"], { cwd: dir });
  // M28: a ticket for the owner's try holds no stop: no reminder at all, and no loop.
  json(["ticket", "review", "F001", "user", "--why", "only the owner can sign in on the phone"], { cwd: dir });

  // any output at all wakes the agent again, so repeating the reminder is a loop:
  // 162 identical nudges over half an hour is what this test exists to prevent
  const blocks = Array.from({ length: 20 }, () => hook(dir)?.decision).filter((d) => d === "block").length;
  assert.ok(blocks <= 1, `at most one push, then hold: ${blocks}`);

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
  fs.rmSync(path.join(dir, ".claude/skills/grilling"), { recursive: true });
  const r = json(["next"], { cwd: dir });
  assert.deepEqual(r.data.stale.missing, ["grilling"]);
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
  // F134: the 3 lines of where we are come first, under the heading.
  assert.match(first.data.text, /^## \d{4}-\d{2}-\d{2} \d{2}:\d{2} - F001\nFinished: .+\nOpen it: .+\nLeft: .+\nYou asked for: sign-in with email\n- Sign-in works.\n- Password reset is next.\n$/);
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

  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/grilling/SKILL.md")));
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/impeccable/SKILL.md")));
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/product-discovery/SKILL.md")));
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/spec/SKILL.md")));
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
  assert.ok(/`grilling`/.test(agreement), "while the rest are still listed");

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
  const r = json(["skills", "disable", "grilling", "--project", dir]);
  assert.equal(r.data.error.code, "not-optional");
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/grilling")));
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
  assert.match(fs.readFileSync(path.join(dir, ".factory/working-agreement.md"), "utf8"), /`grilling`/);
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

