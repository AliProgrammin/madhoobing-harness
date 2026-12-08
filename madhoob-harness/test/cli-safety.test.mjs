import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const REPO = path.resolve(HERE, "../..");
const VERSION = fs.readFileSync(CLI, "utf8").match(/^const VERSION = "(\d+)";/m)[1];

// A test's session is the one it names, never the terminal's.
function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) if (!(k in extra)) delete env[k];
  return env;
}

function run(args, opts = {}) {
  try {
    const stdout = execFileSync(process.execPath, [opts.cli || CLI, ...args], {
      encoding: "utf8",
      cwd: opts.cwd,
      env: cleanEnv(opts.env),
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout, stderr: "" };
  } catch (e) {
    return { code: e.status, stdout: e.stdout || "", stderr: e.stderr || "" };
  }
}

function json(args, opts) {
  const r = run([...args, "--json"], opts);
  return { ...r, data: JSON.parse(r.stdout) };
}

function runAsync(args, opts = {}) {
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { cwd: opts.cwd, env: cleanEnv(opts.env), encoding: "utf8" }, (err, stdout) =>
      resolve({ code: err ? err.code : 0, stdout }),
    );
  });
}

let goldenSafety = null;
function project() {
  if (!goldenSafety) {
    const base = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-golden-")), "app");
    assert.equal(json(["create", base, "--hosts", "codex,cursor,opencode"]).code, 0);
    goldenSafety = base;
    process.on("exit", () => fs.rmSync(path.dirname(base), { recursive: true, force: true }));
  }
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-")), "app");
  fs.cpSync(goldenSafety, dir, { recursive: true, verbatimSymlinks: true });
  return dir;
}

const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const write = (dir, rel, text) => fs.writeFileSync(path.join(dir, rel), text);

// ─────────────────────────────────────────── B032: the CLI never loses data

test("C1: 8 parallel memory add keep 8 entries", async () => {
  const dir = project();
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) => runAsync(["memory", "add", `Decision ${i}`, `Text ${i}`], { cwd: dir })),
  );
  assert.deepEqual(results.map((r) => r.code), Array(8).fill(0));
  const text = read(dir, ".factory/memory.md");
  for (let i = 0; i < 8; i++) assert.match(text, new RegExp(`### D\\d{3} - \\S+ - Decision ${i}\\n`));
  const ids = [...text.matchAll(/^### (D\d{3})/gm)].map((m) => m[1]);
  assert.equal(new Set(ids).size, 8, "eight distinct ids");
});

