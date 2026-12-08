// F126: a gate for questions (--needs), one question page for each project, the answers back on
// their tickets, a stop check that old questions cannot open, and the default after 3 days.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { CLI, cleanEnv, hook, json, legacyWait, project, ticketText } from "./_stop-hook-helpers.mjs";
import { withRefs } from "./_question-helpers.mjs";

// The clock of a test starts at the real minute: a command with no FACTORY_NOW runs at the real
// time, and must not see a question as 3 days old.
const T0 = new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();
const after = (minutes) => new Date(Date.parse(T0) + minutes * 60_000).toISOString();
const DAY = 1440;
const at = (now) => ({ env: { FACTORY_NOW: now } });
const text = (dir, args, env = {}) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(env) });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const state = (dir) => JSON.parse(read(dir, ".factory/state/questions.json"));
const REASONS = ["money", "access", "no-undo", "people", "direction", "look", "limit"];

/** Two tickets that wait with a reason, and one question with no ticket. */
function board(dir, now = T0) {
  json(["ticket", "new", "F002 Billing page: the plan"], { cwd: dir, ...at(now) });
  json(["ticket", "new", "Sign in"], { cwd: dir, ...at(now) });
  const w1 = json(["ticket", "wait", "F001", "Which payment provider?", "--needs", "money", "--default", "Stripe test mode", "--option", "Stripe test mode - no real money moves", "--option", "Paddle sandbox - a second account", "--recommend", "Stripe test mode - the test recommends this choice", "--context", "the checkout of the shop - The test needs a context of twelve words or more, so this line gives it.", "--tried", "read the provider docs"], { cwd: dir, ...at(now) });
  const w2 = json(["ticket", "wait", "F002", "Which admin token do I use? - default: I test against the sandbox", "--needs", "access", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I test against the live API with your admin token", "--tried", "the CLI has no token command"], { cwd: dir, ...at(now) });
  const q = json(["ask", "Which colour for the main button of the home page?", "--needs", "look", "--recommend", "Blue - the test recommends this choice", "--option", "Blue - the colour of the logo", "--option", "Green - more contrast", "--context", "the home page - The test needs a context of twelve words or more, so this line gives it."], { cwd: dir, ...at(now) });
  return { w1, w2, q };
}

// ─────────────────────────────────────────── 1. the gate

test("F126: ask and ticket wait refuse a question with no reason or a wrong one, list the 7 reasons, and record nothing", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  for (const args of [["ask", "Which layout?"], ["ask", "Which layout?", "--needs", "taste", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice"], ["ticket", "wait", "F001", "Which provider? - default: none"], ["ticket", "wait", "F001", "Which provider?", "--needs", "MONEYS", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice"]]) {
    const r = json(args, { cwd: dir });
    assert.equal(r.code, 2, args.join(" "));
    assert.equal(r.data.error.code, "needs-reason");
    for (const reason of REASONS) assert.match(r.data.error.message, new RegExp(`\\n  ${reason} +\\S`), reason);
    assert.match(r.data.error.message, /If none fits, do not ask\. Decide yourself, record the decision with \.\/factory memory add, and continue\./);
    assert.deepEqual(r.data.next.reasons.map((x) => x.name), REASONS);
  }
  const human = text(dir, ["ask", "Which layout?"]);
  assert.match(human.err, /names no reason/);
  assert.match(human.err, /If none fits, do not ask/);
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/questions.json")), false);
  assert.match(ticketText(dir, "F001"), /^waiting-on:$/m);
  // A reason in capitals is the same reason. The wait records it.
  const ok = json(["ticket", "wait", "F001", "Which provider? - default: none", "--needs", "Money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir });
  assert.equal(ok.code, 0);
  assert.equal(ok.data.needs, "money");
  assert.match(ticketText(dir, "F001"), /^needs: money$/m);
  assert.match(ticketText(dir, "F001"), /^waiting-since: \d{4}-/m);
});

test("F126: --option is stored, 0 to 4 of them, each with a label", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  const five = ["A - a", "B - b", "C - c", "D - d", "E - e"].flatMap((o) => ["--option", o]);
  assert.equal(json(["ask", "Which plan?", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", ...five], { cwd: dir }).data.error.message, "give 0 to 4 options, not 5");
  assert.equal(json(["ask", "Which plan?", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "A | B - the test recommends this choice", "--option", "A | B"], { cwd: dir }).code, 2);
  const q = json(["ask", "Which plan?", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Small - the test recommends this choice", "--option", "Small - one page", "--option", "Large - a full app"], { cwd: dir }).data.question;
  assert.deepEqual([q.needs, q.options], ["direction", ["Small - one page", "Large - a full app"]]);
  json(["ticket", "wait", "F001", "Which provider?", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Stripe - the test recommends this choice", "--option", "Stripe - cards", "--option", "Paddle - tax"], { cwd: dir });
  assert.match(ticketText(dir, "F001"), /^options: Stripe - cards \| Paddle - tax$/m);
  const w = json(["status"], { cwd: dir }).data.waiting.find((x) => x.item === "F001");
  assert.deepEqual([w.needs, w.options], ["direction", ["Stripe - cards", "Paddle - tax"]]);
});

test("F126: for money, no-undo and limit the default must be the safe path, and the refusal says why", () => {
  const dir = project();
  const refused = [
    ["money", "charge the test card"],
    ["money", "buy the larger plan"],
    ["no-undo", "delete the old rows"],
    ["no-undo", "deploy to production"],
    ["limit", "skip the tests"],
    ["limit", "go over the budget"],
  ];
  for (const [needs, dflt] of refused) {
    const r = json(["ask", `What about ${needs}?`, "--needs", needs, "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--default", dflt], { cwd: dir });
    assert.equal(r.data.error?.code, "unsafe-default", `${needs}: ${dflt}`);
    assert.match(r.data.error.message, /the default must be the safe path/);
  }
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/questions.json")), false);
  // The text default counts too.
  json(["ticket", "new", "Clean up"], { cwd: dir });
  assert.equal(json(["ticket", "wait", "F001", "Which rows go? - default: wipe the table", "--needs", "no-undo", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir }).data.error.code, "unsafe-default");
  // Safe defaults pass: the word said in the negative, or no risky word.
  for (const [needs, dflt] of [["money", "I wait and do not charge anyone"], ["no-undo", "I keep the old rows and delete nothing"], ["limit", "I do not skip the tests"], ["money", "the free plan"]]) {
    assert.equal(json(["ask", `Safe ${needs} ${dflt}?`, "--needs", needs, "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--default", dflt], { cwd: dir }).code, 0, `${needs}: ${dflt}`);
  }
  // Other reasons do not check the default.
  assert.equal(json(["ask", "Which host?", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--default", "deploy to the staging host"], { cwd: dir }).code, 0);
});

test("F126: a wait from before the gate stays readable, and status marks it as an old question with no reason", () => {
  const dir = project();
  json(["ticket", "new", "Old work"], { cwd: dir });
  legacyWait(dir, "F001", "the staging key - default: the sandbox", { since: null });
  const s = json(["status"], { cwd: dir }).data;
  assert.deepEqual(s.waiting, [{ item: "F001", on: "the staging key - default: the sandbox", legacy: true }]);
  assert.equal(s.questions.open, 0);
  assert.equal(s.questions.legacy, 1);
  const out = text(dir, ["status"]).out;
  assert.match(out, /  old questions, no reason:\n    F001   the staging key - default: the sandbox/);
  assert.doesNotMatch(out, /on the question page/);
  const page = json(["questions"], { cwd: dir }).data;
  assert.equal(page.open, 0);
  assert.deepEqual(page.legacy.map((w) => w.item), ["F001"]);
  assert.match(text(dir, ["questions"]).out, /1 old question with no reason: F001/);
});

// ─────────────────────────────────────────── 2. the question page

test("F126: questions writes one page with a card for each open question that has a reason, and keeps the map", () => {
  const dir = project();
  board(dir);
  json(["ticket", "new", "Old work"], { cwd: dir });
  legacyWait(dir, "F003", "an old key", { since: null });
  const r = json(["questions"], { cwd: dir, ...at(after(5)) });
  assert.equal(r.code, 0);
  assert.equal(r.data.open, 3);
  assert.equal(r.data.page, ".factory/plans/questions.md");
  assert.deepEqual(r.data.cards.map((c) => [c.n, c.item, c.header]), [[1, "F001", "Billing page - the plan"], [2, "F002", "Sign in"], [3, "Q1", "The look"]]);
  const page = read(dir, ".factory/plans/questions.md");
  assert.match(page, /^# Questions for you - app\n\n3 questions wait for you\.\n/);
  // No ticket id where the user reads, and the old wait is not a card.
  assert.doesNotMatch(page, /F00\d|Q1\b|an old key/);
  // F128: each card has real choices. No card has "Take the default" or "I answer in the box".
  assert.equal((page.match(/^:::question$/gm) || []).length, 3);
  assert.equal((page.match(/^:::question-text$/gm) || []).length, 0);
  assert.doesNotMatch(page, /Take the default|I answer in the box/);
  // F152: the headline is the question. The body says what the card is about, why it needs the
  // user, the context, what was tried, what occurs with no answer, and why the agent recommends.
  const card = (lines) => new RegExp(":::question\\n\\[[a-z0-9]{4}\\] " + lines.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\n") + "\\n:::");
  const CTX = "The test needs a context of twelve words or more, so this line gives it.";
  assert.match(page, card([
    "Which payment provider?", "",
    "**About:** Billing page - the plan", "",
    "**Why this needs you:** it spends money, and only you approve a cost.", "",
    `**What is going on:** the checkout of the shop - ${CTX}`, "",
    "**What I tried:** read the provider docs", "",
    "**If you do not answer:** nothing occurs. The agent does not do it, does other work, and this card stays here until you answer.", "",
    '**Why I recommend "Stripe test mode":** the test recommends this choice', "",
    "- [ ] Stripe test mode - no real money moves",
    "- [ ] Paddle sandbox - a second account",
    "- [ ] Not yet - this ticket is parked until you open it", "",
    "Recommended: Stripe test mode", "",
  ]));
  assert.match(page, card([
    "Which admin token do I use?", "",
    "**About:** Sign in", "",
    "**Why this needs you:** it needs an account, a token or a login that only you can give.", "",
    `**What is going on:** ${CTX}`, "",
    "**What I tried:** the CLI has no token command", "",
    "**If you do not answer:** nothing occurs. The agent does not do it (I test against the sandbox), does other work, and this card stays here until you answer.", "",
    '**Why I recommend "Yes":** the test recommends this choice', "",
    "- [ ] Yes - I test against the live API with your admin token",
    "- [ ] No - I test against the sandbox",
    "- [ ] Not yet - this ticket is parked until you open it", "",
    "Recommended: Yes", "",
  ]));
  // A question with no ticket has no Not yet. A card with no default says that it waits.
  assert.match(page, card([
    "Which colour for the main button of the home page?", "",
    "**About:** The look", "",
    "**Why this needs you:** it is a choice of design or look, and your taste decides.", "",
    `**What is going on:** the home page - ${CTX}`, "",
    "**If you do not answer:** this card stays here until you answer. The agent does other work.", "",
    '**Why I recommend "Blue":** the test recommends this choice', "",
    "- [ ] Blue - the colour of the logo",
    "- [ ] Green - more contrast", "",
    "Recommended: Blue", "",
  ]));
  const s = state(dir);
  assert.equal(s.page, ".factory/plans/questions.md");
  // F128: each headline starts with the reference of its card.
  assert.ok(s.cards.every((c) => /^[a-z0-9]{4}$/.test(c.ref) && c.header.startsWith(`[${c.ref}] `)));
  assert.deepEqual(s.cards.map(({ n, item, header, question }) => ({ n, item, header: header.replace(/^\[[a-z0-9]+\] /, ""), question })), [
    { n: 1, item: "F001", header: "Billing page - the plan", question: "Which payment provider?" },
    { n: 2, item: "F002", header: "Sign in", question: "Which admin token do I use?" },
    { n: 3, item: "Q1", header: "The look", question: "Which colour for the main button of the home page?" },
  ]);
  assert.equal(s.ready, false);
  // The question records are still there.
  assert.equal(s.questions.length, 1);
  assert.equal(s.last, 1);
});

const FEEDBACK = [
  "# File Feedback",
  "",
  "## Answers to your questions",
  "",
  "2 of 3 questions answered.",
  "",
  "### Q1. Billing page - the plan: Which payment provider? (line 6)",
  "Answer: Paddle sandbox (your recommendation)",
  "",
  "### Q2. Sign in: Which admin token do I use? (line 20)",
  "Answer: Yes",
  "",
  "I've reviewed this file and have 1 piece of feedback:",
  "",
  "## 1. (lines 3–4) Feedback on: \"3 questions wait for you.\"",
  "> fine",
  "",
  "---",
].join("\n");

test("F126: questions --apply writes each answer on its ticket, closes the wait, feeds factory changes, and leaves a card with no answer open", () => {
  const dir = project();
  board(dir);
  json(["questions", "--mark-ready"], { cwd: dir });
  assert.equal(state(dir).ready, true);
  const file = path.join(dir, ".factory/plans/questions.review.json");
  fs.writeFileSync(file, JSON.stringify({ version: 1, plan: ".factory/plans/questions.md", decision: "annotated", feedback: withRefs(dir, FEEDBACK), at: after(60) }));
  const r = json(["questions", "--apply"], { cwd: dir, ...at(after(60)) });
  assert.equal(r.code, 0);
  assert.deepEqual(r.data.applied.map((a) => [a.item, a.answer]), [["F001", "Paddle sandbox - a second account"], ["F002", "yes: I test against the live API with your admin token"]]);
  assert.equal(r.data.open, 1, "the card with no answer stays open");
  const f1 = ticketText(dir, "F001");
  assert.match(f1, /^answer: Paddle sandbox - a second account$/m);
  assert.ok(f1.includes(`\nanswered: ${after(60)}\n`));
  assert.match(f1, /^waiting-on:$/m);
  assert.match(f1, /^needs:$/m);
  assert.ok(f1.includes(`\n## Answers\n\n- ${after(60).slice(0, 10)} Which payment provider? - Answer: Paddle sandbox - a second account\n`));
  assert.match(ticketText(dir, "F002"), /^answer: yes: I test against the live API with your admin token$/m);
  // The question with no answer is still open, and next can hand out the answered tickets.
  const s = state(dir);
  assert.equal(s.questions[0].answer, undefined);
  assert.equal(s.ready, false, "the ready mark is cleared");
  assert.equal(s.readyAt, null);
  assert.deepEqual(s.cards.map((c) => c.item), ["Q1"]);
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.action, "implement");
  // The working agent reads the answers in factory changes.
  const changes = text(dir, ["changes"]).out;
  assert.match(changes, /- Answer for F001: Paddle sandbox - a second account \(question: Which payment provider\?\)/);
  assert.match(changes, /- Answer for F002: yes: I test against the live API with your admin token/);
  assert.doesNotMatch(changes.split("## Current state")[1].split("##")[0], /Answer for/, "an answer is not a feature");
  const feed = JSON.parse(read(dir, ".factory/changes.json")).entries;
  // F128 round 1: the comment on the count line of the page is a general comment in changes.
  assert.deepEqual(feed.filter((e) => !e.id.startsWith("COMMENT-page-")).map((e) => [e.id, e.kind, e.reported]), [["ANSWER-F002", "answer", false], ["ANSWER-F001", "answer", false]]);
  assert.ok(feed.some((e) => e.id.startsWith("COMMENT-page-") && /: fine$/.test(e.behavior)));
  // A second apply of the same file is refused, and changes nothing.
  const again = json(["questions", "--apply"], { cwd: dir });
  assert.equal(again.code, 2);
  assert.equal(again.data.error.code, "already-applied");
  assert.match(again.data.error.message, /^this review file was applied at .*\. It does not apply a second time\. Nothing changed\./);
});

test("F126: an answer to a question with no ticket closes it; a multi answer and an Other text are kept; a dismissed review applies nothing", () => {
  const dir = project();
  json(["ask", "Which pages go in the first release of the site?", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Home - the test recommends this choice", "--option", "Home - the front page", "--option", "Pricing - the plans"], { cwd: dir });
  json(["ask", "Which tone for the copy of the site?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column"], { cwd: dir });
  json(["questions"], { cwd: dir });
  const feedback = [
    "## Answers to your questions",
    "",
    "### Q1. Product direction: Which pages go in the first release of the site? (line 5)",
    "Answer:",
    "- Home",
    "- Pricing",
    "- Other: a contact page too",
    "",
    "### Q2. The look: Which tone for the copy of the site? (line 15)",
    "Answer: Other: warm and short",
  ].join("\n");
  const file = path.join(dir, "answers.json");
  fs.writeFileSync(file, JSON.stringify({ decision: "dismissed", feedback }));
  assert.equal(json(["questions", "--apply", file], { cwd: dir }).data.applied.length, 0);
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: withRefs(dir, feedback) }));
  const r = json(["questions", "--apply", file], { cwd: dir }).data;
  assert.deepEqual(r.applied.map((a) => [a.item, a.answer]), [["Q1", "Home - the front page; Pricing - the plans; a contact page too"], ["Q2", "warm and short"]]);
  const qs = state(dir).questions;
  assert.equal(qs[0].answer, "Home - the front page; Pricing - the plans; a contact page too");
  assert.equal(qs[1].answer, "warm and short");
  assert.equal(json(["questions"], { cwd: dir }).data.open, 0);
  assert.match(read(dir, ".factory/plans/questions.md"), /0 questions wait for you\./);
  // A file that is not there, or not JSON, is an error.
  assert.equal(json(["questions", "--apply", "nothing.json"], { cwd: dir }).data.error.code, "no-such-file");
  fs.writeFileSync(file, "not json");
  assert.equal(json(["questions", "--apply", file], { cwd: dir }).data.error.code, "bad-review");
});

test("F126: questions --open with no card does not open a page", () => {
  const dir = project();
  const r = json(["questions", "--open"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.open, 0);
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/review.json")), false);
});

const freePort = async () => {
  for (let port = 4390; port <= 4399; port++) {
    const ok = await new Promise((resolve) => {
      const probe = net.createServer();
      probe.once("error", () => resolve(false));
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
    });
    if (ok) return port;
  }
  return null;
};

test("F126: questions --open shows the page with the review engine, and the send applies the answers", async (t) => {
  if ((await freePort()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const dir = project();
  board(dir);
  const env = cleanEnv({ FACTORY_REVIEW_BUILTIN: "1", FACTORY_REVIEW_NO_CLOSE_TAB: "1", FACTORY_REVIEW_PORT_FILE: path.join(dir, ".factory/state/review-port") });
  const child = spawn(process.execPath, [CLI, "questions", "--open", "--no-open", "--json"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => {
    try {
      child.kill("SIGTERM");
    } catch {}
  });
  let stdout = "";
  let stderr = "";
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no review address: ${stderr}`)), 15_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => {
      stderr += d;
      const m = stderr.match(/Review:\s+(http:\/\/127\.0\.0\.1:\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });
  const done = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  const plan = await fetch(`${url}/api/plan`).then((r) => r.json());
  // F128: the open page is a session file that no other command writes. It leaves with the session.
  assert.match(plan.pages[0].path, /^\.factory\/state\/questions-open\/\d+\.md$/);
  assert.match(plan.title, /^Questions for you - app$/);
  const sent = await fetch(`${url}/api/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "annotated", choices: {}, comments: [], feedback: withRefs(dir, FEEDBACK) }) });
  assert.equal(sent.status, 200);
  assert.equal(await done, 0, stderr);
  const result = JSON.parse(stdout);
  assert.equal(result.command, "questions");
  assert.deepEqual(result.applied.map((a) => a.item), ["F001", "F002"]);
  assert.match(ticketText(dir, "F001"), /^answer: Paddle sandbox - a second account$/m);
  assert.match(JSON.parse(read(dir, ".factory/plans/questions.review.json")).feedback, /\[[a-z0-9]{4}\] Billing page - the plan: Which payment provider\?/);
  assert.deepEqual(fs.readdirSync(path.join(dir, ".factory/state/questions-open")), [], "the session page left with the session");
});

// ─────────────────────────────────────────── 3. the stop check

test("F126: a wait blocks only its own ticket: next and the stop hook hand out the other free work", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "new", "Home layout"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider? - default: I wait", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir });
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F002");
  const r = hook(dir);
  assert.equal(r?.decision, "block");
  assert.match(r.reason, /The board still has unblocked work: F002/);
  assert.equal(fs.existsSync(path.join(dir, ".factory/plans/questions.md")), false, "no page while work is free");
});

test("F126: with no work left, the stop writes the page, marks it ready, and says one line; old questions alone get one push", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "new", "Sign in"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider? - default: I wait", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir });
  json(["ticket", "wait", "F002", "Which token? - default: the sandbox", "--needs", "access", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir });
  const line = "Waiting on your answers: 2 questions on the question page. No other action is needed.";
  const first = hook(dir);
  assert.equal(first?.decision, undefined, "the stop is allowed");
  assert.equal(first?.systemMessage, line);
  const s = state(dir);
  assert.equal(s.ready, true);
  assert.ok(Date.parse(s.readyAt) > 0);
  assert.deepEqual(s.cards.map((c) => c.item), ["F001", "F002"]);
  assert.match(read(dir, ".factory/plans/questions.md"), /2 questions wait for you\./);
  const status = json(["status"], { cwd: dir }).data.questions;
  assert.deepEqual(status, { open: 2, page: ".factory/plans/questions.md", ready: true, readyAt: s.readyAt, topics: ["Billing page", "Sign in"], legacy: 0, other: 0, plan: null });
  assert.match(text(dir, ["status"]).out, /    2 questions on the question page: \.\/factory questions --open \(ready for the user\)/);
  // The next turn: nothing new, the page was ready before it. One push.
  const second = hook(dir);
  assert.equal(second?.decision, "block");
  assert.equal(second.reason, "These questions are old, and none is new in this turn. If work exists that needs no answer, do it now, also work with no ticket that you named in your reply. If no such work exists, stop again.");
  // The second stop is allowed, and the same questions never push again.
  assert.equal(hook(dir)?.systemMessage, line);
  assert.equal(hook(dir)?.systemMessage, line);
  assert.equal(state(dir).readyAt, s.readyAt, "the page stays ready from the first time");
  // A question that is new in this turn: no push.
  json(["ask", "Which tone for the copy?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column"], { cwd: dir });
  assert.equal(hook(dir)?.systemMessage, "Waiting on your answers: 3 questions on the question page. No other action is needed.");
});

test("F126: a wait from before the gate alone gets one push, then the old wait line", () => {
  const dir = project();
  json(["ticket", "new", "Old work"], { cwd: dir });
  legacyWait(dir, "F001", "the staging key", { since: null });
  const first = hook(dir);
  assert.equal(first?.decision, "block");
  assert.match(first.reason, /^These questions are old/);
  assert.equal(hook(dir)?.systemMessage, "Waiting on your answer: F001 - the staging key. No other action is needed.");
});

// ─────────────────────────────────────────── 4. the default after 3 days

test("F126 F152: after 3 days a choice card takes its default; a money card stays open, and status lists only the default as decided", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir, ...at(T0) });
  json(["ticket", "wait", "F001", "Which provider? - default: I wait and do not charge anyone", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir, ...at(T0) });
  json(["ask", "Which tone for the copy?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column", "--default", "warm and short"], { cwd: dir, ...at(T0) });
  json(["ask", "Which logo?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column"], { cwd: dir, ...at(T0) });
  assert.deepEqual(json(["status"], { cwd: dir, ...at(after(3 * DAY - 1)) }).data.decided, []);
  const s = json(["status"], { cwd: dir, ...at(after(3 * DAY + 5)) }).data;
  assert.deepEqual(s.decided.map((d) => [d.ticket, d.question, d.default, d.reason, d.decidedAt, d.undo]), [
    [null, "Which tone for the copy?", "warm and short", "no answer in 3 days", after(3 * DAY), null],
  ]);
  // F152: the money card never answers itself. Its wait stays on the ticket and on the page.
  assert.match(ticketText(dir, "F001"), /^waiting-on: Which provider\? - default: I wait and do not charge anyone$/m);
  assert.doesNotMatch(ticketText(dir, "F001"), /^owner: user$/m);
  assert.deepEqual(s.waiting.map((w) => w.item).sort(), ["F001", "Q2"]);
  assert.doesNotMatch(text(dir, ["status"], { FACTORY_NOW: after(3 * DAY + 5) }).out, /so the answer is no/);
  // next tells the session the default that stands, with the reason.
  const told = text(dir, ["next"], { FACTORY_NOW: after(3 * DAY + 6) }).out;
  assert.doesNotMatch(told, /so the answer is no/);
  assert.match(told, /No answer in 3 days\. The default stands: warm and short\./);
  assert.doesNotMatch(told, /Continue with the default/);
});

test("F126: question-default-after sets the time, and off turns it off", () => {
  const two = project();
  fs.appendFileSync(path.join(two, ".factory/config"), "\nquestion-default-after: 2d\n");
  json(["ask", "Which tone?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column", "--default", "warm"], { cwd: two, ...at(T0) });
  const d = json(["status"], { cwd: two, ...at(after(2 * DAY)) }).data.decided;
  assert.deepEqual(d.map((x) => [x.reason, x.minutes]), [["no answer in 2 days", 2 * DAY]]);
  const off = project();
  fs.appendFileSync(path.join(off, ".factory/config"), "\nquestion-default-after: off\n");
  json(["ask", "Which tone?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column", "--default", "warm"], { cwd: off, ...at(T0) });
  assert.deepEqual(json(["status"], { cwd: off, ...at(after(30 * DAY)) }).data.decided, []);
});

// ─────────────────────────────────────────── 5. help

test("F126: the help names the questions command and the new flags", () => {
  const dir = project();
  const help = json(["help"], { cwd: dir }).data;
  assert.ok(help.commands.some((c) => c.name === "questions"));
  const q = json(["help", "questions"], { cwd: dir }).data;
  assert.match(q.usage, /factory questions \[--open .*\] \| --apply \[<review file>\]/);
  assert.match(q.detail, /Answer for <item>: <answer>/);
  const ask = json(["help", "ask"], { cwd: dir }).data;
  assert.match(ask.usage, /--needs money\|access\|no-undo\|people\|direction\|look\|limit/);
  assert.match(ask.usage, /\(--yes "<what occurs on yes>" \| --option "<label> - <detail>"\.\.\.\)/);
  assert.match(ask.detail, /if none fits, do not ask\. Decide yourself/);
  assert.match(json(["help", "ticket"], { cwd: dir }).data.usage, /ticket wait .* --needs money\|access/);
});

test("F126: a second round of the question page starts - the review file of the last round moves to the state folder", () => {
  const dir = project();
  json(["ask", "Which tone for the copy of the site?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column"], { cwd: dir });
  fs.mkdirSync(path.join(dir, ".factory/plans"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".factory/plans/questions.review.json"), JSON.stringify({ decision: "annotated", feedback: "" }));
  // The built-in engine with a port that is in use fails fast, after the move.
  spawnSync(process.execPath, [CLI, "questions", "--open", "--no-open", "--port", "1"], { cwd: dir, encoding: "utf8", timeout: 5000, env: cleanEnv({}) });
  assert.equal(fs.existsSync(path.join(dir, ".factory/plans/questions.review.json")), false);
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/questions-last.review.json")), true);
});

// ─────────────────────────────────────────── fix round 1

const review = (dir, headings, at = new Date().toISOString()) => {
  const feedback = ["## Answers to your questions", "", ...headings.flatMap(([h, a]) => [h, `Answer: ${a}`, ""])].join("\n");
  const file = path.join(dir, ".factory/plans/questions.review.json");
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: withRefs(dir, feedback), at }));
  return file;
};

test("F126 round 1 (1): an ask question never opens a stop while free work is on the board", () => {
  const dir = project();
  json(["ticket", "new", "Home layout"], { cwd: dir });
  json(["ticket", "new", "Footer"], { cwd: dir });
  json(["ask", "Which plan do we target first?", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--context", "the pricing page - The test needs a context of twelve words or more, so this line gives it.", "--tried", "read the brief"], { cwd: dir, env: { FACTORY_SESSION: "test" } });
  assert.equal(json(["next", "--peek", "--session", "test"], { cwd: dir }).data.item, "F001");
  for (let i = 0; i < 4; i++) {
    const r = hook(dir);
    assert.equal(r?.decision, "block", `stop ${i + 1}: ${JSON.stringify(r)}`);
    assert.match(r.reason, /^The board still has unblocked work: F001/);
  }
  // With no work left, the stop comes, and it names the question page.
  json(["ticket", "move", "F001", "done"], { cwd: dir });
  json(["ticket", "move", "F002", "done"], { cwd: dir });
  assert.equal(hook(dir)?.systemMessage, "Waiting on your answers: 1 question on the question page. No other action is needed.");
});

test("F128: two cards with the same topic and question: only the reference of the card decides, never the number or the text", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider?", "--needs", "money", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--context", "the shop of the north team - The test needs a context of twelve words or more, so this line gives it."], { cwd: dir, ...at(T0) });
  json(["ticket", "wait", "F002", "Which provider?", "--needs", "money", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--context", "the shop of the south team - The test needs a context of twelve words or more, so this line gives it."], { cwd: dir, ...at(after(1)) });
  json(["questions"], { cwd: dir });
  const [c1, c2] = state(dir).cards;
  assert.notEqual(c1.ref, c2.ref);
  // The number says card 1, the reference says F002: the reference wins.
  const r = json(["questions", "--apply", review(dir, [[`### Q1. ${c2.header}: Which provider? (line 20)`, "Paddle sandbox"]])], { cwd: dir }).data;
  assert.deepEqual(r.applied.map((a) => a.item), ["F002"]);
  assert.match(ticketText(dir, "F001"), /^waiting-on: Which provider\?$/m, "F001 still waits");
  assert.match(ticketText(dir, "F002"), /^answer: Paddle sandbox$/m);
  const again = json(["questions", "--apply"], { cwd: dir });
  assert.equal(again.data.error.code, "already-applied");
  // No reference, or a reference that no open card has: dropped, never guessed.
  const none = json(["questions", "--apply", review(dir, [["### Q1. [zzzz] Billing page: Which provider? (line 9)", "Stripe"], [`### Q2. ${c2.header}: Which provider? (line 9)`, "Stripe"]])], { cwd: dir }).data;
  assert.equal(none.applied.length, 0);
  assert.deepEqual(none.skipped.map((s) => s.why), ["this card is closed or changed", "this card is closed or changed"]);
});

test("F128: a question that is asked again has a new reference, so an answer to the old question is dropped", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider?", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir });
  json(["questions"], { cwd: dir });
  const old = state(dir).cards[0];
  json(["ticket", "wait", "F001", "Which currency?", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir });
  json(["questions"], { cwd: dir });
  assert.notEqual(state(dir).cards[0].ref, old.ref);
  const r = json(["questions", "--apply", review(dir, [[`### Q1. ${old.header}: Which provider? (line 6)`, "Yes"]])], { cwd: dir }).data;
  assert.equal(r.applied.length, 0);
  assert.equal(r.skipped[0].why, "this card is closed or changed");
  assert.match(ticketText(dir, "F001"), /^waiting-on: Which currency\?$/m);
  assert.doesNotMatch(ticketText(dir, "F001"), /^answer:/m);
});

test("F126 round 1 (3): at ask time a question for money, no-undo or limit says that no answer means no", () => {
  const dir = project();
  json(["ticket", "new", "Mail service"], { cwd: dir });
  const w = text(dir, ["ticket", "wait", "F001", "Do we buy the paid plan? - default: I wait and do not buy it", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"]).out;
  assert.match(w, /\n  With no answer you do not do it, and the card stays open for the user\. Do other work now\./);
  const a = text(dir, ["ask", "Which layout for the home page?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column", "--default", "a grid of cards"]).out;
  assert.match(a, /\n  With no answer for 3 days the default stands: a grid of cards\. Do other work now\./);
  assert.doesNotMatch(a, /take the default and continue/);
});

test("F126 round 1 (3) F152: after 3 days a money card stays open, the default of a choice card stands, its ticket is held, and the decision is told one time", async () => {
  const dir = project();
  const ago = new Date(Date.now() - 4 * DAY * 60_000).toISOString();
  json(["ticket", "new", "Mail service"], { cwd: dir });
  json(["ticket", "new", "Home layout"], { cwd: dir });
  json(["ticket", "new", "Footer"], { cwd: dir });
  json(["ticket", "wait", "F001", "Do we buy the paid plan? - default: I wait and do not buy it", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir, env: { FACTORY_NOW: ago, FACTORY_SESSION: "test" } });
  json(["ticket", "wait", "F002", "Which layout? - default: a grid of cards", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Grid - the test recommends this choice", "--option", "Grid - a grid of cards", "--option", "List - one column"], { cwd: dir, env: { FACTORY_NOW: ago, FACTORY_SESSION: "test" } });
  const stands = "No answer in 3 days. The default stands: a grid of cards. F002 is held for the user until the user answers.";
  const s = json(["status"], { cwd: dir }).data;
  const byItem = Object.fromEntries(s.decided.map((d) => [d.ticket, d]));
  // F152: the money card is not decided. It still waits for the user.
  assert.equal(byItem.F001, undefined);
  assert.ok(s.waiting.some((w) => w.item === "F001"));
  assert.deepEqual([byItem.F002.outcome, byItem.F002.message], ["default", stands]);
  assert.ok(text(dir, ["ask", "--decided"]).out.includes(stands));
  // The stop hook of the session that asked says it one time, with no order to act.
  const r = hook(dir);
  assert.equal(r?.decision, "block");
  assert.ok(r.reason.includes(stands), r.reason);
  assert.doesNotMatch(r.reason, /so the answer is no/);
  assert.doesNotMatch(r.reason, /Continue the work with the default/);
  // Told one time for the board: next and the hook of another session do not say it again.
  assert.doesNotMatch(text(dir, ["next"], { FACTORY_SESSION: "other" }).out, /decided without you/);
  assert.doesNotMatch(JSON.stringify(hook(dir, { session_id: "other" })), /No answer in 3 days/);
  // next hands out the free ticket, not the held ones.
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F003");
  // An agent session that starts a held ticket hears why it waits. The move is not refused.
  const moved = json(["start", "F002"], { cwd: dir, env: { FACTORY_SESSION: "other" } });
  assert.equal(moved.code, 0);
  assert.match(moved.data.warning, /^F002 is held for the user: "Which layout\?" had no answer in 3 days\./);
});

test("F126 round 1 (4): a default is safe only when the risky word itself is negated", () => {
  const dir = project();
  const refused = [
    ["no-undo", "If no reply, deploy to production"],
    ["no-undo", "I wait 1 day, then delete the old data"],
    ["no-undo", "keep the backup and wipe the table"],
    ["no-undo", "remove the old data"],
    ["money", "upgrade to the Pro tier"],
    ["limit", "turn off the stop hook"],
    ["no-undo", "drop the old index"],
    ["no-undo", "ship the build"],
    ["no-undo", "migrate the users"],
    ["money", "rent a larger server"],
    ["money", "purchase a licence"],
    ["money", "subscribe to the paid tier"],
    ["money", "charge the test card"],
    ["limit", "disable the check"],
    ["limit", "bypass the review"],
    ["limit", "skip the check"],
  ];
  for (const [needs, dflt] of refused) {
    assert.equal(json(["ask", `Refused ${dflt}?`, "--needs", needs, "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--default", dflt], { cwd: dir }).data.error?.code, "unsafe-default", dflt);
  }
  const accepted = [
    ["no-undo", "I do not deploy"],
    ["no-undo", "no deploy"],
    ["no-undo", "I delete nothing"],
    ["no-undo", "I keep the old rows and delete nothing"],
    ["money", "I wait and do not charge anyone"],
    ["limit", "I never skip the check"],
    ["money", "the free plan"],
  ];
  for (const [needs, dflt] of accepted) {
    assert.equal(json(["ask", `Accepted ${dflt}?`, "--needs", needs, "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--default", dflt], { cwd: dir }).code, 0, dflt);
  }
});

test("F126 round 1 (5): on the first stop of a new session, a question of another session counts as old", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which provider? - default: I wait", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: dir, env: { FACTORY_SESSION: "s-old" } });
  json(["questions", "--mark-ready"], { cwd: dir });
  const first = hook(dir, { session_id: "s-new" });
  assert.equal(first?.decision, "block");
  assert.match(first.reason, /^These questions are old/);
  assert.equal(hook(dir, { session_id: "s-new" })?.systemMessage, "Waiting on your answers: 1 question on the question page. No other action is needed.");
  // The session that asked, on its first stop: the question is its own and new.
  const own = project();
  json(["ticket", "new", "Billing page"], { cwd: own });
  json(["ticket", "wait", "F001", "Which provider? - default: I wait", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it"], { cwd: own, env: { FACTORY_SESSION: "test" } });
  assert.equal(hook(own)?.systemMessage, "Waiting on your answers: 1 question on the question page. No other action is needed.");
});

test("F126 round 1 (6): hints are commands that pass the gate, and Take the default on a card with no default is skipped", () => {
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  const refused = text(dir, ["ticket", "wait", "F001", "Which provider?"]);
  assert.match(refused.err, /try: \.\/factory ticket wait F001 "Which provider\?" --needs <reason>/);
  const warned = json(["ticket", "wait", "F001", "Which provider?", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Stripe - the test recommends this choice", "--option", "Stripe - cards", "--option", "Paddle - tax"], { cwd: dir }).data.warning;
  assert.match(warned, /Add it: \.\/factory ticket wait F001 "Which provider\? - default: <what you do>" --needs money --option "Stripe - cards" --option "Paddle - tax" --recommend "Stripe - the test recommends this choice" --context "The test needs a context of twelve words or more, so this line gives it\."\./);
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /\*\*If you do not answer:\*\* nothing occurs\. The agent does not do it, does other work, and this card stays here until you answer\./);
  const r = json(["questions", "--apply", review(dir, [["### Q1. Billing page: Which provider? (line 6)", "Take the default"]])], { cwd: dir }).data;
  assert.equal(r.applied.length, 0);
  assert.equal(r.skipped[0].why, "this card has no default");
  assert.match(ticketText(dir, "F001"), /^waiting-on: Which provider\?$/m);
});
