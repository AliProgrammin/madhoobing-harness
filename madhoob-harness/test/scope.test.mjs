// M21: the harness keeps a product small and close to the brief. The brief is a file and each
// ticket names the line it serves (F090), size is a number (F091), a new decision lists the open
// tickets that name the same thing (F092), and the board ids stay out of product text (F093).
// Every part is a guideline: it counts and lists, and it never refuses work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { legacyWait } from "./_stop-hook-helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, "../bin/factory.mjs");
const BASIC = path.resolve(here, "../templates/basic");
const LOCK = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "scope-lock-")), "factory-heavy.lock");

function cleanEnv(extra = {}) {
  const env = { ...process.env, FACTORY_HEAVY_LOCK_FILE: LOCK, ...extra };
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

const goldenScope = {};
function project({ git = false } = {}) {
  const key = git ? "git" : "plain";
  if (!goldenScope[key]) {
    const base = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "scope-golden-")), "app");
    assert.equal(json(["create", base]).code, 0);
    if (git) {
      const gg = (...a) => execFileSync("git", a, { cwd: base, stdio: "pipe", encoding: "utf8" });
      gg("init", "-q", "-b", "main");
      gg("config", "user.email", "test@example.com");
      gg("config", "user.name", "Test");
      gg("add", "-A");
      gg("commit", "-qm", "F000 initial");
    }
    goldenScope[key] = base;
    process.on("exit", () => fs.rmSync(path.dirname(base), { recursive: true, force: true }));
  }
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "scope-test-")), "app");
  fs.cpSync(goldenScope[key], dir, { recursive: true, verbatimSymlinks: true });
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  return { dir, git: g };
}

const skill = (name) => fs.readFileSync(path.join(BASIC, ".claude/skills", name, "SKILL.md"), "utf8").replace(/\s+/g, " ");

// F143: ticket new refuses a ticket with no line of the brief; a ticket from before can still have none.
function noServes(dir, title) {
  const r = json(["ticket", "new", title, "--serves", "outside", "--why", "old"], dir).data;
  const f = path.join(dir, r.path);
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^serves:.*\n/m, "").replace(/^outside-why:.*\n/m, ""));
  return r.item;
}

// ─────────────────────────────────────────── F090: the brief and the serves line

test("F090: brief set writes numbered lines in the user's words and brief prints them", () => {
  const { dir } = project();
  const set = run(["brief", "set", "A todo list for one person.\n- Items sync to a phone\n\nNo accounts."], dir);
  assert.equal(set.code, 0, set.stderr);
  const text = fs.readFileSync(path.join(dir, ".factory/brief.md"), "utf8");
  assert.match(text, /^R1\. A todo list for one person\.$/m);
  assert.match(text, /^R2\. Items sync to a phone$/m);
  assert.match(text, /^R3\. No accounts\.$/m);
  const { data } = json(["brief"], dir);
  assert.deepEqual(data.lines.map((l) => l.id), ["R1", "R2", "R3"]);
  assert.match(run(["brief"], dir).stdout, /R2 {2}Items sync to a phone/);
  // From a file, and a second set without --force keeps the first brief.
  fs.writeFileSync(path.join(dir, "ask.txt"), "One line only\n");
  assert.equal(json(["brief", "set", "--file", "ask.txt"], dir).data.error.code, "brief-exists");
  assert.equal(json(["brief", "set", "--file", "ask.txt", "--force"], dir).code, 0);
  assert.deepEqual(json(["brief"], dir).data.lines, [{ id: "R1", text: "One line only", tickets: 0, done: 0, verified: 0 }]);
});

test("F090: the help names the brief command and its path", () => {
  const { data } = json(["help"]);
  assert.ok(data.commands.some((c) => c.name === "brief"));
  assert.equal(data.layout.brief, ".factory/brief.md");
  assert.match(run(["help", "ticket"]).stdout, /--serves/);
});

