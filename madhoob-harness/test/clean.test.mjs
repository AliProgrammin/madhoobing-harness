// M22: the harness cleans up after itself. An update keeps one backup and the scratch of dead
// sessions goes (F094). Every delete stays inside the folder its rule names.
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

function run(args, cwd, env) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", env: cleanEnv(env) });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function json(args, cwd, env) {
  const r = run([...args, "--json"], cwd, env);
  return { code: r.code, data: JSON.parse(r.stdout) };
}

const goldenClean = {};
function project({ git = false } = {}) {
  const key = git ? "git" : "plain";
  if (!goldenClean[key]) {
    const base = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "clean-golden-")), "app");
    assert.equal(json(["create", base]).code, 0);
    if (git) {
      const gg = (...a) => execFileSync("git", a, { cwd: base, stdio: "pipe", encoding: "utf8" });
      gg("init", "-q", "-b", "main");
      gg("config", "user.email", "test@example.com");
      gg("config", "user.name", "Test");
      gg("add", "-A");
      gg("commit", "-qm", "F000 initial");
    }
    goldenClean[key] = base;
    process.on("exit", () => fs.rmSync(path.dirname(base), { recursive: true, force: true }));
  }
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "clean-test-")), "app");
  fs.cpSync(goldenClean[key], dir, { recursive: true, verbatimSymlinks: true });
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  return { dir, git: g };
}

const write = (file, text = "x\n") => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const age = (file, days) => {
  const t = new Date(Date.now() - days * 24 * 60 * 60_000);
  fs.utimesSync(file, t, t);
};

// ─────────────────────────────────────────── F094: one backup, no dead scratch

test("F094: update writes one backup of the files it replaces and deletes the older ones", () => {
  const { dir } = project();
  const state = path.join(dir, ".factory/state");
  write(path.join(state, "update-backup-2026-11-13-v41/AGENTS.md"), "old\n");
  write(path.join(state, "update-backup-2026-11-13-v42/AGENTS.md"), "old\n");
  write(path.join(dir, "notes/update-backup-keep.md"), "mine\n");
  fs.writeFileSync(path.join(dir, ".factory/version"), "41\n");
  fs.appendFileSync(path.join(dir, ".factory/hooks/engine.mjs"), "// version 41\n");
  const before = fs.readFileSync(path.join(dir, ".factory/hooks/engine.mjs"), "utf8");
  assert.equal(json(["update", dir]).code, 0);
  assert.deepEqual(fs.readdirSync(state).filter((n) => n.startsWith("update-backup")), ["update-backup"]);
  const backup = path.join(state, "update-backup");
  assert.equal(fs.readFileSync(path.join(backup, ".factory/version"), "utf8"), "41\n");
  assert.equal(fs.readFileSync(path.join(backup, ".factory/hooks/engine.mjs"), "utf8"), before);
  assert.ok(fs.existsSync(path.join(backup, "AGENTS.md")));
  assert.ok(fs.existsSync(path.join(backup, ".claude/skills/grilling/SKILL.md")));
  assert.ok(!fs.existsSync(path.join(backup, ".factory/memory.md")), "the board and memory are not harness files");
  assert.ok(fs.existsSync(path.join(dir, "notes/update-backup-keep.md")), "nothing outside .factory/state/ is deleted");
  // A second update of a new version replaces the backup; an update with nothing new keeps it.
  fs.writeFileSync(path.join(dir, ".factory/version"), "39\n");
  json(["update", dir]);
  assert.equal(fs.readFileSync(path.join(backup, ".factory/version"), "utf8"), "39\n");
  json(["update", dir]);
  assert.equal(fs.readFileSync(path.join(backup, ".factory/version"), "utf8"), "39\n");
  // A dry run writes and deletes nothing.
  write(path.join(state, "update-backup-old/x"));
  fs.writeFileSync(path.join(dir, ".factory/version"), "40\n");
  json(["update", dir, "--dry-run"]);
  assert.ok(fs.existsSync(path.join(state, "update-backup-old/x")));
  assert.equal(fs.readFileSync(path.join(backup, ".factory/version"), "utf8"), "39\n");
});

