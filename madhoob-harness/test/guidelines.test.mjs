// Guidelines with a mechanism behind each one: a scaffold line, a hint from `next`, a warning
// that never refuses, a lint check. Each rule in the agreement has its mechanism tested here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const BASIC = path.resolve(HERE, "../templates/basic");
const LINT = path.join(BASIC, ".claude/skills/simple-english/lint.mjs");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
// Prose is matched with its line breaks folded, so a new wrap does not break a test.
const flat = (text) => text.replace(/\s+/g, " ");
const skill = (name, file = "SKILL.md") => flat(read(BASIC, ".claude/skills", name, file));
const AGREEMENT = read(BASIC, "AGENTS.md");
const { lint } = await import(LINT);

function cleanEnv() {
  const env = { ...process.env };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) delete env[k];
  return env;
}

function run(args, cwd) {
  try {
    return { code: 0, stdout: execFileSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd, env: cleanEnv(), stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (e) {
    return { code: e.status, stdout: e.stdout || "", stderr: e.stderr || "" };
  }
}

function json(args, cwd) {
  const r = run([...args, "--json"], cwd);
  return { ...r, data: JSON.parse(r.stdout) };
}

function project(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "factory-guide-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, "app");
  assert.equal(json(["create", dir]).code, 0);
  return dir;
}

function ticketFile(dir, id) {
  for (const status of fs.readdirSync(path.join(dir, ".factory/tickets"))) {
    const folder = path.join(dir, ".factory/tickets", status);
    if (!fs.statSync(folder).isDirectory()) continue;
    const file = fs.readdirSync(folder).find((f) => f.startsWith(id + "-"));
    if (file) return path.join(folder, file);
  }
  throw new Error(`no ticket ${id}`);
}

function setDoneWhen(dir, id, lines) {
  const file = ticketFile(dir, id);
  const text = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, text.replace(/## Done when\n[\s\S]*?(?=\n## |$)/, `## Done when\n\n${lines.map((l) => `- [ ] ${l}`).join("\n")}\n`));
}

function milestoneFile(dir, id) {
  const folder = path.join(dir, ".factory/milestones");
  return path.join(folder, fs.readdirSync(folder).find((f) => f.startsWith(id + "-")));
}

// ─────────────────────────────────────────── a working result on the first day

test("a new milestone file has an empty 'Runs end to end:' line", (t) => {
  const dir = project(t);
  const r = json(["milestone", "new", "First release"], dir);
  assert.match(read(dir, r.data.path), /^Runs end to end:[ \t]*$/m);
  assert.match(r.data.hint, /Runs end to end/);
});

test("next says so when a milestone has no done ticket and no end-to-end line", (t) => {
  const dir = project(t);
  json(["milestone", "new", "First release"], dir);
  json(["ticket", "new", "The platform", "--milestone", "M1"], dir);
  json(["ticket", "new", "The second path", "--milestone", "M1"], dir);

  const first = json(["next"], dir);
  assert.equal(first.code, 0, "a hint, not a refusal");
  assert.equal(first.data.item, "F001");
  assert.match(first.data.hint, /M1 has no done ticket and its "Runs end to end:" line is empty/);
  assert.match(first.data.hint, /smallest end-to-end slice/);
  assert.equal(first.data.firstSlice.milestone, "M1");
  assert.match(run(["next"], dir).stdout, /Runs end to end/, "the human output carries it too");

  // The line with a command: the hint goes.
  const file = milestoneFile(dir, "M1");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^Runs end to end:.*$/m, "Runs end to end: npm start"));
  const filled = json(["next"], dir);
  assert.doesNotMatch(filled.data.hint, /Runs end to end/);
  assert.equal(filled.data.firstSlice, undefined);
});

test("next does not ask for the first slice after a ticket of the milestone is done", (t) => {
  const dir = project(t);
  json(["milestone", "new", "First release"], dir);
  json(["ticket", "new", "The slice", "--milestone", "M1"], dir);
  json(["ticket", "new", "The second path", "--milestone", "M1"], dir);
  json(["ticket", "move", "F001", "done"], dir);
  const r = json(["next"], dir);
  assert.equal(r.data.item, "F002");
  assert.doesNotMatch(r.data.hint, /Runs end to end/);
});

test("a milestone file from before this version, with no end-to-end line, brings no hint", (t) => {
  const dir = project(t);
  json(["milestone", "new", "First release"], dir);
  const file = milestoneFile(dir, "M1");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^Runs end to end:.*\n\n/m, ""));
  json(["ticket", "new", "The platform", "--milestone", "M1"], dir);
  const r = json(["next"], dir);
  assert.equal(r.data.firstSlice, undefined);
  assert.doesNotMatch(r.data.hint, /Runs end to end/);
});

