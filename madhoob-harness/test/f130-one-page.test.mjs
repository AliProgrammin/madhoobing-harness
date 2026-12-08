// F130: one page for each project. A plan that waits for review is first on the question page,
// then the cards. On apply the answers of the plan go to the plan review file, so the waiting
// factory review ends, and the answers of the cards go to their tickets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { CLI, cleanEnv, json, project, ticketText } from "./_stop-hook-helpers.mjs";
import { withRefs } from "./_question-helpers.mjs";

const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const state = (dir) => JSON.parse(read(dir, ".factory/state/questions.json"));
const PLAN = ".factory/plans/checkout.md";
const PLAN_REVIEW = ".factory/plans/checkout.review.json";

const PLAN_TEXT = [
  "# Checkout plan",
  "",
  "The shop gets a checkout page.",
  "",
  ":::question",
  "Provider: Which provider do we use?",
  "",
  "- [ ] Stripe - test mode first",
  "- [ ] Paddle - a second account",
  "",
  "Recommended: Stripe",
  ":::",
  "",
  "An example block, not a question:",
  "",
  "```md",
  ":::question",
  "Not a question",
  ":::",
  "```",
  "",
  ":::question",
  "Domain: Which domain do the links use?",
  "",
  "- [ ] shop.example.com - one DNS record",
  "- [ ] example.com/shop - no DNS work",
  ":::",
  "",
].join("\n");

/** A plan file and the state file of a review that waits for it, owned by pid. */
function waitingPlan(dir, { pid = process.pid, title = "The checkout plan" } = {}) {
  fs.writeFileSync(path.join(dir, PLAN), PLAN_TEXT);
  fs.mkdirSync(path.join(dir, ".factory/state"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, ".factory/state/review.json"),
    JSON.stringify({ url: "http://127.0.0.1:4391", title, pages: [path.join(dir, PLAN)], reviewFile: path.join(dir, PLAN_REVIEW), pid, startedAt: new Date(Date.now() - 60_000).toISOString() }) + "\n",
  );
}

