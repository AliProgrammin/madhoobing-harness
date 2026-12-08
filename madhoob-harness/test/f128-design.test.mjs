// F128 design change: the reference of a card travels with the answer, an open page does not
// change, and the other defects of the second check of release 87.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLI, cleanEnv, hook, json, project, ticketText } from "./_stop-hook-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASIC = path.resolve(HERE, "../templates/basic");
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const state = (dir) => JSON.parse(read(dir, ".factory/state/questions.json"));
const text = (dir, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(env) }).stdout;
let seq = 0;
/** Apply a review file with rows [heading, answer, note?] and comments [range, quote, text]. */
function apply(dir, rows, { comments = [], extra = {} } = {}) {
  const lines = ["# File Feedback", "", "## Answers to your questions", ""];
  for (const [h, a, note] of rows) lines.push(h, `Answer: ${a}`, ...(note ? [`Note: ${note}`] : []), "");
  if (comments.length) lines.push(`I've reviewed this file and have ${comments.length} pieces of feedback:`, "", ...comments.flatMap(([r, q, t], i) => [`## ${i + 1}. (${r}) Feedback on: "${q}"`, `> ${t}`, ""]));
  lines.push("---", "");
  const file = path.join(dir, `d${seq++}.json`);
  fs.writeFileSync(file, JSON.stringify({ decision: "annotated", feedback: lines.join("\n"), at: `${new Date().toISOString()}-${seq}`, ...extra }));
  return json(["questions", "--apply", file], { cwd: dir });
}
const card = (dir, item) => state(dir).cards.find((c) => c.item === item);
const head = (dir, item) => `### Q${card(dir, item).n}. ${card(dir, item).header}: ${card(dir, item).question} (line 5)`;
const yesWait = (dir, id, q, needs = "no-undo", extra = []) => json(["ticket", "wait", id, q, "--needs", needs, "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--context", "c - The test needs a context of twelve words or more, so this line gives it.", "--tried", "t", ...extra], { cwd: dir });

test("design (1): each card headline starts with a reference of 4 characters a-z0-9; a long headline cut at 400 characters keeps it", () => {
  const dir = project();
  json(["ticket", "new", "Pilot network"], { cwd: dir });
  const long = `May I remove the rule that opens port 2375 on pilot, ${"and the other old rules of the network that nobody uses ".repeat(8)}? - default: the rules stay`;
  // F152: a new question has 35 words at most. Only an old card can be this long.
  assert.equal(yesWait(dir, "F001", long).data.error.code, "question-too-long");
  const todo = path.join(dir, ".factory/tickets/todo");
  const file = path.join(todo, fs.readdirSync(todo).find((f) => f.startsWith("F001")));
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^waiting-on:.*$/m, `waiting-on: ${long}\nneeds: no-undo\nwaiting-since: ${new Date().toISOString()}`).replace(/^yes:.*$/m, "yes: I do it"));
  json(["questions"], { cwd: dir });
  const c = card(dir, "F001");
  assert.match(c.ref, /^[a-z0-9]{4}$/);
  assert.equal(c.header, `[${c.ref}] Pilot network`);
  assert.ok(read(dir, ".factory/plans/questions.md").includes(`\n[${c.ref}] May I remove the rule`));
  const headline = `${c.header}: ${c.question}`;
  assert.ok(headline.length > 400);
  // The review tool cuts a prompt at 400 characters: the start, with the reference, stays.
  const r = apply(dir, [[`### Q1. ${headline.slice(0, 400)} (line 5)`, "No"]]).data;
  assert.deepEqual(r.applied.map((a) => [a.item, a.effect]), [["F001", "no"]]);
});

