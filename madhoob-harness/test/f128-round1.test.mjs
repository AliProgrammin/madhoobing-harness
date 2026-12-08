// F128 fix round 1: notes reach the ticket, group answers only for the members of the page,
// an answer goes only to the card that the user saw, own words never act as yes, cards with no
// real choices, and the question blocks counted as the review tool counts them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CLI, cleanEnv, hook, json, project, ticketText } from "./_stop-hook-helpers.mjs";
import { withRefs } from "./_question-helpers.mjs";

const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const state = (dir) => JSON.parse(read(dir, ".factory/state/questions.json"));
const text = (dir, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(env) }).stdout;
let seq = 0;
/** Apply a review with rows [heading, answer, note?]. */
function answer(dir, rows) {
  const feedback = ["## Answers to your questions", "", ...rows.flatMap(([h, a, note]) => [h, `Answer: ${a}`, ...(note ? [`Note: ${note}`] : []), ""])].join("\n");
  const file = path.join(dir, `r${seq++}.json`);
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: withRefs(dir, feedback), at: `${new Date().toISOString()}-${seq}` }));
  return json(["questions", "--apply", file], { cwd: dir });
}
const head = (dir, item) => {
  const c = state(dir).cards.find((x) => x.item === item);
  return `### Q${c.n}. ${c.header}: ${c.question} (line 5)`;
};
const yesWait = (dir, id, q = "May I remove the port rule on pilot? - default: the rule stays", extra = []) =>
  json(["ticket", "wait", id, q, "--needs", "no-undo", "--recommend", "yes - the test recommends this choice", "--yes", "I remove the rule", "--context", "c - The test needs a context of twelve words or more, so this line gives it.", "--tried", "t", ...extra], { cwd: dir });

test("round 1 (1): a note under an answer reaches the ticket, its Answers part and changes, also for a parked and a cancelled ticket", () => {
  const dir = project();
  for (const t of ["Pilot", "Later", "Never"]) json(["ticket", "new", t], { cwd: dir });
  for (const id of ["F001", "F002", "F003"]) yesWait(dir, id, `May I change ${id} on pilot? - default: no change`);
  json(["questions"], { cwd: dir });
  const r = answer(dir, [
    [head(dir, "F001"), "Yes", "only after 18:00, users are on it now"],
    [head(dir, "F002"), "Not yet", "ask again in January"],
    [head(dir, "F003"), "No", "we drop pilot"],
  ]);
  assert.equal(r.code, 0);
  const t1 = ticketText(dir, "F001");
  assert.match(t1, /^answer: yes: I remove the rule\. Note: only after 18:00, users are on it now$/m);
  assert.match(t1, /- \d{4}-\d{2}-\d{2} May I change F001 on pilot\? - Answer: yes: I remove the rule\. Note: only after 18:00/);
  assert.match(ticketText(dir, "F002"), /Answer: Not yet\. Note: ask again in January/);
  const cancelled = fs.readdirSync(path.join(dir, ".factory/tickets/cancelled")).find((f) => f.startsWith("F003"));
  assert.match(read(dir, `.factory/tickets/cancelled/${cancelled}`), /Answer: no: no change\. Note: we drop pilot/);
  const changes = text(dir, ["changes"]);
  for (const s of ["18:00", "ask again in January", "we drop pilot"]) assert.ok(changes.includes(s), s);
});

test("design change: a group card has its own reference from its members; when a member changes, the group answer is dropped", () => {
  const dir = project();
  for (const t of ["Domain", "Mail"]) json(["ticket", "new", t], { cwd: dir });
  const W = (id, q, b) => json(["ticket", "wait", id, `${q} - default: I wait`, "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they do it", "--blocker", b], { cwd: dir });
  W("F001", "Can IT add the DNS record?", "IT");
  W("F002", "Can IT open the mail port?", "IT");
  json(["questions"], { cwd: dir });
  const g = state(dir).cards.find((c) => c.group);
  assert.deepEqual(g.members, ["F001", "F002"]);
  W("F002", "Can Legal approve the mail text?", "Legal");
  const r = answer(dir, [[`### Q${g.n}. ${g.header}: 2 tickets wait (line 5)`, "No for all"]]).data;
  assert.equal(r.applied.length, 0);
  assert.equal(r.skipped[0].why, "this card is closed or changed");
  assert.match(ticketText(dir, "F001"), /^waiting-on: Can IT add the DNS record\? - default: I wait$/m);
  assert.match(ticketText(dir, "F002"), /^waiting-on: Can Legal approve the mail text\? - default: I wait$/m);
});

