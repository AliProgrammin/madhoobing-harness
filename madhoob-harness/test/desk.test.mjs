// F108: the desk - one folder in the project shows what waits on the user, and takes the answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = process.env.FACTORY_TEST_CLI || path.resolve(HERE, "../bin/factory.mjs");

function project(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-desk-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, "app");
  const env = { ...process.env };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CODEX_THREAD_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) delete env[k];
  const raw = (args, extra = {}, cwd = fs.existsSync(dir) ? dir : base) => spawnSync(process.execPath, [CLI, ...args], { cwd, env: { ...env, ...extra }, encoding: "utf8" });
  const run = (...args) => {
    const r = raw([...args, "--json"]);
    return { code: r.status, data: r.stdout ? JSON.parse(r.stdout) : null };
  };
  // A plain command of an agent: it has a session id and reads the human output.
  const agent = (...args) => raw(args, { FACTORY_SESSION: "agent-1" });
  assert.equal(run("create", dir, "--hosts", "claude").code, 0);
  const desk = path.join(dir, "desk");
  const files = () => (fs.existsSync(desk) ? fs.readdirSync(desk).filter((f) => f !== "00-status.md").sort() : []);
  const read = (name) => fs.readFileSync(path.join(desk, name), "utf8");
  const answer = (name, text) => fs.writeFileSync(path.join(desk, name), read(name).replace(/^answer:.*$/m, `answer: ${text}`));
  const ticket = (id) => {
    const folder = path.join(dir, ".factory/tickets");
    for (const s of fs.readdirSync(folder)) for (const f of fs.readdirSync(path.join(folder, s))) if (f.startsWith(id + "-")) return fs.readFileSync(path.join(folder, s, f), "utf8");
    return null;
  };
  return { dir, desk, run, raw, agent, files, read, answer, ticket };
}

const WAIT = "the org policy denies delete alarms - default: I keep the alarms";

test("F108: a ticket wait gets one desk file of the fixed shape, and git ignores the folder", (t) => {
  const p = project(t);
  p.run("ticket", "new", "Delete alarms");
  p.run("ticket", "wait", "F001", WAIT, "--tried", "the CLI and the API");
  assert.deepEqual(p.files(), ["01-F001-the-org-policy-denies-delete-alarms.md"]);
  assert.equal(
    p.read("01-F001-the-org-policy-denies-delete-alarms.md"),
    "# the org policy denies delete alarms\n\nfrom: F001 (ticket)\ndefault: I keep the alarms\ntried: the CLI and the API\n\nanswer:\n",
  );
  spawnSync("git", ["init", "-q"], { cwd: p.dir });
  assert.equal(spawnSync("git", ["check-ignore", "-q", "desk/01-F001-x.md"], { cwd: p.dir }).status, 0, "git ignores desk/");
  assert.notEqual(spawnSync("git", ["check-ignore", "-q", "src/desk/a.md"], { cwd: p.dir }).status, 0, "only the desk at the root");
});

test("F108: update adds the desk rule to the .gitignore of an existing project", (t) => {
  const p = project(t);
  const file = path.join(p.dir, ".gitignore");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("/desk/\n", ""));
  p.run("update", p.dir);
  assert.match(fs.readFileSync(file, "utf8"), /^\/desk\/$/m);
});

test("F108: the desk follows the board: a clear removes the file, and a wait with no default says so", (t) => {
  const p = project(t);
  p.run("ticket", "new", "One");
  p.run("ticket", "new", "Two");
  p.run("ticket", "wait", "F001", WAIT);
  p.run("ticket", "wait", "F002", "which colour for the button");
  assert.deepEqual(p.files(), ["01-F001-the-org-policy-denies-delete-alarms.md", "02-F002-which-colour-for-the-button.md"]);
  assert.match(p.read("02-F002-which-colour-for-the-button.md"), /^default: none - the work waits for you$/m);
  assert.match(p.read("02-F002-which-colour-for-the-button.md"), /^tried: -$/m);
  p.run("ticket", "wait", "F001", "--clear");
  assert.deepEqual(p.files(), ["02-F002-which-colour-for-the-button.md"], "an item that is closed loses its file, the other keeps its number");
  p.run("ticket", "new", "Three");
  p.run("ticket", "wait", "F003", "a name for the app - default: Lunch");
  assert.deepEqual(p.files(), ["02-F002-which-colour-for-the-button.md", "03-F003-a-name-for-the-app.md"], "a new item gets the next number");
});