test("F090: ticket new takes --serves, and a line that is not in the brief is an error with a reason", () => {
  const { dir } = project();
  run(["brief", "set", "First need\nSecond need"], dir);
  const ok = json(["ticket", "new", "Build the first", "--serves", "r1,R2"], dir);
  assert.equal(ok.code, 0);
  assert.match(fs.readFileSync(path.join(dir, ok.data.path), "utf8"), /^serves: \[R1, R2\]$/m);
  const outside = json(["ticket", "new", "Add a dashboard", "--serves", "outside", "--why", "not agreed yet"], dir);
  assert.match(fs.readFileSync(path.join(dir, outside.data.path), "utf8"), /^serves: outside$/m);
  const bad = json(["ticket", "new", "Something", "--serves", "R7"], dir);
  assert.equal(bad.code, 2);
  assert.equal(bad.data.error.code, "unknown-brief-line");
  assert.match(bad.data.error.message, /R7 is not a line of \.factory\/brief\.md/);
});

test("F090: brief outside lists the open tickets that serve no line or say outside, with a count", () => {
  const { dir } = project();
  run(["brief", "set", "First need\nSecond need"], dir);
  json(["ticket", "new", "Serves one", "--serves", "R1"], dir);
  json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir);
  noServes(dir, "No serves line");
  const gone = json(["ticket", "new", "Cancelled outside", "--serves", "outside", "--why", "not agreed yet"], dir).data.item;
  run(["ticket", "move", gone, "cancelled"], dir);
  const { code, data } = json(["brief", "outside"], dir);
  assert.equal(code, 0);
  assert.equal(data.count, 2);
  assert.deepEqual(data.tickets.map((t) => t.title), ["Add CI", "No serves line"]);
  const human = run(["brief", "outside"], dir).stdout;
  assert.match(human, /2 open tickets are outside the brief/);
  assert.match(human, /wait for the user's yes/);
});

test("F090: brief shows the coverage of each line, and report counts the lines with no ticket", () => {
  const { dir } = project();
  run(["brief", "set", "First need\nSecond need\nThird need"], dir);
  const a = json(["ticket", "new", "A", "--serves", "R1"], dir).data.item;
  json(["ticket", "new", "B", "--serves", "R1,R3"], dir);
  run(["ticket", "move", a, "done"], dir);
  const { data } = json(["brief"], dir);
  assert.deepEqual(data.lines.map((l) => [l.id, l.tickets, l.done]), [["R1", 2, 1], ["R2", 0, 0], ["R3", 1, 0]]);
  assert.equal(data.noTicket, 1);
  const human = run(["brief"], dir).stdout;
  assert.match(human, /R1 {2}First need\n {6}2 tickets, 1 done/);
  assert.match(human, /R2 {2}Second need\n {6}no ticket/);
  const report = json(["report", "the app", "it runs"], dir).data;
  assert.equal(report.brief.noTicket, 1);
  assert.match(report.text, /1 line of the brief has no ticket: R2/);
});

test("brief tracks verified proof for done tickets and flags unverified done work", () => {
  const { dir } = project();
  run(["brief", "set", "First need\nSecond need"], dir);
  const a = json(["ticket", "new", "A", "--serves", "R1"], dir).data.item;
  const b = json(["ticket", "new", "B", "--serves", "R2"], dir).data.item;
  run(["ticket", "move", a, "done"], dir);
  run(["ticket", "move", b, "done"], dir);
  const before = json(["brief"], dir).data;
  assert.equal(before.unverifiedDone, 2);
  assert.deepEqual(before.lines.map((l) => [l.id, l.done, l.verified]), [["R1", 1, 0], ["R2", 1, 0]]);
  assert.match(run(["brief"], dir).stdout, /2 done with no recorded proof/);

  // Checks satisfy proof on A; evidence satisfies proof on B.
  assert.equal(run(["ticket", "checks", a, "npm test"], dir).code, 0);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/b-proof.txt"), "ok\n");
  assert.equal(run(["ticket", "evidence", b, ".factory/artifacts/b-proof.txt", "live run"], dir).code, 0);

  const after = json(["brief"], dir).data;
  assert.equal(after.unverifiedDone, 0);
  assert.deepEqual(after.lines.map((l) => [l.id, l.done, l.verified]), [["R1", 1, 1], ["R2", 1, 1]]);
  assert.match(run(["brief"], dir).stdout, /1 ticket, 1 done, 1 verified/);
  assert.doesNotMatch(run(["brief"], dir).stdout, /done with no recorded proof/);
});

