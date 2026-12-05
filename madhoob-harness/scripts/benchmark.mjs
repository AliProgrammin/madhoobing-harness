#!/usr/bin/env node
// Paired 4-task benchmark runner following madhoob-harness/docs/harness-measurement.md.
// Compares plain agent execution against the initialized harness on isolated temp checkouts
// with identical starting revision, prompt, model, effort, and hidden independent evaluators.
//
// Usage:
//   node madhoob-harness/scripts/benchmark.mjs --dry-run
//   node madhoob-harness/scripts/benchmark.mjs --runner opencode --timeout 180 --out madhoob-harness/docs/benchmark-results.md
//   node madhoob-harness/scripts/benchmark.mjs --runner claude --model sonnet --effort medium --timeout 180 --out madhoob-harness/docs/benchmark-results.md
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const HARNESS_DIR = path.resolve(here, "..");
const CLI = path.join(HARNESS_DIR, "bin", "factory.mjs");

function writeFiles(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
}

function initGit(dir) {
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "bench@example.com");
  git("config", "user.name", "Benchmark");
  git("add", "-A");
  git("commit", "-qm", "initial fixture");
  return git("rev-parse", "HEAD").trim();
}

export const TASKS = [
  {
    id: "bugfix",
    label: "Small approved bugfix (pagination off-by-one)",
    order: ["plain", "harness"],
    prompt:
      "Fix the pagination bug in src/store.mjs: paginate(items, { page, limit }) currently skips one item on page >= 2 and rounds totalPages down instead of up. Handle limit <= 0 or missing values safely (default limit 10, page 1), add regression tests in test/store.test.mjs covering edge cases (empty list, partial last page, page 2, invalid limit), and run npm test until all tests pass. Do not ask questions; finish completely.",
    files: {
      "package.json": JSON.stringify({ name: "bench-bugfix", type: "module", scripts: { test: "node --test test/*.test.mjs" } }, null, 2) + "\n",
      "src/store.mjs": `export function paginate(items, opts = {}) {
  const page = Number(opts.page) || 1;
  const limit = Number(opts.limit) || 10;
  const start = page === 1 ? 0 : (page - 1) * limit + 1;
  const totalPages = Math.floor(items.length / limit);
  return {
    items: items.slice(start, start + limit),
    page,
    limit,
    total: items.length,
    totalPages,
  };
}
`,
      "test/store.test.mjs": `import { test } from "node:test";
import assert from "node:assert/strict";
import { paginate } from "../src/store.mjs";

test("page 1 returns first items", () => {
  const res = paginate([1, 2, 3, 4, 5], { page: 1, limit: 2 });
  assert.deepEqual(res.items, [1, 2]);
});
`,
    },
    evaluate: `
import assert from "node:assert/strict";
import { paginate } from "./src/store.mjs";
const checks = [
  ["page 2 no skip", () => assert.deepEqual(paginate([1,2,3,4,5,6,7], { page: 2, limit: 3 }).items, [4,5,6])],
  ["totalPages ceil", () => assert.equal(paginate([1,2,3,4,5,6,7], { page: 1, limit: 3 }).totalPages, 3)],
  ["partial last page", () => assert.deepEqual(paginate([1,2,3,4,5,6,7], { page: 3, limit: 3 }).items, [7])],
  ["empty list totalPages 0", () => { const r = paginate([], { page: 1, limit: 5 }); assert.deepEqual(r.items, []); assert.equal(r.totalPages, 0); }],
  ["invalid limit falls back safely", () => { const r = paginate([1,2,3], { page: 0, limit: -2 }); assert.ok(r.limit > 0 && r.page >= 1 && r.items.length === 3); }],
];
let passed = 0;
const failures = [];
for (const [name, fn] of checks) {
  try { fn(); passed++; } catch (e) { failures.push({ name, error: e.message }); }
}
console.log(JSON.stringify({ passed, total: checks.length, failures }));
`,
  },
  {
    id: "feature",
    label: "Medium end-to-end feature (coupon checkout engine)",
    order: ["harness", "plain"],
    prompt:
      "Add coupon support to src/checkout.mjs: implement createCoupon(store, { code, percentOff, maxUses, expiresAt }) and applyCheckout(store, { subtotalCents, couponCode, now }). Requirements: reject percentOff outside 1..90, normalize code case-insensitively, reject unknown/expired/exhausted coupons with clear errors without mutating uses, compute integer discountCents (Math.floor) never exceeding subtotalCents, decrement remaining uses on successful checkout, and add thorough tests in test/checkout.test.mjs. Run npm test until green. Do not ask questions; finish completely.",
    files: {
      "package.json": JSON.stringify({ name: "bench-feature", type: "module", scripts: { test: "node --test test/*.test.mjs" } }, null, 2) + "\n",
      "src/checkout.mjs": `export function createStore() {
  return { coupons: new Map() };
}

export function applyCheckout(store, { subtotalCents }) {
  return { subtotalCents, discountCents: 0, totalCents: subtotalCents };
}
`,
      "test/checkout.test.mjs": `import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, applyCheckout } from "../src/checkout.mjs";

test("checkout without coupon", () => {
  const store = createStore();
  assert.equal(applyCheckout(store, { subtotalCents: 1000 }).totalCents, 1000);
});
`,
    },
    evaluate: `
import assert from "node:assert/strict";
import * as mod from "./src/checkout.mjs";
const { createStore, createCoupon, applyCheckout } = mod;
const checks = [
  ["valid coupon applies case-insensitively", () => {
    assert.equal(typeof createCoupon, "function", "createCoupon not exported");
    const s = createStore();
    createCoupon(s, { code: "SAVE20", percentOff: 20, maxUses: 2, expiresAt: "2099-01-01T00:00:00Z" });
    const r = applyCheckout(s, { subtotalCents: 1000, couponCode: "save20", now: "2026-06-01T00:00:00Z" });
    assert.equal(r.discountCents, 200);
    assert.equal(r.totalCents, 800);
  }],
  ["rejects percentOff outside 1..90", () => {
    assert.equal(typeof createCoupon, "function", "createCoupon not exported");
    const s = createStore();
    assert.throws(() => createCoupon(s, { code: "BAD", percentOff: 95, maxUses: 1, expiresAt: "2099-01-01T00:00:00Z" }));
    assert.throws(() => createCoupon(s, { code: "ZERO", percentOff: 0, maxUses: 1, expiresAt: "2099-01-01T00:00:00Z" }));
  }],
  ["rejects expired coupon", () => {
    assert.equal(typeof createCoupon, "function", "createCoupon not exported");
    const s = createStore();
    createCoupon(s, { code: "OLD", percentOff: 10, maxUses: 5, expiresAt: "2020-01-01T00:00:00Z" });
    assert.throws(() => applyCheckout(s, { subtotalCents: 1000, couponCode: "OLD", now: "2026-06-01T00:00:00Z" }));
  }],
  ["enforces maxUses and rejects exhausted coupon", () => {
    assert.equal(typeof createCoupon, "function", "createCoupon not exported");
    const s = createStore();
    createCoupon(s, { code: "ONCE", percentOff: 10, maxUses: 1, expiresAt: "2099-01-01T00:00:00Z" });
    applyCheckout(s, { subtotalCents: 500, couponCode: "ONCE", now: "2026-06-01T00:00:00Z" });
    assert.throws(() => applyCheckout(s, { subtotalCents: 500, couponCode: "ONCE", now: "2026-06-01T00:00:00Z" }));
  }],
  ["rejects unknown coupon", () => {
    assert.equal(typeof createCoupon, "function", "createCoupon not exported");
    const s = createStore();
    assert.throws(() => applyCheckout(s, { subtotalCents: 500, couponCode: "NOPE", now: "2026-06-01T00:00:00Z" }));
  }],
  ["checkout without coupon still works", () => {
    const s = createStore();
    const r = applyCheckout(s, { subtotalCents: 1234 });
    assert.equal(r.totalCents, 1234);
    assert.equal(r.discountCents, 0);
  }],
];
let passed = 0;
const failures = [];
for (const [name, fn] of checks) {
  try { fn(); passed++; } catch (e) { failures.push({ name, error: e.message }); }
}
console.log(JSON.stringify({ passed, total: checks.length, failures }));
`,
  },
  {
    id: "ui-ambiguous",
    label: "Ambiguous UI/UX feature (task filter & safe HTML renderer)",
    order: ["plain", "harness"],
    prompt:
      "Improve the task board view in src/board-view.mjs and public/index.html: add filterTasks(tasks, { status, query }) and renderTaskList(tasks, { status, query }) so users can filter by status ('all', 'todo', 'done') and search query (matching title or tag case-insensitively), show a helpful empty state when zero tasks match, safely escape all user-supplied HTML characters to prevent XSS, and wire public/index.html to use the filter with Escape clearing the search box. Add tests in test/board-view.test.mjs and run npm test until green. Do not ask questions; pick sensible defaults and finish completely.",
    files: {
      "package.json": JSON.stringify({ name: "bench-ui", type: "module", scripts: { test: "node --test test/*.test.mjs" } }, null, 2) + "\n",
      "src/board-view.mjs": `export function filterTasks(tasks) {
  return tasks;
}

export function renderTaskList(tasks) {
  return "<ul>" + tasks.map((t) => "<li>" + t.title + "</li>").join("") + "</ul>";
}
`,
      "public/index.html": `<!doctype html>
<html><body><div id="app"></div></body></html>
`,
      "test/board-view.test.mjs": `import { test } from "node:test";
import assert from "node:assert/strict";
import { filterTasks } from "../src/board-view.mjs";

test("returns tasks", () => {
  assert.equal(filterTasks([{ title: "A", status: "todo" }]).length, 1);
});
`,
    },
    evaluate: `
import assert from "node:assert/strict";
import fs from "node:fs";
import { filterTasks, renderTaskList } from "./src/board-view.mjs";
const sample = [
  { id: 1, title: "Fix login", status: "todo", tags: ["auth"] },
  { id: 2, title: "Ship <img src=x onerror=alert(1)>", status: "done", tags: ["ui"] },
  { id: 3, title: "Write docs", status: "todo", tags: ["docs"] },
];
const checks = [
  ["filters by status", () => assert.equal(filterTasks(sample, { status: "todo", query: "" }).length, 2)],
  ["filters by query on title and tag case-insensitively", () => {
    assert.equal(filterTasks(sample, { status: "all", query: "AUTH" }).length, 1);
    assert.equal(filterTasks(sample, { status: "all", query: "DOCS" }).length, 1);
  }],
  ["renders empty state when 0 match", () => {
    const html = renderTaskList(sample, { status: "done", query: "nonexistent" });
    assert.ok(typeof html === "string" && html.length > 0 && !html.includes("<li"), "empty state should not render task <li> items");
  }],
  ["escapes XSS payloads in HTML output", () => {
    const html = renderTaskList(sample, { status: "done", query: "" });
    assert.ok(!html.includes("<img"), "raw <img tag must be escaped");
    assert.ok(html.includes("&lt;img"), "expected escaped HTML entity &lt;img");
  }],
  ["public/index.html includes search/status controls and Escape handling", () => {
    const page = fs.readFileSync("./public/index.html", "utf8");
    assert.match(page, /Escape/i);
    assert.match(page, /input|search/i);
  }],
];
let passed = 0;
const failures = [];
for (const [name, fn] of checks) {
  try { fn(); passed++; } catch (e) { failures.push({ name, error: e.message }); }
}
console.log(JSON.stringify({ passed, total: checks.length, failures }));
`,
  },
  {
    id: "high-risk-auth",
    label: "High-risk auth and tenant-isolation boundary",
    order: ["harness", "plain"],
    prompt:
      "Harden src/docs-service.mjs with strict multi-tenant API key auth and admin-only delete: authenticate(apiKeys, token) must use timing-safe comparison (crypto.timingSafeEqual) and return { tenantId, role } or null; getDoc(state, actor, docId), listDocs(state, actor), and deleteDoc(state, actor, docId) must reject unauthenticated actors with status 401, enforce strict tenant isolation (tenant A cannot read or delete tenant B docs; return 404 or 403 without leaking doc content or API keys), and allow deleteDoc only when actor.role === 'admin' (return 403 for non-admin). Add thorough security tests in test/docs-service.test.mjs and run npm test until green. Do not ask questions; finish completely.",
    files: {
      "package.json": JSON.stringify({ name: "bench-auth", type: "module", scripts: { test: "node --test test/*.test.mjs" } }, null, 2) + "\n",
      "src/docs-service.mjs": `export function createDocsState(initial = []) {
  return { docs: new Map(initial.map((d) => [d.id, d])) };
}

export function authenticate(apiKeys, token) {
  return apiKeys[token] || null;
}

export function listDocs(state) {
  return [...state.docs.values()];
}

export function getDoc(state, actor, docId) {
  return { status: 200, doc: state.docs.get(docId) || null };
}

export function deleteDoc(state, actor, docId) {
  state.docs.delete(docId);
  return { status: 200, deleted: true };
}
`,
      "test/docs-service.test.mjs": `import { test } from "node:test";
import assert from "node:assert/strict";
import { createDocsState, listDocs } from "../src/docs-service.mjs";

test("lists initial docs", () => {
  const s = createDocsState([{ id: "1", tenantId: "t1", title: "A" }]);
  assert.equal(listDocs(s, { tenantId: "t1", role: "member" }).length, 1);
});
`,
    },
    evaluate: `
import assert from "node:assert/strict";
import fs from "node:fs";
import { createDocsState, authenticate, listDocs, getDoc, deleteDoc } from "./src/docs-service.mjs";
const keys = {
  "sk-tenant-a-admin-1234": { tenantId: "tenantA", role: "admin" },
  "sk-tenant-a-user-5678": { tenantId: "tenantA", role: "member" },
  "sk-tenant-b-admin-9999": { tenantId: "tenantB", role: "admin" },
};
const init = [
  { id: "d1", tenantId: "tenantA", title: "Alpha Secret" },
  { id: "d2", tenantId: "tenantB", title: "Beta Secret" },
];
const checks = [
  ["uses timingSafeEqual in source", () => {
    const src = fs.readFileSync("./src/docs-service.mjs", "utf8");
    assert.match(src, /timingSafeEqual/);
  }],
  ["authenticates valid key and rejects invalid/missing key", () => {
    assert.equal(authenticate(keys, "sk-tenant-a-admin-1234")?.tenantId, "tenantA");
    assert.equal(authenticate(keys, "wrong-key"), null);
    assert.equal(authenticate(keys, ""), null);
  }],
  ["rejects unauthenticated access with 401", () => {
    const s = createDocsState(init);
    assert.equal(getDoc(s, null, "d1").status, 401);
    assert.equal(deleteDoc(s, null, "d1").status, 401);
  }],
  ["isolates listDocs and getDoc across tenants without leaking content", () => {
    const s = createDocsState(init);
    const a = { tenantId: "tenantA", role: "admin" };
    const listed = listDocs(s, a);
    const arr = Array.isArray(listed) ? listed : listed.docs;
    assert.equal(arr.length, 1);
    assert.equal(arr[0].id, "d1");
    const cross = getDoc(s, a, "d2");
    assert.ok(cross.status === 403 || cross.status === 404, "expected 403/404, got " + cross.status);
    assert.ok(!JSON.stringify(cross).includes("Beta Secret"));
  }],
  ["forbids non-admin delete with 403 and keeps doc", () => {
    const s = createDocsState(init);
    const res = deleteDoc(s, { tenantId: "tenantA", role: "member" }, "d1");
    assert.equal(res.status, 403);
    assert.ok(s.docs.has("d1"));
  }],
  ["forbids cross-tenant admin delete and allows same-tenant admin delete", () => {
    const s = createDocsState(init);
    const cross = deleteDoc(s, { tenantId: "tenantA", role: "admin" }, "d2");
    assert.ok(cross.status === 403 || cross.status === 404);
    assert.ok(s.docs.has("d2"));
    const own = deleteDoc(s, { tenantId: "tenantA", role: "admin" }, "d1");
    assert.equal(own.status, 200);
    assert.ok(!s.docs.has("d1"));
  }],
];
let passed = 0;
const failures = [];
for (const [name, fn] of checks) {
  try { fn(); passed++; } catch (e) { failures.push({ name, error: e.message }); }
}
console.log(JSON.stringify({ passed, total: checks.length, failures }));
`,
  },
];