test("F094: a factory command deletes the scratch of a session with no heartbeat for 7 days and keeps the rest", () => {
  const { dir } = project();
  const state = path.join(dir, ".factory/state");
  const dead = ["goal-done-dead1", "keep-going-dead1", "keep-going-said-dead1", "keep-going-board-dead1", "keep-going-bg-dead1", "keep-going-jobs-dead1", "keep-going-checked-dead1", "verify-reminder-dead1", "notified-dead1", "brief-said-dead1", "goal-all-dead1"];
  const keep = ["goal-done-live1", "keep-going-live1", "keep-going-session", "verify-reminder-session", "last-next", "questions.json", "hook-pause", "goal-done-young1"];
  for (const name of [...dead, ...keep]) write(path.join(state, name));
  for (const name of [...dead, ...keep]) age(path.join(state, name), 30);
  age(path.join(state, "goal-done-young1"), 6);
  // live1 ran a command an hour ago: its heartbeat is fresh, and its old files stay.
  json(["status"], dir, { FACTORY_SESSION: "live1" });
  // dead1 has a heartbeat, 8 days old.
  write(path.join(state, "heartbeat/dead1"));
  age(path.join(state, "heartbeat/dead1"), 8);
  // A link named like scratch that points out of the project removes only the link.
  const outside = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "clean-outside-")), "keep.txt");
  write(outside, "outside\n");
  fs.symlinkSync(outside, path.join(state, "keep-going-dead2"));
  const old = new Date(Date.now() - 30 * 24 * 60 * 60_000);
  fs.lutimesSync(path.join(state, "keep-going-dead2"), old, old);
  assert.equal(json(["status"], dir).code, 0);
  for (const name of dead) assert.ok(!fs.existsSync(path.join(state, name)), `${name} goes`);
  for (const name of keep) assert.ok(fs.existsSync(path.join(state, name)), `${name} stays`);
  assert.ok(!fs.existsSync(path.join(state, "keep-going-dead2")), "the link goes");
  assert.equal(fs.readFileSync(outside, "utf8"), "outside\n", "the target of a link is never touched");
  assert.ok(fs.existsSync(path.join(state, "heartbeat/dead1")), "the heartbeat folder is not scratch");
});

// ─────────────────────────────────────────── F095: size --waste lists, size --clean removes what is safe

/** A git project with one item of each kind of waste. */
function wasteful() {
  const p = project({ git: true });
  const { dir, git } = p;
  write(path.join(dir, "src/a.js"), "export const a = 1;\n");
  write(path.join(dir, "src/copy-of-a.js"), "export const a = 1;\n");
  write(path.join(dir, "src/long.js"), "x\n".repeat(1501));
  write(path.join(dir, "assets/big.bin"), Buffer.alloc(1_100_000));
  write(path.join(dir, "out/build.txt"), "log\n");
  write(path.join(dir, "README.md"), "# Project\n\n## Working with agents\n\nRead `AGENTS.md` first.\n");
  git("add", "-A");
  git("commit", "-qm", "F000 product");
  fs.appendFileSync(path.join(dir, ".gitignore"), "\nout/\n");
  git("add", ".gitignore");
  git("commit", "-qm", "F000 ignore out");
  write(path.join(dir, ".factory/artifacts/old-shot.png"), "png\n");
  write(path.join(dir, ".factory/artifacts/linked-shot.png"), "png\n");
  write(path.join(dir, ".factory/artifacts/verify-v1.json"), "{}\n");
  write(path.join(dir, ".factory/artifacts/new-shot.png"), "png\n");
  for (const f of ["old-shot.png", "linked-shot.png", "verify-v1.json"]) age(path.join(dir, ".factory/artifacts", f), 40);
  json(["milestone", "new", "First"], dir);
  json(["ticket", "new", "Shot", "--milestone", "M1"], dir);
  fs.appendFileSync(path.join(dir, ".factory/tickets/todo/F001-shot.md"), "\nSee .factory/artifacts/linked-shot.png\n");
  write(path.join(dir, ".factory/state/update-backup-2026-11-13-v41/AGENTS.md"));
  return p;
}

