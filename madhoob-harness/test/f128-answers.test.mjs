// F128: each card has real choices (Yes, No, Not yet or options), and each answer changes the
// board: yes continues, no cancels a ticket with no work, not yet parks it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CLI, cleanEnv, gitRepo, hook, json, project, ticketText } from "./_stop-hook-helpers.mjs";
import { withRefs } from "./_question-helpers.mjs";

const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const state = (dir) => JSON.parse(read(dir, ".factory/state/questions.json"));
const DAY = 1440;

/** Write a review file with one answer for each [heading, answer] and apply it. */
function answer(dir, rows) {
  const feedback = ["## Answers to your questions", "", ...rows.flatMap(([h, a]) => [h, `Answer: ${a}`, ""])].join("\n");
  const file = path.join(dir, ".factory/plans/questions.review.json");
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: withRefs(dir, feedback), at: new Date().toISOString() + Math.random() }));
  return json(["questions", "--apply"], { cwd: dir });
}

const yesWait = (dir, id, question = "May I remove the port rule on pilot? - default: the rule stays") =>
  json(["ticket", "wait", id, question, "--needs", "no-undo", "--recommend", "yes - the test recommends this choice", "--yes", "I remove the rule and test the route", "--context", "the pilot network - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the read-only check"], { cwd: dir });

test("F128: --yes makes a card with Yes, No and Not yet, each with what occurs, and no Take the default", () => {
  const dir = project();
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  const w = yesWait(dir, "F001");
  assert.equal(w.code, 0);
  assert.equal(w.data.yes, "I remove the rule and test the route");
  assert.match(ticketText(dir, "F001"), /^yes: I remove the rule and test the route$/m);
  json(["questions"], { cwd: dir });
  const page = read(dir, ".factory/plans/questions.md");
  assert.match(page, /\*\*If you do not answer:\*\* nothing occurs\. The agent does not do it \(the rule stays\), does other work, and this card stays here until you answer\.\n\n\*\*Why I recommend "Yes":\*\* the test recommends this choice\n\n- \[ \] Yes - I remove the rule and test the route\n- \[ \] No - the rule stays\n- \[ \] Not yet - this ticket is parked until you open it\n\nRecommended: Yes\n\n:::/);
  assert.doesNotMatch(page, /Take the default|I answer in the box/);
  // A question with no ticket has Not yet too.
  json(["ask", "May I send the launch mail? - default: no mail goes out", "--needs", "no-undo", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "the mail goes to 40 people"], { cwd: dir });
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /- \[ \] Not yet - this question is parked until you open it/);
});

