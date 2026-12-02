// F123: `factory session review` reads the transcript of a session, with no model and no
// network, and prints the facts for the review at the end of a goal. The skill session-review
// tells the agent how to write the review page. Each transcript here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CLI, cleanEnv, gitRepo, json, project, tmp } from "./_factory-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(HERE, "../templates/basic/.claude/skills/session-review/SKILL.md");
const SOURCE = path.resolve(HERE, "../src/10b-session-review.mjs");

// ─── a small writer of Claude Code transcript lines

const BASE = Date.parse("2026-01-05T09:00:00Z");
const at = (min, base = BASE) => new Date(base + min * 60_000).toISOString();
const line = (type, min, content, extra = {}, base) => ({ type, timestamp: at(min, base), isSidechain: false, message: { role: type, content }, ...extra });
const user = (min, content, extra, base) => line("user", min, content, extra, base);
const say = (min, text, base) => line("assistant", min, [{ type: "text", text }], {}, base);
const call = (min, id, name, input, base) => line("assistant", min, [{ type: "tool_use", id, name, input }], {}, base);
const bash = (min, id, command, base) => call(min, id, "Bash", { command }, base);
const result = (min, id, text, error, base) => user(min, [{ type: "tool_result", tool_use_id: id, content: text, ...(error ? { is_error: true } : {}) }], {}, base);

function transcript(lines) {
  const file = path.join(tmp(), "0b5e9c1a-test-session.jsonl");
  // A host record between the turns, as Claude Code writes them.
  const text = lines.map((l) => JSON.stringify(l)).join('\n{"type":"file-history-snapshot","snapshot":{}}\n');
  fs.writeFileSync(file, text + "\n");
  return file;
}

const review = (dir, file, extra = [], env = {}) => json(["session", "review", "--transcript", file, ...extra], { cwd: dir, env });

test("F123: the user's own messages are found, and helper-agent, host and hook lines are skipped", () => {
  const dir = project();
  const file = transcript([
    user(0, "Build the export button for the report page"),
    say(1, "I start with the export button."),
    user(2, "<system-reminder>The date is 2026-01-05.</system-reminder>"),
    user(3, "A helper agent reads the code", { isSidechain: true }),
    line("assistant", 3, [{ type: "text", text: "helper reply" }], { isSidechain: true }),
    user(4, "Base directory for this skill: /x", { isMeta: true }),
    user(5, "<task-notification><task-id>abc</task-id><status>completed</status></task-notification>"),
    user(6, "This session is being continued from a previous conversation that ran out of context. Summary: ..."),
    user(7, "A summary", { isCompactSummary: true }),
    user(8, "task done", { origin: { kind: "task-notification" } }),
    user(9, '<pasted_content id="a1"><task-notification>pasted note</task-notification></pasted_content>'),
    bash(10, "t1", "ls"),
    result(10, "t1", "file-a\nfile-b"),
    user(11, [{ type: "text", text: "[Request interrupted by user]" }]),
    user(12, '<pasted_content id="b2">The table has 3 columns: name, size, date.</pasted_content>', { origin: { kind: "human" } }),
    user(13, [{ type: "text", text: "Use the CSV format" }, { type: "image", source: {} }], { origin: { kind: "human" } }),
    user(14, "<command-name>/compact</command-name>\n<command-args>keep the plan</command-args>"),
  ]);
  const r = review(dir, file);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.data.host, "claude");
  assert.equal(r.data.session, "0b5e9c1a-test-session", "the file names its session");
  assert.deepEqual(r.data.messages.map((m) => m.text), [
    "Build the export button for the report page",
    "The table has 3 columns: name, size, date.",
    "Use the CSV format",
    "/compact keep the plan",
  ]);
  assert.equal(r.data.messages[0].at, at(0));
  assert.equal(r.data.counts.messages, 4);
  assert.equal(r.data.counts.toolCalls, 1);
});