test("F108: an answer in the file goes into the ticket, the wait is cleared, and next returns the ticket", (t) => {
  const p = project(t);
  p.run("ticket", "new", "Delete alarms");
  p.run("ticket", "wait", "F001", WAIT);
  p.answer("01-F001-the-org-policy-denies-delete-alarms.md", "yes, delete them");
  const next = p.run("next");
  assert.equal(next.data.item, "F001");
  assert.deepEqual(p.files(), []);
  const text = p.ticket("F001");
  assert.match(text, /^waiting-on:$/m);
  assert.match(text, /## Answer from the user\n\n- \d{4}-\d\d-\d\d - question: "the org policy denies delete alarms" - answer: "yes, delete them"/);
  assert.match(p.ticket("F001"), /^id: F001$/m, "the ticket keeps its frontmatter");
  assert.ok(fs.existsSync(path.join(p.dir, ".factory/tickets/todo")) && /todo/.test(next.data.path), "the ticket keeps its status folder");
});

test("F108: ok takes the default, drop clears the wait with no answer, an empty answer changes nothing", (t) => {
  const p = project(t);
  for (const name of ["One", "Two", "Three"]) p.run("ticket", "new", name);
  p.run("ticket", "wait", "F001", WAIT);
  p.run("ticket", "wait", "F002", "which colour - default: blue");
  p.run("ticket", "wait", "F003", "a name - default: Lunch");
  p.answer("01-F001-the-org-policy-denies-delete-alarms.md", "ok");
  p.answer("02-F002-which-colour.md", "drop");
  p.answer("03-F003-a-name.md", "");
  p.run("status");
  assert.match(p.ticket("F001"), /answer: "ok - take the default: I keep the alarms"/);
  assert.match(p.ticket("F001"), /^waiting-on:$/m);
  assert.match(p.ticket("F002"), /^waiting-on:$/m);
  assert.doesNotMatch(p.ticket("F002"), /Answer from the user/, "drop writes no answer");
  assert.match(p.ticket("F003"), /^waiting-on: a name - default: Lunch$/m, "an empty answer changes nothing");
  assert.deepEqual(p.files(), ["03-F003-a-name.md"]);
});

test("F108: ok on an item with no default is a note in the file, and an error in the command", (t) => {
  const p = project(t);
  p.run("ticket", "new", "One");
  p.run("ticket", "wait", "F001", "which colour");
  p.answer("01-F001-which-colour.md", "ok");
  p.run("status");
  const text = p.read("01-F001-which-colour.md");
  assert.match(text, /^note: "ok" takes the default, and this item has no default\. Write your answer, or "drop"\.\nanswer: ok$/m);
  p.run("status");
  assert.equal(p.read("01-F001-which-colour.md"), text, "the note goes in once");
  assert.match(p.ticket("F001"), /^waiting-on: which colour$/m);
  const r = p.raw(["desk", "1", "ok"]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no default/);
});

test("F108: the same answers work as factory desk <n>", (t) => {
  const p = project(t);
  p.run("ticket", "new", "One");
  p.run("ticket", "new", "Two");
  p.run("ticket", "wait", "F001", WAIT);
  p.run("ticket", "wait", "F002", "which colour - default: blue");
  const r = p.run("desk", "1", "yes,", "delete", "them");
  assert.equal(r.code, 0);
  assert.equal(r.data.result, "answered");
  assert.match(p.ticket("F001"), /answer: "yes, delete them"/);
  assert.equal(p.run("desk", "2", "ok").data.result, "default");
  assert.match(p.ticket("F002"), /answer: "ok - take the default: blue"/);
  assert.deepEqual(p.files(), []);
  assert.equal(p.run("desk", "7", "yes").code, 2, "an unknown number is refused");
  assert.equal(p.run("desk", "1").code, 2, "a command with no answer is refused");
});

test("F108: a question with no ticket is on the desk, and its answer is recorded as ask --answer does", (t) => {
  const p = project(t);
  p.run("ask", "approve the plan of the vote page", "--tried", "read the brief", "--default", "I build the plan as written");
  assert.deepEqual(p.files(), ["01-Q1-approve-the-plan-of-the-vote-page.md"]);
  assert.match(p.read("01-Q1-approve-the-plan-of-the-vote-page.md"), /^from: Q1 \(question\)$/m);
  p.answer("01-Q1-approve-the-plan-of-the-vote-page.md", "approved, but no emojis");
  p.run("status");
  const q = JSON.parse(fs.readFileSync(path.join(p.dir, ".factory/state/questions.json"), "utf8")).questions[0];
  assert.equal(q.answer, "approved, but no emojis");
  assert.ok(q.answeredAt);
  assert.deepEqual(p.files(), []);
  p.run("ask", "a second question", "--tried", "x");
  p.run("desk", "1", "drop");
  assert.ok(JSON.parse(fs.readFileSync(path.join(p.dir, ".factory/state/questions.json"), "utf8")).questions[1].cleared, "drop clears the question");
});

test("F108: the next command of an agent prints each new answer one time; the user's own commands do not take it", (t) => {
  const p = project(t);
  p.run("ticket", "new", "Delete alarms");
  p.run("ticket", "wait", "F001", WAIT);
  p.run("desk", "1", "yes, delete them");
  // A command with no session (the user) and a --json command (a hook) do not take the notice.
  assert.doesNotMatch(p.raw(["status"]).stderr, /Answer from the user/);
  assert.doesNotMatch(p.raw(["next", "--json"], { FACTORY_SESSION: "agent-1" }).stderr, /Answer from the user/);
  assert.doesNotMatch(p.raw(["desk"], { FACTORY_SESSION: "agent-1" }).stderr, /Answer from the user/, "a desk call does not take it");
  const first = p.agent("next");
  assert.equal(first.status, 0);
  assert.match(first.stderr, /^Answer from the user on F001: "yes, delete them" \(the question: "the org policy denies delete alarms"\)\. Act on it now\.$/m);
  assert.doesNotMatch(p.agent("next").stderr, /Answer from the user/, "said one time");
});

test("F108: desk lists the items with numbers, and --line prints one short line or nothing, also outside a project", (t) => {
  const p = project(t);
  assert.equal(p.raw(["desk", "--line"]).stdout, "", "an empty desk prints nothing");
  assert.equal(p.raw(["desk", "--line"], {}, os.tmpdir()).status, 0, "outside a project it exits 0");
  assert.equal(p.raw(["desk", "--line"], {}, os.tmpdir()).stdout, "");
  p.run("ticket", "new", "One");
  p.run("ticket", "new", "Two");
  p.run("ticket", "wait", "F001", WAIT);
  p.run("ticket", "wait", "F002", "which colour");
  fs.appendFileSync(path.join(p.dir, ".factory/verify.md"), "\n### Lunch vote\n- Get to it: http://localhost:3000/vote\n");
  fs.writeFileSync(path.join(p.dir, ".factory/state/ready.json"), JSON.stringify([{ feature: "Old", getTo: "", url: null, at: null }, { feature: "Lunch vote", getTo: "open http://localhost:3000/vote", url: "http://localhost:3000/vote", at: new Date().toISOString() }]));
  const line = p.raw(["desk", "--line"]);
  assert.equal(line.status, 0);
  assert.equal(line.stdout, "desk: 2 wait (1 no default) · 1 ready\n");
  assert.deepEqual(p.run("desk", "--line").data.counts, { wait: 2, noDefault: 1, ready: 1, plan: 0 });
  const list = p.raw(["desk"]).stdout;
  assert.match(list, /^ {2}01 {2}F001 {3}the org policy denies delete alarms {2}\(default: I keep the alarms\)$/m);
  assert.match(list, /^ {2}02 {2}F002 {3}which colour {2}\(no default\)$/m);
  assert.match(list, /^ {2}03 {2}ready {2}Lunch vote {2}\(ready\)$/m);
  const data = p.run("desk").data;
  assert.deepEqual(data.items.map((i) => [i.n, i.item, i.file]), [[1, "F001", "desk/01-F001-the-org-policy-denies-delete-alarms.md"], [2, "F002", "desk/02-F002-which-colour.md"], [3, "ready", "desk/ready-lunch-vote.md"]]);
  assert.equal(data.items[0].text, undefined);
});

test("F108: a ready feature shows where, and any text after seen: takes it off the desk", (t) => {
  const p = project(t);
  fs.mkdirSync(path.join(p.dir, ".factory/state"), { recursive: true });
  fs.writeFileSync(path.join(p.dir, ".factory/state/ready.json"), JSON.stringify([{ feature: "Lunch vote (F001)", getTo: "open http://localhost:3000/vote", url: "http://localhost:3000/vote", at: new Date().toISOString() }]));
  p.run("status");
  assert.equal(p.read("ready-lunch-vote-f001.md"), "# Ready to try: Lunch vote (F001)\n\nwhere: http://localhost:3000/vote\n\nseen:\n");
  fs.writeFileSync(path.join(p.desk, "ready-lunch-vote-f001.md"), p.read("ready-lunch-vote-f001.md").replace("seen:", "seen: x"));
  p.run("status");
  assert.deepEqual(p.files(), []);
  p.run("status");
  assert.deepEqual(p.files(), [], "it stays seen");
});

test("F108: an open plan review shows its title, url and pages, and goes away when the review closes", async (t) => {
  const p = project(t);
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]);
  t.after(() => child.kill());
  const review = path.join(p.dir, ".factory/state/review.json");
  fs.mkdirSync(path.dirname(review), { recursive: true });
  fs.writeFileSync(review, JSON.stringify({ url: "http://localhost:19432", title: "The vote page", pages: [".factory/plans/vote.md"], pid: child.pid }));
  p.run("status");
  const text = p.read("plan-the-vote-page.md");
  assert.match(text, /^# Plan to review: The vote page\n\nurl: http:\/\/localhost:19432\npage: \.factory\/plans\/vote\.md\n/);
  assert.doesNotMatch(text, /^answer:/m, "a plan file is view-only");
  assert.equal(p.raw(["desk", "--line"]).stdout, "desk: 1 plan\n");
  child.kill();
  await new Promise((r) => child.on("exit", r));
  p.run("status");
  assert.deepEqual(p.files(), []);
});

