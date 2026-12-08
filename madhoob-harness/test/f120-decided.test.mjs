// F120: a question that the agent can undo (--undo) takes its default after the time limit of
// `default-after:` in .factory/config. Each test sets the clock with FACTORY_NOW.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { cleanEnv, json, project, transcriptOf, WORK_LINE } from "./_stop-hook-helpers.mjs";

const T0 = "2026-12-02T10:00:00.000Z";
const after = (minutes) => new Date(Date.parse(T0) + minutes * 60_000).toISOString();
const S = "sess-a";
const env = (now, session = S) => ({ env: { FACTORY_NOW: now, ...(session ? { FACTORY_SESSION: session } : {}) } });
const cli = (dir, args, now = T0, session = S) => json(args, { cwd: dir, ...env(now, session) });
const text = (dir, args, now = T0, session = S) => {
  try {
    return execFileSync(process.execPath, [path.join(dir, ".factory/cli.mjs"), ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(env(now, session).env) });
  } catch (e) {
    return (e.stdout || "") + (e.stderr || "");
  }
};
const config = (dir, line) => fs.appendFileSync(path.join(dir, ".factory/config"), `\n${line}\n`);
const questions = (dir) => JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/questions.json"), "utf8")).questions;
const events = (dir) => fs.readFileSync(path.join(dir, ".factory/state/attention.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const askLayout = (dir, now = T0) =>
  cli(dir, ["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which layout for the project list?", "--context", "the home screen - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the mock", "--default", "a grid of cards", "--undo", "swap the grid class for the list class"], now);

test("F120: a question with no --undo mark waits with no time limit", () => {
  const dir = project();
  assert.equal(cli(dir, ["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which name for the app?", "--default", "Harbor", "--context", "the title - The test needs a context of twelve words or more, so this line gives it.", "--tried", "a search"]).code, 0);
  const s = cli(dir, ["status"], after(600));
  assert.deepEqual(s.data.decided, []);
  assert.ok(s.data.waiting.some((w) => w.item === "Q1"));
  assert.equal(questions(dir)[0].answer, undefined);
});

test("F120: --undo needs a default, and the refusal says why", () => {
  const dir = project();
  const r = cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which layout for the list?", "--undo", "swap the class"]);
  assert.notEqual(r.code, 0);
  assert.equal(r.data.error.code, "undo-needs-default");
  assert.match(r.data.error.message, /needs a default/);
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/questions.json")), false);
  // A default in the text counts.
  assert.equal(cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which layout for the list? default: a grid", "--undo", "swap the class"]).code, 0);
});

test("F120: the CLI refuses the mark for a choice that touches production, data, money, secrets, the outside, people or a limit", () => {
  const dir = project();
  const cases = [
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Deploy the fix now?", "--default", "yes"], "Deploy"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which data do we show?", "--default", "the production data"], "production"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which branch do we release?", "--default", "main"], "release"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Clean the old rows?", "--default", "delete the old rows"], "delete"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which table?", "--default", "drop the table users"], "drop the table"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which plan for the hosting?", "--default", "the paid plan"], "paid"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "How much do we spend on ads?", "--default", "100"], "spend"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Where does the key live?", "--default", "in the secrets file"], "secrets"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Who gets admin?", "--default", "grant access to the team"], "grant access"],
    // F126: "ship" is on the list too, and the question names it first.
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Ship the docs?", "--default", "publish them to npm"], "Ship"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Tell the testers?", "--default", "send an email to each tester"], "send"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "The suite is slow. Skip the tests?", "--default", "skip the tests"], "Skip the tests"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Go over the budget for this week?", "--default", "yes"], "budget"],
    [["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which layout?", "--default", "a grid", "--undo", "git push the old version"], "push"],
  ];
  for (const [args, word] of cases) {
    const r = cli(dir, [...args, "--undo", args.includes("--undo") ? args[args.indexOf("--undo") + 1] : "revert the commit"]);
    assert.notEqual(r.code, 0, args.join(" "));
    assert.equal(r.data.error.code, "cannot-undo", args.join(" "));
    assert.ok(r.data.error.message.includes(`"${word}"`), `${args.join(" ")}: ${r.data.error.message}`);
    assert.match(r.data.error.message, /Ask without --undo/);
    assert.match(r.data.error.message, /not a proof/);
  }
  assert.equal(fs.existsSync(path.join(dir, ".factory/state/questions.json")), false);
  // The same guard is on ticket wait.
  cli(dir, ["ticket", "new", "Billing page"]);
  const w = cli(dir, ["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which provider? - default: charge with the test card", "--undo", "switch the provider"]);
  assert.equal(w.data.error.code, "cannot-undo");
  assert.match(w.data.error.message, /"charge"/);
  // A cheap choice gets the mark.
  const ok = askLayout(dir);
  assert.equal(ok.code, 0);
  assert.equal(ok.data.question.undo, "swap the grid class for the list class");
  assert.equal(ok.data.defaultAfterMinutes, 30);
});