test("C2: text memory add does not know survives it", () => {
  const dir = project();
  // F100: a new memory.md has no Try it yourself section. An older project keeps its own.
  const original = read(dir, ".factory/memory.md") + "\n# Try it yourself\n\n- Staging: https://staging.example.test\n";
  const edited = ("---\nkind: market\n---\n\n" + original)
    .replace("## Index", "A note of my own under the heading.\n\n## Index")
    .replace("## Entries", "## Team notes\n\nKeep this paragraph.\n\n## Entries\n\nA loose line under Entries.");
  write(dir, ".factory/memory.md", edited);
  assert.equal(json(["memory", "add", "First", "Body"], { cwd: dir }).code, 0);
  assert.equal(json(["memory", "add", "Second", "Body"], { cwd: dir }).code, 0);
  assert.equal(json(["memory", "supersede", "D001", "Third", "Body"], { cwd: dir }).code, 0);
  const text = read(dir, ".factory/memory.md");
  for (const kept of ["kind: market", "A note of my own under the heading.", "## Team notes", "Keep this paragraph.", "A loose line under Entries.", "# Try it yourself"]) {
    assert.ok(text.includes(kept), `kept: ${kept}`);
  }
  assert.equal(text.match(/^#{1,2} Index/gm).length, 1, "one index");
  assert.ok(text.indexOf("A note of my own") < text.indexOf("## Index"), "text above the index stays above it");
  assert.ok(text.indexOf("## Team notes") > text.indexOf("## Index") && text.indexOf("## Team notes") < text.indexOf("## Entries"));
  assert.match(text, /- D002 \S+ - Second\n- D003 \S+ - Third/);
  assert.equal(json(["memory", "show", "D003"], { cwd: dir }).data.title, "Third");
});

test("C3: text progress.md holds survives report and goal done", () => {
  const dir = project();
  write(dir, ".factory/progress.md", "My own notes, written before any report.\n");
  assert.equal(json(["report", "Asked one", "Bullet one"], { cwd: dir }).code, 0);
  assert.equal(json(["goal", "done", "Finished it"], { cwd: dir }).code, 0);
  const text = read(dir, ".factory/progress.md");
  assert.ok(text.includes("My own notes, written before any report."));
  assert.ok(text.includes("You asked for: Asked one"));
  assert.ok(text.includes("finished its goal: Finished it"));
});

test("C3: 6 parallel reports keep 6 reports", async () => {
  const dir = project();
  const results = await Promise.all(Array.from({ length: 6 }, (_, i) => runAsync(["report", `Asked ${i}`, "Bullet"], { cwd: dir })));
  assert.deepEqual(results.map((r) => r.code), Array(6).fill(0));
  const text = read(dir, ".factory/progress.md");
  for (let i = 0; i < 6; i++) assert.ok(text.includes(`You asked for: Asked ${i}\n`), `report ${i}`);
});

test("C4, C5: uninstall --force from inside a project removes every hook entry and keeps edited agreements", () => {
  const dir = project();
  execFileSync("git", ["init", "-q"], { cwd: dir });
  // The project's own settings, with the harness's hooks merged in by an earlier init.
  const settings = JSON.parse(read(dir, ".claude/settings.json"));
  settings.permissions = { allow: ["Bash(ls)"] };
  settings.hooks.Stop.push({ hooks: [{ type: "command", command: "node scripts/my-own-hook.mjs" }] });
  write(dir, ".claude/settings.json", JSON.stringify(settings, null, 2));
  write(dir, "AGENTS.md", read(dir, "AGENTS.md") + "\n## My section\n\nMy own rule.\n");
  write(dir, "CLAUDE.md", read(dir, "CLAUDE.md") + "\n@docs/style.md\n");
  write(dir, ".factory/credentials.md", "Staging login: secret\n");
  const vendored = { cwd: dir, cli: path.join(dir, ".factory/cli.mjs") };

  const preview = run(["uninstall"], vendored);
  assert.equal(preview.code, 0);
  assert.match(preview.stdout, /credentials\.md/, "the preview names the logins before anything goes");

  const r = run(["uninstall", "--force"], vendored);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /credentials\.md/);
  assert.ok(!fs.existsSync(path.join(dir, ".factory")));

  const left = read(dir, ".claude/settings.json");
  assert.ok(!left.includes(".factory/hooks"), `no hook entry names a removed script:\n${left}`);
  assert.ok(left.includes("my-own-hook.mjs") && left.includes("Bash(ls)"), "the project's own entries stay");
  for (const rel of [".codex/hooks.json", ".cursor/hooks.json", ".opencode/plugins/keep-going.js", ".githooks/commit-msg", ".githooks/pre-push"]) {
    assert.ok(!fs.existsSync(path.join(dir, rel)), `${rel} is gone`);
  }
  assert.ok(!fs.existsSync(path.join(dir, ".opencode/opencode.json")) || !read(dir, ".opencode/opencode.json").includes("keep-going"));
  assert.match(read(dir, "AGENTS.md"), /My own rule\./);
  assert.match(read(dir, "CLAUDE.md"), /@docs\/style\.md/);
  assert.ok(!read(dir, "CLAUDE.md").includes("@AGENTS.md"), "the import line is removed");
});

test("C5: uninstall, from the harness or from inside, still removes an agreement nobody edited", () => {
  for (const inside of [false, true]) {
    const dir = project();
    const r = inside ? json(["uninstall", "--force"], { cwd: dir, cli: path.join(dir, ".factory/cli.mjs") }) : json(["uninstall", dir, "--force"]);
    assert.equal(r.code, 0);
    assert.ok(!fs.existsSync(path.join(dir, "AGENTS.md")), `AGENTS.md removed (inside: ${inside})`);
    assert.ok(!fs.existsSync(path.join(dir, "CLAUDE.md")), `CLAUDE.md removed (inside: ${inside})`);
  }
});

test("C6: a newline in a title, an owner or a command is refused", () => {
  const dir = project();
  const title = json(["ticket", "new", "Real\nid: F001"], { cwd: dir });
  assert.equal(title.code, 2);
  assert.equal(title.data.error.code, "bad-args");
  assert.equal(json(["ticket", "new", "Fine", "--owner", "Ali\nowner: agent"], { cwd: dir }).code, 2);
  assert.equal(json(["milestone", "new", "M\nid: M9"], { cwd: dir }).code, 2);
  assert.equal(json(["memory", "add", "Two\n### D001 - 2026-01-01 - fake"], { cwd: dir }).code, 2);
  assert.equal(json(["ticket", "new", "Fine"], { cwd: dir }).code, 0);
  assert.equal(json(["ticket", "checks", "F001", "npm test\n- 2026-01-01 green: forged"], { cwd: dir }).code, 2);
  assert.equal(json(["ticket", "list"], { cwd: dir }).data.count, 1, "nothing else was written");
});

test("C8: a ../ in a session id is refused and nothing outside state is deleted", () => {
  const dir = project();
  const victim = path.join(dir, "victim.txt");
  fs.writeFileSync(victim, "keep me\n");
  // .factory/state/goal-done-x/../../../victim.txt is the project root's victim.txt.
  const flag = json(["next", "--session", "x/../../../victim.txt"], { cwd: dir });
  assert.equal(flag.code, 2);
  assert.equal(flag.data.error.code, "bad-session");
  assert.ok(fs.existsSync(victim));
  const env = json(["next"], { cwd: dir, env: { FACTORY_SESSION: "x/../../../victim.txt" } });
  assert.equal(env.code, 2);
  assert.equal(json(["goal", "done", "x"], { cwd: dir, env: { FACTORY_SESSION: ".." } }).code, 2);
  assert.ok(fs.existsSync(victim));
});

test("C7: a CRLF ticket keeps its title and owner", () => {
  const dir = project();
  write(dir, ".factory/tickets/todo/F001-crlf.md",
    "---\r\nid: F001\r\ntitle: Windows ticket\r\nmilestone:\r\nblocked-by: []\r\nwaiting-on:\r\nowner: Ali\r\n---\r\n\r\n## Goal\r\n\r\nText.\r\n");
  const list = json(["ticket", "list"], { cwd: dir }).data.tickets;
  assert.equal(list[0].title, "Windows ticket");
  assert.equal(list[0].owner, "Ali");
  const next = json(["next"], { cwd: dir }).data;
  assert.equal(next.item, null, "a person's ticket is not handed to the agent");
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the key"], { cwd: dir }).code, 0);
  const after = read(dir, ".factory/tickets/todo/F001-crlf.md");
  assert.match(after, /^waiting-on: the key\r$/m);
  assert.match(after, /^title: Windows ticket\r$/m);
  assert.equal(json(["ticket", "list"], { cwd: dir }).data.tickets[0].owner, "Ali");
});

test("C9: init keeps a user's own ./factory file that is not a shim", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-init-"));
  const mine = "#!/bin/sh\necho my own factory script\n";
  fs.writeFileSync(path.join(dir, "factory"), mine);
  const r = json(["init", dir]);
  assert.equal(r.code, 0);
  assert.equal(read(dir, "factory"), mine);
  assert.ok(r.data.skipped.includes("factory"));
  assert.ok(fs.existsSync(path.join(dir, ".factory/cli.mjs")));
});

