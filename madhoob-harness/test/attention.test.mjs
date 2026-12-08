// F122: status shows what the questions cost the user in the last 7 days. The numbers are
// work facts from .factory/state/attention.jsonl. Each test sets the time with FACTORY_NOW,
// so each number is exact.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { json, project, run } from "./_factory-helpers.mjs";

const NOW = "2026-12-10T12:00:00.000Z";
const at = (day, time) => `2026-12-${String(day).padStart(2, "0")}T${time}:00.000Z`;
const file = (dir) => path.join(dir, ".factory/state/attention.jsonl");
const write = (dir, events) => {
  fs.mkdirSync(path.dirname(file(dir)), { recursive: true });
  fs.writeFileSync(file(dir), events.map((e) => JSON.stringify(e)).join("\n") + "\n");
};
const events = (dir) => fs.readFileSync(file(dir), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const status = (dir, now = NOW) => json(["status"], { cwd: dir, env: { FACTORY_NOW: now } }).data.attention;
const text = (dir, now = NOW) => run(["status"], { cwd: dir, env: { FACTORY_NOW: now } }).stdout;

test("F122: with no question record, status says so in one line and --json has empty numbers", () => {
  const dir = project();
  assert.deepEqual(status(dir), {
    days: 7, questions: 0, answered: 0, blockedMinutes: 0, medianAnswerMinutes: null,
    defaultAnswers: 0, comparedAnswers: 0, defaultShare: null, defaultTopics: [],
  });
  const lines = text(dir).split("\n").filter((l) => /attention/.test(l));
  assert.deepEqual(lines, ["  attention, last 7 days: no question records"]);
});

test("F122: status shows the blocked minutes, the median time to an answer, the number of questions and the default share of the last 7 days", () => {
  const dir = project();
  write(dir, [
    // Out of the 7 days: asked and answered before 3 December 12:00.
    { at: at(1, "09:00"), event: "asked", kind: "wait", id: "F009", text: "an old key - default: none" },
    { at: at(2, "09:00"), event: "answered", kind: "wait", id: "F009" },
    // Starts before the 7 days and ends in them: 30 of its 90 minutes are in the 7 days.
    { at: at(3, "11:00"), event: "asked", kind: "wait", id: "F003", text: "a domain name - default: I use localhost" },
    { at: at(3, "12:30"), event: "answered", kind: "wait", id: "F003" },
    // A ticket wait of 30 minutes, cleared with no answer text.
    { at: at(9, "10:00"), event: "asked", kind: "wait", id: "F001", text: "an API key - default: I use the sandbox" },
    { at: at(9, "10:30"), event: "answered", kind: "wait", id: "F001" },
    // An ask with no default: 60 minutes, and the user decided.
    { at: at(9, "11:00"), event: "asked", kind: "ask", id: "Q1", text: "Which plan do we build first?", default: "" },
    { at: at(9, "12:00"), event: "answered", kind: "ask", id: "Q1", answer: "the small one", usedDefault: false },
    // An ask with a default: 10 minutes to the answer, and it holds no work.
    { at: at(9, "11:30"), event: "asked", kind: "ask", id: "Q2", text: "Which color for the button?", default: "blue" },
    { at: at(9, "11:40"), event: "answered", kind: "ask", id: "Q2", answer: "blue", usedDefault: true },
    // A plan review of 90 minutes with 2 answered questions.
    { at: at(9, "11:45"), event: "asked", kind: "review", id: ".factory/plans/plan.md", text: "The plan" },
    { at: at(9, "13:15"), event: "answered", kind: "review", id: ".factory/plans/plan.md", questions: [{ text: "Scope: Which changes go in?", usedDefault: true }, { text: "Name: Which name?", usedDefault: false }] },
    // Open now for 20 minutes.
    { at: at(10, "11:40"), event: "asked", kind: "wait", id: "F002", text: "a login - default: I make a test account" },
    "a broken line",
  ]);
  const a = status(dir);
  // Blocked: 30 (F003) + 30 (F001) + 135 (Q1 and the review, 11:00 to 13:15) + 20 (F002).
  assert.equal(a.blockedMinutes, 215);
  // Times to an answer: 10, 30, 60, 90, 90.
  assert.equal(a.medianAnswerMinutes, 60);
  assert.equal(a.questions, 7);
  assert.equal(a.answered, 6);
  // Q1 no, Q2 yes, Scope yes, Name no. The 2 waits cleared with no answer are not compared.
  assert.equal(a.defaultAnswers, 2);
  assert.equal(a.comparedAnswers, 4);
  assert.equal(a.defaultShare, 0.5);
  assert.deepEqual(a.defaultTopics, []);

  const out = text(dir);
  const block = out.slice(out.indexOf("  attention, last 7 days:")).split("\n").slice(0, 6);
  assert.deepEqual(block, [
    "  attention, last 7 days:",
    "    blocked on the user: 215 min",
    "    median time to an answer: 60 min",
    "    questions: 7, 6 answered",
    "    answered with the default: 2 of 4 answers (50%)",
    "    default taken 3 times in sequence: no topic",
  ]);
  // Work facts only: no hour estimate comes back.
  assert.doesNotMatch(out, /estimate|\d h\b|hours/);
  assert.equal("estimate" in json(["status"], { cwd: dir }).data, false);
});

test("F122: status lists each topic where the user took the default 3 times in sequence", () => {
  const dir = project();
  const review = (day, n, questions) => [
    { at: at(day, "09:00"), event: "asked", kind: "review", id: `.factory/plans/p${n}.md`, text: `Plan ${n}` },
    { at: at(day, "09:10"), event: "answered", kind: "review", id: `.factory/plans/p${n}.md`, questions },
  ];
  const ask = (day, n, usedDefault, words = "Which database do we use?") => [
    { at: at(day, "10:00"), event: "asked", kind: "ask", id: `Q${n}`, text: words, default: "Postgres" },
    { at: at(day, "10:05"), event: "answered", kind: "ask", id: `Q${n}`, answer: usedDefault ? "Postgres" : "SQLite", usedDefault },
  ];
  write(dir, [
    // Scope: the default 4 times. Name: the default, then not, then the default. Old: 3 times, all before the 7 days.
    ...review(1, 0, [{ text: "Old: An old question?", usedDefault: true }, { text: "Old: Again?", usedDefault: true }, { text: "Old: Once more?", usedDefault: true }]),
    ...review(5, 1, [{ text: "Scope: Which changes go in?", usedDefault: true }, { text: "Name: Which name?", usedDefault: true }]),
    ...review(6, 2, [{ text: "Scope: Do we add the export?", usedDefault: true }, { text: "Name: Short or long?", usedDefault: false }]),
    ...review(7, 3, [{ text: "scope: And the import?", usedDefault: true }, { text: "Name: Final name?", usedDefault: true }]),
    ...review(8, 4, [{ text: "Scope: And the report?", usedDefault: true }]),
    // The first 3 words are the topic of an ask question.
    ...ask(5, 1, true), ...ask(6, 2, true), ...ask(7, 3, true),
    // The default 3 times, then the user's own answer: not in the list.
    ...ask(5, 4, true, "Where do logs go?"), ...ask(6, 5, true, "Where do logs go?"), ...ask(7, 6, true, "Where do logs go?"), ...ask(8, 7, false, "Where do logs go?"),
  ]);
  const a = status(dir);
  assert.deepEqual(a.defaultTopics, [{ topic: "Scope", times: 4 }, { topic: "Which database do", times: 3 }]);
  const out = text(dir);
  assert.match(out, / {4}default taken 3 times in sequence:\n {6}Scope - 4 times\n {6}Which database do - 3 times\n/);
  // The list only proposes: status writes nothing.
  assert.equal(events(dir).length, 24);
  const help = run(["help", "status"]).stdout;
  assert.match(help, /title before the first colon/);
  assert.match(help, /first 3 words/);
  assert.match(help, /it changes nothing/);
});

test("F122: ask and ticket wait record the asked time, the answered time and the default mark, and status reads them", () => {
  const dir = project();
  const t = (min) => new Date(Date.parse(NOW) + min * 60_000).toISOString();
  const cli = (min, args) => {
    const r = json(args, { cwd: dir, env: { FACTORY_NOW: t(min) } });
    assert.equal(r.code, 0, r.stdout);
    return r.data;
  };
  for (const title of ["One", "Two"]) cli(0, ["ticket", "new", title]);
  cli(0, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which color for the button?", "--tried", "the design file", "--default", "Blue"]);
  cli(0, ["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "an API key - default: I use the sandbox", "--tried", "the CLI"]);
  cli(5, ["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", "a domain name - default: I use localhost", "--tried", "the CLI"]);
  cli(20, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--answer", "1", "blue."]);
  cli(30, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which plan do we build first?", "--tried", "the brief"]);
  cli(40, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--answer", "2", "the small one"]);
  cli(45, ["ticket", "move", "F002", "in-progress"]);
  cli(50, ["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "--clear", "I use the sandbox"]);
  cli(55, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "A question that leaves", "--tried", "a search"]);
  cli(58, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--clear", "3"]);

  assert.deepEqual(events(dir).map((e) => [e.at, e.event, e.kind, e.id, e.usedDefault]), [
    [t(0), "asked", "ask", "Q1", undefined],
    [t(0), "asked", "wait", "F001", undefined],
    [t(5), "asked", "wait", "F002", undefined],
    [t(20), "answered", "ask", "Q1", true],
    [t(30), "asked", "ask", "Q2", undefined],
    [t(40), "answered", "ask", "Q2", false],
    [t(45), "answered", "wait", "F002", undefined],
    [t(50), "answered", "wait", "F001", true],
    [t(55), "asked", "ask", "Q3", undefined],
    [t(58), "closed", "ask", "Q3", undefined],
  ]);
  assert.equal(events(dir)[1].default, "I use the sandbox");

  const a = status(dir, t(60));
  // F001 from 0 to 50 covers F002 and Q2. Q1 has a default and holds no work. Q3: 55 to 58.
  assert.equal(a.blockedMinutes, 53);
  // Times to an answer: Q1 20, Q2 10, F002 40, F001 50. The middle is 30.
  assert.equal(a.medianAnswerMinutes, 30);
  assert.equal(a.questions, 5);
  assert.equal(a.answered, 4);
  // Q1 yes, Q2 no, F001 yes. F002 was cleared by a move, with no answer to compare.
  assert.equal(a.defaultAnswers, 2);
  assert.equal(a.comparedAnswers, 3);
  assert.equal(a.defaultShare, 0.67);
  assert.match(text(dir, t(60)), /answered with the default: 2 of 3 answers \(67%\)/);
});

test("F122: an answer to a question from before the attention file still counts, with its asked time", () => {
  const dir = project();
  write(dir, [{ at: at(10, "11:00"), event: "answered", kind: "ask", id: "Q4", asked: at(10, "10:15"), text: "Which host?", default: "", answer: "the small one", usedDefault: false }]);
  const a = status(dir);
  assert.equal(a.questions, 1);
  assert.equal(a.blockedMinutes, 45);
  assert.equal(a.medianAnswerMinutes, 45);
});
