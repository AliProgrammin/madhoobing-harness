import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run, json, project } from "./_factory-helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const memoryFile = (dir) => path.join(dir, ".factory/memory.md");
const useFile = (dir) => path.join(dir, ".factory/state/memory-use.json");
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** A memory.md with one entry per item: { id, date, title, text }. */
function writeMemory(dir, items) {
  const text = ["# Memory", "", "## Index", "", "- (no decisions yet)", "", "## Entries", "", ...items.flatMap((e) => [`### ${e.id} - ${e.date} - ${e.title}`, "", e.text || "Text.", ""])].join("\n");
  fs.writeFileSync(memoryFile(dir), text);
  // A project that keeps entry files reads them too: this fixture has none.
  fs.rmSync(path.join(dir, ".factory/memory"), { recursive: true, force: true });
  json(["memory", "index"], { cwd: dir });
}

test("F121: memory add takes a type, and the index shows it", () => {
  const dir = project();
  const rule = json(["memory", "add", "Money is integer cents", "A test proved it.", "--type", "rule"], { cwd: dir }).data;
  assert.equal(rule.type, "rule");
  const plain = json(["memory", "add", "Postgres holds the queue", "No Redis."], { cwd: dir }).data;
  assert.equal(plain.type, "decision", "no type is a decision");
  const md = fs.readFileSync(memoryFile(dir), "utf8");
  assert.match(md, new RegExp(`^- ${rule.id} \\d{4}-\\d{2}-\\d{2} - Money is integer cents \\[rule\\]$`, "m"));
  assert.match(md, new RegExp(`^- ${plain.id} \\d{4}-\\d{2}-\\d{2} - Postgres holds the queue$`, "m"), "a decision keeps the old index line");
  assert.match(md, /^Type: rule$/m);
  assert.doesNotMatch(md, /^Type: decision$/m);
  const list = json(["memory", "list"], { cwd: dir }).data;
  assert.deepEqual(list.index.map((e) => e.type), ["rule", "decision"]);
  assert.match(run(["memory", "list"], { cwd: dir }).stdout, /Money is integer cents \[rule\]/);
  assert.equal(json(["memory", "show", rule.id], { cwd: dir }).data.type, "rule");
  for (const type of ["correction", "preference", "decision", "pointer"]) {
    assert.equal(json(["memory", "add", `Fact number ${type} alone`, "--type", type], { cwd: dir }).data.type, type);
  }
});

test("F121: memory add refuses a type that is not in the list, and writes nothing", () => {
  const dir = project();
  const r = run(["memory", "add", "A title", "--type", "feature"], { cwd: dir });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /--type must be one of: correction, preference, decision, rule, pointer/);
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 0);
});

test("F121: an entry with no type is a decision, and a rebuild does not rewrite it", () => {
  const dir = project();
  writeMemory(dir, [{ id: "D001", date: day(-3), title: "Old line", text: "Old text." }]);
  const before = fs.readFileSync(memoryFile(dir), "utf8");
  assert.match(before, new RegExp(`^- D001 ${day(-3)} - Old line$`, "m"));
  json(["memory", "index"], { cwd: dir });
  assert.equal(fs.readFileSync(memoryFile(dir), "utf8"), before);
  assert.equal(json(["memory", "show", "D001"], { cwd: dir }).data.type, "decision");
});

test("F121: supersede keeps the type of the old line, and --type changes it", () => {
  const dir = project();
  const a = json(["memory", "add", "Tabs in Go files", "--type", "preference"], { cwd: dir }).data;
  const b = json(["memory", "supersede", a.id, "Spaces in Python files only"], { cwd: dir }).data;
  assert.equal(b.type, "preference");
  const c = json(["memory", "supersede", b.id, "Formatter decides the indent", "--type", "rule"], { cwd: dir }).data;
  assert.equal(c.type, "rule");
});