test("the agreement puts the smallest end-to-end slice first", () => {
  const agreement = flat(AGREEMENT);
  assert.match(agreement, /the first ticket is the smallest end-to-end slice/);
  assert.match(agreement, /before any platform, pipeline or second service/);
  assert.match(agreement, /"Runs end to end:"/);
  assert.match(skill("harness-cli", "FORMATS.md"), /Runs end to end: npm start/);
});

// ─────────────────────────────────────────── the agent tries before it hands a step over

test("ticket wait --tried records the text on the ticket", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Sign in"], dir);
  const r = json(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login - default: I make a test account", "--context", "the sign-in test - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the API returned 403, the headless sign-in page asks for a code"], dir);
  assert.equal(r.code, 0);
  assert.equal(r.data.tried, "the API returned 403, the headless sign-in page asks for a code");
  assert.equal(r.data.warning, undefined, "a default, a context and a tried text: nothing to warn about");
  assert.match(read(ticketFile(dir, "F001")), /^tried: the API returned 403, the headless sign-in page asks for a code$/m);

  // --clear and a move both remove it with the wait.
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "--clear"], dir);
  assert.match(read(ticketFile(dir, "F001")), /^tried:$/m);
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "a token - default: the sandbox", "--tried", "the CLI has no token command"], dir);
  json(["ticket", "move", "F001", "in-progress"], dir);
  assert.match(read(ticketFile(dir, "F001")), /^tried:$/m);
});

test("ticket wait without --tried still works and asks for it", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Sign in"], dir);
  const r = json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login - default: I make a test account"], dir);
  assert.equal(r.code, 0, "a warning, not a refusal");
  assert.equal(r.data.waitingOn, "the admin login - default: I make a test account");
  assert.match(r.data.warning, /--tried "<what you tried/);
  assert.match(run(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login - default: a test account"], dir).stdout, /warning: .*--tried/);
});

test("status and next show the tried text with what needs the user", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Sign in"], dir);
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login - default: a test account", "--tried", "the API returned 403"], dir);

  const status = json(["status"], dir);
  assert.deepEqual(status.data.waiting, [{ item: "F001", on: "the admin login - default: a test account", context: "The test needs a context of twelve words or more, so this line gives it.", tried: "the API returned 403", needs: "direction" }]);
  assert.match(run(["status"], dir).stdout, /F001 +the admin login - default: a test account\n +context: The test needs a context[^\n]*\n +tried: the API returned 403/);

  const next = json(["next"], dir);
  assert.equal(next.data.action, "stop");
  assert.equal(next.data.waiting[0].tried, "the API returned 403");
  assert.match(next.data.reason, /tried: the API returned 403/);
});

test("report shows what needs the user with the tried text", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Sign in"], dir);
  json(["ticket", "new", "Pay"], dir);
  assert.equal(json(["report", "the login", "it works on staging"], dir).data.needsUser, undefined, "no wait, no field");
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login - default: a test account", "--tried", "the API returned 403"], dir);
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "the card of the company - default: the sandbox"], dir);
  const r = json(["report", "the login", "it works on staging"], dir);
  assert.deepEqual(r.data.needsUser, [
    { item: "F001", on: "the admin login - default: a test account", context: "The test needs a context of twelve words or more, so this line gives it.", tried: "the API returned 403" },
    { item: "F002", on: "the card of the company - default: the sandbox", context: "The test needs a context of twelve words or more, so this line gives it.", tried: "" },
  ]);
  const human = run(["report", "the login", "it works on staging"], dir).stdout;
  assert.match(human, /needs the user:\n +the admin login - default: a test account\n +context: [^\n]*\n +tried: the API returned 403/);
  assert.match(human, /the card of the company - default: the sandbox\n +context: [^\n]*\n +tried: nothing recorded/);
});

test("the report help names the tried text for what needs the user", () => {
  const help = json(["help", "report"]).data.detail;
  assert.match(help, /what only the user can do, with what you tried/);
  assert.match(json(["help", "ticket"]).data.usage, /--tried "<what you tried>"/);
});

