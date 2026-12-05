// F144: a memory with 2 shelves - the index for rules and live decisions, the archive for records.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CLI, cleanEnv, json, project } from "./_stop-hook-helpers.mjs";

const memory = (dir) => fs.readFileSync(path.join(dir, ".factory/memory.md"), "utf8");
const index = (dir) => memory(dir).split("## Entries")[0];
const files = (dir) => fs.readdirSync(path.join(dir, ".factory/memory"));

test("F144: memory archive moves an entry out of the index and keeps its file; restore brings it back; nothing is deleted", () => {
  const dir = project();
  json(["memory", "add", "Use Postgres for the store", "decided with the team"], { cwd: dir });
  const r = json(["memory", "archive", "D001", "an old choice"], { cwd: dir });
  assert.equal(r.code, 0);
  assert.doesNotMatch(index(dir), /- D001 /);
  assert.match(index(dir), /Archive: 1 entry\. Find one with \.\/factory memory find <words>/);
  assert.doesNotMatch(memory(dir), /### D001/);
  const file = files(dir).find((f) => f.startsWith("D001"));
  assert.match(fs.readFileSync(path.join(dir, ".factory/memory", file), "utf8"), /^Archived: \d{4}-\d{2}-\d{2} - an old choice$/m);
  assert.deepEqual(json(["memory", "list", "--archive"], { cwd: dir }).data.entries.map((e) => e.id), ["D001"]);
  assert.equal(json(["memory", "show", "D001"], { cwd: dir }).data.title, "Use Postgres for the store");
  assert.equal(json(["memory", "archive", "D001"], { cwd: dir }).data.error.code, "already-archived");
  assert.equal(json(["memory", "restore", "D001"], { cwd: dir }).code, 0);
  assert.match(index(dir), /- D001 \d{4}-\d{2}-\d{2} - Use Postgres for the store/);
  assert.doesNotMatch(index(dir), /Archive:/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, ".factory/memory", file), "utf8"), /^Archived:/m);
});

test("F144: archive --auto moves exact copies only, and lists the entries that look like records for an agent to read", () => {
  const dir = project();
  const add = (...a) => json(["memory", "add", ...a], { cwd: dir });
  add("F123 shipped the export", "done on staging"); // D001: looks like a record
  add("Bench run 5 scored 80 of 90", "Score 80, 12 minutes."); // D002: looks like a run result
  add("Deploy only on weekdays", "--type", "rule"); // D003
  add("A plain live decision"); // D004
  add("Use small commits", "one change each"); // D005
  add("Use small commits", "one change each"); // D006: an exact copy of D005
  add("Use small commits", "one change each, not two"); // D007: not the same text
  add("Bench run 5 scored 80 of 90", "Score 80, 12 minutes."); // D008: an exact copy of D002
  const dry = json(["memory", "archive", "--auto", "--dry-run"], { cwd: dir }).data;
  assert.deepEqual(dry.moved.map((m) => [m.id, m.why]), [["D006", "an exact copy of D005"], ["D008", "an exact copy of D002"]]);
  assert.deepEqual(dry.toRead.map((m) => m.id), ["D001", "D002"]);
  assert.match(index(dir), /- D006 /, "a dry run moves nothing");
  const r = json(["memory", "archive", "--auto"], { cwd: dir }).data;
  assert.deepEqual(r.moved.map((m) => m.id), ["D006", "D008"]);
  for (const id of ["D001", "D002", "D003", "D004", "D005", "D007"]) assert.match(index(dir), new RegExp(`- ${id} `), id);
  const list = fs.readFileSync(path.join(dir, r.list), "utf8");
  assert.match(list, /- D006 Use small commits \(an exact copy of D005\) - undo: \.\/factory memory restore D006/);
  assert.match(list, /An agent must read each of these[^\n]*\n\n- D001 F123 shipped the export - move: \.\/factory memory archive D001 "<why>", or keep it\n- D002 /);
  assert.match(json(["help", "memory"], { cwd: dir }).data.detail, /--auto moves exact copies only and lists candidates/);
});