test("F121: memory add warns on a similar title, names the id, and still writes", () => {
  const dir = project();
  const first = json(["memory", "add", "Deploy the staging server with Docker"], { cwd: dir }).data;
  assert.equal(first.similar, undefined);
  const second = json(["memory", "add", "Docker deploys to staging servers"], { cwd: dir }).data;
  assert.deepEqual(second.similar.map((e) => e.id), [first.id]);
  assert.match(second.similarWarning, new RegExp(`similar title exists: ${first.id} `));
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 2, "it still writes");
  const text = run(["memory", "add", "Staging deploy uses Docker"], { cwd: dir });
  assert.equal(text.code, 0);
  assert.match(text.stdout, new RegExp(`warning: a line with a similar title exists: ${first.id} `));
  const other = json(["memory", "add", "Invoices round to integer cents"], { cwd: dir }).data;
  assert.equal(other.similar, undefined, "1 shared word or none is not similar");
  const oneWord = json(["memory", "add", "Docker registry is private"], { cwd: dir }).data;
  assert.equal(oneWord.similar, undefined, "1 shared word of 3 is not similar");
});

test("F121: supersede does not warn about the line that it replaces", () => {
  const dir = project();
  const a = json(["memory", "add", "Queue runs on Postgres"], { cwd: dir }).data;
  const b = json(["memory", "supersede", a.id, "Queue runs on Postgres 17"], { cwd: dir }).data;
  assert.equal(b.similar, undefined);
});

test("F121: memory show records the date of use outside memory.md", () => {
  const dir = project();
  const a = json(["memory", "add", "Queue runs on Postgres"], { cwd: dir }).data;
  const before = fs.readFileSync(memoryFile(dir), "utf8");
  assert.equal(fs.existsSync(useFile(dir)), false);
  json(["memory", "show", a.id], { cwd: dir });
  assert.deepEqual(JSON.parse(fs.readFileSync(useFile(dir), "utf8")), { [a.id]: day(0) });
  assert.equal(fs.readFileSync(memoryFile(dir), "utf8"), before, "a read does not change memory.md");
});

test("F121: memory list marks a line that no session opened for 30 days", () => {
  const dir = project();
  writeMemory(dir, [
    { id: "D001", date: day(-40), title: "Never opened and old" },
    { id: "D002", date: day(-40), title: "Opened long ago" },
    { id: "D003", date: day(-40), title: "Opened this week" },
    { id: "D004", date: day(-5), title: "New and never opened" },
  ]);
  fs.mkdirSync(path.dirname(useFile(dir)), { recursive: true });
  fs.writeFileSync(useFile(dir), JSON.stringify({ D002: day(-31), D003: day(-2) }));
  const list = json(["memory", "list"], { cwd: dir }).data;
  assert.deepEqual(list.index.map((e) => [e.id, e.stale, e.lastUsed]), [
    ["D001", true, day(-40)],
    ["D002", true, day(-31)],
    ["D003", false, day(-2)],
    ["D004", false, day(-5)],
  ]);
  assert.equal(list.stale, 2);
  const text = run(["memory", "list"], { cwd: dir }).stdout;
  assert.match(text, new RegExp(`^- D001 .*\\(not opened for 30 days, last use ${day(-40)}\\)$`, "m"));
  assert.doesNotMatch(text, /^- D003 .*not opened/m);
  // A show today takes the mark away.
  json(["memory", "show", "D001"], { cwd: dir });
  assert.equal(json(["memory", "list"], { cwd: dir }).data.index[0].stale, false);
});