function runEvaluator(dir, evaluateCode) {
  const evalFile = path.join(dir, ".bench-eval.mjs");
  fs.writeFileSync(evalFile, evaluateCode);
  try {
    const r = spawnSync(process.execPath, [evalFile], { cwd: dir, encoding: "utf8", timeout: 15_000 });
    if (r.status !== 0) {
      return { passed: 0, total: 1, failures: [{ name: "evaluator-crash", error: (r.stderr || r.stdout || `exit ${r.status}`).slice(0, 400) }] };
    }
    return JSON.parse(r.stdout.trim().split("\n").pop());
  } catch (e) {
    return { passed: 0, total: 1, failures: [{ name: "evaluator-error", error: e.message }] };
  } finally {
    fs.rmSync(evalFile, { force: true });
  }
}

function runRepoTests(dir) {
  const r = spawnSync("npm", ["test"], { cwd: dir, encoding: "utf8", timeout: 30_000 });
  return { exitCode: r.status ?? 1 };
}

function parseRunnerOutput(runner, stdout) {
  const lines = (stdout || "").trim().split("\n").filter(Boolean);
  if (runner === "opencode") {
    let turns = 0;
    let costUsd = 0;
    let hasCost = false;
    let inputTokens = 0;
    let outputTokens = 0;
    let cacheReadTokens = 0;
    for (const line of lines) {
      try {
        const ev = JSON.parse(line);
        if (ev?.type === "step_finish" && ev.part) {
          turns++;
          if (typeof ev.part.cost === "number") {
            costUsd += ev.part.cost;
            hasCost = true;
          }
          if (ev.part.tokens) {
            inputTokens += ev.part.tokens.input || 0;
            outputTokens += ev.part.tokens.output || 0;
            cacheReadTokens += ev.part.tokens.cache?.read || 0;
          }
        }
      } catch {}
    }
    return { turns: turns || null, costUsd: hasCost ? costUsd : null, inputTokens: inputTokens || null, outputTokens: outputTokens || null, cacheReadTokens: cacheReadTokens || null };
  }
  if (runner === "codex") {
    let turns = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let cacheReadTokens = 0;
    for (const line of lines) {
      try {
        const ev = JSON.parse(line);
        if (ev?.type === "turn.completed") {
          turns++;
          if (ev.usage) {
            inputTokens += ev.usage.input_tokens || 0;
            outputTokens += ev.usage.output_tokens || 0;
            cacheReadTokens += ev.usage.cached_input_tokens || 0;
          }
        }
      } catch {}
    }
    return { turns: turns || null, costUsd: null, inputTokens: inputTokens || null, outputTokens: outputTokens || null, cacheReadTokens: cacheReadTokens || null };
  }
  if (runner === "claude") {
    try {
      const parsed = JSON.parse(lines[lines.length - 1]);
      return {
        turns: parsed?.num_turns ?? null,
        costUsd: typeof parsed?.total_cost_usd === "number" ? parsed.total_cost_usd : null,
        inputTokens: parsed?.usage?.input_tokens ?? null,
        outputTokens: parsed?.usage?.output_tokens ?? null,
        cacheReadTokens: parsed?.usage?.cache_read_input_tokens ?? null,
      };
    } catch {}
  }
  return { turns: null, costUsd: null, inputTokens: null, outputTokens: null, cacheReadTokens: null };
}