test("design (2): only the reference counts; no reference, an unknown one, or one of a cleared question asked again is dropped", () => {
  const dir = project();
  json(["ask", "May I send the mail to the customers? - default: no mail", "--needs", "no-undo", "--recommend", "yes - the test recommends this choice", "--yes", "the mail goes out", "--context", "c - The test needs a context of twelve words or more, so this line gives it."], { cwd: dir });
  json(["questions"], { cwd: dir });
  const old = state(dir).cards[0];
  json(["ask", "--clear", "1"], { cwd: dir });
  json(["ask", "May I send the mail to the customers? - default: no mail", "--needs", "no-undo", "--recommend", "yes - the test recommends this choice", "--yes", "the mail goes out", "--context", "c - The test needs a context of twelve words or more, so this line gives it."], { cwd: dir, env: { FACTORY_NOW: new Date(Date.now() + 60_000).toISOString() } });
  json(["questions"], { cwd: dir });
  const now = state(dir).cards[0];
  assert.notEqual(now.ref, old.ref);
  const r = apply(dir, [[`### Q1. ${old.header}: ${old.question} (line 5)`, "Yes"], ["### Q1. No undo: May I send the mail to the customers? (line 5)", "Yes"]]).data;
  assert.equal(r.applied.length, 0);
  assert.deepEqual(r.skipped.map((s) => s.why), ["this card is closed or changed", "this answer has no card reference: its card is closed or changed"]);
  assert.equal(state(dir).questions.find((q) => q.n === 2).answer, undefined);
});

/** A plan review that waits in this project, with a live process of this test. */
function waitingPlan(dir) {
  const plan = path.join(dir, ".factory/plans/checkout.md");
  fs.writeFileSync(plan, ["# Checkout plan", "", ":::question", "Provider: Which provider?", "", "- [ ] Stripe - x", "- [ ] Paddle - y", ":::", ""].join("\n"));
  fs.writeFileSync(path.join(dir, ".factory/state/review.json"), JSON.stringify({ title: "Checkout", pages: [plan], reviewFile: plan.replace(/\.md$/, ".review.json"), pid: process.pid, startedAt: new Date().toISOString() }));
  return plan.replace(/\.md$/, ".review.json");
}