test("F144: a record goes to the archive at once with a line; supersede of an archived entry needs a type; a rule leaves the index only with --force and a reason", () => {
  const dir = project();
  const rec = spawnSync(process.execPath, [CLI, "memory", "add", "F001 shipped the login", "--type", "record"], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout;
  assert.match(rec, /\n {2}This entry is in the archive, not in the index\. A rule, a limit or a decision needs --type rule or --type decision\.\n/);
  const refused = json(["memory", "supersede", "D001", "Sign-in needs a code"], { cwd: dir });
  assert.equal(refused.data.error.code, "needs-type");
  assert.equal(json(["memory", "supersede", "D001", "Sign-in needs a code", "--type", "rule"], { cwd: dir }).data.type, "rule");
  assert.match(index(dir), /- D002 \d{4}-\d{2}-\d{2} - Sign-in needs a code \[rule\]/);
  assert.equal(json(["memory", "archive", "D002"], { cwd: dir }).data.error.code, "index-type");
  json(["memory", "add", "Prefer short tickets", "--type", "preference"], { cwd: dir });
  assert.equal(json(["memory", "archive", "D003", "old"], { cwd: dir }).data.error.code, "index-type");
  const forced = json(["memory", "archive", "D002", "--force", "the login moved to the identity service"], { cwd: dir });
  assert.equal(forced.code, 0);
  const file = files(dir).find((f) => f.startsWith("D002"));
  assert.match(fs.readFileSync(path.join(dir, ".factory/memory", file), "utf8"), /^Archived: \d{4}-\d{2}-\d{2} - a rule, moved with the reason: the login moved to the identity service$/m);
});


test("F144 fix 4: a duplicate id refuses each write command for that id, names both files, --auto skips it, and no command rewrites its lines in memory.md", () => {
  const dir = project();
  json(["memory", "add", "Store data in Postgres"], { cwd: dir });
  json(["memory", "add", "Bench run 2 scored 50", "--type", "decision"], { cwd: dir });
  // A second file with the id D002, as a parallel branch can leave it.
  fs.writeFileSync(path.join(dir, ".factory/memory/D002-another-entry.md"), "### D002 - 2026-12-01 - Another entry with the same id\n\nIts own text.\n");
  const before = memory(dir);
  const fileText = fs.readFileSync(path.join(dir, ".factory/memory/D002-another-entry.md"), "utf8");
  for (const args of [["archive", "D002"], ["retire", "D002", "gone"], ["supersede", "D002", "New title"]]) {
    const r = json(["memory", ...args], { cwd: dir });
    assert.equal(r.data.error.code, "duplicate-id", args.join(" "));
    assert.match(r.data.error.message, /D002 is the id of more than one entry: .*D002-another-entry\.md/);
  }
  assert.equal(memory(dir), before, "nothing changed");
  assert.equal(fs.readFileSync(path.join(dir, ".factory/memory/D002-another-entry.md"), "utf8"), fileText);
  const auto = json(["memory", "archive", "--auto"], { cwd: dir }).data;
  assert.deepEqual(auto.duplicates, ["D002"]);
  assert.deepEqual(auto.moved, []);
  assert.match(fs.readFileSync(path.join(dir, auto.list), "utf8"), /Duplicate ids[^\n]*\n\n- D002: /);
  assert.match(spawnSync(process.execPath, [CLI, "memory", "list"], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout, /warning: duplicate ids, each the id of more than one entry: D002\./);
  // While 2 entries share the id, no command writes any version of D002 into memory.md: its lines stay as they are.
  const d002 = (text) => text.split("\n").filter((l) => /D002/.test(l));
  const lines = d002(memory(dir));
  json(["memory", "add", "A new decision"], { cwd: dir });
  json(["memory", "add", "Another live decision"], { cwd: dir });
  json(["memory", "archive", "D001", "old"], { cwd: dir });
  json(["memory", "restore", "D001"], { cwd: dir });
  json(["memory", "retire", "D003", "replaced"], { cwd: dir });
  json(["memory", "supersede", "D004", "A newer decision"], { cwd: dir });
  json(["memory", "archive", "--auto"], { cwd: dir });
  json(["memory", "list"], { cwd: dir });
  assert.deepEqual(d002(memory(dir)), lines, "the D002 lines of memory.md are unchanged");
  assert.match(memory(dir), /### D002 - \d{4}-\d{2}-\d{2} - Bench run 2 scored 50/);
  assert.doesNotMatch(memory(dir), /Another entry with the same id/);
  assert.equal(fs.readFileSync(path.join(dir, ".factory/memory/D002-another-entry.md"), "utf8"), fileText);
});


test("F144 fix 5: archive --auto compares the text letter for letter, also after a write, and the id number says which entry is older", () => {
  const dir = project();
  json(["memory", "add", "Seed", "seed text"], { cwd: dir });
  const E = (id, title, text) => `### ${id} - 2026-11-01 - ${title}\n\n${text}\n`;
  const entries = [
    E("D010", "Use port 3000", "The dev server runs on port 3000."),
    E("D011", "Use port 3000", "The dev server runs on port 3000. "),
    E("D012", "Use port 3000", "The dev server runs on  port 3000."),
    E("D013", "Use port 3000", "The dev server runs on port 3000."),
    E("D998", "Big ids", "Same text for big ids."),
    E("D1000", "Big ids", "Same text for big ids."),
  ];
  const file = path.join(dir, ".factory/memory.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^## Entries\s*\n/m, (m) => m + "\n" + entries.join("\n") + "\n"));
  // A write of another entry keeps the space at the end of the D011 line.
  json(["memory", "add", "Another decision"], { cwd: dir });
  assert.match(memory(dir), /^The dev server runs on port 3000\. $/m);
  const moved = json(["memory", "archive", "--auto", "--dry-run"], { cwd: dir }).data.moved.map((m) => [m.id, m.why]);
  assert.deepEqual(moved, [["D013", "an exact copy of D010"], ["D1000", "an exact copy of D998"]]);
});

test("F144: memory add with the type of a run result or a ticket record goes to the archive at once", () => {
  const dir = project();
  const r = json(["memory", "add", "Benchmark run 3: 61 of 90 lines work", "--type", "run-result"], { cwd: dir }).data;
  assert.equal(r.archived, true);
  assert.equal(r.index, 0);
  assert.doesNotMatch(index(dir), /- D001 /);
  json(["memory", "add", "Shipped the export", "--type", "record"], { cwd: dir });
  assert.deepEqual(json(["memory", "list", "--archive"], { cwd: dir }).data.entries.map((e) => e.type), ["run-result", "record"]);
});

test("F144: memory find searches the index and the archive, at most 10, by shared words", () => {
  const dir = project();
  json(["memory", "add", "The export writes CSV files", "--type", "record"], { cwd: dir });
  json(["memory", "add", "Export CSV with a header line", "--type", "rule"], { cwd: dir });
  json(["memory", "add", "Login uses magic links"], { cwd: dir });
  const found = json(["memory", "find", "csv", "export"], { cwd: dir }).data.found;
  assert.deepEqual(found.map((f) => [f.id, f.archived]), [["D001", true], ["D002", false]]);
  assert.match(spawnSync(process.execPath, [CLI, "memory", "find", "csv"], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout, /- D001 \d{4}-\d{2}-\d{2} - The export writes CSV files \[record\] \(archive\)/);
});

test("F144: start shows the entries that fit the ticket, at most 5, from both shelves, plus the count of rules", () => {
  const dir = project();
  json(["memory", "add", "The export writes CSV files with a header", "--type", "record"], { cwd: dir });
  json(["memory", "add", "Export CSV in UTF-8", "--type", "rule"], { cwd: dir });
  json(["memory", "add", "Never deploy on Friday", "--type", "rule"], { cwd: dir });
  json(["memory", "add", "The colour of the logo"], { cwd: dir });
  const id = json(["ticket", "new", "A user can export the list as CSV"], { cwd: dir }).data.item;
  json(["memory", "add", `${id} needs the list endpoint`], { cwd: dir });
  const r = json(["start", id], { cwd: dir }).data;
  assert.deepEqual(r.memory.entries.map((e) => e.id).sort(), ["D001", "D002", "D005"]);
  assert.equal(r.memory.rules, 2);
  const out = spawnSync(process.execPath, [CLI, "ticket", "move", id, "todo"], { cwd: dir, encoding: "utf8", env: cleanEnv() });
  assert.equal(out.status, 0);
  const said = spawnSync(process.execPath, [CLI, "start", id], { cwd: dir, encoding: "utf8", env: cleanEnv() }).stdout;
  assert.match(said, /memory that fits this ticket:\n {2}- D00\d/);
  assert.match(said, /2 rules are in the index: \.\/factory memory list --type rule/);
  assert.deepEqual(json(["memory", "list", "--type", "rule"], { cwd: dir }).data.entries.map((e) => e.id), ["D002", "D003"]);
});

test("F144: factory update says one time how many entries archive --auto can move", () => {
  const dir = project();
  json(["memory", "add", "Use small commits", "one change each"], { cwd: dir });
  json(["memory", "add", "Use small commits", "one change each"], { cwd: dir });
  json(["memory", "add", "Deploy only on weekdays", "--type", "rule"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  const first = json(["update", dir]).data;
  assert.match(first.memorySort, /^the memory index holds 1 exact copy of other entries. .\/factory memory archive --auto --dry-run shows them/);
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  assert.equal(json(["update", dir]).data.memorySort, undefined, "one time");
});
