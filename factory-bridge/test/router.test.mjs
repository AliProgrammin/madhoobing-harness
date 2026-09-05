import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRouter, parseAnswer, routerPrompt } from "../router.mjs";

const FAKE = path.join(path.dirname(fileURLToPath(import.meta.url)), "fake-claude.mjs");
const CODEBASES = [
  { name: "todo", describe: "the todo app" },
  { name: "orbit", describe: "the Orbit ticket system" },
];
const issue = { key: "AIPICK-1", title: "Add a due date to todo items", description: "On the list page." };
const wrapped = (result) => JSON.stringify({ type: "result", result, session_id: "x" });

test("the prompt names every codebase and the ticket", () => {
  const p = routerPrompt(issue, CODEBASES);
  assert.match(p, /- todo: the todo app\n- orbit: the Orbit ticket system/);
  assert.match(p, /Ticket AIPICK-1: Add a due date to todo items\n\nOn the list page\./);
});

test("the answer is read from the json wrapper or bare", () => {
  assert.deepEqual(parseAnswer(wrapped('Sure:\n{"codebase":"todo","confidence":0.92,"reason":"it says todo"}')), { codebase: "todo", confidence: 0.92, reason: "it says todo" });
  assert.deepEqual(parseAnswer('{"codebase": null, "confidence": 0.3, "reason": "vague"}'), { codebase: null, confidence: 0.3, reason: "vague" });
  assert.equal(parseAnswer("I cannot tell."), null);
  assert.equal(parseAnswer(wrapped("{not json}")), null);
});

test("one codebase needs no call", async () => {
  const route = createRouter({ claude: "/nonexistent" });
  assert.deepEqual(await route(issue, [CODEBASES[0]]), { codebase: "todo", confidence: 1, reason: "the only codebase" });
});

test("a confident known codebase routes; everything else is unsure", async () => {
  const route = createRouter({ claude: FAKE, timeoutMs: 2000 });
  process.env.FAKE_CLAUDE_OUT = wrapped('{"codebase":"orbit","confidence":0.9,"reason":"tickets live in Orbit"}');
  assert.deepEqual(await route(issue, CODEBASES), { codebase: "orbit", confidence: 0.9, reason: "tickets live in Orbit" });
  process.env.FAKE_CLAUDE_OUT = wrapped('{"codebase":"orbit","confidence":0.5,"reason":"maybe"}');
  assert.equal((await route(issue, CODEBASES)).codebase, null);
  process.env.FAKE_CLAUDE_OUT = wrapped('{"codebase":"mobile","confidence":0.99,"reason":"made up"}');
  assert.equal((await route(issue, CODEBASES)).codebase, null);
  process.env.FAKE_CLAUDE_OUT = "no json here";
  assert.deepEqual(await route(issue, CODEBASES), { codebase: null, confidence: 0, reason: "the router answered with no JSON" });
});

test("a failed or slow router is unsure, never a route", async () => {
  process.env.FAKE_CLAUDE_OUT = wrapped('{"codebase":"todo","confidence":1,"reason":"x"}');
  process.env.FAKE_CLAUDE_EXIT = "2";
  let a = await createRouter({ claude: FAKE, timeoutMs: 2000 })(issue, CODEBASES);
  assert.equal(a.codebase, null);
  assert.match(a.reason, /the router failed: exit 2/);
  delete process.env.FAKE_CLAUDE_EXIT;
  process.env.FAKE_CLAUDE_SLEEP_MS = "1500";
  a = await createRouter({ claude: FAKE, timeoutMs: 300 })(issue, CODEBASES);
  assert.match(a.reason, /the router failed: no answer in 0.3 s/);
  delete process.env.FAKE_CLAUDE_SLEEP_MS;
});