test("F090: status, report and next show the tickets outside the brief, and next says it once", () => {
  const { dir } = project();
  run(["brief", "set", "First need"], dir);
  json(["ticket", "new", "In scope", "--serves", "R1"], dir);
  const outside = json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir).data.item;
  assert.equal(json(["status"], dir).data.brief.outside, 1);
  assert.match(run(["status"], dir).stdout, /outside the brief: 1 open ticket/);
  const report = json(["report", "the app", "it runs"], dir).data;
  assert.equal(report.brief.outside, 1);
  assert.match(report.text, /1 open ticket is outside the brief and waits for your yes: F002/);
  const first = json(["next"], dir).data;
  assert.deepEqual(first.outsideBrief.tickets, [outside]);
  assert.equal(json(["next"], dir).data.outsideBrief, undefined, "said once, not on every next");
  // A new ticket outside the brief changes the list, so next says it again.
  json(["ticket", "new", "Add a dashboard", "--serves", "outside", "--why", "not agreed yet"], dir);
  assert.equal(json(["next"], dir).data.outsideBrief.count, 2);
});

test("F090: nothing refuses work because of the brief", () => {
  const { dir } = project();
  run(["brief", "set", "First need"], dir);
  const id = json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir).data.item;
  assert.equal(json(["next"], dir).data.action, "ask");
  for (const status of ["in-progress", "in-review", "done"]) assert.equal(run(["ticket", "move", id, status], dir).code, 0);
});

test("F090: a project with no brief sees no change in any output", () => {
  const { dir } = project();
  const id = json(["ticket", "new", "Plain ticket"], dir).data;
  assert.doesNotMatch(fs.readFileSync(path.join(dir, id.path), "utf8"), /serves/);
  for (const args of [["status"], ["next", "--peek"], ["report", "the app", "it runs"]]) {
    const out = run(args, dir).stdout;
    assert.doesNotMatch(out, /brief/i, args.join(" "));
    assert.equal(json(args, dir).data.brief, undefined, args.join(" "));
    assert.equal(json(args, dir).data.outsideBrief, undefined, args.join(" "));
  }
  assert.equal(json(["brief"], dir).data.error.code, "no-brief");
});

test("F090: the agreement names brief set, and harness-cli has its format", () => {
  const agreement = fs.readFileSync(path.resolve(here, "../templates/basic/AGENTS.md"), "utf8");
  assert.match(agreement, /`\.\/factory brief set`/);
  const cli = skill("harness-cli");
  assert.match(cli, /R1\. <a line of the request, in the user's words>/);
  assert.match(cli, /`serves: \[R1, R3\]`/);
  assert.match(cli, /`serves: outside`/);
});

// ─────────────────────────────────────────── F091: size as a number

function sizedProject() {
  const p = project({ git: true });
  fs.writeFileSync(path.join(p.dir, "app.js"), "a\nb\nc\n");
  fs.writeFileSync(path.join(p.dir, "package-lock.json"), "{\n}\n");
  fs.writeFileSync(path.join(p.dir, "logo.png"), Buffer.from([0, 1, 2, 0, 10, 0]));
  fs.writeFileSync(path.join(p.dir, ".claude/notes.md"), "x\ny\n");
  p.git("add", "-A");
  p.git("commit", "-qm", "F001 app");
  return p;
}

// The product lines of a fresh project: the files create wrote, less .factory/ and .claude/.
function baseline(dir) {
  return Number(run(["size", "--number"], dir).stdout.trim());
}

test("F091: size counts tracked product lines, not the harness files, lock files or binary files", () => {
  const { dir, git } = project({ git: true });
  const before = baseline(dir);
  // A new project has only the template's own product files: .gitignore, package.json, a smoke test.
  assert.ok(before < 100, `a new project counts ${before} lines`);
  fs.writeFileSync(path.join(dir, "app.js"), "a\nb\nc\n");
  fs.writeFileSync(path.join(dir, "untracked.js"), "not\ncounted\n");
  fs.writeFileSync(path.join(dir, "package-lock.json"), "{\n}\n");
  fs.writeFileSync(path.join(dir, "logo.png"), Buffer.from([0, 1, 2, 0, 10, 0]));
  fs.writeFileSync(path.join(dir, ".claude/notes.md"), "x\ny\n");
  git("add", "app.js", "package-lock.json", "logo.png", ".claude/notes.md");
  git("commit", "-qm", "F001 app");
  const r = run(["size", "--number"], dir);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /^\d+\n$/);
  assert.equal(Number(r.stdout), before + 3);
});