test("F120: status takes the default after 30 minutes, records the time and the note, and lists the decision", () => {
  const dir = project();
  askLayout(dir);
  // 29 minutes: still open.
  assert.deepEqual(cli(dir, ["status"], after(29)).data.decided, []);
  const s = cli(dir, ["status"], after(95));
  assert.equal(s.data.decided.length, 1);
  const d = s.data.decided[0];
  assert.deepEqual(d, {
    item: "Q1", n: 1, ticket: null, session: S, question: "Which layout for the project list?", context: "the home screen - The test needs a context of twelve words or more, so this line gives it.",
    default: "a grid of cards", undo: "swap the grid class for the list class", asked: T0, decidedAt: after(30), minutes: 30,
    reason: null, outcome: null, message: null, seen: false, seenAt: null, reversed: null,
  });
  assert.ok(!s.data.waiting.some((w) => w.item === "Q1"));
  const q = questions(dir)[0];
  assert.equal(q.answer, "a grid of cards");
  assert.equal(q.answeredAt, after(30));
  assert.equal(q.note, "decided without you");
  const out = text(dir, ["status"], after(96));
  assert.match(out, /decided without you: 1, 1 not seen/);
  assert.match(out, /Q1 +Which layout for the project list\? -> a grid of cards\n +to reverse: swap the grid class for the list class {2}\(not seen\)/);
});

test("F120: the answered event has usedDefault and byTimeLimit, and a ticket wait counts its 30 blocked minutes", () => {
  const dir = project();
  askLayout(dir);
  cli(dir, ["ticket", "new", "Home screen"]);
  cli(dir, ["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which font? - default: the system font", "--context", "the home screen - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the brand page", "--undo", "change the font stack"], after(10));
  cli(dir, ["status"], after(120));
  const ended = events(dir).filter((e) => e.event === "answered");
  assert.deepEqual(ended.map((e) => [e.kind, e.id, e.at, e.usedDefault, e.byTimeLimit, e.minutes, e.answer]), [
    ["ask", "Q1", after(30), true, true, 30, "a grid of cards"],
    ["wait", "F001", after(40), true, true, 30, "the system font"],
  ]);
  const a = cli(dir, ["status"], after(120)).data.attention;
  // The wait: 30 minutes. The ask has a default, so it holds no work.
  assert.equal(a.blockedMinutes, 30);
  assert.equal(a.questions, 2);
  // The user gave no answer: no answer, no median, no default share.
  assert.equal(a.answered, 0);
  assert.equal(a.medianAnswerMinutes, null);
  assert.equal(a.comparedAnswers, 0);
});

