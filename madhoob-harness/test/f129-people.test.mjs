// F129: people and permissions in the project rules, a blocker that parks with no card, one
// group card for each blocker, a check of old cards before the page, and the old work of a
// changed decision.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLI, cleanEnv, hook, json, project, ticketText } from "./_stop-hook-helpers.mjs";
import { withRefs } from "./_question-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASIC = path.resolve(HERE, "../templates/basic");
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const text = (dir, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(env) });
const today = new Date().toISOString().slice(0, 10);
const DAY = 1440 * 60_000;

const wait = (dir, id, question, blocker, env = {}) =>
  json(["ticket", "wait", id, `${question} - default: I wait`, "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they do it", "--blocker", blocker], { cwd: dir, env });

test("F129: the project rules template has People and Permissions, and people lists and sets a person", () => {
  const rules = read(BASIC, ".factory/project.md");
  assert.match(rules, /^## People$/m);
  assert.match(rules, /^- <name>: <what they own> - <state>, <date>$/m);
  assert.match(rules, /^## Permissions$/m);
  assert.match(rules, /read-only steps are free, each change is a question/);
  const dir = project();
  const empty = json(["people"], { cwd: dir }).data;
  assert.deepEqual([empty.people, empty.permissions], [[], []]);
  const r = json(["people", "set", "Beyon IT", "the domains and the DNS", "--state", "not-yet"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.equal(r.data.person.line, `- Beyon IT: the domains and the DNS - not yet, ${today}`);
  const file = read(dir, ".factory/project.md");
  assert.ok(file.includes(`## People\n`) && file.includes(`- Beyon IT: the domains and the DNS - not yet, ${today}`));
  assert.doesNotMatch(file, /^- <name>/m, "the example line leaves");
  // A second set replaces the line and keeps what they own.
  json(["people", "set", "beyon it", "--state", "available"], { cwd: dir });
  assert.deepEqual(json(["people"], { cwd: dir }).data.people, [{ name: "Beyon IT", owns: "the domains and the DNS", state: "available", date: today }]);
  assert.equal((read(dir, ".factory/project.md").match(/Beyon IT/g) || []).length, 1);
  assert.equal(json(["people", "set", "Vivid", "--state", "maybe"], { cwd: dir }).code, 2);
  assert.equal(json(["people", "set", "Vivid", "--state", "no"], { cwd: dir }).code, 2, "a new person needs what they own");
  // A project with no People part gets one.
  fs.writeFileSync(path.join(dir, ".factory/project.md"), "# Project rules\n\nMine.\n");
  json(["people", "set", "Vivid", "the legal texts", "--state", "no"], { cwd: dir });
  assert.equal(read(dir, ".factory/project.md"), `# Project rules\n\nMine.\n\n## People\n\n- Vivid: the legal texts - no, ${today}\n`);
  assert.match(text(dir, ["help", "people"]).stdout, /factory people \[list\] \| set "<name>" "<what they own>" --state available\|not-yet\|no/);
});

test("F129: a blocker in state not yet parks the ticket at once with no card; no refuses; unknown gives a card", () => {
  const dir = project();
  json(["ticket", "new", "Custom domain"], { cwd: dir });
  json(["ticket", "new", "Cost tags"], { cwd: dir });
  json(["ticket", "new", "Legal page"], { cwd: dir });
  json(["people", "set", "Beyon IT", "the domains", "--state", "not-yet"], { cwd: dir });
  json(["people", "set", "Vivid", "the legal texts", "--state", "no"], { cwd: dir });
  const human = text(dir, ["ticket", "wait", "F001", "Can IT add the DNS record? - default: I wait", "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they add it", "--blocker", "beyon it"]);
  assert.equal(human.status, 0);
  assert.equal(human.stdout.trim(), `F001 is parked with no card: the project rules say "Beyon IT: not yet" (${today}). ./factory ticket unpark F001 brings it back.`);
  const t = ticketText(dir, "F001");
  assert.match(t, /^parked: /m);
  assert.match(t, /^parked-blocker: Beyon IT$/m);
  assert.match(t, /^waiting-on:$/m);
  assert.equal(json(["questions"], { cwd: dir }).data.open, 0);
  const no = wait(dir, "F003", "Can Vivid write the legal text?", "Vivid");
  assert.equal(no.code, 2);
  assert.equal(no.data.error.code, "blocker-no");
  assert.match(no.data.error.message, /Do not ask\. Cancel the ticket .* or change the design/);
  const card = wait(dir, "F002", "Can the org admin add cost tags?", "the AWS org admin");
  assert.equal(card.code, 0);
  assert.equal(card.data.blocker, "the AWS org admin");
  assert.match(ticketText(dir, "F002"), /^blocker: the AWS org admin$/m);
  // ask --blocker parks too.
  const asked = json(["ask", "Can IT open the firewall? - default: I wait", "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they open it", "--blocker", "Beyon IT"], { cwd: dir });
  assert.equal(asked.data.parked, true);
  assert.equal(json(["status"], { cwd: dir }).data.parked.length, 2);
});

const GROUP = (n) => `### Q1. Beyon IT: ${n} tickets wait (line 5)`;

test("F129: cards that share a blocker get one group card first; a group answer parks each member with no own answer and sets the blocker", () => {
  const dir = project();
  json(["ticket", "new", "Custom domain"], { cwd: dir });
  json(["ticket", "new", "Mail domain"], { cwd: dir });
  json(["ticket", "new", "Firewall"], { cwd: dir });
  json(["ticket", "new", "Sign in"], { cwd: dir });
  wait(dir, "F001", "Can IT add the DNS record?", "Beyon IT");
  wait(dir, "F002", "Can IT add the MX record?", "Beyon IT");
  wait(dir, "F003", "Can IT open the port?", "beyon it");
  json(["ticket", "wait", "F004", "Which sign-in? - default: email", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Email - the test recommends this choice", "--option", "Email - a link by mail", "--option", "Google - one click"], { cwd: dir });
  const q = json(["questions"], { cwd: dir }).data;
  assert.equal(q.open, 4, "a group card is not a question");
  assert.deepEqual(q.groups, [{ n: 1, blocker: "Beyon IT", items: ["F001", "F002", "F003"] }]);
  const page = read(dir, ".factory/plans/questions.md");
  assert.match(page, /^4 questions wait for you\.$/m);
  assert.match(
    page,
    /:::question\n\[[a-z0-9]{4}\] Beyon IT: 3 tickets wait\n\nThe tickets: Custom domain; Mail domain; Firewall\.\n\n- \[ \] Not yet for all - parks 3 tickets and records Beyon IT as not yet\n- \[ \] No for all - each card gets the answer no, and Beyon IT is recorded as no\n- \[ \] I answer them one by one below\n\n:::\n\n:::question\n\[[a-z0-9]{4}\] Can IT add the DNS record\?\n\n\*\*About:\*\* Custom domain\n/,
  );
  // F003 has its own answer: it wins over the group answer.
  const feedback = [GROUP(3), "Answer: Not yet for all", "", "### Q4. Firewall: Can IT open the port? (line 30)", "Answer: Yes", ""].join("\n");
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify({ decision: "annotated", feedback: withRefs(dir, feedback) }));
  const r = json(["questions", "--apply", "r.json"], { cwd: dir }).data;
  assert.deepEqual(r.applied.map((a) => [a.item, a.effect]).sort(), [["F001", "park"], ["F002", "park"], ["F003", "yes"]]);
  assert.deepEqual(r.people, [{ name: "Beyon IT", state: "not yet" }]);
  assert.match(ticketText(dir, "F001"), /^parked: /m);
  assert.match(ticketText(dir, "F003"), /^answer: yes: they do it$/m);
  assert.match(read(dir, ".factory/project.md"), new RegExp(`^- Beyon IT: Custom domain, Mail domain, Firewall - not yet, ${today}$`, "m"));
  // The next wait on Beyon IT parks at once.
  json(["ticket", "new", "Proxy"], { cwd: dir });
  assert.equal(wait(dir, "F005", "Can IT add the proxy?", "Beyon IT").data.parked !== undefined, true);
});

test("F129: No for all cancels each member with no work and records the blocker as no", () => {
  const dir = project();
  json(["ticket", "new", "Custom domain"], { cwd: dir });
  json(["ticket", "new", "Mail domain"], { cwd: dir });
  wait(dir, "F001", "Can IT add the DNS record?", "Beyon IT");
  wait(dir, "F002", "Can IT add the MX record?", "Beyon IT");
  json(["questions"], { cwd: dir });
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify({ decision: "annotated", feedback: withRefs(dir, `${GROUP(2)}\nAnswer: No for all\n`) }));
  const r = json(["questions", "--apply", "r.json"], { cwd: dir }).data;
  assert.deepEqual(r.applied.map((a) => [a.item, a.cancelled]), [["F001", true], ["F002", true]]);
  assert.equal(json(["people"], { cwd: dir }).data.people[0].state, "no");
});

test("F129: before the page is ready, the stop gives one push to check each card older than 7 days; recheck keeps it", () => {
  const dir = project();
  const old = new Date(Date.now() - 9 * DAY).toISOString();
  // With the 3 day rule on, a card with a default is decided before it is 7 days old.
  fs.appendFileSync(path.join(dir, ".factory/config"), "\nquestion-default-after: off\n");
  json(["ticket", "new", "Custom domain"], { cwd: dir });
  json(["ticket", "wait", "F001", "Can IT add the DNS record? - default: I wait", "--needs", "people", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "they add it"], { cwd: dir, env: { FACTORY_NOW: old } });
  json(["ask", "Which logo? - default: the old logo", "--needs", "look", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Old - the test recommends this choice", "--option", "Old - no work", "--option", "New - a day of work"], { cwd: dir, env: { FACTORY_NOW: old } });
  const q = json(["questions"], { cwd: dir }).data;
  assert.deepEqual(q.stale.map((s) => [s.item, s.keep, s.close]).sort(), [
    ["F001", './factory ticket recheck F001 "<what you checked>"', "./factory ticket wait F001 --clear"],
    ["Q1", './factory ask --recheck 1 "<what you checked>"', "./factory ask --clear 1"],
  ]);
  const first = hook(dir);
  assert.equal(first?.decision, "block");
  assert.match(first.reason, /^These cards are older than 7 days\. Before the user reads them, check each one against the board and the memory/);
  assert.match(first.reason, /keep: \.\/factory ticket recheck F001 "<what you checked>"/);
  assert.match(first.reason, /keep: \.\/factory ask --recheck 1 "<what you checked>"/);
  assert.notEqual(JSON.parse(read(dir, ".factory/state/questions.json")).ready, true, "the page is not ready before the check");
  // The same cards do not push again: the next stop marks the page ready.
  const second = hook(dir);
  assert.notEqual(second?.reason?.startsWith("These cards are older"), true);
  // recheck keeps a card for 7 days.
  const kept = json(["ticket", "recheck", "F001", "IT still has no date for the DNS record"], { cwd: dir });
  assert.equal(kept.code, 0);
  assert.match(ticketText(dir, "F001"), /^rechecked: \d{4}-/m);
  assert.match(ticketText(dir, "F001"), /checked again: IT still has no date for the DNS record/);
  assert.equal(json(["ask", "--recheck", "1", "the logo is still open"], { cwd: dir }).code, 0);
  assert.deepEqual(json(["questions"], { cwd: dir }).data.stale, []);
  assert.equal(json(["ticket", "recheck", "F001"], { cwd: dir }).code, 2);
});

test("F129: memory supersede and retire print each open ticket and question that names the old decision", () => {
  const dir = project();
  const d = json(["memory", "add", "Tests run on the dev box", "All tests run remotely."], { cwd: dir }).data.id;
  const d2 = json(["memory", "add", "Ship from main", "Release from main."], { cwd: dir }).data.id;
  json(["ticket", "new", `Move the CI job (see ${d})`], { cwd: dir });
  json(["ticket", "new", "Footer"], { cwd: dir });
  json(["ask", `Do we keep ${d2} for the hotfix? - default: yes`, "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "Keep - the test recommends this choice", "--option", "Keep - main only", "--option", "Branch - a hotfix branch"], { cwd: dir });
  const s = json(["memory", "supersede", d, "Tests run in CI", "All tests run in CI."], { cwd: dir }).data;
  assert.deepEqual(s.naming.map((x) => x.item), ["F001"]);
  assert.match(s.namingHint, new RegExp(`name ${d}\\. Check each one against the change: cancel it or update it\\. Nothing changed by itself\\.`));
  const r = text(dir, ["memory", "retire", d2, "we ship from tags now"]).stdout;
  assert.match(r, /Q1\s+question\s+Do we keep/);
  assert.match(r, /cancel it or update it/);
  assert.match(ticketText(dir, "F001"), /^title: Move the CI job/m, "nothing changed");
});

test("F129: the skills hold the fixed part for what a goal needs from outside, and a hand test is not a question", () => {
  const grill = read(BASIC, ".claude/skills/grilling/SKILL.md");
  assert.match(grill, /What this goal needs from outside/);
  assert.match(grill, /:::question-multi/);
  assert.match(grill, /Do not start it/);
  assert.match(grill, /factory people set/);
  assert.match(grill, /A hand test is not a question/);
  const cli = read(BASIC, ".claude/skills/harness-cli/SKILL.md");
  for (const s of ["--yes", "--recommend", "--blocker", "ticket unpark", "ticket recheck", "factory people", "--needs other", "A hand test is not a question"]) assert.ok(cli.includes(s), s);
  const review = read(BASIC, ".claude/skills/session-review/SKILL.md");
  assert.match(review, /outside the 7 reasons/);
});