test("F091: size gives lines added and removed since the goal started", () => {
  const { dir, git } = sizedProject();
  json(["ticket", "new", "Work"], dir);
  json(["next"], dir); // the first next of a goal records where it started
  fs.writeFileSync(path.join(dir, "app.js"), "a\nB\nc\nd\n");
  git("commit", "-qam", "F001 more");
  const { data } = json(["size"], dir);
  assert.equal(data.added, 2);
  assert.equal(data.removed, 1);
  assert.match(run(["size"], dir).stdout, /\+2 -1 since the goal started/);
  // goal done ends the goal; the next goal starts at the next next.
  run(["goal", "done", "the work"], dir);
  json(["next"], dir);
  assert.equal(json(["size"], dir).data.added, 0);
});

test("F091: a size command in .factory/config adds named numbers, which the CLI does not judge", () => {
  const { dir } = sizedProject();
  json(["next"], dir);
  fs.appendFileSync(path.join(dir, ".factory/config"), "size: node -e \"console.log('tests: 42'); console.log('noise'); console.log('bundle kb: 310')\"\n");
  const { data } = json(["size"], dir);
  assert.deepEqual(data.numbers, [{ name: "tests", value: 42 }, { name: "bundle kb", value: 310 }]);
  assert.match(run(["size"], dir).stdout, /tests: 42/);
  const report = json(["report", "--metrics", "the app", "it runs"], dir).data;
  assert.match(report.text, /^- Size: \d+ lines, \+0 -0 since the goal started; tests: 42, bundle kb: 310$/m);
});

test("F091: report has one size line with --metrics, and no line outside git", () => {
  const { dir } = sizedProject();
  assert.doesNotMatch(json(["report", "the app", "it runs"], dir).data.text, /^- Size:/m);
  const text = json(["report", "--metrics", "the app", "it runs"], dir).data.text;
  assert.equal(text.split("\n").filter((l) => l.startsWith("- Size:")).length, 1);
  const plain = project();
  assert.doesNotMatch(json(["report", "--metrics", "the app", "it runs"], plain.dir).data.text, /Size/);
});

test("F091: a milestone target can use size --number as its score command, with direction down", () => {
  const { dir, git } = sizedProject();
  const rel = json(["milestone", "new", "Shrink"], dir).data.path;
  const file = path.join(dir, rel);
  const lines = baseline(dir);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("requires: []\n", `requires: []\ntarget:\n  command: ./factory size --number\n  threshold: ${lines - 1}\n  direction: down\n`));
  git("add", "-A");
  git("commit", "-qm", "M1 target");
  const first = json(["target", "run", "M1"], dir);
  assert.equal(first.code, 0, JSON.stringify(first.data));
  assert.equal(first.data.score, lines);
  assert.equal(first.data.met, false);
  fs.writeFileSync(path.join(dir, "app.js"), "a\nb\n");
  git("commit", "-qam", "F002 smaller");
  assert.equal(json(["target", "run", "M1"], dir).data.met, true);
});

test("F091: the harness-cli skill has the recipe of a shrink goal", () => {
  const cli = skill("harness-cli");
  assert.match(cli, /command: \.\/factory size --number/);
  assert.match(cli, /direction: down/);
  assert.match(cli, /The tests stay green/);
});

// ─────────────────────────────────────────── F092: a decision lists the tickets that name it

test("F092: memory add lists the open tickets that name the main words of the decision", () => {
  const { dir } = project();
  const ci = json(["ticket", "new", "Run the tests in GitHub Actions"], dir).data.item;
  json(["ticket", "new", "Add a login page"], dir);
  const old = json(["ticket", "new", "Old GitHub Actions work"], dir).data.item;
  run(["ticket", "move", old, "done"], dir);
  const { data } = json(["memory", "add", "No GitHub Actions", "The user does not want CI on GitHub."], dir);
  assert.deepEqual(data.tickets.map((t) => t.item), [ci]);
  const human = run(["memory", "add", "We do not want GitHub Actions"], dir).stdout;
  assert.match(human, new RegExp(`${ci} +todo +Run the tests in GitHub Actions`));
  assert.match(human, /Check each one against the decision before other work\. Cancel or change the ones that the decision removes/);
});