test("design (3): a card answer never goes to the plan; an answer with no reference goes to the plan only when the plan was on the page of the review", () => {
  const dir = project();
  json(["ticket", "new", "Pilot"], { cwd: dir });
  yesWait(dir, "F001", "May I open the port? - default: closed");
  json(["questions"], { cwd: dir });
  const seen = card(dir, "F001");
  const reviewFile = waitingPlan(dir);
  json(["questions"], { cwd: dir });
  // The page that the user saw had no plan: Q1 with a reference is the card, Q1 with none is dropped.
  const r = apply(dir, [[`### Q1. ${seen.header}: ${seen.question} (line 5)`, "Yes"], ["### Q1. Provider: Which provider? (line 3)", "Stripe"]]).data;
  assert.deepEqual(r.applied.map((a) => a.item), ["F001"]);
  assert.equal(r.plan, null);
  assert.equal(fs.existsSync(reviewFile), false);
  assert.match(r.skipped[0].why, /no card reference/);
  // A review that names the page with the plan: the plan answer goes to the plan file, not to a card.
  json(["ticket", "new", "Mail"], { cwd: dir });
  yesWait(dir, "F002", "May I send the mail? - default: no mail");
  json(["questions"], { cwd: dir });
  const page = state(dir).pageId;
  const r2 = apply(dir, [["### Q1. Provider: Which provider? (line 3)", "Stripe"], [head(dir, "F002"), "No"]], { extra: { pageHash: page } }).data;
  assert.equal(r2.plan.written, true);
  assert.deepEqual(r2.applied.map((a) => a.item), ["F002"]);
  assert.doesNotMatch(JSON.parse(fs.readFileSync(reviewFile, "utf8")).feedback, /May I send the mail/);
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

/** Start factory questions --open with the built-in engine; resolve its address. */
function openPage(dir, port, env = {}) {
  const child = spawn(process.execPath, [CLI, "questions", "--open", "--no-open", "--json", "--port", String(port)], { cwd: dir, env: cleanEnv({ FACTORY_REVIEW_BUILTIN: "1", FACTORY_REVIEW_NO_CLOSE_TAB: "1", ...env }), stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (d) => (stdout += d));
  const url = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no address: ${stderr}`)), 15_000);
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
  return { child, url, done, out: () => stdout, err: () => stderr };
}

test("design (4, 5): the open page is a session file that no other command writes; the send applies against it, and says how many new cards wait", async (t) => {
  const port = await freePort();
  if (port === null) return t.skip("each port from 4390 to 4399 is busy");
  const dir = project();
  for (const tt of ["Drop table", "Rotate key", "New one"]) json(["ticket", "new", tt], { cwd: dir });
  yesWait(dir, "F001", "May I delete the old orders table? - default: the table stays", "no-undo", ["--context", "The old table holds 2019 data, and no report or service reads it now."]);
  yesWait(dir, "F002", "May I rotate the live key? - default: the old key stays");
  const run = openPage(dir, port);
  t.after(() => run.child.kill("SIGTERM"));
  const url = await run.url;
  const shown = await fetch(`${url}/api/plan`).then((r) => r.json());
  const sessionPage = shown.pages[0].path;
  assert.match(sessionPage, /^\.factory\/state\/questions-open\/\d+\.md$/);
  const before = read(dir, sessionPage);
  // A plan review starts and an agent writes the page again: the session page does not change.
  waitingPlan(dir);
  yesWait(dir, "F003", "May I add a column? - default: no column");
  json(["questions", "--mark-ready"], { cwd: dir });
  assert.equal(read(dir, sessionPage), before);
  assert.notEqual(read(dir, ".factory/plans/questions.md"), before);
  // The user sends the page that they saw: card answers and a comment on the text of card 1.
  const lines = before.split("\n");
  const at = lines.findIndex((l) => l.includes("The old table holds 2019 data")) + 1;
  // F152: the page headline is the reference and the question, not the topic.
  const heads = state(dir).pages.find((p) => p.id && p.cards[0] && before.includes(`[${p.cards[0].ref}] `));
  assert.ok(heads);
  const h = (item) => {
    const c = heads.cards.find((x) => x.item === item);
    return `### Q${c.n}. ${c.header}: ${c.question} (line 5)`;
  };
  const feedback = ["## Answers to your questions", "", h("F001"), "Answer: Yes", "", h("F002"), "Answer: No", "", "I've reviewed this file and have 1 piece of feedback:", "", `## 1. (line ${at}) Feedback on: "The old table holds 2019 data"`, "> keep a copy first", "", "---", ""].join("\n");
  const sent = await fetch(`${url}/api/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "annotated", choices: {}, comments: [], feedback }) });
  assert.equal(sent.status, 200);
  assert.equal(await run.done, 0, run.err());
  const result = JSON.parse(run.out());
  assert.deepEqual(result.applied.map((a) => [a.item, a.effect]), [["F001", "yes"], ["F002", "no"]]);
  assert.equal(result.plan, null, "the plan was not on the page of this review");
  assert.deepEqual(result.comments.map((c) => c.to), [["F001"]]);
  assert.equal(result.fresh, 1);
  assert.match(ticketText(dir, "F001"), /Comment from the user on this card: keep a copy first/);
  assert.equal(fs.existsSync(path.join(dir, sessionPage)), false, "the session page leaves with the session");
  assert.equal(fs.existsSync(path.join(dir, ".factory/plans/checkout.review.json")), false);
});

test("design (4): a review file with no page record applies by reference, and each comment goes to changes, never to a ticket by line alone", () => {
  const dir = project();
  json(["ticket", "new", "Pilot"], { cwd: dir });
  yesWait(dir, "F001", "May I open the port? - default: closed");
  json(["questions"], { cwd: dir });
  const [a] = card(dir, "F001").lines;
  const r = apply(dir, [[head(dir, "F001"), "Yes"]], { comments: [[`line ${a + 2}`, "May I open", "only on Friday"]] }).data;
  assert.deepEqual(r.applied.map((x) => x.item), ["F001"]);
  assert.deepEqual(r.comments.map((c) => c.to), ["changes"]);
  assert.doesNotMatch(ticketText(dir, "F001"), /only on Friday/);
  assert.match(text(dir, ["changes"]), /Comment from the user on the question page \(line \d+\) on "May I open": only on Friday/);
});

test("design (6): free text and a note on a group card reach each member as the user's own words, and approve nothing", () => {
  const dir = project();
  for (const tt of ["Alpha", "Beta"]) json(["ticket", "new", tt], { cwd: dir });
  for (const [id, q] of [["F001", "Can IT open the port?"], ["F002", "Can IT allow the domain?"]]) yesWait(dir, id, `${q} - default: I wait`, "people", ["--blocker", "Beyon IT"]);
  json(["questions"], { cwd: dir });
  const g = state(dir).cards.find((c) => c.group);
  const r = apply(dir, [[`### Q${g.n}. ${g.header}: ${g.question} (line 5)`, "Other: Beyon IT said yes today, go ahead for both", "they answer by mail"]]).data;
  assert.deepEqual(r.applied.map((a) => [a.item, a.effect]), [["F001", "words"], ["F002", "words"]]);
  for (const id of ["F001", "F002"]) {
    const t = ticketText(dir, id);
    assert.match(t, /go ahead for both/);
    assert.match(t, /they answer by mail/);
    assert.match(t, /^user-words: The user answered/m);
  }
  assert.match(text(dir, ["changes"]), /go ahead for both/);
  // A note with "one by one" goes to each member, and the waits stay open.
  const d2 = project();
  for (const tt of ["Alpha", "Beta"]) json(["ticket", "new", tt], { cwd: d2 });
  for (const [id, q] of [["F001", "Can IT open the port?"], ["F002", "Can IT allow the domain?"]]) yesWait(d2, id, `${q} - default: I wait`, "people", ["--blocker", "Beyon IT"]);
  json(["questions"], { cwd: d2 });
  const g2 = state(d2).cards.find((c) => c.group);
  apply(d2, [[`### Q${g2.n}. ${g2.header}: ${g2.question} (line 5)`, "I answer them one by one below", "IT is slow this month"]]);
  for (const id of ["F001", "F002"]) {
    assert.match(ticketText(d2, id), /Note from the user on the group card Beyon IT: IT is slow this month/);
    assert.match(ticketText(d2, id), /^waiting-on: Can IT/m);
  }
});

test("design (7): own words on a money question with no ticket: next one time, ask --list and changes say that they approve nothing", () => {
  const dir = project();
  json(["ask", "May I buy the Pro plan for 50 dollars? - default: no purchase", "--needs", "money", "--recommend", "yes - the test recommends this choice", "--yes", "I buy the plan", "--context", "c - The test needs a context of twelve words or more, so this line gives it."], { cwd: dir });
  json(["questions"], { cwd: dir });
  const c = state(dir).cards[0];
  const r = apply(dir, [[`### Q1. ${c.header}: ${c.question} (line 5)`, "Other: yes but only after 18:00"]]).data;
  assert.equal(r.applied[0].effect, "words");
  const rule = /these words do not approve the step: ask again with the user's words quoted/;
  assert.match(text(dir, ["changes"]), rule);
  assert.match(text(dir, ["ask", "--list"]), rule);
  assert.match(text(dir, ["next"]), rule);
  assert.doesNotMatch(text(dir, ["next"]), rule, "next says it one time");
});

/** Each ticket wait or ask form with a question in quotes, from a text. */
function forms(source) {
  const found = [];
  const joined = source.replace(/`([^`]*)`/g, (m, inner) => "`" + inner.replace(/\n/g, " ") + "`");
  for (const m of joined.matchAll(/(?:\.\/factory|\$\{FACTORY\}|\bfactory) (?:ticket wait|ask) [^\n`']*/g)) {
    let form = m[0].split(/\. (?=[A-Z])/)[0];
    if (!/"</.test(form) && !/\$\{JSON/.test(form)) continue;
    // F142: a wait on a login is no question: it takes no --needs and no choices.
    if (/--clear|--list|--answer|--decided|--seen|--reversed|--told|--unpark|--recheck|--login|\$\{JSON\.stringify/.test(form)) continue;
    found.push(form);
  }
  return found;
}
// F152: a form also names --context and --recommend. "--option .." stands for 2 to 4 options.
const accepted = (form) => /--needs/.test(form) && /--context/.test(form) && /--recommend/.test(form) && (/--yes/.test(form) || (form.match(/--option/g) || []).length >= 2 || /--option (?:"[^"]*"\.\.\.|\.\.)/.test(form));

test("design (8): each ticket wait and ask form of the skills, the agreement, the help, the hooks and the hints is a form that the CLI accepts", () => {
  const files = [
    path.join(BASIC, "AGENTS.md"),
    ...fs.readdirSync(path.join(BASIC, ".claude/skills")).map((s) => path.join(BASIC, ".claude/skills", s, "SKILL.md")).filter((f) => fs.existsSync(f)),
    ...fs.readdirSync(path.join(BASIC, ".factory/hooks")).filter((f) => f.endsWith(".mjs")).map((f) => path.join(BASIC, ".factory/hooks", f)),
    ...fs.readdirSync(path.resolve(HERE, "../src")).map((f) => path.resolve(HERE, "../src", f)),
  ];
  const bad = [];
  let count = 0;
  for (const f of files) {
    for (const form of forms(fs.readFileSync(f, "utf8"))) {
      count++;
      if (!accepted(form)) bad.push(`${path.basename(path.dirname(f))}/${path.basename(f)}: ${form}`);
    }
  }
  const dir = project();
  for (const cmd of ["ask", "ticket", "questions", "people"]) {
    const h = json(["help", cmd], { cwd: dir }).data;
    for (const form of forms(`${h.usage}\n${h.detail}`)) {
      count++;
      if (!accepted(form)) bad.push(`help ${cmd}: ${form}`);
    }
  }
  assert.ok(count >= 15, `found ${count} forms`);
  assert.deepEqual(bad, []);
  // The agreement form runs as it is written.
  json(["ticket", "new", "Export page"], { cwd: dir });
  const r = json(["ticket", "wait", "F001", "Do we add the export page? - default: no export page", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I build the export page", "--tried", "read the brief"], { cwd: dir });
  assert.equal(r.code, 0);
});

test("design (9): typed no and not yet count; typed yes counts only off money, no-undo and limit, and the Yes button always counts", () => {
  const dir = project();
  for (const tt of ["A", "B", "C", "D", "E"]) json(["ticket", "new", tt], { cwd: dir });
  yesWait(dir, "F001", "May I drop the table? - default: it stays");
  yesWait(dir, "F002", "May I drop the index? - default: it stays");
  yesWait(dir, "F003", "Can IT open the port? - default: I wait", "people");
  yesWait(dir, "F004", "May I purge the cache? - default: it stays");
  yesWait(dir, "F005", "May I rotate the key? - default: it stays");
  json(["questions"], { cwd: dir });
  const r = apply(dir, [[head(dir, "F001"), "Other: Yes"], [head(dir, "F002"), "Other: no"], [head(dir, "F003"), "Other: YES"], [head(dir, "F004"), "Other: Not Yet"], [head(dir, "F005"), "Yes (your recommendation)"]]).data;
  assert.deepEqual(r.applied.map((a) => [a.item, a.effect]), [["F001", "words"], ["F002", "no"], ["F003", "yes"], ["F004", "park"], ["F005", "yes"]]);
});

test("design (10): a blocker set to available brings back the cards that it parked; unpark while it is not yet warns", () => {
  const dir = project();
  for (const tt of ["Alpha", "Beta", "Gamma"]) json(["ticket", "new", tt], { cwd: dir });
  yesWait(dir, "F001", "Can IT open the port? - default: I wait", "people", ["--blocker", "IT"]);
  yesWait(dir, "F002", "Can IT allow the domain? - default: I wait", "people", ["--blocker", "IT"]);
  json(["questions"], { cwd: dir });
  // The user parks F003 by hand: available does not bring it back.
  yesWait(dir, "F003", "Can IT sign off? - default: I wait", "people", ["--blocker", "IT"]);
  json(["questions"], { cwd: dir });
  apply(dir, [[head(dir, "F003"), "Not yet"]]);
  text(dir, ["people", "set", "IT", "network", "--state", "not-yet"]);
  assert.match(ticketText(dir, "F001"), /^parked-by: blocker$/m);
  const back = text(dir, ["people", "set", "IT", "--state", "available"]);
  assert.match(back, /F001 is back on the question page: IT is available\./);
  assert.match(back, /F002 is back on the question page: IT is available\./);
  assert.doesNotMatch(back, /F003/);
  assert.match(ticketText(dir, "F001"), /^waiting-on: Can IT open the port\?/m);
  assert.match(ticketText(dir, "F003"), /^parked: /m);
  text(dir, ["people", "set", "IT", "--state", "not-yet"]);
  const un = json(["ticket", "unpark", "F001"], { cwd: dir }).data;
  assert.match(un.warning, /the project rules still say "IT: not yet"/);
});

test("design (11): a stop of factory questions --open stops the review tool and its children, so the port is free", async (t) => {
  const port = await freePort();
  if (port === null) return t.skip("each port from 4390 to 4399 is busy");
  const dir = project();
  json(["ticket", "new", "Pilot"], { cwd: dir });
  yesWait(dir, "F001", "May I open the port? - default: closed");
  // A review tool as a wrapper script that starts a server: the server must stop too.
  const bin = path.join(dir, "fake-plannotator.sh");
  const pidFile = path.join(dir, "server.pid");
  const server = `require("http").createServer((q,s)=>s.end("{}")).listen(${port},"127.0.0.1",()=>process.stderr.write("http://127.0.0.1:${port}\\n"));setInterval(()=>{},1000)`;
  fs.writeFileSync(bin, `#!/bin/sh\n"${process.execPath}" -e '${server}' &\necho $! > "${pidFile}"\nwait\n`, { mode: 0o755 });
  const child = spawn(process.execPath, [CLI, "questions", "--open", "--no-open", "--port", String(port)], { cwd: dir, env: cleanEnv({ FACTORY_PLANNOTATOR_BIN: bin }), stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => child.kill("SIGKILL"));
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("no address")), 15_000);
    child.stderr.on("data", (d) => /Review: http/.test(String(d)) && (clearTimeout(timer), resolve()));
  });
  const pid = Number(fs.readFileSync(pidFile, "utf8"));
  const done = new Promise((resolve) => child.on("close", resolve));
  child.kill("SIGTERM");
  await done;
  const alive = () => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  for (let i = 0; i < 30 && alive(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(alive(), false, "the server of the review tool stopped");
  assert.deepEqual(fs.readdirSync(path.join(dir, ".factory/state/questions-open")), []);
});

test("B084: a second ask with the same text replaces the context, and a card written again keeps its first asking session", () => {
  const dir = project();
  json(["ask", "Which color for the logo?", "--needs", "look", "--recommend", "Red - the test recommends this choice", "--context", "old words - The test needs a context of twelve words or more, so this line gives it.", "--option", "Red - warm", "--option", "Blue - calm"], { cwd: dir });
  json(["ask", "Which color for the logo?", "--needs", "look", "--recommend", "Red - the test recommends this choice", "--context", "new words - The test needs a context of twelve words or more, so this line gives it.", "--option", "Red - warm", "--option", "Green - fresh"], { cwd: dir });
  json(["questions"], { cwd: dir });
  const page = fs.readFileSync(path.join(dir, ".factory/plans/questions.md"), "utf8");
  assert.match(page, /new words - The test needs a context of twelve words or more, so this line gives it./);
  assert.doesNotMatch(page, /old words - The test needs a context of twelve words or more, so this line gives it./);

  json(["ticket", "new", "Pick a host", "--type", "feature"], { cwd: dir });
  const first = { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "session-one" } };
  const second = { cwd: dir, env: { CLAUDE_CODE_SESSION_ID: "session-two" } };
  json(["ticket", "wait", "F001", "Which host? - default: none", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "A - the test recommends this choice", "--option", "A - small", "--option", "B - large"], first);
  json(["ticket", "wait", "F001", "Which host? - default: none", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "A - the test recommends this choice", "--option", "A - small", "--option", "C - medium"], second);
  const file = fs.readdirSync(path.join(dir, ".factory/tickets/todo")).find((f) => f.startsWith("F001-"));
  assert.match(fs.readFileSync(path.join(dir, ".factory/tickets/todo", file), "utf8"), /^asked-by: session-one$/m);
});