/** One ticket that waits with a yes-no card. */
function card(dir) {
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  const w = json(["ticket", "wait", "F001", "May I remove the port rule on pilot? - default: the rule stays", "--needs", "no-undo", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I remove the rule and test the route"], { cwd: dir });
  assert.equal(w.code, 0);
}

/** The 1-based line of the first line of text that starts with start. */
const lineOf = (text, start) => text.split("\n").findIndex((l) => l.startsWith(start)) + 1;

test("F130: a waiting plan is first on the question page, as it is, then the cards under their own heading", () => {
  const dir = project();
  card(dir);
  waitingPlan(dir);
  const r = json(["questions"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.deepEqual(r.data.plan, { title: "The checkout plan", file: PLAN, questions: 2 });
  const page = read(dir, ".factory/plans/questions.md");
  // The template has the section About this project with only its guide line: no text shows.
  assert.ok(page.startsWith("# Questions for you - app\n\n# Plan to review: The checkout plan\n\n# Checkout plan\n"), page.slice(0, 120));
  assert.ok(page.includes(PLAN_TEXT.trimEnd()), "the plan text is on the page as it is");
  const build = page.indexOf("# Questions from the build");
  assert.ok(build > page.indexOf("Domain: Which domain"), "the cards come after the plan");
  assert.match(page.slice(build), /1 question waits for you\.\n\n:::question\n\[[a-z0-9]{4}\] May I remove the port rule on pilot\?\n\n\*\*About:\*\* Pilot network\n/);
  // The lines of the plan part are recorded, and they hold the plan file line by line.
  const part = state(dir).planPart;
  assert.equal(part.file, PLAN);
  assert.equal(part.reviewFile, PLAN_REVIEW);
  assert.equal(part.questions, 2);
  const lines = page.split("\n");
  assert.deepEqual(lines.slice(part.startLine - 1, part.endLine), PLAN_TEXT.trimEnd().split("\n"));
  // The card number counts the questions of the plan first, as the review tool does.
  assert.equal(r.data.cards[0].n, 3);
  assert.deepEqual(state(dir).cards.map((c) => [c.n, c.item]), [[3, "F001"]]);
});

test("F130: no plan on the page when its process is gone, its review file exists, or the review is the question page itself", () => {
  const dir = project();
  card(dir);
  const gone = spawnSync(process.execPath, ["-e", ""]).pid;
  waitingPlan(dir, { pid: gone });
  assert.equal(json(["questions"], { cwd: dir }).data.plan, null);
  assert.match(read(dir, ".factory/plans/questions.md"), /^# Questions for you - app\n/);
  assert.equal(state(dir).planPart, null);
  assert.equal(state(dir).cards[0].n, 1);

  waitingPlan(dir);
  fs.writeFileSync(path.join(dir, PLAN_REVIEW), JSON.stringify({ decision: "approved", feedback: "", at: new Date().toISOString() }));
  assert.equal(json(["questions"], { cwd: dir }).data.plan, null);
  fs.rmSync(path.join(dir, PLAN_REVIEW));

  const page = path.join(dir, ".factory/plans/questions.md");
  fs.writeFileSync(path.join(dir, ".factory/state/review.json"), JSON.stringify({ title: "Questions for you - app", pages: [page], reviewFile: page.replace(/\.md$/, ".review.json"), pid: process.pid }));
  assert.equal(json(["questions"], { cwd: dir }).data.plan, null);
});

test("F130: the text of About this project is under the page title, before the count and the plan, cut at a sentence end", () => {
  const dir = project();
  card(dir);
  const rules = path.join(dir, ".factory/project.md");
  const template = fs.readFileSync(rules, "utf8");
  assert.match(template, /^## About this project\nTwo or three sentences: what the project is, who uses it, and what the agents work on now\. The question page shows them\.\n/m);
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /^# Questions for you - app\n\n1 question waits for you\.\n/);

  const about = "A shop for local bakers. Bakers sell bread to people near them.\nThe agents build the checkout now.";
  fs.writeFileSync(rules, template.replace(/^(## About this project\n)[^\n]*\n/m, `$1${about}\n`));
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /^# Questions for you - app\n\nA shop for local bakers\. Bakers sell bread to people near them\. The agents build the checkout now\.\n\n1 question waits for you\.\n/);
  waitingPlan(dir);
  json(["questions"], { cwd: dir });
  const page = read(dir, ".factory/plans/questions.md");
  assert.ok(page.startsWith("# Questions for you - app\n\nA shop for local bakers."), page.slice(0, 80));
  assert.ok(page.indexOf("The agents build the checkout now.") < page.indexOf("# Plan to review"));
  // The plan part still holds the plan file line by line.
  const part = state(dir).planPart;
  assert.deepEqual(page.split("\n").slice(part.startLine - 1, part.endLine), PLAN_TEXT.trimEnd().split("\n"));

  const long = Array.from({ length: 40 }, (_, i) => `Sentence ${i + 1} is about the shop.`).join(" ");
  fs.writeFileSync(rules, template.replace(/^(## About this project\n)[^\n]*\n/m, `$1${long}\n`));
  json(["questions"], { cwd: dir });
  const shown = read(dir, ".factory/plans/questions.md").split("\n")[2];
  assert.ok(shown.length <= 600, String(shown.length));
  assert.ok(shown.endsWith("is about the shop."), shown.slice(-40));
  assert.ok(long.startsWith(shown));
  // With no section the page is as before.
  fs.writeFileSync(rules, "# Project rules\n");
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /^# Questions for you - app\n\n# Plan to review/);
});

test("F130: status --json names the waiting plan in questions.plan, or null", () => {
  const dir = project();
  assert.equal(json(["status"], { cwd: dir }).data.questions.plan, null);
  waitingPlan(dir);
  const s = json(["status"], { cwd: dir });
  assert.deepEqual(s.data.questions.plan, { title: "The checkout plan", file: PLAN, questions: 2 });
  assert.equal(s.data.questions.open, 0);
  const t = spawnSync(process.execPath, [CLI, "status"], { cwd: dir, encoding: "utf8", env: cleanEnv() });
  assert.match(t.stdout, /the plan "The checkout plan" waits for review\. It is first on the question page/);
});

/** The feedback that the review tool writes for the page: an answer and a note for the plan, an
 *  answer and a note for the card, and one plan question with no answer. */
function feedbackFor(page, { planAnswer = true } = {}) {
  const q1 = lineOf(page, "Provider: Which provider");
  const q2 = lineOf(page, "Domain: Which domain");
  const q3 = lineOf(page, "Pilot network: May I remove");
  const shop = lineOf(page, "The shop gets a checkout page.");
  return [
    "# File Feedback",
    "",
    "## Answers to your questions",
    "",
    `${planAnswer ? 2 : 1} of 3 questions answered.`,
    "",
    ...(planAnswer ? [`### Q1. Provider: Which provider do we use? (line ${q1})`, "Answer: Stripe (your recommendation)", "Note: test mode first", ""] : []),
    `### Q3. Pilot network: May I remove the port rule on pilot? (line ${q3})`,
    "Answer: Yes",
    "",
    "### Unanswered",
    ...(planAnswer ? [] : [`- Q1. Provider: Which provider do we use? (line ${q1})`]),
    `- Q2. Domain: Which domain do the links use? (line ${q2})`,
    "",
    `I've reviewed this file and have ${planAnswer ? 2 : 1} pieces of feedback:`,
    "",
    ...(planAnswer ? [`## 1. (line ${shop}) Feedback on: "The shop gets a checkout page."`, "> the cart page first", ""] : []),
    `## ${planAnswer ? 2 : 1}. (lines ${q3}–${q3 + 1}) Feedback on: "Pilot network"`,
    "> a note on the card",
    "",
    "---",
    "",
  ].join("\n");
}

function applyFeedback(dir, feedback) {
  const file = path.join(dir, ".factory/plans/questions.review.json");
  fs.writeFileSync(file, JSON.stringify({ version: 1, plan: ".factory/plans/questions.md", title: "Questions for you - app", decision: "annotated", feedback: withRefs(dir, feedback), pageHash: JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/questions.json"), "utf8")).pageId, at: new Date().toISOString() }));
  return json(["questions", "--apply", file], { cwd: dir });
}

test("F130: apply sends the plan answers and notes to the plan review file, mapped to the plan file, and the card answer to its ticket", () => {
  const dir = project();
  card(dir);
  waitingPlan(dir);
  json(["questions"], { cwd: dir });
  const r = applyFeedback(dir, feedbackFor(read(dir, ".factory/plans/questions.md")));
  assert.equal(r.code, 0, JSON.stringify(r.data));
  assert.deepEqual(r.data.plan, { file: PLAN, title: "The checkout plan", reviewFile: PLAN_REVIEW, written: true });
  assert.deepEqual(r.data.applied.map((a) => [a.item, a.effect]), [["F001", "yes"]]);
  assert.match(ticketText(dir, "F001"), /^answer: yes: I remove the rule and test the route$/m);

  const review = JSON.parse(read(dir, PLAN_REVIEW));
  assert.deepEqual(Object.keys(review), ["version", "plan", "title", "decision", "feedback", "at"]);
  assert.equal(review.version, 1);
  assert.equal(review.plan, PLAN);
  assert.equal(review.title, "The checkout plan");
  assert.equal(review.decision, "annotated");
  assert.ok(Date.parse(review.at) > 0);
  const planLine = (start) => lineOf(PLAN_TEXT, start);
  assert.equal(
    review.feedback,
    [
      "# File Feedback",
      "",
      "## Answers to your questions",
      "",
      "1 of 2 questions answered.",
      "",
      `### Q1. Provider: Which provider do we use? (line ${planLine("Provider: Which provider")})`,
      "Answer: Stripe (your recommendation)",
      "Note: test mode first",
      "",
      "### Unanswered",
      `- Q2. Domain: Which domain do the links use? (line ${planLine("Domain: Which domain")})`,
      "",
      "I've reviewed this file and have 1 piece of feedback:",
      "",
      `## 1. (line ${planLine("The shop gets")}) Feedback on: "The shop gets a checkout page."`,
      "> the cart page first",
      "",
      "---",
      "",
    ].join("\n"),
  );
  // The new page has no plan: its review file exists now.
  assert.equal(state(dir).planPart, null);
  assert.doesNotMatch(read(dir, ".factory/plans/questions.md"), /Plan to review/);
});

test("F130: with no answer and no note for the plan, no plan review file is written; the cards still apply", () => {
  const dir = project();
  card(dir);
  waitingPlan(dir);
  json(["questions"], { cwd: dir });
  const r = applyFeedback(dir, feedbackFor(read(dir, ".factory/plans/questions.md"), { planAnswer: false }));
  assert.equal(r.code, 0, JSON.stringify(r.data));
  assert.equal(r.data.plan.written, false);
  assert.equal(r.data.plan.why, "the plan part has no answer and no note");
  assert.equal(fs.existsSync(path.join(dir, PLAN_REVIEW)), false);
  assert.deepEqual(r.data.applied.map((a) => a.item), ["F001"]);
  // The plan still waits, so the next page shows it again.
  assert.equal(state(dir).planPart.file, PLAN);
});

test("F130: a plan answer never applies to a card, even when its topic and question match a card", () => {
  const dir = project();
  json(["ticket", "new", "Provider"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider do we use? - default: Stripe", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Stripe - the test recommends this choice", "--option", "Stripe - test mode first", "--option", "Paddle - a second account"], { cwd: dir });
  waitingPlan(dir);
  json(["questions"], { cwd: dir });
  const page = read(dir, ".factory/plans/questions.md");
  const feedback = ["# File Feedback", "", "## Answers to your questions", "", "1 of 3 questions answered.", "", `### Q1. Provider: Which provider do we use? (line ${lineOf(page, "Provider: Which provider")})`, "Answer: Paddle", "", "---", ""].join("\n");
  const r = applyFeedback(dir, feedback);
  assert.equal(r.code, 0);
  assert.deepEqual(r.data.applied, []);
  assert.equal(r.data.plan.written, true);
  assert.match(ticketText(dir, "F001"), /^waiting-on: Which provider do we use\? - default: Stripe$/m);
});

const freePorts = async (n) => {
  const found = [];
  for (let port = 4390; port <= 4399 && found.length < n; port++) {
    const ok = await new Promise((resolve) => {
      const probe = net.createServer();
      probe.once("error", () => resolve(false));
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
    });
    if (ok) found.push(port);
  }
  return found;
};

/** Start the CLI and resolve with the review address that it prints. */
function startReview(dir, args, env, t) {
  const child = spawn(process.execPath, [CLI, ...args], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => {
    try {
      child.kill("SIGTERM");
    } catch {}
  });
  const run = { child, stdout: "", stderr: "" };
  run.done = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  run.url = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no review address: ${run.stderr}`)), 15_000);
    child.stdout.on("data", (d) => (run.stdout += d));
    child.stderr.on("data", (d) => {
      run.stderr += d;
      const m = run.stderr.match(/Review:\s+(http:\/\/127\.0\.0\.1:\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });
  return run;
}

test("F130: one send on the question page ends the waiting plan review with the plan answers, and keeps its state file meanwhile", async (t) => {
  const ports = await freePorts(2);
  if (ports.length < 2) return t.skip("fewer than 2 free ports from 4390 to 4399 on this machine");
  const dir = project();
  card(dir);
  fs.writeFileSync(path.join(dir, PLAN), PLAN_TEXT);
  const env = cleanEnv({ FACTORY_REVIEW_BUILTIN: "1", FACTORY_REVIEW_NO_CLOSE_TAB: "1", FACTORY_REVIEW_PORT_FILE: path.join(dir, ".factory/state/review-port") });
  const planRun = startReview(dir, ["review", PLAN, "--title", "The checkout plan", "--no-open", "--port", String(ports[0])], env, t);
  await planRun.url;
  const before = read(dir, ".factory/state/review.json");
  assert.equal(JSON.parse(before).pid, planRun.child.pid);

  const pageRun = startReview(dir, ["questions", "--open", "--no-open", "--json", "--port", String(ports[1])], env, t);
  const url = await pageRun.url;
  // The record of the plan review stays: the app and status still see that the plan waits.
  assert.equal(read(dir, ".factory/state/review.json"), before);
  assert.deepEqual(json(["status"], { cwd: dir }).data.questions.plan, { title: "The checkout plan", file: PLAN, questions: 2 });
  const shown = await fetch(`${url}/api/plan`).then((r) => r.json());
  // F128: the open page is a session file that no other command writes.
  assert.match(shown.pages[0].path, /^\.factory\/state\/questions-open\/\d+\.md$/);
  assert.match(shown.pages[0].content, /^# Questions for you - app\n\n# Plan to review: The checkout plan\n/);

  const sent = await fetch(`${url}/api/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "annotated", choices: {}, comments: [], feedback: withRefs(dir, feedbackFor(shown.pages[0].content)) }),
  });
  assert.equal(sent.status, 200);
  assert.equal(await pageRun.done, 0, pageRun.stderr);
  const result = JSON.parse(pageRun.stdout);
  assert.equal(result.plan.written, true);
  assert.deepEqual(result.applied.map((a) => a.item), ["F001"]);

  // The waiting factory review ends and prints the plan answers for its agent.
  assert.equal(await planRun.done, 0, planRun.stderr);
  const printed = JSON.parse(planRun.stdout.trim().split("\n").at(-2));
  assert.equal(printed.plan, PLAN);
  assert.equal(printed.decision, "annotated");
  assert.match(printed.feedback, /### Q1\. Provider: Which provider do we use\? \(line 6\)\nAnswer: Stripe \(your recommendation\)/);
  assert.doesNotMatch(printed.feedback, /Pilot network/);
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/review.json")), false);
});