test("F092: the match is on whole words without stop words, and no match prints nothing more", () => {
  const { dir } = project();
  json(["ticket", "new", "Add actionsheet to the github-like page"], dir);
  json(["ticket", "new", "No action on the page"], dir);
  const { data } = json(["memory", "add", "No GitHub Actions"], dir);
  assert.equal(data.tickets, undefined);
  const plain = run(["memory", "add", "Keep the dark theme"], dir).stdout;
  assert.equal(plain.trim().split("\n").length, 2, plain);
});

test("F092: memory supersede lists the matching tickets too", () => {
  const { dir } = project();
  const id = json(["ticket", "new", "Deploy to Vercel"], dir).data.item;
  const first = json(["memory", "add", "Deploy to Netlify"], dir).data.id;
  const { data } = json(["memory", "supersede", first, "Deploy without Vercel"], dir);
  assert.deepEqual(data.tickets.map((t) => t.item), [id]);
});

test("F092: the harness-cli skill says a decision that removes something cancels its tickets", () => {
  assert.match(skill("harness-cli"), /A decision that removes something cancels the tickets that build it/);
});

// ─────────────────────────────────────────── F093: the smallest shape, and no board ids in product text

test("F093: vendored grilling skill drives frontier rounds with recommended answers", () => {
  const grilling = skill("grilling");
  assert.match(grilling, /recommended answer/);
  assert.match(grilling, /frontier/);
});

test("F093: verify ids finds board ids in README, docs and configured paths, and exits 0 with none", () => {
  const { dir } = project();
  const id = json(["ticket", "new", "A ticket"], dir).data.item;
  const decision = json(["memory", "add", "A decision"], dir).data.id;
  const clean = run(["verify", "ids"], dir);
  assert.equal(clean.code, 0, clean.stderr);
  fs.writeFileSync(path.join(dir, "README.md"), `# App\n\nBuilt in ${id}.\nThe key F16 is a name.\n`);
  fs.mkdirSync(path.join(dir, "docs/guide"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs/guide/use.md"), `Line one\nSee ${decision}.\n`);
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "src/help.txt"), `Run it (${id})\n`);
  assert.equal(json(["verify", "ids"], dir).data.count, 2);
  fs.appendFileSync(path.join(dir, ".factory/config"), "product-text: src/help.txt\n");
  const r = json(["verify", "ids"], dir);
  assert.equal(r.code, 1);
  assert.deepEqual(r.data.found, [
    { file: "README.md", line: 3, id },
    { file: "docs/guide/use.md", line: 2, id: decision },
    { file: "src/help.txt", line: 1, id },
  ]);
  assert.match(run(["verify", "ids"], dir).stdout, new RegExp(`README\\.md:3  ${id}`));
});

test("F093: report shows the count of board ids in product text with --metrics, and a move to done is never refused", () => {
  const { dir } = project();
  const id = json(["ticket", "new", "A ticket"], dir).data.item;
  assert.doesNotMatch(json(["report", "--metrics", "the app", "it runs"], dir).data.text, /product text/);
  fs.writeFileSync(path.join(dir, "README.md"), `# App\n\nBuilt in ${id}.\n`);
  assert.doesNotMatch(json(["report", "the app", "it runs"], dir).data.text, /product text/);
  assert.match(json(["report", "--metrics", "the app", "it runs"], dir).data.text, /1 board id in product text/);
  for (const status of ["in-progress", "in-review", "done"]) assert.equal(run(["ticket", "move", id, status], dir).code, 0);
});

// ─────────────────────────────────────────── B066: work outside the brief waits for the user's yes

const PREVIOUS = "2dc8f1d"; // harness version 41
const REPO = path.resolve(here, "../..");
const WORK_LINE = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next --json" } }] } });

function hook(dir, input = {}) {
  const t = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "scope-transcript-")), "t.jsonl");
  fs.writeFileSync(t, WORK_LINE + "\n");
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path: t, ...input }), encoding: "utf8", env: cleanEnv(),
  });
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