test("design change: with two equal cards, an answer goes only to the card of its reference, also after the page was written again", () => {
  const dir = project();
  json(["ticket", "new", "Deploy"], { cwd: dir });
  json(["ticket", "new", "Deploy"], { cwd: dir });
  yesWait(dir, "F001", "May I deploy to pilot? - default: I do not deploy");
  yesWait(dir, "F002", "May I deploy to pilot? - default: I do not deploy");
  json(["questions"], { cwd: dir });
  const first = state(dir).cards[0];
  assert.equal(first.item, "F001");
  json(["ticket", "wait", "F001", "--clear", "done in the chat"], { cwd: dir });
  // The stop hook writes the page again: card 1 is now F002.
  json(["questions", "--mark-ready"], { cwd: dir });
  assert.equal(state(dir).cards[0].item, "F002");
  const r = answer(dir, [[`### Q1. ${first.header}: May I deploy to pilot? (line 5)`, "No"]]).data;
  assert.equal(r.applied.length, 0);
  assert.equal(r.skipped[0].why, "this card is closed or changed");
  assert.match(ticketText(dir, "F002"), /^waiting-on: May I deploy to pilot\?/m);
});

test("round 1 (4): an answer that matches no button is the user's own words: never a yes, and next says the rule one time", () => {
  const dir = project();
  for (const t of ["Alpha", "Beta", "Gamma", "Delta"]) json(["ticket", "new", t], { cwd: dir });
  for (const id of ["F001", "F002", "F003"]) yesWait(dir, id, `May I drop table ${id}? - default: the table stays`);
  json(["ticket", "wait", "F004", "Which host? - default: none", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Fly - the test recommends this choice", "--option", "Fly - small", "--option", "AWS - large"], { cwd: dir });
  json(["questions"], { cwd: dir });
  const r = answer(dir, [[head(dir, "F001"), "no way"], [head(dir, "F002"), "Not yet for all"], [head(dir, "F003"), "Other: Yes, but only on staging"], [head(dir, "F004"), "Hetzner"]]).data;
  assert.deepEqual(r.applied.map((a) => [a.item, a.effect]), [["F001", "words"], ["F002", "words"], ["F003", "words"], ["F004", "words"]]);
  assert.doesNotMatch(ticketText(dir, "F003"), /^answer: yes/m);
  assert.doesNotMatch(ticketText(dir, "F002"), /^parked:/m);
  assert.match(ticketText(dir, "F001"), /^user-words: The user answered "May I drop table F001\?" in their own words: no way\. Do what the words say\. If they do not clearly allow the step, do not do it\. For a spend, a step with no undo or a limit, these words do not approve the step: ask again with the user's words quoted\.$/m);
  assert.doesNotMatch(ticketText(dir, "F004"), /For a spend/, "direction is not one of the 3 reasons");
  const first = text(dir, ["next"]);
  assert.match(first, /F003: The user answered "May I drop table F003\?" in their own words: Yes, but only on staging\./);
  assert.doesNotMatch(text(dir, ["next"]), /in their own words/, "said one time");
  assert.match(text(dir, ["changes"]), /in their own words: Hetzner\. Do what the words say/);
});

test("round 1 (5): button labels are refused as options; an old card with no choices shows No and Not yet, is listed under noChoices, and the stop gives one push", () => {
  const dir = project();
  json(["ticket", "new", "Domain"], { cwd: dir });
  for (const label of ["Take the default", "i answer in the box", "NOT YET"]) {
    const r = json(["ticket", "wait", "F001", "Which domain? - default: keep", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "New - the test recommends this choice", "--option", `${label} - x`, "--option", "New - y"], { cwd: dir });
    assert.equal(r.code, 2, label);
    assert.match(r.data.error.message, /an option cannot have the label/);
  }
  // Old data on disk: options of the old buttons, one option, and a question with no ticket.
  const file = path.join(dir, ".factory/tickets/todo", fs.readdirSync(path.join(dir, ".factory/tickets/todo")).find((f) => f.startsWith("F001")));
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^waiting-on:.*$/m, `waiting-on: Which domain? - default: keep\nneeds: look\noptions: Take the default - keep | I answer in the box - type\nwaiting-since: ${new Date().toISOString()}`));
  fs.writeFileSync(path.join(dir, ".factory/state/questions.json"), JSON.stringify({ last: 1, questions: [{ n: 1, text: "Who owns the DNS?", needs: "people", at: new Date().toISOString(), session: "" }] }));
  const q = json(["questions"], { cwd: dir }).data;
  assert.deepEqual(q.noChoices.map((c) => c.item), ["F001", "Q1"]);
  assert.match(q.noChoices[0].command, /^\.\/factory ticket wait F001 "Which domain\? - default: keep" --needs look --option/);
  assert.match(q.noChoices[1].command, /^\.\/factory ask "Who owns the DNS\?" --needs people --option/);
  const page = read(dir, ".factory/plans/questions.md");
  assert.doesNotMatch(page, /:::question-text|Take the default|I answer in the box/);
  assert.equal((page.match(/This card is old and has no choices from the agent\. Type your answer in Other\./g) || []).length, 2);
  assert.match(page, /- \[ \] No - keep\n- \[ \] Not yet - this ticket is parked until you open it/);
  assert.match(page, /- \[ \] No - it does not occur\n- \[ \] Not yet - this question is parked until you open it/);
  const first = hook(dir);
  assert.equal(first?.decision, "block");
  assert.match(first.reason, /^These cards have no choices from the agent/);
  assert.notEqual(JSON.parse(read(dir, ".factory/state/questions.json")).ready, true);
  assert.doesNotMatch(String(hook(dir)?.reason || ""), /no choices from the agent/, "one push only");
});

/** A plan that waits for review, for the page of this project. */
function waitingPlanOf(dir, lines) {
  const plan = path.join(dir, ".factory/plans/checkout.md");
  fs.writeFileSync(plan, lines.join("\n"));
  fs.writeFileSync(path.join(dir, ".factory/state/review.json"), JSON.stringify({ title: "Checkout", pages: [plan], reviewFile: plan.replace(/\.md$/, ".review.json"), pid: process.pid, startedAt: new Date().toISOString() }));
}
const Q = (title) => [":::question", `${title}: Which one?`, "", "- [ ] A - a", "- [ ] B - b", ":::", ""];

test("round 1 (6): the CLI counts the question blocks of a plan as the review tool does", () => {
  const cases = [
    ["a 4-backtick fence hides a block, and a 3-backtick line inside it does not close it", ["````", "```", ...Q("Fake"), "```", "````", "", ...Q("Real")], 1],
    ["a ~~~ fence is plain text: its block counts", ["~~~", ...Q("Tilde"), "~~~", "", ...Q("Real")], 2],
    ["an indented block counts", ["   :::question", "Indented: Which one?", "", "- [ ] A - a", "- [ ] B - b", "   :::", "", ...Q("Real")], 2],
    ["a block inside another directive is body text", [":::note", ...Q("Inside"), "", ...Q("Real")], 1],
    [":::question with an id is not a block", [":::question {#x}", "Id: Which one?", "- [ ] A - a", ":::", "", ...Q("Real")], 1],
    ["a block inside a details element is hidden", ["<details>", "", ...Q("Hidden"), "</details>", "", ...Q("Real")], 1],
  ];
  for (const [name, lines, want] of cases) {
    const dir = project();
    json(["ticket", "new", "Deploy"], { cwd: dir });
    yesWait(dir, "F001", "May I deploy to pilot? - default: I do not deploy");
    waitingPlanOf(dir, ["# Checkout", "", ...lines]);
    const q = json(["questions"], { cwd: dir }).data;
    assert.equal(q.plan.questions, want, name);
    assert.equal(q.cards[0].n, want + 1, name);
  }
});

test("round 1 gaps: a money card says that no answer means no; a blocker set to not yet parks its cards and to no marks them; names match with no case or punctuation; bad person lines warn; --why needs 3 words; retire names a parked question", () => {
  const dir = project();
  json(["ticket", "new", "Hosting"], { cwd: dir });
  json(["ticket", "wait", "F001", "Which paid plan? - default: Pro", "--needs", "money", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Pro - the test recommends this choice", "--option", "Pro - 50 dollars", "--option", "Team - 200 dollars"], { cwd: dir });
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /\*\*If you do not answer:\*\* nothing occurs\. The agent does not do it, does other work, and this card stays here until you answer\./);
  // Follow: not yet parks the open cards of the blocker, no marks them.
  json(["ticket", "new", "DNS"], { cwd: dir });
  json(["ticket", "new", "Mail"], { cwd: dir });
  json(["ticket", "wait", "F002", "Can IT add DNS? - default: I wait", "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they add it", "--blocker", "Beyon IT"], { cwd: dir });
  json(["ticket", "wait", "F003", "Can Legal check the text? - default: I wait", "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they check it", "--blocker", "Legal"], { cwd: dir });
  const set = text(dir, ["people", "set", "beyon-it.", "domains", "--state", "not-yet"]);
  assert.match(set, /F002 is parked: beyon-it\. is not yet available/);
  assert.match(ticketText(dir, "F002"), /^parked: /m);
  assert.match(text(dir, ["people", "set", "Legal", "texts", "--state", "no"]), /F003 waits on Legal, who is recorded as no\. Cancel it or change the design\./);
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /Can Legal check the text\?\n\nLegal is recorded as no\./);
  assert.equal(json(["people"], { cwd: dir }).data.people.find((p) => p.state === "not yet").name, "beyon-it.", "the name as first written");
  // A line in a wrong form warns.
  const rules = path.join(dir, ".factory/project.md");
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/^(- beyon-it\..*)$/m, "$1\n- Vivid: legal - not yet"));
  assert.match(json(["people"], { cwd: dir }).data.warnings[0], /the line "- Vivid: legal - not yet" in ## People is not in the form/);
  // --why needs 3 words.
  assert.equal(json(["ask", "Is it so? - default: no", "--needs", "other", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--why", ".", "--yes", "it is"], { cwd: dir }).data.error.code, "needs-why");
  assert.equal(json(["ask", "Is it so? - default: no", "--needs", "other", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--why", "a red-team rule", "--yes", "it is"], { cwd: dir }).code, 0);
  // retire names a parked question.
  const d = json(["memory", "add", "Mail goes from Postmark", "Postmark sends all mail."], { cwd: dir }).data.id;
  json(["ask", `Do we keep ${d}? - default: keep`, "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Keep - the test recommends this choice", "--option", "Keep - no work", "--option", "Change - work", "--blocker", "Beyon IT"], { cwd: dir });
  const r = json(["memory", "retire", d, "we left Postmark"], { cwd: dir }).data;
  assert.deepEqual(r.naming.map((x) => [x.status, x.title]), [["parked", `Do we keep ${d}? - default: keep`]]);
});

/** Apply a review with answers and comments as the review tool writes them. */
function review(dir, answers, comments) {
  const feedback = [
    "# File Feedback", "", "## Answers to your questions", "",
    ...answers.flatMap(([h, a]) => [h, `Answer: ${a}`, ""]),
    `I've reviewed this file and have ${comments.length} pieces of feedback:`, "",
    ...comments.flatMap(([range, quote, lines], i) => [`## ${i + 1}. (${range}) Feedback on: "${quote}"`, ...lines.map((l) => `> ${l}`), ""]),
    "---",
  ].join("\n");
  const file = path.join(dir, `c${seq++}.json`);
  // The hash of the page names the page that the review answers, as a session record does.
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback, pageHash: state(dir).pageId, at: `${new Date().toISOString()}-${seq}` }));
  return json(["questions", "--apply", file], { cwd: dir });
}
const span = (dir, item) => state(dir).cards.find((c) => c.item === item).lines;

test("round 1 (comments): a comment on the text of a card reaches its ticket and changes, in each form, also with no answer, on a group, and outside every card", () => {
  const dir = project();
  for (const t of ["Share link", "Join link", "Two addresses", "Domain", "Mail"]) json(["ticket", "new", t], { cwd: dir });
  yesWait(dir, "F001", "Can you open a test share link and type the code? - default: I wait");
  yesWait(dir, "F002", "Can a person open a test join link? - default: I wait");
  yesWait(dir, "F003", "Can you link your two work addresses? - default: I wait");
  for (const [id, q] of [["F004", "Can IT add the DNS record?"], ["F005", "Can IT open the mail port?"]]) {
    json(["ticket", "wait", id, `${q} - default: I wait`, "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they do it", "--blocker", "IT"], { cwd: dir });
  }
  json(["questions"], { cwd: dir });
  const [a1, b1] = span(dir, "F001");
  const [a2] = span(dir, "F002");
  const [a3, b3] = span(dir, "F003");
  const g = state(dir).cards.find((c) => c.group);
  assert.ok(a1 < b1 && Array.isArray(g.lines));
  const r = review(dir, [[head(dir, "F001"), "Yes"]], [
    [`lines ${a1}–${b1}`, "a work email and a 6-digit code", ["u can use codex to get the code and u test it urself"]],
    [`line ${a2 + 2}`, "join link", ["test it with your own account"]],
    [`lines ${a3}-${b3}`, "your address", ["do it for me with codex", "and tell me when it is done"]],
    [`lines ${g.lines[0] + 1}–${g.lines[1]}`, "2 tickets wait", ["ask IT in January"]],
    ["lines 1–2", "Questions for you", ["the page is long"]],
  ]).data;
  assert.equal(r.code ?? 0, 0);
  assert.deepEqual(r.comments.map((c) => c.to), [["F001"], ["F002"], ["F003"], ["F004", "F005"], "changes"]);
  assert.match(ticketText(dir, "F001"), /Comment from the user on this card: u can use codex to get the code and u test it urself/);
  assert.match(ticketText(dir, "F001"), /^answer: yes: I remove the rule$/m);
  // No answer on the card: the comment is recorded, and the wait stays open.
  assert.match(ticketText(dir, "F002"), /Comment from the user on this card: test it with your own account/);
  assert.match(ticketText(dir, "F002"), /^waiting-on: Can a person open a test join link\?/m);
  assert.match(ticketText(dir, "F003"), /Comment from the user on this card: do it for me with codex and tell me when it is done/);
  for (const id of ["F004", "F005"]) assert.match(ticketText(dir, id), /Comment from the user on this card: ask IT in January/);
  const changes = text(dir, ["changes"]);
  for (const s of ["u can use codex", "test it with your own account", "do it for me with codex", "ask IT in January", "the page is long"]) assert.ok(changes.includes(s), s);
  assert.match(changes, /Comment from the user on the question page \(lines 1-2\) on "Questions for you": the page is long/);
  const human = (() => {
    const d2 = project();
    json(["ticket", "new", "Share link"], { cwd: d2 });
    yesWait(d2, "F001", "Can you open a test share link? - default: I wait");
    json(["questions"], { cwd: d2 });
    const [x] = span(d2, "F001");
    const fb = `## 1. (line ${x}) Feedback on: "share link"\n> use codex\n\n---\n`;
    fs.writeFileSync(path.join(d2, "h.json"), JSON.stringify({ decision: "annotated", feedback: fb, pageHash: state(d2).pageId }));
    return text(d2, ["questions", "--apply", "h.json"]);
  })();
  assert.match(human, /comment 1 \(line \d+\): use codex -> F001/);
});