test("F123: a user message after an agent reply that pushes back is a possible correction", () => {
  const dir = project();
  const file = transcript([
    user(0, "Make the export button blue and put it at the top right"),
    say(5, "The button is green now, at the bottom."),
    user(6, "No, that is wrong. Why is it still green?"),
    say(8, "Fixed."),
    user(9, "Thanks, that looks good"),
    say(10, "Next I add the date filter."),
    user(20, "export button blue top right please"),
  ]);
  const r = review(dir, file);
  assert.equal(r.code, 0, r.stderr);
  const c = r.data.corrections;
  assert.equal(c.length, 2, JSON.stringify(c));
  assert.equal(c[0].text, "No, that is wrong. Why is it still green?");
  for (const w of ['"no"', '"why"', '"still"', '"wrong"']) assert.ok(c[0].signals.includes(w), `${w} in ${c[0].signals}`);
  assert.match(c[1].signals.join(), /repeats the message of/, "a repeat of an earlier message is a signal");
  assert.ok(!c.some((x) => x.text.startsWith("Thanks")), "a message with no signal is not marked");
  assert.ok(!c.some((x) => x.text.startsWith("Make")), "the first message follows no agent reply");
});

test("F123: the stops and their waits come from the transcript and from the attention events", () => {
  const dir = project();
  const file = transcript([
    user(0, "Start the work"),
    bash(1, "a1", "./factory ask \"Which database do I use?\""),
    result(1, "a1", "Q1 recorded"),
    say(2, "Which database do I use: Postgres or SQLite?"),
    user(32, "Postgres"),
    say(33, "I continue."),
    user(34, "ok"),
  ]);
  const events = [
    { at: at(-60), event: "asked", kind: "ask", id: "9", text: "An old question" },
    { at: at(-50), event: "answered", kind: "ask", id: "9", answer: "old" },
    { at: at(1), event: "asked", kind: "ask", id: "1", text: "Which database do I use?", default: "SQLite" },
    { at: at(32), event: "answered", kind: "ask", id: "1", answer: "Postgres", usedDefault: false },
    { at: at(33), event: "asked", kind: "wait", id: "F001", text: "The login of the staging server - default: skip the deploy" },
  ];
  fs.mkdirSync(path.join(dir, ".factory/state"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".factory/state/attention.jsonl"), events.map((e) => JSON.stringify(e)).join("\n") + "\n");
  const r = review(dir, file, [], { FACTORY_NOW: at(40) });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.data.stops, [{ at: at(2), answeredAt: at(32), minutes: 30, asked: "Which database do I use: Postgres or SQLite?" }]);
  assert.equal(r.data.stopMinutes, 30);
  assert.equal(r.data.waits.length, 2, "the question from before the session is left out");
  assert.deepEqual(r.data.waits[0], { kind: "ask", id: "1", at: at(1), endedAt: at(32), minutes: 31, text: "Which database do I use?", answer: "Postgres", usedDefault: false });
  assert.equal(r.data.waits[1].endedAt, null, "a wait with no answer is still open");
  assert.equal(r.data.waits[1].minutes, 7);
});

test("F123: failed commands are grouped by command and counted, and the factory commands are counted", () => {
  const dir = project();
  const lines = [user(0, "Add a memory line")];
  for (let i = 0; i < 3; i++) {
    lines.push(bash(1 + i, `h${i}`, "./factory help memory add --type"), result(1 + i, `h${i}`, "Exit code 2\nerror: unknown flag --type", true));
  }
  lines.push(
    bash(5, "e1", "npm test"),
    result(5, "e1", "Exit code 1\n1 test failed"),
    call(6, "r1", "Read", { file_path: path.join(fs.realpathSync(dir), "missing.md") }),
    result(6, "r1", "File does not exist.", true),
    bash(7, "n1", "nice ./factory next && node madhoob-harness/bin/factory.mjs memory show D001"),
    result(7, "n1", "ok"),
    bash(8, "g1", "git add madhoob-harness/bin/factory.mjs && git commit -m 'factory next works'"),
    result(8, "g1", "ok"),
  );
  const r = review(dir, transcript(lines));
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.data.failed[0], { command: "./factory help memory add --type", count: 3, error: "error: unknown flag --type" });
  assert.ok(r.data.failed.some((f) => f.command === "npm test" && f.count === 1), "a result that says a non-zero exit code is a failure");
  assert.ok(r.data.failed.some((f) => f.command === "Read missing.md"), "a failed tool is named with its file");
  assert.equal(r.data.counts.failedCalls, 5);
  const factory = Object.fromEntries(r.data.factory.map((f) => [f.command, f.count]));
  assert.deepEqual(factory, { "help memory": 3, next: 1, "memory show": 1 }, "a file path or a commit message is not a factory command");
});