test("F120: default-after in the config sets the limit, and 0 or off turns it off", () => {
  const ten = project();
  config(ten, "default-after: 10");
  askLayout(ten);
  assert.deepEqual(cli(ten, ["status"], after(9)).data.decided, []);
  const d = cli(ten, ["status"], after(11)).data.decided;
  assert.equal(d.length, 1);
  assert.equal(d[0].minutes, 10);
  assert.equal(d[0].decidedAt, after(10));
  for (const value of ["off", "0"]) {
    const dir = project();
    config(dir, `default-after: ${value}`);
    // F126: a question with a reason also has the 3 day limit. This test is about the 30 minutes.
    config(dir, "question-default-after: off");
    const r = askLayout(dir);
    assert.equal(r.code, 0);
    assert.match(text(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], after(1)), /can undo: swap the grid class/);
    assert.deepEqual(cli(dir, ["status"], after(6000)).data.decided, []);
    assert.equal(questions(dir)[0].answer, undefined);
  }
});

test("F120: next takes the default, and tells the session that asked what to continue with", () => {
  const dir = project();
  askLayout(dir);
  // Another session hears nothing.
  assert.equal(cli(dir, ["next", "--peek"], after(31), "sess-b").data.decided, undefined);
  const peek = cli(dir, ["next", "--peek"], after(31));
  assert.equal(peek.data.decided[0].item, "Q1");
  const out = text(dir, ["next"], after(32));
  assert.match(out, /decided without you:\n {2}Q1 Which layout for the project list\?\n {4}the default was taken after 30 minutes: a grid of cards\. To reverse: swap the grid class for the list class\./);
  // Said one time to the session: a plain next records it.
  assert.equal(cli(dir, ["next"], after(33)).data.decided, undefined);
});

test("F120: ask --list takes the default and names the list", () => {
  const dir = project();
  askLayout(dir);
  const r = cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], after(31));
  assert.deepEqual(r.data.questions, []);
  assert.equal(r.data.decided, 1);
  assert.match(text(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], after(31)), /1 decision taken without the user, 1 not seen: .* ask --decided/);
});

test("F120: a ticket wait with --undo frees the ticket after the limit, and next gives it back with the default", () => {
  const dir = project();
  cli(dir, ["ticket", "new", "Home screen"]);
  cli(dir, ["ticket", "move", "F001", "in-progress"]);
  const w = cli(dir, ["ticket", "wait", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "Which font? - default: the system font", "--context", "the home screen - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the brand page", "--undo", "change the font stack"]);
  assert.equal(w.code, 0);
  assert.equal(w.data.undo, "change the font stack");
  const folder = path.join(dir, ".factory/tickets/in-progress");
  const file = () => fs.readFileSync(path.join(folder, fs.readdirSync(folder).find((f) => f.startsWith("F001"))), "utf8");
  assert.match(file(), /^undo: change the font stack$/m);
  assert.match(file(), new RegExp(`^waiting-since: ${T0.replace(/\./g, "\\.")}$`, "m"));
  assert.equal(cli(dir, ["next", "--peek"], after(20)).data.action, "stop");
  const n = cli(dir, ["next"], after(31));
  assert.equal(n.data.action, "implement");
  assert.equal(n.data.item, "F001");
  assert.equal(n.data.decided[0].ticket, "F001");
  assert.equal(n.data.decided[0].default, "the system font");
  assert.match(file(), /^waiting-on:$/m);
  assert.match(file(), /^undo:$/m);
  const list = cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--decided"], after(32)).data.decided;
  assert.equal(list.length, 1);
  assert.equal(list[0].item, "Q1");
  assert.equal(list[0].question, "Which font?");
  assert.equal(list[0].context, "the home screen - The test needs a context of twelve words or more, so this line gives it.");
});