test("F108: a ticket in review counts only in a project with review gates on", (t) => {
  const p = project(t);
  p.run("ticket", "new", "Vote page");
  p.run("ticket", "move", "F001", "in-review");
  p.run("status");
  assert.deepEqual(p.files(), [], "review gates off: nothing waits on the user");
  p.run("skills", "enable", "review-gates");
  assert.ok(fs.existsSync(path.join(p.dir, ".claude/skills/review-gates")));
  p.run("status");
  assert.deepEqual(p.files(), ["01-F001-review-f001-vote-page.md"]);
  p.answer("01-F001-review-f001-vote-page.md", "looks good, ship it");
  p.run("status");
  assert.deepEqual(p.files(), []);
  assert.match(p.ticket("F001"), /answer: "looks good, ship it"/);
});

test("F108: a file of the user in desk/ is left alone, and a half-written file breaks no command", (t) => {
  const p = project(t);
  p.run("ticket", "new", "One");
  p.run("ticket", "wait", "F001", WAIT);
  fs.writeFileSync(path.join(p.desk, "my-notes.md"), "answer: not for the harness\n");
  const name = "01-F001-the-org-policy-denies-delete-alarms.md";
  fs.writeFileSync(path.join(p.desk, name), "# the org pol");
  const r = p.raw(["status"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(p.raw(["desk", "--line"]).status, 0);
  assert.equal(p.read(name), "# the org pol", "the file the user edits stays as it is");
  assert.match(p.ticket("F001"), /^waiting-on: the org/m);
  p.run("ticket", "wait", "F001", "--clear");
  assert.deepEqual(p.files(), ["my-notes.md"], "a file with no answer goes with its item; the foreign file stays");
  assert.equal(p.read("my-notes.md"), "answer: not for the harness\n");
});

test("F108: an answer that cannot be used stays in its file with a note", (t) => {
  const p = project(t);
  p.run("ticket", "new", "One");
  p.run("ticket", "wait", "F001", "which colour");
  p.answer("01-F001-which-colour.md", "ok");
  p.run("ticket", "move", "F001", "done");
  assert.deepEqual(p.files(), ["01-F001-which-colour.md"]);
  assert.match(p.read("01-F001-which-colour.md"), /^note: this item is closed, so the answer was not used\. Delete this file\.$/m);
  assert.match(p.raw(["desk"]).stdout, /not used, the item is closed/);
  assert.equal(p.raw(["desk", "--line"]).stdout, "", "it is not an item");
});

test("F108: secrets are hidden in desk files", (t) => {
  const p = project(t);
  fs.writeFileSync(path.join(p.dir, ".factory/credentials.md"), "admin password: `Sup3rSecretValue`\n");
  p.run("ticket", "new", "One");
  p.run("ticket", "wait", "F001", "log in with Sup3rSecretValue fails - default: I skip it", "--tried", "token: ghp_abcdefghijklmnopqrstuvwx");
  const [name] = p.files();
  assert.doesNotMatch(name, /sup3r/i);
  const text = p.read(name);
  assert.doesNotMatch(text, /Sup3rSecretValue|ghp_abcdef/);
  assert.match(text, /\[hidden\]/);
});

test("F108: desk/00-status.md says what runs and what is left, and is never an item", (t) => {
  const p = project(t);
  p.run("milestone", "new", "Lunch");
  p.run("ticket", "new", "Vote page", "--milestone", "M1");
  p.run("ticket", "new", "Menu", "--milestone", "M1");
  p.run("ticket", "wait", "F002", WAIT);
  p.raw(["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "agent-1" });
  const status = fs.readFileSync(path.join(p.desk, "00-status.md"), "utf8");
  assert.match(status, /^# Status\n/);
  assert.match(status, /^working now:\n- F001 Vote page \(session agent-1, seen \d\d:\d\d\)$/m);
  assert.match(status, /^open by milestone:\n- M1 Lunch: 2 open$/m);
  assert.match(status, /^estimate: /m);
  assert.match(status, /^waits on you: 1 - desk: 1 wait$/m);
  assert.doesNotMatch(status, /^answer:/m);
  assert.ok(status.split("\n").length <= 25);
  assert.deepEqual(p.run("desk").data.items.map((i) => i.item), ["F002"]);
  p.run("ticket", "move", "F001", "todo");
  assert.match(fs.readFileSync(path.join(p.desk, "00-status.md"), "utf8"), /^working now:\n- no agent works now$/m, "a board change writes it again");
});