test("B066: in a project with a brief, next gives brief work first and never offers outside work beside it", () => {
  const { dir } = project();
  run(["brief", "set", "First need"], dir);
  const out1 = json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir).data.item;
  noServes(dir, "No serves line");
  const inside = json(["ticket", "new", "Build the need", "--serves", "R1"], dir).data.item;
  const next = json(["next", "--peek"], dir).data;
  assert.equal(next.action, "implement");
  assert.equal(next.item, inside);
  assert.equal(next.alsoReady, undefined, `outside tickets are not offered: ${JSON.stringify(next.alsoReady)}`);
  assert.equal(next.ready, 1);
  assert.notEqual(next.item, out1);
});

test("B066: when only outside work is left, next names the ask and the path after the user's yes", () => {
  const { dir } = project();
  run(["brief", "set", "First need"], dir);
  const id = json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir).data.item;
  const { data } = json(["next"], dir);
  assert.equal(data.action, "ask");
  assert.equal(data.item, id);
  const human = run(["next", "--peek"], dir).stdout;
  assert.doesNotMatch(human, /implement/);
  assert.match(human, new RegExp(`${id} is outside the brief\\. It needs the user's yes before you build it\\.`));
  assert.match(human, new RegExp(`\\./factory ticket wait ${id} "<question> - default: <what you do>"`));
  assert.match(human, new RegExp(`\\./factory brief add "<the user's words>", then \\./factory ticket serves ${id} <the new line>`));
  // The ask: the ticket waits, and next stops on the wait.
  assert.equal(run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", id, "Add CI to the product? - default: no CI", "--tried", "read the brief"], dir).code, 0);
  const stop = json(["next"], dir).data;
  assert.equal(stop.action, "stop");
  assert.equal(stop.waiting[0].item, id);
  // The user's yes: the brief grows by one line, and the ticket serves it.
  const added = json(["brief", "add", "Run the tests on each push"], dir).data;
  assert.equal(added.id, "R2");
  assert.match(fs.readFileSync(path.join(dir, ".factory/brief.md"), "utf8"), /^R2\. Run the tests on each push$/m);
  assert.match(run(["ticket", "serves", id, "r2"], dir).stdout, /serves \[R2\]\n {2}It still waits on the user/);
  run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", id, "--clear"], dir);
  const now = json(["next"], dir).data;
  assert.equal(now.action, "implement");
  assert.equal(now.item, id);
});

test("B066: ticket serves sets outside, and refuses a line that is not in the brief", () => {
  const { dir } = project();
  run(["brief", "set", "First need"], dir);
  const id = json(["ticket", "new", "Build", "--serves", "R1"], dir).data;
  assert.equal(run(["ticket", "serves", id.item, "outside"], dir).code, 0);
  assert.match(fs.readFileSync(path.join(dir, id.path), "utf8"), /^serves: outside$/m);
  const bad = json(["ticket", "serves", id.item, "R9"], dir);
  assert.equal(bad.data.error.code, "unknown-brief-line");
  assert.match(run(["help", "ticket"]).stdout, /factory ticket serves <id>/);
  assert.match(run(["help", "brief"]).stdout, /factory brief add/);
});

test("B066: in mode cloud, next gives the ticket wait path", () => {
  const { dir } = project();
  const config = path.join(dir, ".factory/config");
  fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace(/^mode: local$/m, "mode: cloud"));
  run(["brief", "set", "First need"], dir);
  const id = json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir).data.item;
  const { data } = json(["next", "--peek"], dir);
  assert.equal(data.action, "ask");
  assert.match(data.hint, /Nobody is at the keyboard \(mode: cloud\)/);
  assert.match(data.hint, new RegExp(`\\./factory ticket wait ${id} `));
  assert.doesNotMatch(data.hint, /brief add/);
});

test("B066: every session hears about the outside list once", () => {
  const { dir } = project();
  run(["brief", "set", "First need"], dir);
  json(["ticket", "new", "Build", "--serves", "R1"], dir);
  json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir);
  assert.equal(json(["next"], dir, { FACTORY_SESSION: "one" }).data.outsideBrief.count, 1);
  assert.equal(json(["next"], dir, { FACTORY_SESSION: "two" }).data.outsideBrief.count, 1);
  assert.equal(json(["next"], dir, { FACTORY_SESSION: "one" }).data.outsideBrief, undefined);
});