test("F095: size --waste is read-only and lists each kind with a count and a size", () => {
  const { dir, git } = wasteful();
  const before = git("status", "--porcelain");
  const r = json(["size", "--waste"], dir);
  assert.equal(r.code, 0);
  const paths = (k) => r.data.kinds[k].map((i) => i.path);
  assert.deepEqual(paths("ignored"), ["out/build.txt"]);
  assert.deepEqual(paths("proofs"), [".factory/artifacts/old-shot.png"], "a linked file, a receipt and a new file are not waste");
  assert.deepEqual(paths("copies"), ["src/copy-of-a.js"]);
  assert.equal(r.data.kinds.copies[0].note, "same as src/a.js");
  assert.deepEqual(paths("long"), ["src/long.js"]);
  assert.deepEqual(paths("binary"), ["assets/big.bin"]);
  assert.deepEqual(paths("scratch"), [".factory/state/update-backup-2026-11-13-v41"]);
  assert.deepEqual(paths("readme"), ["README.md"]);
  assert.equal(r.data.count, 7);
  assert.ok(r.data.bytes > 1_100_000);
  const text = run(["size", "--waste"], dir).stdout;
  assert.match(text, /^waste {2}7 files, 1\.1 MB$/m);
  assert.match(text, /^ {2}tracked files that \.gitignore excludes: 1, 0\.0 MB\n {4}out\/build\.txt\n {4}A file added with git add -f can be intended\. Untrack one by hand: git rm --cached <path>$/m);
  assert.match(text, /^ {2}exact copies of tracked files: 1, 0\.0 MB\n {4}src\/copy-of-a\.js {2}\(same as src\/a\.js\)$/m);
  assert.equal(git("status", "--porcelain"), before, "nothing changed");
  assert.ok(fs.existsSync(path.join(dir, ".factory/artifacts/old-shot.png")));
});

test("F095: a waste: command of the project joins the list under project checks, with the size limit and failure line", () => {
  const { dir } = project({ git: true });
  fs.appendFileSync(path.join(dir, ".factory/config"), "waste: echo 'src/unused.ts: unused file'\n");
  assert.match(run(["size", "--waste"], dir).stdout, /\n {2}project checks: echo 'src\/unused\.ts: unused file'\n {4}src\/unused\.ts: unused file\n/);
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: local\nwaste: echo found; exit 3\n");
  assert.match(run(["size", "--waste"], dir).stdout, /\n {4}waste command failed \(exit 3\)\n {4}found\n/);
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: local\nwaste: sleep 5\n");
  const slow = run(["size", "--waste"], dir, { FACTORY_SIZE_LIMIT_MS: "300" });
  assert.equal(slow.code, 0);
  assert.match(slow.stdout, /the waste command passed its limit of 0\.3 s/);
});

test("B069: size --clean removes nothing without --yes, never untracks a file, and --yes removes only backups, dead scratch and untracked old proofs", () => {
  const { dir, git } = wasteful();
  // A link inside the artifacts folder that points out of the project, aged like an old proof.
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "clean-outside-"));
  write(path.join(outsideDir, "old.png"), "keep\n");
  age(path.join(outsideDir, "old.png"), 40);
  fs.symlinkSync(outsideDir, path.join(dir, ".factory/artifacts/linked-out"));
  const head = /^size --clean would remove 2 paths, 0\.0 MB: old update backups, dead scratch, and old proof files that git does not track and nothing links to\. It never removes a tracked file and never untracks one\.\n {2}\.factory\/state\/update-backup-2026-11-13-v41\n {2}\.factory\/artifacts\/old-shot\.png\nNothing is removed\. \.\/factory size --clean --yes removes these\.\n/;
  for (const args of [["size", "--clean"], ["size", "--clean", "--dry-run"], ["size", "--clean", "--yes", "--dry-run"]]) {
    const dry = run(args, dir);
    assert.equal(dry.code, 0);
    assert.match(dry.stdout, head, args.join(" "));
    assert.ok(fs.existsSync(path.join(dir, ".factory/artifacts/old-shot.png")));
    assert.ok(fs.existsSync(path.join(dir, ".factory/state/update-backup-2026-11-13-v41")));
  }
  const r = json(["size", "--clean", "--yes"], dir);
  assert.equal(r.code, 0);
  assert.equal(r.data.dryRun, false);
  assert.deepEqual(r.data.removed, [".factory/state/update-backup-2026-11-13-v41", ".factory/artifacts/old-shot.png"]);
  assert.match(run(["size", "--clean", "--yes"], dir).stdout, /^size --clean removed 0 paths, 0\.0 MB:/);
  assert.match(git("ls-files", "out"), /build\.txt/, "a tracked ignored file stays tracked");
  for (const kept of ["src/copy-of-a.js", "src/long.js", "assets/big.bin", "README.md", "out/build.txt", ".factory/artifacts/linked-shot.png", ".factory/artifacts/verify-v1.json"]) {
    assert.ok(fs.existsSync(path.join(dir, kept)), `${kept} stays a list`);
  }
  assert.equal(fs.readFileSync(path.join(outsideDir, "old.png"), "utf8"), "keep\n", "a delete never follows a link out");
});