test("F120: the stop hook takes the default and pushes the session one time to continue with it", () => {
  const dir = project();
  cli(dir, ["ticket", "new", "Home screen"], T0, "test");
  cli(dir, ["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which layout for the project list?", "--context", "the home screen - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the mock", "--default", "a grid of cards", "--undo", "swap the grid class for the list class"], T0, "test");
  const stop = (now) => {
    const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
      input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path: transcriptOf(WORK_LINE) }),
      encoding: "utf8",
      env: cleanEnv({ FACTORY_NOW: now }),
    });
    return r.trim() ? JSON.parse(r) : null;
  };
  const first = stop(after(31));
  assert.equal(first.decision, "block");
  assert.match(first.reason, /Q1 was decided without the user/);
  assert.match(first.reason, /The default was taken after 30 minutes: "?a grid of cards"?\. To reverse: "?swap the grid class for the list class"?\./);
  assert.match(first.reason, /Continue the work with the default/);
  assert.equal(questions(dir)[0].answer, "a grid of cards");
  const second = stop(after(32));
  assert.doesNotMatch(JSON.stringify(second), /decided without the user/);
});

test("F120: ask --decided lists each decision, --seen marks it, and --reversed records the user's word and prints the undo", () => {
  const dir = project();
  askLayout(dir);
  cli(dir, ["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which order for the menu?", "--default", "by name", "--undo", "sort by date again", "--context", "the menu - The test needs a context of twelve words or more, so this line gives it.", "--tried", "a look"], after(5));
  cli(dir, ["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which icon set?", "--default", "the outline set", "--undo", "swap the import", "--context", "the icons - The test needs a context of twelve words or more, so this line gives it.", "--tried", "a look"], after(6));
  cli(dir, ["ask", "--needs", "direction", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "Which date format?", "--default", "ISO", "--undo", "change the format string", "--context", "the table - The test needs a context of twelve words or more, so this line gives it.", "--tried", "a look"], after(7));
  const s = cli(dir, ["status"], after(60));
  assert.deepEqual(s.data.decided.map((d) => d.item), ["Q4", "Q3", "Q2", "Q1"]);
  const human = text(dir, ["status"], after(60));
  assert.match(human, /decided without you: 4, 4 not seen/);
  assert.equal((human.match(/to reverse:/g) || []).length, 3);
  const listed = text(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--decided"], after(60));
  assert.match(listed, /Q1 {2}Which layout for the project list\?\n {2}context: the home screen - The test needs a context of twelve words or more, so this line gives it.\n {2}default taken: a grid of cards\n {2}when: 2026-12-02T10:30:00\.000Z, after 30 minutes with no answer\n {2}to reverse: swap the grid class for the list class\n {2}not seen by the user/);

  assert.equal(cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--seen", "2"], after(61)).code, 0);
  const r = cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--reversed", "1", "use a list, not a grid"], after(62));
  assert.equal(r.code, 0);
  assert.equal(r.data.undo, "swap the grid class for the list class");
  assert.deepEqual(r.data.reversed.reversed, { at: after(62), said: "use a list, not a grid" });
  assert.match(text(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--reversed", "3", "by date"], after(63)), /undo the default now: swap the import/);
  assert.equal(cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--reversed", "1", "again"], after(64)).data.error.code, "already-reversed");
  assert.equal(cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--reversed", "9", "x"], after(64)).data.error.code, "no-such-question");
  const after2 = cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--decided"], after(65)).data;
  assert.equal(after2.notSeen, 1);
  assert.equal(after2.decided.find((d) => d.n === 1).seen, true);
  // Nothing re-opens.
  assert.deepEqual(cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--list"], after(65)).data.questions, []);
  cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--seen", "all"], after(66));
  assert.equal(cli(dir, ["ask", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "--decided"], after(66)).data.notSeen, 0);
});

test("F120: the help text says the word list is a guard, not a proof, and the config template names default-after", () => {
  const help = text(project(), ["help", "ask"]);
  assert.match(help, /--undo/);
  assert.match(help, /not a proof/);
  assert.match(help, /default-after: 30/);
  const template = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "../templates/basic/.factory/config"), "utf8");
  assert.match(template, /^# default-after: 30/m);
});