test("the agreement gives test accounts and browser work to the agent", () => {
  const agreement = flat(AGREEMENT);
  assert.match(agreement, /For an app that this project built, create the test account yourself/);
  assert.match(agreement, /`\.factory\/credentials\.md`/);
  assert.match(agreement, /sign in headless/);
  assert.match(agreement, /Ask the user only for the user's own accounts/);
  assert.match(agreement, /real form submit in a browser/);
  assert.match(agreement, /--tried "<what you tried>"/);
  // The try-first rule sits with the question rule, not under coding.
  const questions = agreement.slice(agreement.indexOf("## Questions and defaults"), agreement.indexOf("## Git commits"));
  assert.match(questions, /try your own tools/);
  assert.match(questions, /"I understand: \.\.\."/);
  assert.match(questions, /Search before you ask the user for a fact/);
});

test("project.md has an Access section and the handoff rule shows it", (t) => {
  const scaffold = read(BASIC, ".factory/project.md");
  assert.match(scaffold, /^## Access$/m);
  assert.match(scaffold, /state/);
  assert.match(scaffold, /expiry/);
  assert.match(scaffold, /how it renews/);
  assert.match(read(project(t), ".factory/project.md"), /^## Access$/m);
  const agreement = flat(AGREEMENT);
  assert.match(agreement, /Show the `## Access` list of `\.factory\/project\.md`/);
});

// ─────────────────────────────────────────── done means the agent saw it work

test("a move to done warns when a Done-when line names an environment and no evidence is linked", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Login form"], dir);
  setDoneWhen(dir, "F001", ["The login form works on staging"]);
  const r = json(["ticket", "move", "F001", "done"], dir);
  assert.equal(r.code, 0, "a warning, not a refusal");
  assert.equal(r.data.to, "done");
  assert.equal(r.data.evidenceMissing, true);
  assert.match(r.data.warning, /names an environment/);
  assert.match(r.data.warning, /ticket evidence F001/);
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/done")) && ticketFile(dir, "F001").includes("/done/"), "the ticket moved");
});

test("each environment word brings the warning, and a plain line does not", (t) => {
  const dir = project(t);
  const lines = ["Opens at https://app.example.com/login", "It is live", "Runs on production", "The dev environment shows it", "Works on staging"];
  lines.forEach((line, i) => {
    json(["ticket", "new", `Ticket ${i}`], dir);
    const id = `F00${i + 1}`;
    setDoneWhen(dir, id, [line]);
    assert.equal(json(["ticket", "move", id, "done"], dir).data.evidenceMissing, true, line);
  });
  json(["ticket", "new", "Plain"], dir);
  setDoneWhen(dir, "F006", ["Invalid input is rejected with a named error, proved by a test", "The developer guide has the delivery steps"]);
  const plain = json(["ticket", "move", "F006", "done"], dir);
  assert.equal(plain.data.evidenceMissing, undefined);
  assert.equal(plain.data.warning, undefined);
});

test("a move to done with evidence linked does not warn", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Login form"], dir);
  setDoneWhen(dir, "F001", ["The login form works on staging"]);
  fs.writeFileSync(path.join(dir, ".factory/artifacts/F001-login.png"), "png");
  const r = json(["ticket", "move", "F001", "done"], dir);
  assert.deepEqual(r.data.evidenceLinked, [".factory/artifacts/F001-login.png"]);
  assert.equal(r.data.evidenceMissing, undefined);
});

test("the agreement and browser-qa say what done needs", () => {
  const agreement = flat(AGREEMENT);
  assert.match(agreement, /Exit code 0 proves the command, not the feature/);
  assert.match(agreement, /Keep a screenshot or a log of it with `\.\/factory ticket evidence`/);
  assert.match(agreement, /After 2 failed fix rounds on the same problem, change the design and say so/);
  const qa = skill("browser-qa");
  assert.match(qa, /## 5\. Record the evidence/);
  assert.match(qa, /\.\/factory ticket evidence <id> <path>/);
  assert.match(qa, /Submit one real form/);
});

// ─────────────────────────────────────────── plain words, short replies, the project's README

const LONG = Array.from({ length: 30 }, (_, i) => `Step ${i + 1} did its work and the check passed.`).join(" ");

test("lint --reply: a long reply with no answer in its first lines", () => {
  const preamble = `Let me walk you through all that I did in this session.\n\n${LONG}`;
  assert.equal(lint(preamble, "descriptive", { reply: true }).counts.no_answer_first, 1);
  const heading = `## Summary\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n${LONG}`;
  assert.equal(lint(heading, "descriptive", { reply: true }).counts.no_answer_first, 1, "a table first is no answer");
  const wall = `${LONG}\n\nThe login works now.`;
  assert.equal(lint(wall, "descriptive", { reply: true }).counts.no_answer_first, 1, "the answer at the end");

  const answered = `Yes, you can test now. The login works on staging.\n\n${LONG}`;
  assert.equal(lint(answered, "descriptive", { reply: true }).counts.no_answer_first, 0);
  const short = "Let me check. It works.";
  assert.equal(lint(short, "descriptive", { reply: true }).counts.no_answer_first, 0, "under the budget");
  assert.equal(lint(preamble, "descriptive").counts.no_answer_first, undefined, "a document is not a reply");
});

test("lint --reply: a new name with no explanation", () => {
  const bare = "The deploy runs through Forge now. Then F015 adds the checks, and CI runs them.";
  const r = lint(bare, "descriptive", { reply: true });
  assert.equal(r.counts.unexplained_name, 3);
  assert.deepEqual(r.names, ["Forge", "F015", "CI"]);

  const explained = "The deploy runs through Forge (my name for the deploy tool). Then F015, the ticket for the test runner, adds the checks. CI means the service that runs the tests after each change, and CI runs them.";
  assert.equal(lint(explained, "descriptive", { reply: true }).counts.unexplained_name, 0);

  const known = lint(bare, "descriptive", { reply: true, known: ["forge", "F015", "CI"] });
  assert.equal(known.counts.unexplained_name, 0, "a name the user used needs no explanation");

  const plain = "The login works now. You can open the page and sign in. I tested it on Monday.";
  assert.equal(lint(plain, "descriptive", { reply: true }).counts.unexplained_name, 0);
  assert.equal(lint(bare, "descriptive").counts.unexplained_name, undefined);
});

test("lint --reply on the command line", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-lint-"));
  const file = path.join(dir, "reply.md");
  fs.writeFileSync(file, "The deploy runs through Forge now.\n");
  const r = spawnSync(process.execPath, [LINT, "--reply", "--type", "descriptive", file], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /1 {2}unexplained name/);
  assert.match(r.stdout, /Forge/);
  const ok = spawnSync(process.execPath, [LINT, "--reply", "--known", "Forge", "--type", "descriptive", file], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stdout);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the agreement has the reply rules and one report rule", () => {
  const agreement = flat(AGREEMENT);
  assert.match(agreement, /Put the answer in the first line/);
  assert.match(agreement, /Explain each new name once/);
  assert.match(agreement, /Use no ticket id/);
  assert.match(agreement, /Search before you ask the user for a fact/);
  assert.equal(agreement.match(/`\.\/factory report`/g)?.length, 1, "the report rule is said once");
  assert.doesNotMatch(agreement, /Repeat those bullets in your reply/);
  assert.equal(agreement.match(/exit code, where it ran/g)?.length, 1);
  assert.match(agreement, /Never cut a warning or a risk to keep a reply short/);
  assert.match(read(BASIC, ".claude/output-styles/simple-english.md"), /ANSWER FIRST/);
  assert.match(skill("simple-english"), /--reply/);
});

test("create writes no README, and init and update leave the project's README alone", (t) => {
  const dir = project(t);
  assert.ok(!fs.existsSync(path.join(dir, "README.md")), "create gives a new project no harness README");
  assert.equal(json(["update", dir]).code, 0);
  assert.ok(!fs.existsSync(path.join(dir, "README.md")), "update writes none");

  const bare = fs.mkdtempSync(path.join(os.tmpdir(), "factory-guide-"));
  t.after(() => fs.rmSync(bare, { recursive: true, force: true }));
  assert.equal(json(["init", bare]).code, 0);
  assert.ok(!fs.existsSync(path.join(bare, "README.md")), "init writes none");

  const theirs = fs.mkdtempSync(path.join(os.tmpdir(), "factory-guide-"));
  t.after(() => fs.rmSync(theirs, { recursive: true, force: true }));
  fs.writeFileSync(path.join(theirs, "README.md"), "# My product\n");
  json(["init", theirs]);
  json(["update", theirs]);
  assert.equal(read(theirs, "README.md"), "# My product\n");
});

test("update brings the new output style to a project that has the shipped one", (t) => {
  const dir = project(t);
  const file = path.join(dir, ".claude/output-styles/simple-english.md");
  const current = fs.readFileSync(file, "utf8");
  // The style as each version before 34 shipped it: without the ANSWER FIRST paragraph.
  const before = current.replace(/ANSWER FIRST\..*\n\n/, "");
  assert.notEqual(before, current);
  fs.writeFileSync(file, before);
  const r = json(["update", dir], dir);
  assert.equal(r.data.surfaces.outputStyles[".claude/output-styles/simple-english.md"], "refreshed");
  assert.equal(fs.readFileSync(file, "utf8"), current);

  fs.writeFileSync(file, before + "\nMy own rule.\n");
  assert.equal(json(["update", dir], dir).data.surfaces.outputStyles[".claude/output-styles/simple-english.md"], "kept-yours");
});

const OLD_TEMPLATE_README = "# Project\n\n## Working with agents\n\nRead `AGENTS.md` first. It is the working agreement, and it is short.\n";

test("next reminds the agent to write a product README after the first milestone end", (t) => {
  const dir = project(t);
  json(["milestone", "new", "First release"], dir);
  const file = milestoneFile(dir, "M1");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^Runs end to end:.*$/m, "Runs end to end: npm start"));
  json(["ticket", "new", "The slice", "--milestone", "M1"], dir);
  assert.equal(json(["next"], dir).data.readme, undefined, "not before a milestone ends");

  json(["ticket", "move", "F001", "done"], dir);
  const r = json(["next"], dir);
  assert.match(r.data.readme, /has no product README/);
  assert.match(r.data.readme, /README\.md/);
  assert.match(run(["next"], dir).stdout, /no product README/);
  assert.equal(json(["next", "--peek"], dir).code, 0);

  // A README that is still the old harness template is no product README.
  fs.writeFileSync(path.join(dir, "README.md"), OLD_TEMPLATE_README);
  assert.match(json(["next"], dir).data.readme, /still the harness template/);

  fs.writeFileSync(path.join(dir, "README.md"), "# My product\n\nWhat it is and how to start it.\n");
  assert.equal(json(["next"], dir).data.readme, undefined);
});

