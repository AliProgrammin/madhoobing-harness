import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readOutbox, dedupeKey } from "../outbox.mjs";
import { isIdlePrompt, oneLine, paneLines } from "../session.mjs";

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "outbox-")), "outbox.jsonl");

test("readOutbox takes whole lines from the stored offset and skips a broken one", () => {
  const file = tmp();
  assert.deepEqual(readOutbox(file, 0), { lines: [], offset: 0 });
  fs.writeFileSync(file, '{"kind":"report","ticket":"F001"}\nnot json\n{"kind":"status","ticket":"F00');
  const first = readOutbox(file, 0);
  assert.deepEqual(first.lines, [{ kind: "report", ticket: "F001" }]);
  fs.appendFileSync(file, '1","to":"done"}\n');
  const second = readOutbox(file, first.offset);
  assert.deepEqual(second.lines, [{ kind: "status", ticket: "F001", to: "done" }]);
  assert.equal(second.offset, fs.statSync(file).size);
  assert.deepEqual(readOutbox(file, second.offset).lines, []);
  // A truncated file starts again from the top.
  fs.writeFileSync(file, '{"kind":"refused","command":"x"}\n');
  assert.deepEqual(readOutbox(file, second.offset).lines, [{ kind: "refused", command: "x" }]);
});

test("dedupeKey is kind, ticket and text", () => {
  assert.equal(dedupeKey({ kind: "question", to: "admin", ticket: "F001", text: "Which?" }), "question|F001|Which?");
  assert.equal(dedupeKey({ kind: "report", ticket: "F001", asked: "a", bullets: ["b", "c"] }), "report|F001|a\nb\nc");
  assert.equal(dedupeKey({ kind: "status", ticket: "F001", from: "in-progress", to: "in-review" }), "status|F001|in-review");
  assert.equal(dedupeKey({ kind: "refused", command: "git push --force", rule: "force push" }), "refused||git push --force");
});

test("the session helpers", () => {
  assert.deepEqual(paneLines("a  \n\n  b\n   \n"), ["a", "  b"]);
  assert.ok(isIdlePrompt("> "));
  assert.ok(isIdlePrompt("❯"));
  assert.ok(isIdlePrompt("ubuntu@runner:~/app$ "));
  assert.ok(!isIdlePrompt("Working on F001..."));
  assert.equal(oneLine(" one\n\ntwo\t three "), "one two three");
});