test("F128: each new question needs --yes or 2 to 4 options, for each reason; the refusal says why", () => {
  const dir = project();
  json(["ticket", "new", "Links"], { cwd: dir });
  for (const needs of ["money", "access", "no-undo", "people", "direction", "look", "limit"]) {
    const r = json(["ticket", "wait", "F001", "Which domain do app links use? - default: I keep the sslip.io links", "--needs", needs, "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice"], { cwd: dir });
    assert.equal(r.code, 2, needs);
    assert.equal(r.data.error.code, "needs-choices");
    assert.match(r.data.error.message, /Write the real choices that the user can pick/);
    assert.match(r.data.error.message, /Which domain do app links use\?/);
  }
  assert.equal(json(["ask", "Which domain?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "A - the test recommends this choice", "--option", "A - one"], { cwd: dir }).data.error.message, "give 2 to 4 options, not 1. For one action, use --yes \"<what occurs on yes>\"");
  assert.equal(json(["ask", "Which domain?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "A - the test recommends this choice", "--yes", "x", "--option", "A - a", "--option", "B - b"], { cwd: dir }).code, 2);
  assert.equal(json(["ask", "Which domain?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes"], { cwd: dir }).code, 2);
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/questions.json")), false);
  assert.match(ticketText(dir, "F001"), /^waiting-on:$/m);
});

test("F128 F152: each card needs the agent's recommendation with its why; the mark is the agent's pick, never Not yet", () => {
  const dir = project();
  json(["ticket", "new", "Links"], { cwd: dir });
  json(["ticket", "new", "Pilot"], { cwd: dir });
  // F152: no recommendation, or one with no why, is refused.
  for (const rec of [[], ["--recommend", "app.example.com"], ["--recommend", "app.example.com - cheap"]]) {
    const r = json(["ticket", "wait", "F001", "Which domain do app links use? - default: Keep the sslip.io links", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--option", "Keep the sslip.io links - no work, the links stay long", "--option", "app.example.com - a DNS record, 1 hour of work", ...rec], { cwd: dir });
    assert.equal(r.code, 2, rec.join(" "));
    assert.equal(r.data.error.code, "needs-recommendation");
  }
  json(["ticket", "wait", "F001", "Which domain do app links use? - default: Keep the sslip.io links", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--option", "Keep the sslip.io links - no work, the links stay long", "--option", "app.example.com - a DNS record, 1 hour of work", "--recommend", "app.example.com - the test recommends this choice"], { cwd: dir });
  yesWait(dir, "F002");
  json(["questions"], { cwd: dir });
  const page = read(dir, ".factory/plans/questions.md");
  assert.match(page, /\*\*Why I recommend "app\.example\.com":\*\* the test recommends this choice/);
  assert.match(page, /\nRecommended: app\.example\.com\n/);
  assert.equal((page.match(/^Recommended: /gm) || []).length, 2, "one mark on each card");
  const r = json(["ticket", "wait", "F002", "May I remove the port rule on pilot? - default: the rule stays", "--needs", "no-undo", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--yes", "I remove it", "--recommend", "yes - the test recommends this choice"], { cwd: dir });
  assert.equal(r.code, 0);
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /- \[ \] Yes - I remove it\n[\s\S]*?\nRecommended: Yes\n/);
  for (const bad of ["Not yet", "maybe"]) assert.equal(json(["ticket", "wait", "F002", "May I?", "--needs", "no-undo", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--yes", "I do it", "--recommend", bad], { cwd: dir }).code, 2, bad);
  assert.equal(json(["ticket", "wait", "F001", "Which?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--option", "A - a", "--option", "B - b", "--recommend", "C - the test recommends this choice"], { cwd: dir }).code, 2);
});

test("F128: Yes closes the wait with the yes text", () => {
  const dir = project();
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  yesWait(dir, "F001");
  json(["questions"], { cwd: dir });
  const r = answer(dir, [["### Q1. Pilot network: May I remove the port rule on pilot? (line 5)", "Yes"]]);
  assert.deepEqual(r.data.applied.map((a) => [a.item, a.answer, a.effect]), [["F001", "yes: I remove the rule and test the route", "yes"]]);
  const t = ticketText(dir, "F001");
  assert.match(t, /^answer: yes: I remove the rule and test the route$/m);
  assert.match(t, /^waiting-on:$/m);
  assert.match(t, /^yes:$/m);
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F001");
});

test("F128: No on a ticket with no work cancels it with the reason and names each ticket that it blocks", () => {
  const dir = project();
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  json(["ticket", "new", "Route test", "--blocked-by", "F001"], { cwd: dir });
  yesWait(dir, "F001");
  json(["questions"], { cwd: dir });
  const r = answer(dir, [["### Q1. Pilot network: May I remove the port rule on pilot? (line 5)", "No"]]);
  const a = r.data.applied[0];
  assert.deepEqual([a.answer, a.cancelled, a.dependents], ["no: the rule stays", true, ["F002"]]);
  const file = fs.readdirSync(path.join(dir, ".factory/tickets/cancelled")).find((f) => f.startsWith("F001"));
  const t = read(dir, `.factory/tickets/cancelled/${file}`);
  assert.match(t, /- the user said no on \d{4}-\d{2}-\d{2}: May I remove the port rule on pilot\?/);
  assert.match(t, /^said-no: \d{4}-\d{2}-\d{2} - May I remove the port rule on pilot\?$/m);
  const human = (() => {
    const dir2 = project();
    json(["ticket", "new", "Pilot network"], { cwd: dir2 });
    json(["ticket", "new", "Route test", "--blocked-by", "F001"], { cwd: dir2 });
    yesWait(dir2, "F001");
    json(["questions"], { cwd: dir2 });
    const feedback = "### Q1. Pilot network: May I remove the port rule on pilot? (line 5)\nAnswer: No\n";
    fs.writeFileSync(path.join(dir2, "r.json"), JSON.stringify({ decision: "annotated", feedback: withRefs(dir2, feedback) }));
    return spawnText(dir2, ["questions", "--apply", "r.json"]);
  })();
  assert.match(human, /no: the rule stays\. The ticket is cancelled\. It blocks F002: cancel or change each one\./);
});

const spawnText = (dir, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(env) }).stdout;

test("F128: No on a ticket with work keeps it, next says one time to finish without the step, and a new wait warns", () => {
  const dir = project();
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  json(["start", "F001"], { cwd: dir });
  yesWait(dir, "F001");
  json(["questions"], { cwd: dir });
  const r = answer(dir, [["### Q1. Pilot network: May I remove the port rule on pilot? (line 5)", "No"]]);
  assert.equal(r.data.applied[0].cancelled, false);
  assert.match(ticketText(dir, "F001"), /^said-no: .* - May I remove the port rule on pilot\?$/m);
  assert.ok(fs.existsSync(path.join(dir, ".factory/tickets/in-progress")) && fs.readdirSync(path.join(dir, ".factory/tickets/in-progress")).some((f) => f.startsWith("F001")));
  const peek = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(peek.saidNo[0].item, "F001");
  const first = spawnText(dir, ["next"]);
  assert.match(first, /The user said no to "May I remove the port rule on pilot\?"\. Finish F001 without that step, or cancel it: \.\/factory ticket move F001 cancelled\./);
  assert.doesNotMatch(spawnText(dir, ["next"]), /The user said no/, "said one time");
  const again = yesWait(dir, "F001");
  assert.match(again.data.warning, /the user said no on \d{4}-\d{2}-\d{2} to: May I remove the port rule on pilot\?\. Do not ask the same thing again/);
});

test("F128: No on a todo ticket with a commit keeps it", () => {
  const dir = project();
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  const git = gitRepo(dir);
  fs.writeFileSync(path.join(dir, "a.txt"), "x");
  git("add", "a.txt");
  git("commit", "-qm", "F001: first part");
  yesWait(dir, "F001");
  json(["questions"], { cwd: dir });
  const r = answer(dir, [["### Q1. Pilot network: May I remove the port rule on pilot? (line 5)", "No"]]);
  assert.equal(r.data.applied[0].cancelled, false);
});

test("F128: Not yet parks the ticket: no card, next skips it, status lists it, goal done ignores it, unpark brings the card back", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/milestones/M01-x.md"), "---\nid: M01\ntitle: X\n---\n\n## Goal\n\nx\n");
  json(["ticket", "new", "Pilot network", "--milestone", "M01"], { cwd: dir });
  json(["ticket", "new", "Footer", "--milestone", "M01"], { cwd: dir });
  yesWait(dir, "F001");
  json(["questions"], { cwd: dir });
  const r = answer(dir, [["### Q1. Pilot network: May I remove the port rule on pilot? (line 5)", "Not yet"]]);
  assert.equal(r.data.applied[0].parked, true);
  const t = ticketText(dir, "F001");
  assert.match(t, /^parked: \d{4}-/m);
  assert.match(t, /^parked-waiting-on: May I remove the port rule on pilot\? - default: the rule stays$/m);
  assert.match(t, /^parked-yes: I remove the rule and test the route$/m);
  assert.match(t, /^waiting-on:$/m);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 0);
  assert.equal(json(["next", "--peek"], { cwd: dir }).data.item, "F002");
  const s = json(["status"], { cwd: dir }).data;
  assert.deepEqual(s.parked.map((p) => [p.item, p.title, p.question, p.blocker]), [["F001", "Pilot network", "May I remove the port rule on pilot?", null]]);
  assert.ok(Date.parse(s.parked[0].since) > 0);
  // With F002 done, only the parked ticket is left: next stops, the stop hook allows, goal done passes.
  json(["start", "F002", "--json"], { cwd: dir, env: { FACTORY_SESSION: "test" } });
  json(["done", "F002"], { cwd: dir, env: { FACTORY_SESSION: "test" } });
  const stop = json(["next", "--peek"], { cwd: dir }).data;
  assert.equal(stop.action, "stop");
  assert.deepEqual(stop.parked, ["F001"]);
  json(["report", "the footer", "The footer is built"], { cwd: dir });
  assert.equal(hook(dir)?.decision, undefined, "the parked ticket is no open work for the stop hook");
  assert.equal(json(["goal", "done", "the footer"], { cwd: dir, env: { FACTORY_SESSION: "test" } }).code, 0);
  // A new wait on a parked ticket is refused.
  assert.equal(yesWait(dir, "F001").data.error.code, "parked");
  // The 3 day rule does not touch a parked ticket.
  assert.deepEqual(json(["status"], { cwd: dir, env: { FACTORY_NOW: new Date(Date.now() + 5 * DAY * 60_000).toISOString() } }).data.decided, []);
  const back = json(["ticket", "unpark", "F001"], { cwd: dir });
  assert.equal(back.code, 0);
  const u = ticketText(dir, "F001");
  assert.match(u, /^waiting-on: May I remove the port rule on pilot\? - default: the rule stays$/m);
  assert.match(u, /^yes: I remove the rule and test the route$/m);
  assert.doesNotMatch(u, /^parked/m);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 1);
  assert.equal(json(["ticket", "unpark", "F001"], { cwd: dir }).data.error.code, "not-parked");
});

test("F128: Not yet on a question with no ticket parks it; ask --unpark brings it back", () => {
  const dir = project();
  json(["ask", "May I send the launch mail? - default: no mail goes out", "--needs", "no-undo", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "the mail goes to 40 people"], { cwd: dir });
  json(["questions"], { cwd: dir });
  const r = answer(dir, [["### Q1. No undo: May I send the launch mail? (line 5)", "Not yet"]]);
  assert.equal(r.data.applied[0].parked, true);
  assert.ok(state(dir).questions[0].parked);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 0);
  assert.deepEqual(json(["status"], { cwd: dir }).data.parked.map((p) => p.item), ["Q1"]);
  assert.equal(json(["ask", "--unpark", "1"], { cwd: dir }).code, 0);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 1);
});

test("F128 F152: with no answer for 3 days a yes-no card stays open for the user; nothing is decided and nothing is cancelled", () => {
  const dir = project();
  const ago = new Date(Date.now() - 4 * DAY * 60_000).toISOString();
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  json(["ticket", "wait", "F001", "May I give the app the admin role? - default: the app keeps its role", "--needs", "access", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "the app gets the admin role"], { cwd: dir, env: { FACTORY_NOW: ago } });
  const s = json(["status"], { cwd: dir }).data;
  assert.deepEqual(s.decided, []);
  assert.ok(s.waiting.some((w) => w.item === "F001"));
  assert.match(ticketText(dir, "F001"), /^waiting-on: May I give the app the admin role\? - default: the app keeps its role$/m);
  assert.doesNotMatch(ticketText(dir, "F001"), /^owner: user$/m);
  assert.ok(fs.readdirSync(path.join(dir, ".factory/tickets/todo")).some((f) => f.startsWith("F001")), "not cancelled");
});

test("F128: --needs other needs --why; the card says it is outside the 7 reasons, and status counts it", () => {
  const dir = project();
  json(["ticket", "new", "Red team"], { cwd: dir });
  const no = json(["ticket", "wait", "F001", "Do you start the red-team review?", "--needs", "other", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I wait for its report"], { cwd: dir });
  assert.equal(no.data.error.code, "needs-why");
  const ok = json(["ticket", "wait", "F001", "Do you start the red-team review?", "--needs", "other", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--why", "a rule says only the user starts it", "--yes", "I wait for its report"], { cwd: dir });
  assert.equal(ok.code, 0);
  assert.match(ticketText(dir, "F001"), /^why: a rule says only the user starts it$/m);
  json(["questions"], { cwd: dir });
  assert.match(read(dir, ".factory/plans/questions.md"), /\n\n\*\*Why this needs you:\*\* a reason outside the usual ones - a rule says only the user starts it\n\n/);
  assert.equal(json(["status"], { cwd: dir }).data.questions.other, 1);
  assert.equal(json(["ask", "Which?", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--why", "x", "--yes", "y"], { cwd: dir }).code, 2, "--why goes only with other");
});

test("F128: an old card with no choices shows No and Not yet and tells the user to type in Other; the same question again gives it real choices and keeps its time", () => {
  const dir = project();
  json(["ticket", "new", "Links"], { cwd: dir });
  const since = "2026-11-01T10:00:00.000Z";
  const file = path.join(dir, ".factory/tickets/todo", fs.readdirSync(path.join(dir, ".factory/tickets/todo")).find((f) => f.startsWith("F001")));
  fs.writeFileSync(file, read(dir, path.relative(dir, file)).replace(/^waiting-on:.*$/m, `waiting-on: Which domain do app links use? - default: Keep the sslip.io links\nneeds: no-undo\nwaiting-since: ${since}`));
  const q = json(["questions"], { cwd: dir, env: { FACTORY_NOW: "2026-11-02T10:00:00.000Z" } });
  assert.equal(q.code, 0);
  const page = read(dir, ".factory/plans/questions.md");
  assert.match(page, /:::question\n\[[a-z0-9]{4}\] Which domain do app links use\?\n\nThis card is old and has no choices from the agent\. Type your answer in Other\.\n\n\*\*About:\*\* Links\n\n/);
  assert.match(page, /- \[ \] No - Keep the sslip\.io links\n- \[ \] Not yet - this ticket is parked until you open it\n\n:::/);
  assert.doesNotMatch(page, /Take the default|I answer in the box|Recommended/);
  // No on an old card is the answer no.
  const r = answer(dir, [["### Q1. Links: Which domain do app links use? (line 5)", "No"]]);
  assert.deepEqual([r.data.applied[0].answer, r.data.applied[0].effect], ["no: Keep the sslip.io links", "no"]);
  // Rewrite: the same question again with real choices keeps waiting-since.
  json(["ticket", "new", "Links again"], { cwd: dir });
  const file2 = path.join(dir, ".factory/tickets/todo", fs.readdirSync(path.join(dir, ".factory/tickets/todo")).find((f) => f.startsWith("F002")));
  fs.writeFileSync(file2, fs.readFileSync(file2, "utf8").replace(/^waiting-on:.*$/m, `waiting-on: Which domain do app links use? - default: Keep the sslip.io links\nneeds: no-undo\nwaiting-since: ${since}`));
  const w = json(["ticket", "wait", "F002", "Which domain do app links use? - default: Keep the sslip.io links", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--option", "Keep the sslip.io links - no work", "--option", "app.example.com - a DNS record", "--recommend", "app.example.com - the test recommends this choice"], { cwd: dir, env: { FACTORY_NOW: "2026-11-02T10:00:00.000Z" } });
  assert.equal(w.code, 0);
  assert.ok(ticketText(dir, "F002").includes(`\nwaiting-since: ${since}\n`));
});