test("no help text and no template text carries a decision id of the harness repository", () => {
  const help = json(["help"]).data.commands.map((c) => JSON.stringify(json(["help", c.name]).data)).join("\n");
  assert.doesNotMatch(help, /\(D\d{3}\)/);
  assert.doesNotMatch(help, /D108/);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const file of walk(BASIC).filter((f) => /\.(md|json)$/.test(f))) {
    assert.doesNotMatch(read(file), /\(D\d{3}\)/, path.relative(BASIC, file));
  }
});

// ─────────────────────────────────────────── room in the agreement

test("the host wiring and the hill-climb detail live in the harness-cli skill", () => {
  const agreement = flat(AGREEMENT);
  const cli = skill("harness-cli");
  assert.match(agreement, /A markdown rule does not\s+enforce a runtime action\. Do not say that it does\./);
  for (const moved of [/Codex runs a hook only after a person trusts it/, /`opencode serve`/, /at most 5 pushes in a row/, /A `cursor-agent -p` run fires no stop hook/]) {
    assert.doesNotMatch(agreement, moved);
    assert.match(cli, moved);
  }
  assert.match(AGREEMENT, /^## Hill-climb goals$/m);
  assert.match(agreement, /Do not change the threshold or the\s+score command yourself/);
  assert.doesNotMatch(agreement, /A regression, a plateau, the run cap/);
  assert.match(cli, /A regression, a plateau, the run cap or a changed target stops the climb and asks the\s+user/);
  assert.ok(Buffer.byteLength(AGREEMENT) <= 8033, `AGENTS.md is ${Buffer.byteLength(AGREEMENT)} bytes; C044 shrunk it to <= 8,000 bytes`);
});

test("C041: report lists what reached done since the last report, and says to start the reply with it", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Sign in"], dir);
  json(["ticket", "new", "Pay"], dir);
  assert.equal(json(["report", "the login", "nothing yet"], dir).data.finished, undefined, "the first report has no earlier one");
  json(["ticket", "move", "F001", "in-progress"], dir);
  json(["ticket", "move", "F001", "done"], dir);
  const human = run(["report", "the login", "it works on staging"], dir).stdout;
  assert.match(human, /finished since the last report:\n +F001 Sign in\n +Start your reply with Done: and one line for each of these: what a person can do now, and where to try it\./);
  assert.equal(json(["report", "the login", "again"], dir).data.finished, undefined, "said one time");
  assert.equal(json(["desk"], dir).code, 2, "the desk is gone");
});