test("B066: the stop hook names the ask, not a build, for work outside the brief", () => {
  const { dir } = project();
  run(["brief", "set", "First need"], dir);
  const id = json(["ticket", "new", "Add CI", "--serves", "outside", "--why", "not agreed yet"], dir).data.item;
  const first = hook(dir);
  assert.equal(first.decision, "block");
  assert.doesNotMatch(first.reason, /Build it|unblocked work/);
  assert.match(first.reason, new RegExp(`${id} is outside the brief\\. It needs the user's yes before you build it\\.`));
  assert.match(first.reason, new RegExp(`Ask the user: \\./factory ticket wait ${id} `));
  const again = hook(dir, { stop_hook_active: true });
  assert.doesNotMatch(again.reason, /Build it|unblocked work/);
  assert.match(again.reason, new RegExp(`${id} - "?Add CI"? is outside the brief and needs the user's yes\\. Ask: \\./factory ticket wait ${id} `));
  run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", id, "Add CI? - default: no", "--tried", "read the brief"], dir);
  const waiting = hook(dir, { stop_hook_active: true });
  assert.notEqual(waiting?.decision, "block", "all work waits, so the session can stop");
});

test("B066: a project with no brief gets byte-identical stop hook output to version 41", () => {
  const show = (rel) => execFileSync("git", ["show", `${PREVIOUS}:${rel}`], { cwd: REPO, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const now = project().dir;
  const old = project().dir;
  fs.writeFileSync(path.join(old, ".factory/cli.mjs"), show("madhoob-harness/bin/factory.mjs"));
  const hooks = path.join(old, ".factory/hooks");
  for (const name of fs.readdirSync(hooks).filter((f) => f.endsWith(".mjs"))) {
    fs.rmSync(path.join(hooks, name));
  }
  const oldHooks = execFileSync("git", ["ls-tree", "--name-only", `${PREVIOUS}:madhoob-harness/templates/basic/.factory/hooks`], { cwd: REPO, encoding: "utf8" })
    .split("\n")
    .filter((f) => f.endsWith(".mjs"));
  for (const name of oldHooks) {
    fs.writeFileSync(path.join(hooks, name), show(`madhoob-harness/templates/basic/.factory/hooks/${name}`));
  }
  const steps = (dir) => {
    const cli = (...a) => spawnSync(process.execPath, [path.join(dir, ".factory/cli.mjs"), ...a], { cwd: dir, encoding: "utf8", env: cleanEnv() });
    const said = [];
    const say = (input) => said.push(JSON.stringify(hook(dir, input)).split(dir).join("<dir>"));
    cli("ticket", "new", "One");
    cli("ticket", "new", "Two");
    say();
    say({ stop_hook_active: true });
    // M28: a ticket in review is proof work now, so that step is no longer the same as version 41.
    // F126: a wait from before the gate, as both versions read it. The old CLI has no --needs.
    legacyWait(dir, "F002", "Which colour?");
    cli("ticket", "move", "F001", "done");
    say({ stop_hook_active: true });
    cli("ticket", "wait", "F002", "--clear");
    cli("ticket", "move", "F002", "done");
    say({ stop_hook_active: true });
    return said;
  };
  // F126 adds --needs <reason> to the commands that the push names, and F128 adds --yes.
  const norm = (arr) => arr.map((s) => s.replace("./factory start F001", "./factory ticket move F001 in-progress").split(" --needs <reason>").join("").split(' --yes \\"<what occurs on yes>\\"').join("").split(' --context \\"<what the work is, why it matters>\\" --recommend \\"<yes or no> - <why>\\"').join(""));
  assert.deepEqual(norm(steps(now)), steps(old));
});

test("B066: a size command that hangs stops at its limit, and one that fails is not shown as good", () => {
  const { dir } = sizedProject();
  const config = path.join(dir, ".factory/config");
  const base = fs.readFileSync(config, "utf8");
  fs.writeFileSync(config, base + "size: sleep 20\n");
  const began = Date.now();
  const hung = run(["size"], dir, { FACTORY_SIZE_LIMIT_MS: "1000" });
  assert.ok(Date.now() - began < 10_000, "size did not wait for the hung command");
  assert.match(hung.stdout, /the size command passed its limit of 1 s/);
  assert.match(json(["report", "--metrics", "the app", "it runs"], dir, { FACTORY_SIZE_LIMIT_MS: "1000" }).data.text, /the size command passed its limit of 1 s/);
  fs.writeFileSync(config, base + "size: node -e \"console.log('tests: 3'); console.error('boom: no tests'); process.exit(3)\"\n");
  const failed = run(["size"], dir);
  assert.match(failed.stdout, /size command failed \(exit 3\): boom: no tests/);
  assert.doesNotMatch(failed.stdout, /tests: 3/);
  const text = json(["report", "--metrics", "the app", "it runs"], dir).data.text;
  assert.match(text, /size command failed \(exit 3\)/);
  assert.doesNotMatch(text, /tests: 3/);
});

test("B066: verify ids reports no milestone id, and names a product-text path that is missing or leaves the project", () => {
  const { dir } = project();
  json(["milestone", "new", "First"], dir);
  const id = json(["ticket", "new", "A ticket"], dir).data.item;
  fs.writeFileSync(path.join(dir, "README.md"), "# App\n\nRuns on an Apple M1 chip.\n");
  fs.writeFileSync(path.join(path.dirname(dir), "outside.md"), `Built in ${id}.\n`);
  fs.appendFileSync(path.join(dir, ".factory/config"), "product-text: missing.md, ../outside.md\n");
  const r = run(["verify", "ids"], dir);
  assert.equal(r.code, 0, r.stdout);
  assert.match(r.stdout, /no board id in product text/);
  assert.match(r.stdout, /product-text path missing\.md does not exist/);
  assert.match(r.stdout, /product-text path \.\.\/outside\.md leaves the project, so it is not read/);
});

test("B066: a decision matches the plural or singular of a main word, and the line fits a keep decision", () => {
  const { dir } = project();
  const id = json(["ticket", "new", "Add logins for the admin"], dir).data.item;
  json(["ticket", "new", "Loginscreen colours"], dir);
  const { data } = json(["memory", "add", "Keep the login"], dir);
  assert.deepEqual(data.tickets.map((t) => t.item), [id]);
  assert.match(data.hint, /These open tickets name the same thing\. Check each one against the decision before other work\. Cancel or change the ones that the decision removes/);
  assert.deepEqual(json(["memory", "add", "No stories"], dir).data.tickets, undefined);
  const story = json(["ticket", "new", "Write the story page"], dir).data.item;
  assert.deepEqual(json(["memory", "add", "No stories"], dir).data.tickets.map((t) => t.item), [story]);
});

test("B066: a removed brief line prints in upper case as not in the brief, and a duplicate id gets one warning", () => {
  const { dir } = project();
  run(["brief", "set", "First need\nSecond need"], dir);
  json(["ticket", "new", "Second", "--serves", "R2"], dir);
  run(["brief", "set", "First need", "--force"], dir);
  assert.match(run(["brief", "outside"], dir).stdout, /\(serves R2 \(not in the brief\)\)/);
  fs.appendFileSync(path.join(dir, ".factory/brief.md"), "R1. Another first line\n");
  const out = run(["brief"], dir).stdout;
  assert.equal(out.split("\n").filter((l) => /warning:/.test(l)).length, 1);
  assert.match(out, /warning: R1 is in the brief more than once/);
});

test("B066: the config template and harness-cli name the size and product-text keys", () => {
  const config = fs.readFileSync(path.join(BASIC, ".factory/config"), "utf8");
  assert.match(config, /^# size: /m);
  assert.match(config, /^# product-text: /m);
  const cli = skill("harness-cli");
  assert.match(cli, /`size: <command>`/);
  assert.match(cli, /`product-text:`/);
});

test("B066: harness-cli says that a yes makes the brief grow and that outside means not yet agreed", () => {
  const text = skill("harness-cli");
  assert.match(text, /The user's yes makes the brief grow/);
  assert.match(text, /`outside` always means not yet agreed/);
});