test("C9: init still repoints an older factory shim", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-init-"));
  fs.writeFileSync(path.join(dir, "factory"), '#!/bin/sh\nexec node .factory/cli.mjs "$@"\n');
  assert.equal(json(["init", dir]).code, 0);
  assert.match(read(dir, "factory"), /dirname "\$0"/);
});

test("C16: this repo's .factory/version matches its CLI and no harness-behind line shows", () => {
  assert.equal(read(REPO, ".factory/version"), VERSION + "\n");
  assert.equal(read(REPO, ".factory/cli.mjs"), fs.readFileSync(CLI, "utf8"));
  const help = run(["help"], { cwd: REPO, cli: path.join(REPO, ".factory/cli.mjs") });
  assert.equal(help.code, 0);
  assert.ok(!help.stdout.includes("harness behind"), help.stdout);
});

// ─────────────────────────────────────────── B031: tickets of a dead session are freed

function inProgressUnder(dir, session) {
  json(["ticket", "new", "Held work"], { cwd: dir });
  assert.equal(json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: session } }).code, 0);
}

test("a session that runs a factory command writes a heartbeat under .factory/state", () => {
  const dir = project();
  json(["ticket", "list"], { cwd: dir, env: { FACTORY_SESSION: "sess-a" } });
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/heartbeat/sess-a")));
});

