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

test("F144: archive --auto moves records of tickets and runs, never a rule or a line about money, security or credentials, and writes the undo list", () => {
  const dir = project();
  const add = (...a) => json(["memory", "add", ...a], { cwd: dir });
  add("F123 shipped the export", "done on staging");
  add("B045: the login bug is fixed");
  add("C006 - moved the build to CI");
  add("M12 closed");
  add("F124 the spend limit is 50 USD", "a record that names money");
  add("F125 rotated the API token");
  add("Deploy only on weekdays", "--type", "rule");
  add("F126 tests must run in CI", "--type", "rule");
  add("Prefer short tickets", "--type", "preference");
  add("A plain live decision");
  add("F127 the user said no dark mode");
  const dry = json(["memory", "archive", "--auto", "--dry-run"], { cwd: dir }).data;
  assert.deepEqual(dry.moved.map((m) => m.id), ["D001", "D002", "D003", "D004"]);
  assert.match(index(dir), /- D001 /, "a dry run moves nothing");
  const r = json(["memory", "archive", "--auto"], { cwd: dir }).data;
  assert.deepEqual(r.moved.map((m) => m.id), ["D001", "D002", "D003", "D004"]);
  for (const id of ["D005", "D006", "D007", "D008", "D009", "D010", "D011"]) assert.match(index(dir), new RegExp(`- ${id} `), id);
  const list = fs.readFileSync(path.join(dir, r.list), "utf8");
  assert.match(list, /- D001 F123 shipped the export - undo: \.\/factory memory restore D001/);
  assert.equal(r.index, 7);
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
  json(["memory", "add", "F123 shipped the export"], { cwd: dir });
  json(["memory", "add", "Deploy only on weekdays", "--type", "rule"], { cwd: dir });
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  const first = json(["update", dir]).data;
  assert.match(first.memorySort, /^the memory index holds 1 record of tickets or runs\. \.\/factory memory archive --auto --dry-run shows them/);
  fs.writeFileSync(path.join(dir, ".factory/version"), "1\n");
  assert.equal(json(["update", dir]).data.memorySort, undefined, "one time");
});
