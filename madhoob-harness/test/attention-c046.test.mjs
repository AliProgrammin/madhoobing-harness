// C046: the user's attention is scarce. Each check-in says what the work is, what is asked,
// and what occurs with no answer. A warning never refuses: the question is always recorded.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { TEMPLATE, json as rawJson, as, project, hook, legacyWait } from "./_stop-hook-helpers.mjs";
import { run as rawRun } from "./_factory-helpers.mjs";

const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const json = (args, dir, extra = {}) => rawJson(args, { cwd: dir, ...extra });
const human = (args, dir) => rawRun(args, { cwd: dir }).stdout;

function ticketFile(dir, id) {
  for (const status of fs.readdirSync(path.join(dir, ".factory/tickets"))) {
    const folder = path.join(dir, ".factory/tickets", status);
    if (!fs.statSync(folder).isDirectory()) continue;
    const file = fs.readdirSync(folder).find((f) => f.startsWith(id + "-"));
    if (file) return path.join(folder, file);
  }
  throw new Error(`no ticket ${id}`);
}

const NO_CONTEXT = /--context needs 12 words or more\. The user reads only the card/;
const NO_DEFAULT = /this question names no default\. Say what occurs with no answer: add --default "<what you do>", or --blocks-goal when the goal waits\./;

// ─────────────────────────────────────────── factory ask

test("C046 F152: ask with no --context, or a short one, is refused and records nothing", () => {
  const dir = project();
  for (const extra of [[], ["--context", "the shop"]]) {
    const r = json(["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which region?", "--tried", "the config names none", "--default", "eu-west", ...extra], dir);
    assert.equal(r.code, 2);
    assert.equal(r.data.error.code, "needs-context");
    assert.match(r.data.error.message, NO_CONTEXT);
  }
  assert.equal(json(["ask", "--list"], dir).data.questions.length, 0, "nothing is recorded");
});

test("C046: ask with no default and no --blocks-goal warns and still records the question", () => {
  const dir = project();
  const r = json(["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which region?", "--context", "the deploy of the shop - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the config names none"], dir);
  assert.equal(r.code, 0);
  assert.match(r.data.warning, NO_DEFAULT);
  assert.doesNotMatch(r.data.warning, /has no context/);
  assert.equal(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], dir).data.questions.length, 1);
  // A default in the text, a --default, and a goal that waits each say what occurs with no answer.
  for (const args of [
    ["Which colour? - default: blue"],
    ["Which font?", "--default", "the system font"],
    ["Approve the plan?", "--blocks-goal"],
  ]) {
    const ok = json(["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", ...args, "--context", "the first page of the shop - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the design file names none"], dir);
    assert.equal(ok.data.warning, undefined, args.join(" "));
  }
});

test("C046: a question with no default and nothing tried gets the two warnings, each on its own line", () => {
  const dir = project();
  const out = human(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which region?"], dir);
  assert.match(out, /^Q1 waits on the user: Which region\?/, "the question is the headline");
  assert.equal(out.match(/\n  warning: /g)?.length, 2);
  assert.match(out, NO_DEFAULT);
  assert.match(out, /names nothing you tried/);
});

test("C046: ask --context stays with the question, and ask --list, status and next show it after the question", () => {
  const dir = project();
  const r = json(["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Approve the plan?", "--context", "the plan for the sign-in page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the plan page", "--blocks-goal"], dir, as("s1"));
  assert.equal(r.data.question.context, "the plan for the sign-in page - The test needs a context of twelve words or more, so this line gives it.");
  assert.equal(r.data.warning, undefined);
  assert.match(human(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], dir), /^Q1 Approve the plan\? \(the goal waits on it\).*\n  context: the plan for the sign-in page - The test needs a context of twelve words or more, so this line gives it.$/m);

  const status = json(["status"], dir);
  assert.equal(status.data.waiting[0].context, "the plan for the sign-in page - The test needs a context of twelve words or more, so this line gives it.");
  assert.match(human(["status"], dir), /Q1 +Approve the plan\?\n +context: the plan for the sign-in page - The test needs a context of twelve words or more, so this line gives it.\n +tried: the plan page/);

  const next = json(["next", "--peek"], dir, as("s1"));
  assert.equal(next.data.action, "stop");
  assert.equal(next.data.waiting[0].context, "the plan for the sign-in page - The test needs a context of twelve words or more, so this line gives it.");
  assert.match(next.data.reason, /Q1 waits on you: Approve the plan\? \(context: the plan for the sign-in page - The test needs a context of twelve words or more, so this line gives it.\)/);
});