test("C10: plain next reads FACTORY_SESSION and does not give out a live session's ticket", () => {
  const dir = project();
  inProgressUnder(dir, "sess-a");
  json(["ticket", "new", "Free work"], { cwd: dir });
  const b = json(["next"], { cwd: dir, env: { FACTORY_SESSION: "sess-b" } }).data;
  assert.equal(b.item, "F002");
  assert.deepEqual(b.heldElsewhere, [{ item: "F001", session: "sess-a" }]);
  // The host's own id counts the same way. sess-b now holds F002 from its next, so sess-c
  // gets no ticket and hears both holders.
  const c = json(["next"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "sess-c" } }).data;
  assert.equal(c.action, "stop");
  assert.deepEqual(c.heldElsewhere.sort((x, y) => x.item.localeCompare(y.item)), [{ item: "F001", session: "sess-a" }, { item: "F002", session: "sess-b" }]);
  // The owner session still gets its own ticket back.
  assert.equal(json(["next"], { cwd: dir, env: { FACTORY_SESSION: "sess-a" } }).data.item, "F001");
});

test("next frees an in-progress ticket whose session has no heartbeat for 30 minutes, and says whose it was", () => {
  const dir = project();
  inProgressUnder(dir, "sess-a");
  const beat = path.join(dir, ".factory/state/heartbeat/sess-a");
  const old = new Date(Date.now() - 31 * 60_000);
  fs.utimesSync(beat, old, old);
  const r = json(["next"], { cwd: dir, env: { FACTORY_SESSION: "sess-b" } });
  assert.equal(r.data.item, "F001");
  assert.equal(r.data.freedFrom, "sess-a");
  const human = run(["next", "--peek"], { cwd: dir, env: { FACTORY_SESSION: "sess-b" } }).stdout;
  assert.match(human, /sess-a/);
  assert.match(human, /30 minutes/);
  // A heartbeat that is younger than 30 minutes still holds it.
  const fresh = new Date(Date.now() - 29 * 60_000);
  fs.utimesSync(beat, fresh, fresh);
  assert.equal(json(["next", "--session", "sess-b"], { cwd: dir }).data.action, "stop");
  // No heartbeat at all is a session that never proved it is alive.
  fs.rmSync(beat);
  assert.equal(json(["next", "--session", "sess-b"], { cwd: dir }).data.item, "F001");
});

// ─────────────────────────────────────────── F047: factory status

function gitAt(dir, when, message) {
  const date = new Date(when).toISOString();
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["commit", "-q", "-m", message], {
    cwd: dir,
    env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, GIT_AUTHOR_NAME: "T", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "T", GIT_COMMITTER_EMAIL: "t@example.com" },
  });
}

test("status prints in-progress tickets and sessions, open count per active milestone and every wait, and no hour estimate", () => {
  const dir = project();
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
  execFileSync("git", ["config", "core.hooksPath", "/dev/null"], { cwd: dir });
  const h = 3600_000;
  const t0 = Date.parse("2026-09-01T08:00:00Z");
  json(["milestone", "new", "First"], { cwd: dir });
  json(["milestone", "new", "Second"], { cwd: dir });
  for (const n of [1, 2, 3]) json(["ticket", "new", `Done ${n}`], { cwd: dir });
  gitAt(dir, t0, "board");
  // Done in 2, 4 and 6 hours: the median is 4.
  for (const [id, hours] of [["F001", 2], ["F002", 4], ["F003", 6]]) {
    json(["ticket", "move", id, "in-progress"], { cwd: dir });
    gitAt(dir, t0 + h, `${id} start`);
    json(["ticket", "move", id, "done"], { cwd: dir });
    gitAt(dir, t0 + h + hours * h, `${id} done`);
  }
  json(["ticket", "new", "Building", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "move", "F004", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "sess-a" } });
  json(["ticket", "new", "Waiting", "--milestone", "M1"], { cwd: dir });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F005", "an API key; without it I use the sandbox"], { cwd: dir });
  json(["ticket", "new", "Later"], { cwd: dir });

  const s = json(["status"], { cwd: dir });
  assert.equal(s.code, 0);
  assert.deepEqual(s.data.inProgress.map((t) => [t.item, t.session]), [["F004", "sess-a"]]);
  assert.deepEqual(s.data.milestones, [{ id: "M1", title: "First", open: 2 }]);
  // Version 71: the estimate measured clock time from start to done, nights included. It left.
  assert.equal("estimate" in s.data, false);
  assert.deepEqual(s.data.waiting, [{ item: "F005", on: "an API key; without it I use the sandbox", context: "The test needs a context of twelve words or more, so this line gives it.", needs: "direction" }]);

  const text = run(["status"], { cwd: dir }).stdout;
  assert.match(text, /F004.*sess-a/);
  assert.match(text, /M1.*2 open/);
  assert.doesNotMatch(text, /estimate|\d h\b/);
  assert.match(text, /F005.*an API key/);
});