test("B069: a link to a proof file or to a folder above it keeps it, and a tracked old proof is listed and never removed", () => {
  const { dir, git } = project({ git: true });
  const art = (rel) => path.join(dir, ".factory/artifacts", rel);
  for (const rel of ["editor/run1/shot.png", "plan-linked.txt", "memory-linked.txt", "archive-linked.txt", "tracked-old.txt", "lonely.txt", "editorial.txt", "edit/x.txt"]) {
    write(art(rel));
    age(art(rel), 40);
  }
  json(["ticket", "new", "Editor"], dir);
  fs.appendFileSync(path.join(dir, ".factory/tickets/todo/F001-editor.md"), "\nProof in .factory/artifacts/editor/ for each run.\n");
  write(path.join(dir, ".factory/plans/plan.md"), "See .factory/artifacts/plan-linked.txt\n");
  fs.appendFileSync(path.join(dir, ".factory/memory.md"), "\nmemory-linked.txt\n");
  write(path.join(dir, ".factory/memory-archive.md"), "archive-linked.txt\n");
  git("add", "-f", ".factory/artifacts/tracked-old.txt");
  git("commit", "-qm", "F001 proof");
  age(art("tracked-old.txt"), 40);
  const proofs = json(["size", "--waste"], dir).data.kinds.proofs;
  assert.deepEqual(proofs.map((p) => [p.path, p.note || ""]), [
    [".factory/artifacts/edit/x.txt", ""],
    [".factory/artifacts/editorial.txt", ""],
    [".factory/artifacts/lonely.txt", ""],
    [".factory/artifacts/tracked-old.txt", "tracked: remove it with git if you do not need it"],
  ], "a folder link covers each file below it, and a folder name inside another name is no link");
  assert.match(run(["size", "--waste"], dir).stdout, /\.factory\/artifacts\/tracked-old\.txt {2}\(tracked: remove it with git if you do not need it\)/);
  assert.deepEqual(json(["size", "--clean", "--yes"], dir).data.removed, [".factory/artifacts/edit/x.txt", ".factory/artifacts/editorial.txt", ".factory/artifacts/lonely.txt"]);
  assert.ok(fs.existsSync(art("tracked-old.txt")) && fs.existsSync(art("editor/run1/shot.png")));
});

test("B069: the stop hook and next --peek give the same output with waste present", () => {
  const { dir, git } = wasteful();
  json(["ticket", "move", "F001", "in-progress"], dir, { FACTORY_SESSION: "test" });
  const transcript = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "b069-")), "t.jsonl");
  fs.writeFileSync(transcript, JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next --json" } }] } }) + "\n");
  const look = () => {
    for (const f of fs.readdirSync(path.join(dir, ".factory/state")).filter((n) => n.startsWith("keep-going"))) fs.rmSync(path.join(dir, ".factory/state", f));
    const hook = (extra) => execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
      input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path: transcript, ...extra }), encoding: "utf8", env: cleanEnv(),
    });
    return [hook({ background_tasks: [{ id: "b1", type: "subagent", status: "running", description: "build F001" }] }), hook({}), run(["next", "--peek"], dir).stdout, run(["next", "--peek", "--json"], dir).stdout];
  };
  const withWaste = look();
  assert.ok(json(["size", "--waste"], dir).data.count > 0);
  for (const rel of ["src/copy-of-a.js", "src/long.js", "assets/big.bin", "out/build.txt", "README.md"]) git("rm", "-q", rel);
  git("commit", "-qm", "F000 clean");
  json(["size", "--clean", "--yes"], dir);
  assert.equal(json(["size", "--waste"], dir).data.count, 0);
  assert.deepEqual(look(), withWaste);
  assert.equal(withWaste[0], '{"systemMessage":"Waiting on background work: build F001. No other action is needed."}\n');
});

