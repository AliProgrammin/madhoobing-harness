// C044 & F112: Slim AGENTS.md (<= 8 KB, 0 simple-english lint issues), 4 default core skills,
// built-in Harness Plannotator (`./factory review`), native `.review.json` sync, and `./factory diagram`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const BASIC = path.resolve(HERE, "../templates/basic");
const LINT = path.join(BASIC, ".claude/skills/simple-english/lint.mjs");

function cleanEnv(extra = {}) {
  const env = { ...process.env, FACTORY_REVIEW_BUILTIN: "1", FACTORY_REVIEW_NO_CLOSE_TAB: "1", ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) {
    if (!(k in extra)) delete env[k];
  }
  return env;
}

function run(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    cwd: opts.cwd,
    encoding: "utf8",
    env: cleanEnv(opts.env),
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function json(args, opts = {}) {
  const r = run([...args, "--json"], opts);
  return { ...r, data: JSON.parse(r.stdout) };
}

function project(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "vnext-c044-f112-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, "app");
  const r = json(["create", dir]);
  assert.equal(r.code, 0, r.stderr);
  return { root, dir };
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function startReview(t, cwd, args, extraEnv = {}) {
  const child = spawn(process.execPath, [CLI, "review", ...args], {
    cwd,
    env: cleanEnv(extraEnv),
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => { try { child.kill("SIGTERM"); } catch {} });
  let stdout = "";
  let stderr = "";
  let resolved = false;
  let resolveUrl;
  let rejectUrl;
  const ready = new Promise((res, rej) => {
    resolveUrl = (v) => { if (!resolved) { resolved = true; res(v); } };
    rejectUrl = (e) => { if (!resolved) { resolved = true; rej(e); } };
    child.once("error", rejectUrl);
  });
  child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
  child.stderr.on("data", (d) => {
    stderr += d.toString("utf8");
    const m = stderr.match(/Review:\s+(http:\/\/127\.0\.0\.1:\d+)/);
    if (m) resolveUrl(m[1]);
  });
  const done = new Promise((res) => child.on("close", (code) => {
    rejectUrl(new Error(`review exited (${code}) before ready: ${stderr || stdout}`));
    res({ code, stdout, stderr });
  }));
  return { child, ready, done };
}

// ─────────────────────────────────────────── C044: AGENTS.md <= 8 KB + 4 core skills

test("C044: template AGENTS.md is <= 8,000 bytes and passes simple-english/lint.mjs with 0 issues", () => {
  const file = path.join(BASIC, "AGENTS.md");
  const bytes = Buffer.byteLength(fs.readFileSync(file, "utf8"), "utf8");
  assert.ok(bytes <= 8000, `AGENTS.md is ${bytes} bytes (limit 8,000)`);
  const r = spawnSync(process.execPath, [LINT, "--json", file], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const parsed = JSON.parse(r.stdout);
  assert.equal(parsed.total, 0, `expected 0 lint issues, got ${JSON.stringify(parsed.counts)}`);
});

test("C044: default create installs verify, lint-practices, session-review + 14 verbatim vendored skills, keeps output-styles/simple-english.md, and folds parallel rules into slot/next", (t) => {
  const { dir } = project(t);
  const installed = fs.readdirSync(path.join(dir, ".claude/skills")).sort();
  assert.deepEqual(installed, [
    "create-prd",
    "customer-journey-map",
    "grilling",
    "identify-assumptions-existing",
    "identify-assumptions-new",
    "impeccable",
    "install-anti-slop",
    "job-stories",
    "lint-practices",
    "migrate-oxlint-config",
    "opportunity-solution-tree",
    "prioritize-assumptions",
    "prioritize-features",
    "session-review",
    "user-stories",
    "value-proposition",
    "verify",
  ]);

  // Output style and settings.json still intact
  assert.ok(fs.existsSync(path.join(dir, ".claude/output-styles/simple-english.md")));
  const settings = JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"));
  assert.equal(settings.outputStyle, "simple-english");

  // Optional skills can still be listed and enabled
  const listed = json(["skills", "list"], { cwd: dir }).data.skills;
  for (const name of ["harness-cli", "browser-qa", "parallel-agents", "security-check", "red-team-review", "simple-english"]) {
    const entry = listed.find((s) => s.name === name);
    assert.ok(entry, `${name} appears in skills list`);
    assert.equal(entry.optional, true, `${name} is optional`);
    assert.equal(entry.installed, false, `${name} is off by default`);
  }
  assert.equal(listed.find((s) => s.name === "frontend-design"), undefined, "frontend-design removed from template");

  // verify/SKILL.md carries the 6-item security checklist and is concise
  const verify = fs.readFileSync(path.join(dir, ".claude/skills/verify/SKILL.md"), "utf8");
  assert.ok(verify.split("\n").length <= 115);
  assert.match(verify, /Auth and tenant boundary/);
  assert.match(verify, /Destructive operations/);

  // Parallel rules folded into slot take and next (when alsoReady is non-empty)
  const slotDir = fs.mkdtempSync(path.join(os.tmpdir(), "c044-slots-"));
  t.after(() => fs.rmSync(slotDir, { recursive: true, force: true }));
  const env = { FACTORY_SESSION: "sess-p", FACTORY_SLOT_DIR: slotDir };
  const slot = json(["slot", "take", "--as", "worker-1"], { cwd: dir, env });
  assert.equal(slot.code, 0);
  assert.match(slot.data.rules, /slot ports.*own files only.*worktree base.*kill by PID only.*memory\.md/);

  json(["ticket", "new", "First task"], { cwd: dir, env });
  json(["ticket", "new", "Second task"], { cwd: dir, env });
  const nxt = json(["next"], { cwd: dir, env });
  assert.equal(nxt.data.alsoReady.length, 1);
  assert.match(nxt.data.parallel, /slot ports.*own files only.*worktree base.*kill by PID only.*memory\.md/);
});

// ─────────────────────────────────────────── F112: Built-in ./factory review

test("F112: ./factory review --no-open serves HTML, /api/plan, /assets/<svg> (blocking traversal), and accepts POST /api/submit", async (t) => {
  const { root, dir } = project(t);
  const plansDir = path.join(dir, ".factory/plans");
  fs.mkdirSync(plansDir, { recursive: true });
  fs.writeFileSync(path.join(plansDir, "arch.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>');
  fs.writeFileSync(path.join(dir, "secret.svg"), "<svg>secret</svg>");
  const planPath = path.join(plansDir, "auth-plan.md");
  fs.writeFileSync(
    planPath,
    [
      "# Auth Architecture",
      "",
      "![System diagram](arch.svg)",
      "",
      "```mermaid",
      "flowchart LR",
      "  A[Browser] --> B[API]",
      "```",
      "",
      "### Q1: Session store",
      "- [ ] **Redis** - Fast expiry (Recommended)",
      "- [ ] **Postgres** - Zero extra infra",
    ].join("\n") + "\n",
  );

  const port = await findFreePort();
  const portFile = path.join(root, "port-record");
  const proc = startReview(t, dir, [".factory/plans/auth-plan.md", "--title", "Auth Architecture", "--port", String(port), "--no-open"], {
    FACTORY_REVIEW_PORT_FILE: portFile,
  });
  const url = await proc.ready;

  // --no-open does not write browser.url, but writes live state review.json
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/browser.url")));
  const liveState = JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/review.json"), "utf8"));
  assert.equal(liveState.url, url);
  assert.equal(liveState.title, "Auth Architecture");
  assert.equal(liveState.reviewFile, path.join(plansDir, "auth-plan.review.json"));

  // GET / serves Harness Plannotator HTML
  const htmlRes = await fetch(`${url}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /Harness Plan Review/);
  assert.match(html, /Auth Architecture/);

  // GET /api/plan returns pages + extracted decisions
  const planData = await fetch(`${url}/api/plan`).then((r) => r.json());
  assert.equal(planData.title, "Auth Architecture");
  assert.equal(planData.pages.length, 1);
  assert.equal(planData.pages[0].decisions.length, 1);
  assert.equal(planData.pages[0].decisions[0].id, "Q1");
  assert.deepEqual(planData.pages[0].decisions[0].options.map((o) => o.label), ["Redis", "Postgres"]);

  // GET /assets/arch.svg serves SVG, while traversal attempts are rejected with 403
  const svgRes = await fetch(`${url}/assets/arch.svg`);
  assert.equal(svgRes.status, 200);
  assert.match(svgRes.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(await svgRes.text(), /<circle/);

  const trav1 = await fetch(`${url}/assets/..%2F..%2Fsecret.svg`);
  assert.equal(trav1.status, 403, "encoded ../ traversal rejected");
  const trav2 = await fetch(`${url}/assets/nonexistent.svg`);
  assert.equal(trav2.status, 404);
  const badExt = await fetch(`${url}/assets/auth-plan.md`);
  assert.equal(badExt.status, 403, "non-image asset rejected");

  // Invalid POST /api/submit rejected with 400
  const badSubmit = await fetch(`${url}/api/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "maybe" }),
  });
  assert.equal(badSubmit.status, 400);

  // Valid POST /api/submit writes .review.json, prints JSON, removes state review.json, and exits 0
  const okSubmit = await fetch(`${url}/api/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      decision: "annotated",
      choices: { Q1: "Postgres" },
      comments: [{ section: "Auth Architecture", quote: "System diagram", text: "Add rate limiter box" }],
      feedback: "Use Postgres and add rate limiter",
    }),
  });
  assert.equal(okSubmit.status, 200);

  const finished = await proc.done;
  assert.equal(finished.code, 0, finished.stderr);
  // F140: the JSON of the answers, then the line that wakes the session.
  assert.equal(finished.stdout.trim().split("\n").at(-1), "The user sent the page. Read the answers above and continue.");
  const out = JSON.parse(finished.stdout.split("\n")[0]);
  assert.equal(out.version, 1);
  assert.equal(out.plan, ".factory/plans/auth-plan.md");
  assert.equal(out.title, "Auth Architecture");
  assert.equal(out.decision, "annotated");
  assert.deepEqual(out.choices, { Q1: "Postgres" });
  assert.equal(out.comments.length, 1);
  assert.equal(out.comments[0].text, "Add rate limiter box");
  assert.equal(out.feedback, "Use Postgres and add rate limiter");
  assert.ok(Date.parse(out.at) > 0);

  const saved = JSON.parse(fs.readFileSync(path.join(plansDir, "auth-plan.review.json"), "utf8"));
  assert.deepEqual(saved, out);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/review.json")));
});

test("F112: ./factory review --no-open resolves immediately when .review.json is written externally (Harness App Review tab sync)", async (t) => {
  const { root, dir } = project(t);
  const plansDir = path.join(dir, ".factory/plans");
  fs.mkdirSync(plansDir, { recursive: true });
  const planPath = path.join(plansDir, "app-sync.md");
  fs.writeFileSync(planPath, "# App Sync Plan\n\nReady for review.\n");
  const reviewPath = path.join(plansDir, "app-sync.review.json");

  const port = await findFreePort();
  const proc = startReview(t, dir, [".factory/plans/app-sync.md", "--port", String(port), "--no-open"], {
    FACTORY_REVIEW_PORT_FILE: path.join(root, "port-record-sync"),
  });
  await proc.ready;

  // Simulate Harness App Review tab writing .review.json directly
  const external = {
    version: 1,
    plan: ".factory/plans/app-sync.md",
    title: "App Sync Plan",
    decision: "approved",
    choices: { Q1: "Option A" },
    comments: [],
    feedback: "Approved from Harness App",
    at: new Date(Date.now() + 1000).toISOString(),
  };
  fs.writeFileSync(reviewPath, JSON.stringify(external, null, 2) + "\n");

  const finished = await proc.done;
  assert.equal(finished.code, 0, finished.stderr);
  // F140: the JSON of the answers, then the line that wakes the session.
  assert.equal(finished.stdout.trim().split("\n").at(-1), "The user sent the page. Read the answers above and continue.");
  const out = JSON.parse(finished.stdout.split("\n")[0]);
  assert.equal(out.decision, "approved");
  assert.equal(out.feedback, "Approved from Harness App");
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state/review.json")), "live review state cleaned up");
});

// ─────────────────────────────────────────── F112: Built-in ./factory diagram & help

test("F112: ./factory diagram validates .mmd files, rejects invalid/missing files, and help lists review + diagram", (t) => {
  const { dir } = project(t);
  const plansDir = path.join(dir, ".factory/plans");
  fs.mkdirSync(plansDir, { recursive: true });

  // Valid Mermaid file
  const goodMmd = path.join(plansDir, "flow.mmd");
  fs.writeFileSync(goodMmd, "%% Auth flow\nflowchart TD\n  User --> Login\n  Login --> App\n");
  const ok = json(["diagram", ".factory/plans/flow.mmd", "--out", ".factory/plans/flow-copy.mmd"], { cwd: dir });
  assert.equal(ok.code, 0, ok.stderr);
  assert.equal(ok.data.kind, "mermaid");
  assert.equal(ok.data.diagramType, "flowchart");
  assert.equal(ok.data.output, ".factory/plans/flow-copy.mmd");
  assert.match(ok.data.fence, /^```mermaid\n%% Auth flow/);
  assert.ok(fs.existsSync(path.join(plansDir, "flow-copy.mmd")));

  // Invalid Mermaid header rejected
  const badMmd = path.join(plansDir, "bad.mmd");
  fs.writeFileSync(badMmd, "notADiagram\n  A --> B\n");
  const bad = json(["diagram", ".factory/plans/bad.mmd"], { cwd: dir });
  assert.equal(bad.code, 2);
  assert.equal(bad.data.error.code, "invalid-mermaid");

  // Empty Mermaid file rejected
  const emptyMmd = path.join(plansDir, "empty.mermaid");
  fs.writeFileSync(emptyMmd, "%% only a comment\n");
  const empty = json(["diagram", ".factory/plans/empty.mermaid"], { cwd: dir });
  assert.equal(empty.code, 2);
  assert.equal(empty.data.error.code, "invalid-mermaid");

  // Missing file rejected
  const missing = json(["diagram", ".factory/plans/does-not-exist.mmd"], { cwd: dir });
  assert.equal(missing.code, 2);
  assert.equal(missing.data.error.code, "no-such-file");

  // Unsupported extension rejected
  const txt = path.join(plansDir, "notes.txt");
  fs.writeFileSync(txt, "hello\n");
  const unsup = json(["diagram", ".factory/plans/notes.txt"], { cwd: dir });
  assert.equal(unsup.code, 2);
  assert.equal(unsup.data.error.code, "unsupported-diagram");

  // Help documents both review and diagram
  const helpCmds = json(["help"], { cwd: dir }).data.commands.map((c) => c.name);
  assert.ok(helpCmds.includes("review"), "help lists review");
  assert.ok(helpCmds.includes("diagram"), "help lists diagram");
  assert.equal(run(["help", "review"], { cwd: dir }).code, 0);
  assert.equal(run(["help", "diagram"], { cwd: dir }).code, 0);
});