test("v71: a wrong call prints the syntax of the command, and a near name gets the right command", () => {
  const dir = project();
  const near = run(["milestones"], { cwd: dir });
  assert.equal(near.code, 2);
  assert.match(near.stderr, /no command 'milestones'\. The command is 'milestone'\./);
  assert.match(near.stderr, /usage:\n {2}factory milestone new "<title>"/);
  const bare = run(["ticket"], { cwd: dir });
  assert.equal(bare.code, 2);
  assert.match(bare.stderr, /usage:\n {2}factory ticket new "<title>"/);
  assert.match(bare.stderr, /detail: factory help ticket/);
  const far = run(["zzz"], { cwd: dir });
  assert.equal(far.stderr, "error: no command 'zzz'\ntry: factory help\n");
  const help = run(["help"]).stdout;
  for (const form of ['factory ticket new "<title>" --milestone <id>', 'factory memory add "<title>" "<text>"', 'factory report "<what the user asked for>" "<bullet>"']) assert.ok(help.includes(form), form);
});

test("help lists status", () => {
  assert.ok(json(["help"]).data.commands.some((c) => c.name === "status"));
  assert.match(run(["help", "status"]).stdout, /It gives no time estimate/);
  // F122: the one median is the time to an answer, a work fact. No median of ticket hours.
  assert.match(run(["help", "status"]).stdout, /median time to an answer/);
  assert.doesNotMatch(run(["help", "status"]).stdout, /median (?!time to an answer)|hours/);
});

// ─────────────────────────────────────────── F045: reversible choices are defaults, not waits

test("ticket wait warns when the same text already waits on another ticket", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "new", "Two"], { cwd: dir });
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which order? - default: by date", "--context", "the list page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the ticket names no order"], { cwd: dir }).data.warning, undefined);
  const second = json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "which  order? - default: by date"], { cwd: dir });
  assert.equal(second.code, 0);
  assert.match(second.data.warning, /F001/);
  assert.match(run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "Which order? - default: by date"], { cwd: dir }).stdout, /warning:.*F001/);
});