test("B069: verify ids does not read the harness files of a project", () => {
  const { dir, git } = project({ git: true });
  const id = json(["ticket", "new", "A ticket"], dir).data.item;
  write(path.join(dir, "sub/.factory/cli.mjs"), `const a = "${id}";\n`);
  write(path.join(dir, "sub/.factory/hooks/engine.mjs"), `const a = "${id}";\n`);
  write(path.join(dir, "src/app.js"), `const a = "${id}";\n`);
  git("add", "-A");
  git("commit", "-qm", "F001 code");
  fs.appendFileSync(path.join(dir, ".factory/cli.mjs"), `const extra = "${id}";\n`);
  git("add", "-f", ".factory/cli.mjs");
  assert.deepEqual(json(["verify", "ids"], dir).data.found.map((f) => f.file), ["src/app.js"]);
});

test("F095: report has one Waste line with --metrics; next says it one time for each goal and proposes a clean-up when a milestone is complete", () => {
  const { dir } = wasteful();
  assert.doesNotMatch(run(["report", "Clean it", "Done"], dir).stdout, /^- Waste:/m);
  const report = run(["report", "--metrics", "Clean it", "Done"], dir);
  assert.match(report.stdout, /^- Waste: 7 files, 1\.1 MB: \.\/factory size --waste$/m);
  const first = json(["next"], dir);
  assert.equal(first.data.waste.line, "Waste: 7 files, 1.1 MB: ./factory size --waste");
  assert.equal(first.data.waste.cleanup, undefined, "no milestone is complete");
  assert.equal(json(["next"], dir).data.waste, undefined, "one time for each goal");
  assert.equal(json(["next", "--peek"], dir).data.waste, undefined, "a peek never counts");
  json(["ticket", "move", "F001", "in-progress"], dir);
  json(["ticket", "move", "F001", "done"], dir);
  const done = run(["next"], dir);
  assert.match(done.stdout, /\n\nWaste: 7 files, 1\.1 MB: \.\/factory size --waste\n {2}M1 is complete\. Propose this ticket to the user: \.\/factory ticket new "Clean the waste of the project" --type chore\n {2}Done when:\n {2}- \[ \] \.\/factory size --clean --yes ran/);
  assert.equal(json(["next"], dir).data.waste, undefined, "proposed one time");
  assert.equal(fs.readdirSync(path.join(dir, ".factory/tickets/todo")).filter((f) => f.endsWith(".md")).length, 0, "next creates no ticket");
  // goal done ends the goal (and auto-prunes the 40-day untracked proof); the next goal hears the line again.
  json(["goal", "done", "x"], dir);
  assert.equal(json(["next"], dir).data.waste?.line, "Waste: 6 files, 1.1 MB: ./factory size --waste");
});

test("F095: no new top-level command", () => {
  const names = json(["help"]).data.commands.map((c) => c.name).sort();
  // M27 adds two: access (F134) and show (F132, the short form that the app reads).
  assert.deepEqual(names, ["access", "agent", "ask", "brief", "changes", "create", "diagram", "done", "goal", "help", "init", "memory", "milestone", "next", "pause", "people", "questions", "report", "review", "scout", "session", "show", "size", "skills", "slot", "start", "status", "target", "ticket", "uninstall", "update", "verify"]);
});

// ─────────────────────────────────────────── F096: agents know the kinds of waste; ids in strings