test("F121: a line carries a check date, and memory list marks a line past its date", () => {
  const dir = project();
  const due = json(["memory", "add", "The vendor price is 20 dollars", "--check-on", day(-1), "--type", "pointer"], { cwd: dir }).data;
  const later = json(["memory", "add", "The licence ends next year", "--check-on", day(60)], { cwd: dir }).data;
  assert.equal(due.checkOn, day(-1));
  assert.match(fs.readFileSync(memoryFile(dir), "utf8"), new RegExp(`^Type: pointer\\nCheck again on: ${day(-1)}$`, "m"));
  const list = json(["memory", "list"], { cwd: dir }).data;
  assert.deepEqual(list.index.map((e) => [e.id, e.checkOn, e.checkDue]), [[due.id, day(-1), true], [later.id, day(60), false]]);
  assert.equal(list.checkDue, 1);
  const text = run(["memory", "list"], { cwd: dir }).stdout;
  assert.match(text, new RegExp(`^- ${due.id} .* \\[pointer\\]  \\(check again: due ${day(-1)}\\)$`, "m"));
  assert.doesNotMatch(text, new RegExp(`^- ${later.id} .*check again`, "m"));
  const next = json(["memory", "supersede", due.id, "The vendor price is 25 dollars", "--check-on", day(90)], { cwd: dir }).data;
  assert.equal(next.checkOn, day(90));
  assert.equal(next.type, "pointer");
});

test("F121: --check-on refuses a value that is not a date", () => {
  const dir = project();
  for (const bad of ["tomorrow", "2026-13-01", "2026-02-30"]) {
    const r = run(["memory", "add", "A title", "--check-on", bad], { cwd: dir });
    assert.equal(r.code, 2, bad);
    assert.match(r.stderr, /--check-on needs a date as YYYY-MM-DD/);
  }
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 0);
});

test("F121: the limit warning names the candidates to leave, and removes none", () => {
  const dir = project();
  const items = [];
  for (let i = 1; i <= 99; i++) {
    const id = "D" + String(i).padStart(3, "0");
    // D001-D004 are old. D005 and D006 are past a check date. The others are new.
    const old = i <= 4;
    const text = i === 5 ? `Check again on: ${day(-10)}\n\nText.` : i === 6 ? `Check again on: ${day(-20)}\n\nText.` : "Text.";
    items.push({ id, date: old ? day(-100 + i) : day(-1), title: `Subject${i} alone`, text });
  }
  writeMemory(dir, items);
  const r = json(["memory", "add", "The hundredth line"], { cwd: dir }).data;
  assert.equal(r.index, 100);
  assert.deepEqual(r.candidates.map((c) => c.id), ["D006", "D005", "D001", "D002", "D003"], "past the check date first, then the oldest use, 5 at most");
  assert.match(r.warning, /Candidates to leave: D006 \(check date \d{4}-\d{2}-\d{2} passed\), D005 /);
  assert.match(r.warning, /D001 \(not opened since \d{4}-\d{2}-\d{2}\)/);
  assert.match(r.warning, /No command removes a line by itself/);
  const list = json(["memory", "list"], { cwd: dir }).data;
  assert.equal(list.count, 100, "each candidate is still in the index");
  assert.equal(fs.existsSync(path.join(dir, ".factory/memory-archive.md")), false, "nothing moved to the archive");
  // Only retire takes a candidate out.
  json(["memory", "retire", "D006", "The check showed that it is not true now."], { cwd: dir });
  assert.equal(json(["memory", "list"], { cwd: dir }).data.count, 99);
});

test("F121: the harness text has the save list and the do-not-save list", () => {
  const skill = fs.readFileSync(path.resolve(here, "../templates/basic/.claude/skills/harness-cli/SKILL.md"), "utf8");
  for (const line of [
    "a correction of the user, on the second time",
    "a preference of the user",
    "a decision that the code does not show",
    "a rule that a test proved",
    "a pointer to outside information",
    "what the code or git records",
    "release notes",
    "one-time state",
    "a single case: save the rule",
    "a procedure with steps: that is a skill",
  ]) {
    assert.ok(skill.includes(`- ${line}`), line);
  }
  const help = run(["help", "memory"]).stdout;
  assert.match(help, /Do not save: what the code or git records, release notes, one-time state, a single case/);
  assert.match(help, /--type correction\|preference\|decision\|rule\|pointer/);
  assert.match(help, /--check-on <YYYY-MM-DD>/);
});