test("B044: ticket wait warns when the question names no default", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  const bare = json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which color?"], { cwd: dir });
  assert.equal(bare.code, 0);
  assert.match(bare.data.warning, /- default: <what you do>/);
  assert.match(run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which color?"], { cwd: dir }).stdout, /warning:.*- default: <what you do>/);
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which color? - default: blue", "--context", "the first page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the design file names no color"], { cwd: dir }).data.warning, undefined);
  assert.doesNotMatch(run(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which color? - Default: blue", "--context", "the first page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the design file names no color"], { cwd: dir }).stdout, /warning/);
});

test("ticket wait help says a wait names the default the agent takes", () => {
  assert.match(run(["help", "ticket"]).stdout, /default/);
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  assert.match(run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001"], { cwd: dir }).stderr, /default/);
});

test("moving a waiting ticket prints the question it clears", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the staging password"], { cwd: dir });
  const r = run(["ticket", "move", "F001", "in-progress"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /cleared.*the staging password/);
});

// ─────────────────────────────────────────── B038: CRLF and CR-only files lose nothing

for (const [name, eol] of [["CRLF", "\r\n"], ["CR-only", "\r"]]) {
  test(`B038: memory add and memory index on a ${name} memory.md keep every entry`, () => {
    const dir = project();
    assert.equal(json(["memory", "add", "First", "BODYONE"], { cwd: dir }).code, 0);
    assert.equal(json(["memory", "add", "Second", "BODYTWO"], { cwd: dir }).code, 0);
    write(dir, ".factory/memory.md", read(dir, ".factory/memory.md").replace(/\n/g, eol));
    const added = json(["memory", "add", "Third", "BODYTHREE"], { cwd: dir });
    assert.equal(added.code, 0);
    assert.equal(added.data.id, "D003", "the next free id");
    assert.equal(added.data.index, 3);
    assert.equal(json(["memory", "index"], { cwd: dir }).data.index, 3);
    const text = read(dir, ".factory/memory.md");
    for (const body of ["BODYONE", "BODYTWO", "BODYTHREE"]) assert.ok(text.includes(body), `kept: ${body}`);
    assert.ok(!text.split(eol).join("").match(/[\r\n]/), `the file keeps its ${name} endings`);
    assert.equal(json(["memory", "show", "D001"], { cwd: dir }).data.title, "First");
  });

  test(`B046: two reports on a ${name} progress.md keep one Progress header and all text`, () => {
    const dir = project();
    assert.equal(json(["report", "First ask", "OLDBULLET"], { cwd: dir }).code, 0);
    write(dir, ".factory/progress.md", read(dir, ".factory/progress.md").replace(/\n/g, eol));
    assert.equal(json(["report", "Second ask", "BULLETTWO"], { cwd: dir }).code, 0);
    assert.equal(json(["goal", "done", "GOALTHREE"], { cwd: dir }).code, 0);
    const text = read(dir, ".factory/progress.md");
    assert.equal(text.split("# Progress").length - 1, 1, "one header");
    for (const s of ["OLDBULLET", "BULLETTWO", "GOALTHREE"]) assert.ok(text.includes(s), `kept: ${s}`);
    assert.ok(!text.split(eol).join("").match(/[\r\n]/), `the file keeps its ${name} endings`);
  });
}

test("B038: a CR-only ticket keeps its title and owner, and own, wait, block and next read it", () => {
  const dir = project();
  json(["ticket", "new", "Other"], { cwd: dir });
  write(dir, ".factory/tickets/todo/F002-cr.md",
    "---\rid: F002\rtitle: Old Mac ticket\rmilestone:\rblocked-by: []\rwaiting-on:\rowner: carol\r---\r\r## Goal\r\rUSERBODY\r");
  const t = json(["ticket", "show", "F002"], { cwd: dir }).data;
  assert.equal(t.title, "Old Mac ticket");
  assert.equal(t.owner, "carol");
  assert.equal(json(["next"], { cwd: dir }).data.item, "F001", "a person's CR-only ticket is not handed to the agent");
  assert.equal(json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "the key"], { cwd: dir }).code, 0);
  assert.equal(json(["ticket", "block", "F002", "F001"], { cwd: dir }).code, 0);
  assert.equal(json(["ticket", "own", "F002", "dave"], { cwd: dir }).code, 0);
  const after = json(["ticket", "show", "F002"], { cwd: dir }).data;
  assert.equal(after.title, "Old Mac ticket");
  assert.equal(after.owner, "dave");
  assert.equal(after.waitingOn, "the key");
  assert.deepEqual(after.blockedBy, ["F001"]);
  const text = read(dir, ".factory/tickets/todo/F002-cr.md");
  assert.ok(text.includes("USERBODY"));
  assert.ok(!text.includes("\n"), "the file keeps its CR endings");
});

// ─────────────────────────────────────────── B039: uninstall removes only what the harness put there

test("B039: files init left alone survive uninstall --force", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-own-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  const own = {
    factory: "#!/bin/sh\necho MYOWNFACTORY\n",
    ".githooks/pre-push": "#!/bin/sh\necho MYPREPUSH\n",
    ".codex/hooks.json": JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "echo MYCODEX" }] }] } }, null, 2) + "\n",
  };
  for (const [rel, text] of Object.entries(own)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    write(dir, rel, text);
  }
  const init = json(["init", dir]);
  for (const rel of Object.keys(own)) assert.ok(init.data.skipped.includes(rel), `init leaves ${rel}`);
  assert.equal(json(["uninstall", dir, "--force"]).code, 0);
  for (const [rel, text] of Object.entries(own)) assert.equal(read(dir, rel), text, `${rel} survives`);

  // A folder of the project's own named factory/.
  const other = fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-dir-"));
  fs.mkdirSync(path.join(other, "factory"));
  write(other, "factory/notes.txt", "USERDIR\n");
  assert.ok(json(["init", other]).data.skipped.includes("factory"));
  assert.equal(json(["uninstall", other, "--force"]).code, 0);
  assert.equal(read(other, "factory/notes.txt"), "USERDIR\n");
});