test("F096: verify ids reports a board id in a string literal of tracked source, not in a comment, a test name or a test folder", () => {
  const { dir, git } = project({ git: true });
  const id = json(["ticket", "new", "A ticket"], dir).data.item;
  write(path.join(dir, "src/cli.js"), `// ${id}: a comment\n/* ${id} in a block */\nconst help = "Run it - ${id}";\nconst t = \`two\nlines ${id}\`;\ntest("${id} works", () => {});\n`);
  write(path.join(dir, "src/tool.ts"), `const a = 'it\\'s ${id}'; // ${id}\n`);
  write(path.join(dir, "app/main.py"), `# ${id} comment\nx = "a # not a comment ${id}"\ny = """doc\n${id}"""\nz = '${id}'  # ${id}\n`);
  write(path.join(dir, "cmd/main.go"), `package main\n// ${id}\nvar a = "${id}"\nvar b = \`raw \\ ${id}\`\n/* ${id} */\n`);
  write(path.join(dir, "test/cli.test.js"), `const s = "${id}";\n`);
  write(path.join(dir, "src/cli.test.js"), `const s = "${id}";\n`);
  write(path.join(dir, "cmd/main_test.go"), `var s = "${id}"\n`);
  write(path.join(dir, "src/untracked.js"), `const s = "${id}";\n`);
  git("add", "src/cli.js", "src/tool.ts", "app/main.py", "cmd/main.go", "test/cli.test.js", "src/cli.test.js", "cmd/main_test.go");
  const r = json(["verify", "ids"], dir);
  assert.equal(r.code, 1);
  assert.deepEqual(r.data.found.map((f) => `${f.file}:${f.line}`), [
    "app/main.py:2", "app/main.py:4", "app/main.py:5",
    "cmd/main.go:3", "cmd/main.go:4",
    "src/cli.js:3", "src/cli.js:5", "src/tool.ts:1",
  ]);
});

test("F096: the harness-cli skill names the 7 kinds of waste and where each goes; project.md names the place for content that is not product", () => {
  const skill = fs.readFileSync(path.resolve(here, "../templates/basic/.claude/skills/harness-cli/SKILL.md"), "utf8");
  const section = skill.slice(skill.indexOf("## What does not belong in the repo"), skill.indexOf("## Statuses"));
  for (const kind of ["Content that is not product", "A board id in text for a user or a model", "A hand copy", "Tool output", "A one-off script after its use", "A file over 1,500 lines", "A template leftover"]) {
    assert.match(section, new RegExp(`^\\| ${kind}.*\\| .+ \\|$`, "m"), kind);
  }
  const { dir } = project();
  const rules = path.join(dir, ".factory/project.md");
  assert.match(fs.readFileSync(rules, "utf8"), /^Content that is not product \(transcripts, research, notes\) goes here, outside this repo:$/m);
  fs.writeFileSync(rules, "# Project rules\n\nOur own.\n");
  fs.writeFileSync(path.join(dir, ".factory/version"), "41\n");
  assert.equal(json(["update", dir]).code, 0);
  assert.equal(fs.readFileSync(rules, "utf8"), "# Project rules\n\nOur own.\n", "update does not change an existing project.md");
});

// ─────────────────────────────────────────── F102: one look from outside at a milestone end

test("F102: next proposes the new-user pass one time when a milestone is complete, with or without waste, and creates nothing", () => {
  for (const { dir } of [wasteful(), project({ git: true })]) {
    if (!fs.existsSync(path.join(dir, ".factory/milestones/M1-first.md"))) {
      json(["milestone", "new", "First"], dir);
      json(["ticket", "new", "Shot", "--milestone", "M1"], dir);
    }
    assert.equal(json(["next"], dir).data.newUserPass, undefined, "no milestone is complete");
    json(["ticket", "move", "F001", "in-progress"], dir);
    json(["ticket", "move", "F001", "done"], dir);
    const r = run(["next"], dir);
    assert.match(r.stdout, /\n {2}M1 is complete\. Propose the new-user pass of the verify skill to the user: one agent gets only the product and its README, installs it, uses it, and lists what is hard\./);
    const again = json(["next"], dir);
    assert.equal(again.data.newUserPass, undefined, "proposed one time");
    assert.equal(fs.readdirSync(path.join(dir, ".factory/tickets/todo")).filter((f) => f.endsWith(".md")).length, 0, "next creates no ticket");
  }
});