test("C046: the context is one line", () => {
  const dir = project();
  const r = rawRun(["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which region?", "--context", "line one\nline two - The test needs a context of twelve words or more, so this line gives it.", "--json"], { cwd: dir });
  assert.notEqual(r.code, 0);
  assert.equal(json(["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], dir).data.questions.length, 0);
});

// ─────────────────────────────────────────── factory ticket wait

test("C046 F152: ticket wait with no --context is refused and records no wait", () => {
  const dir = project();
  json(["ticket", "new", "Sign in"], dir);
  const r = json(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login - default: a test account", "--tried", "the API returned 403"], dir);
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "needs-context");
  assert.match(read(ticketFile(dir, "F001")), /^waiting-on:$/m);
});

test("C046: ticket wait with no default warns and still records the wait", () => {
  const dir = project();
  json(["ticket", "new", "Sign in"], dir);
  const r = json(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login", "--context", "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the API returned 403"], dir);
  assert.equal(r.code, 0);
  assert.match(r.data.warning, /this wait names no default/);
  assert.doesNotMatch(r.data.warning, /has no context/);
  assert.match(read(ticketFile(dir, "F001")), /^waiting-on: the admin login$/m);
});

test("C046: ticket wait --context is on the ticket, shows after the question, and leaves with the wait", () => {
  const dir = project();
  json(["ticket", "new", "Sign in"], dir);
  const args = ["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login", "--context", "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the API returned 403"];
  const full = json(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login - default: a test account", "--context", "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the API returned 403"], dir);
  assert.equal(full.data.warning, undefined, "context, default and tried: nothing to warn about");
  assert.equal(full.data.context, "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.");
  assert.match(read(ticketFile(dir, "F001")), /^context: the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.$/m);

  assert.match(human(args, dir), /^F001 waits on the user: the admin login\n  context: the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.\n  tried: the API returned 403/);
  assert.deepEqual(json(["status"], dir).data.waiting, [{ item: "F001", on: "the admin login", context: "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.", tried: "the API returned 403", needs: "direction" }]);
  assert.match(human(["status"], dir), /F001 +the admin login\n +context: the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.\n +tried: the API returned 403/);
  const next = json(["next", "--peek"], dir);
  assert.equal(next.data.waiting[0].context, "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.");
  assert.match(next.data.reason, /F001 waits on you: the admin login \(context: the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.\) \(tried: the API returned 403\)/);

  // --clear and a move both remove the context with the wait.
  json(["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "--clear"], dir);
  assert.match(read(ticketFile(dir, "F001")), /^context:$/m);
  json(args, dir);
  json(["ticket", "move", "F001", "in-progress"], dir);
  assert.match(read(ticketFile(dir, "F001")), /^context:$/m);
});

// ─────────────────────────────────────────── the report and the stop hook

test("C046: the report puts the question first, then the context, and says so to the agent", () => {
  const dir = project();
  json(["ticket", "new", "Sign in"], dir);
  json(["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "the admin login", "--context", "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the API returned 403"], dir);
  const r = json(["report", "the login", "it works on staging"], dir);
  assert.deepEqual(r.data.needsUser, [{ item: "F001", on: "the admin login", context: "the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.", tried: "the API returned 403" }]);
  const out = human(["report", "the login", "it works on staging"], dir);
  assert.match(out, /needs the user:\n +the admin login\n +context: the sign-in test of the admin page - The test needs a context of twelve words or more, so this line gives it.\n +tried: the API returned 403/);
  assert.match(out, /Say each of these in your reply\. Put the question first\. Then say what the work is, what you tried, and what occurs with no answer\./);
});

test("C046: the wait line of the stop hook leads with the question, then the context", () => {
  const dir = project();
  json(["ticket", "new", "Needs a key"], dir);
  // F126: this line names a wait from before the gate. A wait with a reason is on the question page.
  legacyWait(dir, "F001", "the API key", { context: "the payment test of the shop" });
  assert.equal(hook(dir)?.systemMessage, "Waiting on your answer: F001 - the API key (context: the payment test of the shop). No other action is needed.");
  // No context: the line is as before.
  legacyWait(dir, "F001", "the API key");
  assert.equal(hook(dir)?.systemMessage, "Waiting on your answer: F001 - the API key. No other action is needed.");
  // Board text is data: no control character, and a long context is cut.
  legacyWait(dir, "F001", "the API key", { context: `the \u001b[2Jtest ${"x".repeat(200)}` });
  const line = hook(dir)?.systemMessage;
  assert.ok(!/[\u0000-\u001f]/.test(line), line);
  assert.match(line, /\(context: the \[2Jtest x{60,80}…\)\. No other action is needed\.$/);
});

// ─────────────────────────────────────────── the words that ship

test("C046: the agreement states the attention rule in 2 lines and stays in its byte limit", () => {
  const agreement = read(TEMPLATE, "AGENTS.md");
  const section = agreement.slice(agreement.indexOf("## Questions and defaults"), agreement.indexOf("## Replies"));
  assert.match(section, /^- The user's attention is scarce\. Ask only for what truly needs the user\.\n- A check-in names the work, the question, and what occurs with no answer\.$/m);
  assert.equal(agreement.match(/attention is scarce/g)?.length, 1, "said once");
  assert.ok(Buffer.byteLength(agreement) <= 8033, `AGENTS.md is ${Buffer.byteLength(agreement)} bytes`);
  // The rules that made room keep their meaning.
  assert.match(agreement, /The user reads only your reply/);
  assert.match(agreement, /Put no code in a Bash heredoc \(`<<EOF`\)\. Run a script file\./);
  assert.match(agreement, /On "stop", run `\.\/factory pause` and stop\. Never run it to end a push\./);
  assert.match(agreement, /When a procedure repeats, write a project skill/);
  assert.match(agreement, /Bending a stated limit, budget or rule is a question, never a default/);
});

test("C046: a grilling round asks only what needs the user", () => {
  const grilling = flat(read(TEMPLATE, ".claude/skills/grilling/SKILL.md"));
  assert.match(grilling, /The user's attention is scarce\. Ask only the questions that truly need the user\./);
  assert.match(grilling, /answer each question that you can answer yourself: from the code, from the memory \(`\.\/factory memory show <id>`\) and from your own research/);
  assert.match(grilling, /under the heading `## Decided, with the reason`, one line each: the decision, then the reason/);
  assert.match(grilling, /The user can change one with a note on that line/);
  assert.match(grilling, /Only the questions that truly need the user are `:::question` blocks/);
  assert.match(grilling, /Each plan starts with what the work is, in one or two sentences, before the first question/);
  assert.match(grilling, /Each question leads with a headline: the question first, then the context/);
  assert.match(grilling, /After the last round, work toward the goal as long as you can build/);
  assert.match(grilling, /The target is 2 rounds/, "the target stays");
});

test("C046: the help names --context for ask and for ticket wait", () => {
  const ask = json(["help", "ask"], process.cwd()).data;
  assert.match(ask.usage, /factory ask "<question>" --context "<what the work is>" --tried/);
  assert.match(ask.detail, /ask refuses a question with no --context of 12 words or more \(F152\), and warns, and still records the question, when the question has no default and no --blocks-goal/);
  const ticket = json(["help", "ticket"], process.cwd()).data;
  assert.match(ticket.usage, /factory ticket wait <id> ".*" --context "<what the work is, why it matters>" \[--tried/);
  assert.match(ticket.detail, /It refuses a wait with no --context of 12 words or more \(F152\)/);
});