test("B039: a user hook beside a harness hook survives uninstall, from the harness and from inside", () => {
  for (const inside of [false, true]) {
    const dir = project();
    execFileSync("git", ["init", "-q"], { cwd: dir });
    const codex = JSON.parse(read(dir, ".codex/hooks.json"));
    codex.hooks.Stop.push({ hooks: [{ type: "command", command: "echo USERCODEX" }] });
    write(dir, ".codex/hooks.json", JSON.stringify(codex, null, 2));
    const cursor = JSON.parse(read(dir, ".cursor/hooks.json"));
    cursor.hooks.stop.push({ command: "echo USERCURSOR" });
    write(dir, ".cursor/hooks.json", JSON.stringify(cursor, null, 2));
    const settings = JSON.parse(read(dir, ".claude/settings.json"));
    settings.hooks.PreToolUse.find((g) => g.matcher.split("|").includes("Bash")).hooks.push({ type: "command", command: "echo USERSAMEGROUP" });
    write(dir, ".claude/settings.json", JSON.stringify(settings, null, 2));
    write(dir, ".githooks/pre-push", read(dir, ".githooks/pre-push") + "echo USERPUSH\n");

    const r = inside ? json(["uninstall", "--force"], { cwd: dir, cli: path.join(dir, ".factory/cli.mjs") }) : json(["uninstall", dir, "--force"]);
    assert.equal(r.code, 0);
    const codexLeft = read(dir, ".codex/hooks.json");
    assert.ok(codexLeft.includes("USERCODEX") && !codexLeft.includes("codex.mjs"), `codex keeps only the user hook (inside: ${inside})`);
    const cursorLeft = read(dir, ".cursor/hooks.json");
    assert.ok(cursorLeft.includes("USERCURSOR") && !cursorLeft.includes("cursor.mjs"), `cursor keeps only the user hook (inside: ${inside})`);
    const left = read(dir, ".claude/settings.json");
    assert.ok(left.includes("USERSAMEGROUP") && !left.includes(".factory/hooks"), `settings keep only the user hook (inside: ${inside})`);
    assert.match(read(dir, ".githooks/pre-push"), /USERPUSH/, `the edited pre-push survives (inside: ${inside})`);
  }
});

test("B039: uninstall from inside removes the output style the same as from the harness", () => {
  for (const inside of [false, true]) {
    const dir = project();
    const settings = JSON.parse(read(dir, ".claude/settings.json"));
    settings.permissions = { allow: ["Bash(ls)"] };
    write(dir, ".claude/settings.json", JSON.stringify(settings, null, 2));
    const r = inside ? json(["uninstall", "--force"], { cwd: dir, cli: path.join(dir, ".factory/cli.mjs") }) : json(["uninstall", dir, "--force"]);
    assert.equal(r.code, 0);
    assert.deepEqual(JSON.parse(read(dir, ".claude/settings.json")), { permissions: { allow: ["Bash(ls)"] } }, `inside: ${inside}`);
    assert.ok(!fs.existsSync(path.join(dir, ".claude/output-styles/simple-english.md")), `the style file is gone (inside: ${inside})`);
  }
});

test("B039: uninstall --force names credentials.md before it removes .factory", () => {
  const dir = project();
  write(dir, ".factory/credentials.md", "Staging login: secret\n");
  const r = run(["uninstall", "--force"], { cwd: dir, cli: path.join(dir, ".factory/cli.mjs") });
  assert.equal(r.code, 0);
  const named = r.stdout.indexOf(".factory/credentials.md");
  assert.ok(named !== -1 && named < r.stdout.indexOf("removed the harness"), r.stdout);
});

test("B039: init keeps a shim the user edited", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-init-"));
  const mine = '#!/bin/sh\n# my wrapper USERWRAP\nexport FOO=1\nexec node "$(dirname "$0")/.factory/cli.mjs" "$@"\n';
  fs.writeFileSync(path.join(dir, "factory"), mine);
  const r = json(["init", dir]);
  assert.equal(r.code, 0);
  assert.equal(read(dir, "factory"), mine);
  assert.ok(r.data.skipped.includes("factory"));
  assert.equal(json(["uninstall", dir, "--force"]).code, 0);
  assert.equal(read(dir, "factory"), mine, "uninstall keeps it too");
});

// ─────────────────────────────────────────── B040: no newline in an owner

test("B040: ticket own refuses an owner with a line break", () => {
  const dir = project();
  json(["ticket", "new", "One"], { cwd: dir });
  for (const owner of ["bob\nx", "bob\rx"]) {
    const r = json(["ticket", "own", "F001", owner], { cwd: dir });
    assert.equal(r.code, 2);
    assert.equal(r.data.error.code, "bad-args");
  }
  assert.equal(json(["ticket", "show", "F001"], { cwd: dir }).data.owner, "agent");
});

// ─────────────────────────────────────────── B043: init says when a git hook cannot run

function gitProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-safety-hooks-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

test("B043: init on a repo with its own .githooks/pre-commit warns that the credentials guard is not active", () => {
  const dir = gitProject();
  fs.mkdirSync(path.join(dir, ".githooks"));
  write(dir, ".githooks/pre-commit", "#!/bin/sh\nexit 0\n");
  const r = json(["init", dir]);
  assert.equal(r.code, 0);
  assert.match(r.data.hookWarnings.join("\n"), /credentials guard is not active.*\.githooks\/pre-commit/);
  const again = gitProject();
  fs.mkdirSync(path.join(again, ".githooks"));
  write(again, ".githooks/pre-commit", "#!/bin/sh\nexit 0\n");
  assert.match(run(["init", again]).stdout, /warning: the credentials guard is not active/);
});