test("F123: the memory lines added and opened in the session are listed with their titles", () => {
  const dir = project();
  json(["memory", "add", "Tests run on the server", "The laptop runs no test."], { cwd: dir });
  const added = json(["memory", "add", "The export is CSV only", "The user chose CSV."], { cwd: dir }).data.id;
  const file = transcript([
    user(0, "Save that the export is CSV only"),
    bash(1, "m1", './factory memory add "The export is CSV only" "The user chose CSV."'),
    result(1, "m1", `${added}  The export is CSV only\n  index: 2 lines`),
    bash(2, "m2", "./factory memory show D001"),
    result(2, "m2", "D001 - text"),
  ]);
  const r = review(dir, file);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.data.memory.added, [{ id: added, title: "The export is CSV only" }]);
  assert.deepEqual(r.data.memory.opened, [{ id: "D001", title: "Tests run on the server" }]);
  assert.equal(r.data.memory.indexLines, 2);
  assert.equal(r.data.memory.target, 120);
});

test("F123: the tickets done in the session, the commits and the diff by top folder are listed, with the screen files", () => {
  const dir = project();
  gitRepo(dir);
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("commit", "-q", "-m", "start");
  const env = { FACTORY_SESSION: "0b5e9c1a-test-session" };
  const id = json(["ticket", "new", "Export button"], { cwd: dir, env }).data.item;
  json(["start", id], { cwd: dir, env });
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.mkdirSync(path.join(dir, "web"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/export.js"), "one\ntwo\nthree\n");
  fs.writeFileSync(path.join(dir, "web/Button.tsx"), "a\nb\n");
  fs.writeFileSync(path.join(dir, "shot.png"), "png");
  json(["ticket", "evidence", id, "shot.png", "the new button"], { cwd: dir, env });
  git("add", "src", "web", "shot.png");
  git("commit", "-q", "-m", `${id}: the export button`);
  const done = json(["done", id, "--behavior", "A person can export the report as CSV", "--where", "not live yet"], { cwd: dir, env });
  assert.equal(done.code, 0, done.stdout + done.stderr);
  fs.writeFileSync(path.join(dir, "src/export.js"), "one\ntwo\nthree\nfour\n");

  const base = Date.now() - 30 * 60_000;
  const file = transcript([
    user(0, "Build the export button", {}, base),
    bash(1, "d1", `./factory done ${id} --behavior "A person can export the report as CSV" --where "not live yet"`, base),
    result(1, "d1", "done", false, base),
    say(33, "Done.", base),
  ]);
  const r = review(dir, file);
  assert.equal(r.code, 0, r.stderr);
  const t = r.data.built.tickets.find((x) => x.id === id);
  assert.ok(t, JSON.stringify(r.data.built));
  assert.equal(t.title, "Export button");
  assert.equal(t.behavior, "A person can export the report as CSV");
  assert.equal(t.where, "not live yet");
  assert.deepEqual(t.screenshots, ["shot.png"]);
  assert.ok(r.data.built.commits.some((c) => c.subject === `${id}: the export button`), JSON.stringify(r.data.built.commits));
  const folders = Object.fromEntries(r.data.built.diff.folders.map((f) => [f.folder, f]));
  assert.deepEqual({ ...folders.src }, { folder: "src", files: 1, added: 4, removed: 0 }, "the commit and the work not committed");
  assert.deepEqual({ ...folders.web }, { folder: "web", files: 1, added: 2, removed: 0 });
  assert.ok(r.data.built.ui.includes("web/Button.tsx"));
  assert.ok(!r.data.built.ui.includes("src/export.js"));
});

test("F123: externalContent is true with a web call and false without", () => {
  const dir = project();
  const plain = review(dir, transcript([user(0, "Fix the bug"), bash(1, "b1", "ls"), result(1, "b1", "ok")]));
  assert.equal(plain.data.externalContent, false);
  assert.equal(plain.data.external.count, 0);
  assert.match(run(dir, plain), /Outside content: none/);
  const web = review(dir, transcript([
    user(0, "Read the docs of the library"),
    call(1, "w1", "WebFetch", { url: "https://example.com/docs", prompt: "x" }),
    result(1, "w1", "page text"),
    call(2, "w2", "mcp__browser__navigate", { url: "https://example.com" }),
    result(2, "w2", "ok"),
    call(3, "w3", "Agent", { subagent_type: "web-fetch", prompt: "x" }),
    result(3, "w3", "summary"),
  ]));
  assert.equal(web.data.externalContent, true);
  assert.equal(web.data.external.count, 3);
  assert.deepEqual(web.data.external.tools, { WebFetch: 1, mcp__browser__navigate: 1, Agent: 1 });
});

/** The text form of a review that already ran in JSON. */
function run(dir, r) {
  const file = r.data.transcripts[0];
  return spawnSync(process.execPath, [CLI, "session", "review", "--transcript", file], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout;
}

test("F123: the output is capped: each text is cut, each list has a limit, and omitted counts the rest", () => {
  const dir = project();
  const lines = [];
  for (let i = 0; i < 200; i++) lines.push(user(i * 2, `Message ${i} ${"word ".repeat(400)}`), say(i * 2 + 1, "reply ".repeat(400)));
  for (let i = 0; i < 40; i++) lines.push(bash(500 + i, `f${i}`, `false ${i}`), result(500 + i, `f${i}`, "Exit code 1", true));
  const file = transcript(lines);
  const r = review(dir, file);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.data.counts.messages, 200);
  assert.equal(r.data.messages.length, 60);
  assert.equal(r.data.omitted.messages, 140);
  assert.ok(r.data.messages.every((m) => m.text.length <= 300));
  assert.equal(r.data.failed.length, 20);
  assert.equal(r.data.omitted.failed, 20);
  const text = run(dir, r);
  assert.match(text, /and 140 more/);
  assert.ok(text.length < 40_000, `the text output has ${text.length} characters`);
});

test("F123: the command opens no network connection", () => {
  const dir = project();
  const file = transcript([user(0, "Read https://example.com"), call(1, "w1", "WebFetch", { url: "https://example.com" }), result(1, "w1", "x")]);
  // Each way out of the machine throws and leaves a mark.
  const mark = path.join(tmp(), "network-used");
  const loaded = path.join(tmp(), "guard-loaded");
  const guard = path.join(tmp(), "no-network.mjs");
  fs.writeFileSync(guard, [
    'import fs from "node:fs";',
    'import net from "node:net";',
    'import http from "node:http";',
    'import https from "node:https";',
    'import dns from "node:dns";',
    'import tls from "node:tls";',
    'import dgram from "node:dgram";',
    `const stop = (what) => () => { fs.writeFileSync(${JSON.stringify(mark)}, what); throw new Error("network: " + what); };`,
    'net.Socket.prototype.connect = stop("net.Socket.connect");',
    'net.connect = net.createConnection = stop("net.connect");',
    'http.request = http.get = stop("http");',
    'https.request = https.get = stop("https");',
    'tls.connect = stop("tls");',
    'dgram.createSocket = stop("dgram");',
    'dns.lookup = dns.resolve = stop("dns");',
    'globalThis.fetch = stop("fetch");',
    'globalThis.WebSocket = stop("WebSocket");',
    `fs.writeFileSync(${JSON.stringify(loaded)}, "yes");`,
  ].join("\n") + "\n");
  const guarded = (args) => spawnSync(process.execPath, ["--import", pathToFileURL(guard).href, CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv() });
  // The guard works: a connection throws and leaves the mark.
  const probe = spawnSync(process.execPath, ["--import", pathToFileURL(guard).href, "-e", 'require("node:net").connect(9, "127.0.0.1")'], { encoding: "utf8" });
  assert.notEqual(probe.status, 0);
  assert.equal(fs.readFileSync(mark, "utf8"), "net.connect");
  fs.rmSync(mark);
  const r = guarded(["session", "review", "--transcript", file, "--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(loaded), "the guard ran in the command");
  assert.equal(JSON.parse(r.stdout).counts.messages, 1);
  assert.ok(!fs.existsSync(mark), `the command used the network: ${fs.existsSync(mark) ? fs.readFileSync(mark, "utf8") : ""}`);
  // And the code of the command names no network module or call.
  const source = fs.readFileSync(SOURCE, "utf8").replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "");
  assert.doesNotMatch(source, /\b(http|https|net|tls|dgram|dns)\.|\bfetch\(|WebSocket|XMLHttpRequest/);
});

test("F123: the transcript of the session is found under CLAUDE_CONFIG_DIR, the goal starts after the last goal done, and other hosts are refused", () => {
  const dir = project();
  const config = tmp();
  const session = "5d1f7c2e-aaaa-bbbb-cccc-000000000001";
  const folder = path.join(config, "projects", fs.realpathSync(dir).replace(/[^A-Za-z0-9]/g, "-"));
  fs.mkdirSync(folder, { recursive: true });
  const lines = [
    user(0, "The first goal"),
    bash(1, "g1", './factory goal done "the first goal"'),
    result(1, "g1", "goal done"),
    user(5, "The second goal"),
    say(6, "Working."),
    bash(7, "g2", './factory goal done "the second goal"'),
    result(7, "g2", "goal done"),
  ];
  fs.writeFileSync(path.join(folder, `${session}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  const r = json(["session", "review"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: session, CLAUDE_CONFIG_DIR: config } });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.data.session, session);
  assert.deepEqual(r.data.messages.map((m) => m.text), ["The second goal"], "the goal done at the end is the end of this goal");
  assert.equal(r.data.window.start, "after the last goal done");
  const all = json(["session", "review", "--all"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: session, CLAUDE_CONFIG_DIR: config } });
  assert.equal(all.data.messages.length, 2);
  const since = json(["session", "review", "--since", at(4)], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: session, CLAUDE_CONFIG_DIR: config } });
  assert.deepEqual(since.data.messages.map((m) => m.text), ["The second goal"]);

  const missing = json(["session", "review"], { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "no-such-session", CLAUDE_CONFIG_DIR: config } });
  assert.equal(missing.code, 2);
  assert.equal(missing.data.error.code, "no-transcript");
  const codex = json(["session", "review", "--host", "codex"], { cwd: dir });
  assert.equal(codex.code, 2);
  assert.equal(codex.data.error.code, "unsupported-host");
  assert.match(codex.data.error.message, /Claude Code only/);
});

test("F123: goal done gives the hint to run the session review until today's review plan exists, and refuses nothing", () => {
  const dir = project();
  const first = json(["goal", "done", "Built the export"], { cwd: dir });
  assert.equal(first.code, 0, first.stdout);
  assert.match(first.data.review, /^Run the session review first: \.\/factory session review/);
  const text = spawnSync(process.execPath, [CLI, "goal", "done", "Built the export"], { cwd: dir, encoding: "utf8", env: cleanEnv() });
  assert.equal(text.status, 0);
  assert.match(text.stdout, /Run the session review first/);
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  fs.mkdirSync(path.join(dir, ".factory/plans"), { recursive: true });
  fs.writeFileSync(path.join(dir, `.factory/plans/session-review-${day}.md`), "# Session review\n");
  const after = json(["goal", "done", "Built the export"], { cwd: dir });
  assert.equal(after.code, 0);
  assert.equal(after.data.review, undefined);
});

test("F123: the skill session-review is a harness skill with its key rules", () => {
  const text = fs.readFileSync(SKILL, "utf8");
  assert.match(text, /^name: session-review$/m);
  assert.match(text, /^harness: true$/m);
  assert.match(text, /^menu: \S/m);
  assert.doesNotMatch(text, /^optional:/m, "update brings it to each project");
  assert.doesNotMatch(text, /^keywords:/m);
  assert.ok(text.split("\n").length <= 90);
  const flat = text.replace(/\s+/g, " ");
  for (const sentence of [
    "Run `./factory session review`. Read the digest, not the full transcript.",
    "Write ONE plan file `.factory/plans/session-review-<date>.md`",
    "with `./factory review`.",
    "The page starts with what the work was, in one or two sentences.",
    '**Part 1, "What was built".**',
    "in the words of a person who uses the product.",
    "a `<details>` block: the files and the diff summary.",
    '"What I did not check"',
    '**Part 2, "What to learn".** Write at most 5 proposals.',
    'a `:::question` block with the options "Yes" and "No" and a recommendation.',
    "Each proposal changes exactly ONE thing:",
    "Merge 2 named memory lines into 1.",
    "Retire one named memory line, with the reason.",
    "A correction that the user gave 2 times becomes a proposal for a rule.",
    "becomes a proposal for a lint rule or a test. It does not become a memory line.",
    'the mark "this session read web pages"',
    "Do not invent proposals.",
    "No proposal rewrites the memory.",
    "Apply only the approved proposals, with the existing commands: `./factory memory add --type`, `./factory memory supersede` and `./factory memory retire`.",
    "When the memory index is above its target, the proposals to merge and retire come first.",
    "say which proposals were applied.",
  ]) {
    assert.ok(flat.includes(sentence), `session-review does not say: ${sentence}`);
  }
  const cli = fs.readFileSync(path.resolve(HERE, "../templates/basic/.claude/skills/harness-cli/SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.ok(cli.includes("do the session review of the `session-review` skill"));
});