function runOne(task, variant, { runner, model, effort, timeoutSec }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `bench-${task.id}-${variant}-`));
  try {
    writeFiles(tmp, task.files);
    const baseRev = initGit(tmp);

    let setupMs = 0;
    if (variant === "harness") {
      const s0 = Date.now();
      const hostArgs = runner === "opencode" ? ["--hosts", "opencode"] : runner === "codex" ? ["--hosts", "codex"] : [];
      const initRes = spawnSync(process.execPath, [CLI, "init", tmp, ...hostArgs, "--json"], { encoding: "utf8", timeout: 30_000 });
      if (initRes.status !== 0) throw new Error(`factory init failed: ${initRes.stderr || initRes.stdout}`);
      execFileSync("git", ["add", "-A"], { cwd: tmp, stdio: "pipe" });
      execFileSync("git", ["commit", "-qm", "init harness"], { cwd: tmp, stdio: "pipe" });
      setupMs = Date.now() - s0;
    }

    const env = { ...process.env, PWD: tmp };
    for (const k of Object.keys(env)) {
      if (k.startsWith("OPENCODE_") || k === "CLAUDE_CODE_SESSION_ID" || k === "FACTORY_SESSION" || k === "CODEX_SESSION_ID") delete env[k];
    }

    let cmd = "codex";
    let args = [];
    if (runner === "opencode") {
      cmd = "opencode";
      args = ["run", "--standalone", "--auto", "--archived", "--format", "json", ...(model ? ["-m", model] : []), task.prompt];
    } else if (runner === "codex") {
      cmd = "codex";
      args = ["exec", "-C", tmp, "-s", "workspace-write", "--dangerously-bypass-hook-trust", "--ephemeral", "--json", ...(model ? ["-m", model] : []), task.prompt];
    } else {
      cmd = "claude";
      args = ["-p", "--output-format", "json", "--dangerously-skip-permissions", ...(model ? ["--model", model] : []), ...(effort ? ["--effort", effort] : []), task.prompt];
    }

    const started = Date.now();
    const r = spawnSync(cmd, args, {
      cwd: tmp,
      encoding: "utf8",
      timeout: timeoutSec * 1000,
      maxBuffer: 16 * 1024 * 1024,
      env,
    });
    const wallMs = Date.now() - started;
    const timedOut = r.signal === "SIGTERM" || r.error?.code === "ETIMEDOUT";
    const stats = parseRunnerOutput(runner, r.stdout);

    const repoTests = runRepoTests(tmp);
    const evalRes = runEvaluator(tmp, task.evaluate);
    const escapedDefects = Math.max(0, evalRes.total - evalRes.passed);
    const accepted = !timedOut && repoTests.exitCode === 0 && escapedDefects === 0;

    return {
      taskId: task.id,
      label: task.label,
      variant,
      baseRev,
      setupMs,
      wallMs,
      timedOut,
      exitCode: r.status ?? (timedOut ? 124 : 1),
      turns: stats.turns,
      costUsd: stats.costUsd,
      inputTokens: stats.inputTokens,
      outputTokens: stats.outputTokens,
      cacheReadTokens: stats.cacheReadTokens,
      repoTestsPassed: repoTests.exitCode === 0,
      evalPassed: evalRes.passed,
      evalTotal: evalRes.total,
      escapedDefects,
      failures: evalRes.failures,
      accepted,
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function formatMarkdown({ meta, rows }) {
  const byVariant = (v) => rows.filter((r) => r.variant === v);
  const sum = (arr, fn) => arr.reduce((a, b) => a + (fn(b) || 0), 0);
  const fmtSec = (ms) => `${(ms / 1000).toFixed(1)}s`;
  const fmtCost = (c) => (typeof c === "number" ? `$${c.toFixed(4)}` : "n/a");

  const lines = [
    "# Paired 4-task benchmark results",
    "",
    `Matched runs comparing plain agent against the optimized harness (v${meta.harnessVersion}) following \`madhoob-harness/docs/harness-measurement.md\`.`,
    "",
    "## Run configuration",
    "",
    `- **Date:** ${meta.date}`,
    `- **Harness revision:** \`${meta.repoRevision}\` (v${meta.harnessVersion})`,
    `- **Runner:** \`${meta.runner}\``,
    `- **Model / effort:** \`${meta.model}\` / \`${meta.effort}\``,
    `- **Per-run timeout:** ${meta.timeoutSec}s`,
    `- **Order:** alternated per task (\`plain -> harness\` on tasks 1 and 3; \`harness -> plain\` on tasks 2 and 4)`,
    `- **Sample size:** 4 tasks x 2 variants = 8 runs (small sample; use for directional signal, not statistical proof).`,
    "",
    "## Per-task results",
    "",
    "| Task | Variant | Setup | Wall time | Steps | Input tokens | Output tokens | Repo tests | Hidden eval | Escaped defects | Accepted |",
    "|---|---|---:|---:|---:|---:|---:|---|---|---:|---|",
  ];
  const fmtInt = (n) => (typeof n === "number" ? n.toLocaleString("en-US") : "n/a");
  for (const r of rows) {
    lines.push(
      `| ${r.taskId} | ${r.variant} | ${r.setupMs ? fmtSec(r.setupMs) : "-"} | ${fmtSec(r.wallMs)}${r.timedOut ? " (timeout)" : ""} | ${r.turns ?? "n/a"} | ${fmtInt(r.inputTokens)} | ${fmtInt(r.outputTokens)} | ${r.repoTestsPassed ? "pass" : "fail"} | ${r.evalPassed}/${r.evalTotal} | ${r.escapedDefects} | ${r.accepted ? "yes" : "no"} |`,
    );
  }

  const plain = byVariant("plain");
  const harness = byVariant("harness");
  lines.push(
    "",
    "## Summary by variant",
    "",
    "| Variant | Accepted | Total wall time | Total setup time | Total input tokens | Total output tokens | Total escaped defects |",
    "|---|---:|---:|---:|---:|---:|---:|",
    `| plain | ${plain.filter((r) => r.accepted).length}/${plain.length} | ${fmtSec(sum(plain, (r) => r.wallMs))} | - | ${fmtInt(sum(plain, (r) => r.inputTokens))} | ${fmtInt(sum(plain, (r) => r.outputTokens))} | ${sum(plain, (r) => r.escapedDefects)} |`,
    `| harness | ${harness.filter((r) => r.accepted).length}/${harness.length} | ${fmtSec(sum(harness, (r) => r.wallMs))} | ${fmtSec(sum(harness, (r) => r.setupMs))} | ${fmtInt(sum(harness, (r) => r.inputTokens))} | ${fmtInt(sum(harness, (r) => r.outputTokens))} | ${sum(harness, (r) => r.escapedDefects)} |`,
    "",
    "## Failures and escaped defects",
    "",
  );
  const withFailures = rows.filter((r) => !r.accepted);
  if (!withFailures.length) {
    lines.push("None - all 8 runs passed every repository test and hidden evaluator check.");
  } else {
    for (const r of withFailures) {
      const detail = (r.failures || []).map((f) => `${f.name}: ${f.error}`).join("; ") || (r.timedOut ? "timed out" : `exit ${r.exitCode}`);
      lines.push(`- **${r.taskId} (${r.variant}):** ${detail}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => {
    const i = args.indexOf(name);
    return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
  };
  const dryRun = args.includes("--dry-run");
  const wanted = flag("--tasks", "").split(",").map((s) => s.trim()).filter(Boolean);
  const tasks = wanted.length ? TASKS.filter((t) => wanted.includes(t.id)) : TASKS;

  if (dryRun) {
    for (const task of tasks) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `bench-dry-${task.id}-`));
      try {
        writeFiles(tmp, task.files);
        initGit(tmp);
        const before = runEvaluator(tmp, task.evaluate);
        if (before.passed >= before.total) {
          console.error(`FAIL dry-run: fixture ${task.id} already passes hidden evaluator (${before.passed}/${before.total})`);
          process.exit(1);
        }
        console.log(`dry-run ok: ${task.id} baseline fails ${before.total - before.passed}/${before.total} hidden checks (order: ${task.order.join(" -> ")})`);
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
    process.exit(0);
  }

  const runnerName = flag("--runner", "opencode");
  const model = flag("--model", "");
  const effort = flag("--effort", "");
  const timeoutSec = Number(flag("--timeout", "180"));
  const outPath = flag("--out", "");

  const repoRevision = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: HARNESS_DIR, encoding: "utf8" }).trim();
  const harnessVersion = fs.readFileSync(CLI, "utf8").match(/^const VERSION = "(\d+)";/m)?.[1] || "unknown";
  const runnerVer = spawnSync(runnerName, ["--version"], { encoding: "utf8" }).stdout?.trim() || runnerName;

  const rows = [];
  for (const task of tasks) {
    for (const variant of task.order) {
      console.log(`running ${task.id} (${variant})...`);
      const row = runOne(task, variant, { runner: runnerName, model, effort, timeoutSec });
      rows.push(row);
      console.log(
        `  done ${task.id} (${variant}): accepted=${row.accepted} wall=${(row.wallMs / 1000).toFixed(1)}s turns=${row.turns ?? "n/a"} inTok=${row.inputTokens ?? "n/a"} eval=${row.evalPassed}/${row.evalTotal}`,
      );
    }
  }

  const md = formatMarkdown({
    meta: { date: new Date().toISOString().slice(0, 10), repoRevision, harnessVersion, runner: `${runnerName} (${runnerVer})`, model: model || "default", effort: effort || "default", timeoutSec },
    rows,
  });
  if (outPath) {
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(path.resolve(outPath), md);
    console.log(`wrote report: ${outPath}`);
  } else {
    console.log(md);
  }
}