test("B043: init on a repo with a foreign core.hooksPath warns that the credentials guard is not active", () => {
  const dir = gitProject();
  execFileSync("git", ["config", "core.hooksPath", ".husky"], { cwd: dir });
  const r = json(["init", dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.gitHooks, "kept-yours");
  assert.match(r.data.hookWarnings.join("\n"), /credentials guard is not active.*core\.hooksPath points at \.husky/);
});

test("B043: init that moves core.hooksPath away from user hooks in .git/hooks says so", () => {
  const dir = gitProject();
  write(dir, ".git/hooks/pre-commit", "#!/bin/sh\necho mine\n");
  fs.chmodSync(path.join(dir, ".git/hooks/pre-commit"), 0o755);
  const r = json(["init", dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.gitHooks, "enabled");
  assert.match(r.data.hookWarnings.join("\n"), /no longer runs your hooks in \.git\/hooks: pre-commit/);
});

test("B043: init on a plain repo has no hook warning", () => {
  const r = json(["init", gitProject()]);
  assert.equal(r.code, 0);
  assert.equal(r.data.hookWarnings, undefined);
});

// ─────────────────────────────────────────── B049: update knows each shipped version

const atCommit = (commit, rel) => execFileSync("git", ["show", `${commit}:${rel}`], { cwd: REPO });
const OLD_HOOK = ".factory/hooks/verify-reminder.mjs";
const oldHook = () => atCommit("b5c34dd", `madhoob-harness/templates/basic/${OLD_HOOK}`);
const oldAgreement = () => atCommit("baea914", "madhoob-harness/templates/basic/AGENTS.md").toString("utf8");

test("B049: update replaces a verify-reminder.mjs from b5c34dd", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, OLD_HOOK), oldHook());
  const r = json(["update", dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.surfaces.hooks[OLD_HOOK], "refreshed");
  assert.equal(read(dir, OLD_HOOK), read(path.join(REPO, "madhoob-harness/templates/basic"), OLD_HOOK));
  assert.equal(r.data.kept, undefined);
});

test("B052: update replaces the version 21 verify-reminder.mjs", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, OLD_HOOK), atCommit("2d9be45", `madhoob-harness/templates/basic/${OLD_HOOK}`));
  const r = json(["update", dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.surfaces.hooks[OLD_HOOK], "refreshed");
  assert.equal(read(dir, OLD_HOOK), read(path.join(REPO, "madhoob-harness/templates/basic"), OLD_HOOK));
});

test("B049: update replaces the AGENTS.md of baea914 and renders its skills region", () => {
  const dir = project();
  write(dir, "AGENTS.md", oldAgreement());
  const r = json(["update", dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.surfaces.agreement, "refreshed");
  const body = read(dir, "AGENTS.md");
  const shipped = read(path.join(REPO, "madhoob-harness/templates/basic"), "AGENTS.md");
  assert.equal(body.split("<!-- factory:skills -->")[0], shipped.split("<!-- factory:skills -->")[0]);
  const region = body.slice(body.indexOf("<!-- factory:skills -->"), body.indexOf("<!-- /factory:skills -->"));
  assert.match(region, /`verify`/);
});

test("B049: update keeps and reports an edited hook and an edited agreement", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, OLD_HOOK), Buffer.concat([oldHook(), Buffer.from("// mine\n")]));
  write(dir, "AGENTS.md", oldAgreement() + "\n## My rule\n\nMine.\n");
  const before = { hook: read(dir, OLD_HOOK), agents: read(dir, "AGENTS.md") };
  const r = json(["update", dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.surfaces.hooks[OLD_HOOK], "kept-yours");
  assert.equal(r.data.surfaces.agreement, "kept-yours");
  assert.ok(r.data.kept.includes(OLD_HOOK) && r.data.kept.includes("AGENTS.md"));
  assert.equal(read(dir, OLD_HOOK), before.hook);
  assert.equal(read(dir, "AGENTS.md"), before.agents);
});

test("B049: the shipped-version hashes in the CLI match the template history and the templates on disk", async () => {
  const { generatedBlock, readBlock } = await import("../scripts/shipped-hashes.mjs");
  assert.equal(readBlock(fs.readFileSync(CLI, "utf8")), generatedBlock(), "stale - run: node madhoob-harness/scripts/shipped-hashes.mjs");
});
