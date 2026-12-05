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

test("F144 fix 3: archive --auto moves only records, run results and copies; a title with a ticket id is listed for an agent to read", () => {
  const dir = project();
  const add = (...a) => json(["memory", "add", ...a], { cwd: dir });
  add("F123 shipped the export", "done on staging"); // D001: to read
  add("F110 design: wallet, shares, start right, run cost"); // D002: guard word
  add("F055 verifier egress: a verify listener"); // D003: guard word
  add("Bench run 5 scored 80 of 90", "Score 80, 12 minutes."); // D004: a run result
  add("Eval run 7 passed 40 cases", "It must stay above 40."); // D005: a run with a rule sentence
  add("Deploy only on weekdays", "--type", "rule"); // D006
  add("Prefer short tickets", "--type", "preference"); // D007
  add("A plain live decision"); // D008
  add("Bench run 5 scored 80 of 90", "Score 80, 12 minutes."); // D009: a copy of D004
  add("Use small commits", "one change each"); // D010
  add("Use small commits", "one change each"); // D011: a copy of D010
  const dry = json(["memory", "archive", "--auto", "--dry-run"], { cwd: dir }).data;
  assert.deepEqual(dry.moved.map((m) => [m.id, m.why]), [["D004", "the result of a run"], ["D009", "the same as D004"], ["D011", "the same as D010"]]);
  assert.deepEqual(dry.toRead.map((m) => m.id), ["D001"]);
  assert.match(index(dir), /- D004 /, "a dry run moves nothing");
  const r = json(["memory", "archive", "--auto"], { cwd: dir }).data;
  assert.deepEqual(r.moved.map((m) => m.id), ["D004", "D009", "D011"]);
  for (const id of ["D001", "D002", "D003", "D005", "D006", "D007", "D008", "D010"]) assert.match(index(dir), new RegExp(`- ${id} `), id);
  const list = fs.readFileSync(path.join(dir, r.list), "utf8");
  assert.match(list, /- D004 Bench run 5 scored 80 of 90 \(the result of a run\) - undo: \.\/factory memory restore D004/);
  assert.match(list, /An agent must read each of these[^\n]*\n\n- D001 F123 shipped the export - move: \.\/factory memory archive D001 "<why>", or keep it/);
});

test("F144 fix 4: a duplicate id refuses each write command for that id, names both files, and --auto skips it", () => {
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
  // Another write does not lose either entry.
  json(["memory", "add", "A new decision"], { cwd: dir });
  assert.match(memory(dir), /### D002 - \d{4}-\d{2}-\d{2} - Bench run 2 scored 50/);
  assert.equal(fs.readFileSync(path.join(dir, ".factory/memory/D002-another-entry.md"), "utf8"), fileText);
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
  json(["memory", "add", "Bench run 4 scored 70", "Score 70."], { cwd: dir });
  json(["memory", "add", "Deploy only on weekdays", "--type", "rule"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  const first = json(["update", dir]).data;
  assert.match(first.memorySort, /^the memory index holds 1 record of tickets or runs\. \.\/factory memory archive --auto --dry-run shows them/);
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  assert.equal(json(["update", dir]).data.memorySort, undefined, "one time");
});
