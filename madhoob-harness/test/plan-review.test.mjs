// F078 & F112: the plan-review skill opens every page at one localhost address using the
// built-in Harness Plannotator server (no external plannotator binary required), and carries
// the architecture-diagrams tool.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, "../bin/factory.mjs");
const TEMPLATES = path.resolve(here, "../templates");
const DIAGRAMS = path.join(TEMPLATES, "basic/.factory/tools/architecture-diagrams");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");

function tmp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "plan-review-test-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fixture(t) {
  const dir = tmp(t);
  const root = path.join(dir, "project");
  const r = spawnSync(process.execPath, [CLI, "create", root, "--json"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  fs.mkdirSync(path.join(root, ".factory/plans"), { recursive: true });
  fs.writeFileSync(path.join(root, ".factory/plans/plan.md"), "# Checkout plan\n\n### Q1: Payment provider\n- [ ] **Stripe** - Built-in webhooks (Recommended)\n- [ ] **Paddle** - Merchant of record\n");
  fs.writeFileSync(path.join(root, ".factory/plans/how.html"), "<h1>How</h1>\n");
  const record = path.join(dir, "review-port");
  const env = { ...process.env, FACTORY_REVIEW_PORT_FILE: record, FACTORY_REVIEW_NO_CLOSE_TAB: "1", FACTORY_REVIEW_BUILTIN: "1" };
  const runSync = (...args) => spawnSync(process.execPath, [CLI, "review", ...args], { cwd: root, encoding: "utf8", env });
  const start = (...args) => {
    const child = spawn(process.execPath, [CLI, "review", ...args], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    t.after(() => { try { child.kill("SIGTERM"); } catch {} });
    let stdout = "";
    let stderr = "";
    let resolveUrl;
    const ready = new Promise((res) => { resolveUrl = res; });
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => {
      const s = d.toString("utf8");
      stderr += s;
      const m = stderr.match(/Review:\s+(http:\/\/127\.0\.0\.1:\d+)/);
      if (m) resolveUrl(m[1]);
    });
    const done = new Promise((res) => child.on("close", (code) => res({ status: code, stdout, stderr })));
    return { child, ready, done };
  };
  return { root, record, runSync, start };
}

const free = (port) => new Promise((resolve) => {
  const probe = net.createServer();
  probe.once("error", () => resolve(false));
  probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
});
const PORTS = Array.from({ length: 10 }, (_, i) => 4390 + i);
async function firstFree() {
  for (const port of PORTS) if (await free(port)) return port;
  return null;
}

test("F078 F112: review.mjs opens every page on the built-in server at the first free fixed port and writes browser.url + review.json", async (t) => {
  const f = fixture(t);
  const port = await firstFree();
  if (port === null) return t.skip("each port from 4390 to 4399 is busy on this machine");

  const proc = f.start("--title", "Checkout plan", ".factory/plans/plan.md", ".factory/plans/how.html");
  const url = await proc.ready;
  assert.equal(url, `http://127.0.0.1:${port}`);
  assert.equal(read(f.root, ".factory/state/browser.url").trim(), url);

  const waits = JSON.parse(read(f.root, ".factory/state/review.json"));
  assert.equal(waits.url, url);
  assert.equal(waits.title, "Checkout plan");
  assert.deepEqual(waits.pages, [path.join(f.root, ".factory/plans/plan.md"), path.join(f.root, ".factory/plans/how.html")]);
  assert.equal(waits.reviewFile, path.join(f.root, ".factory/plans/plan.review.json"));

  const html = await fetch(`${url}/`).then((r) => r.text());
  assert.match(html, /window\.close\(\)/, "review page closes itself after submit");
  const stickyAt = html.indexOf(".toc, .comments-rail { position: sticky;");
  const mediaAt = html.indexOf("@media (max-width: 1100px)");
  assert.ok(stickyAt > 0 && mediaAt > stickyAt, "narrow-viewport @media rule comes after base sticky rule so TOC does not overlap text");
  assert.match(html.slice(mediaAt), /\.toc,\s*\.comments-rail\s*\{[^}]*position:\s*static/);

  const planResp = await fetch(`${url}/api/plan`).then((r) => r.json());
  assert.equal(planResp.pages.length, 2);
  assert.equal(planResp.pages[0].decisions.length, 1);
  assert.equal(planResp.pages[0].decisions[0].id, "Q1");

  const submit = await fetch(`${url}/api/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approved", choices: { Q1: "Stripe" }, comments: [], feedback: "Ship it" }),
  });
  assert.equal(submit.status, 200);

  const r = await proc.done;
  assert.equal(r.status, 0, r.stderr);
  // F140: the JSON of the answers, then the last line that wakes the session.
  const [gotLine, sentLine] = r.stdout.trim().split("\n");
  assert.equal(sentLine, "The user sent the page. Read the answers above and continue.");
  const got = JSON.parse(gotLine);
  assert.equal(got.decision, "approved");
  assert.deepEqual(got.choices, { Q1: "Stripe" });
  assert.ok(!fs.existsSync(path.join(f.root, ".factory/state/review.json")), "state review.json is removed on completion");
  assert.equal(await free(port), true, "server process exited and released its port");
  assert.equal(JSON.parse(read(f.root, ".factory/plans/plan.review.json")).decision, "approved");
});

test("F078 F112: a busy port moves the review to the next port of the fixed range", async (t) => {
  const f = fixture(t);
  const port = await firstFree();
  if (port === null || port === 4399) return t.skip("no two free ports from 4390 to 4399 on this machine");
  const holder = net.createServer();
  await new Promise((resolve) => holder.listen(port, "127.0.0.1", resolve));
  t.after(() => holder.close());
  let next = null;
  for (const p of PORTS.filter((p) => p > port)) if (await free(p)) { next = p; break; }
  if (next === null) return t.skip("no second free port from 4390 to 4399 on this machine");

  const proc = f.start("--title", "Plan", ".factory/plans/plan.md");
  const url = await proc.ready;
  assert.equal(url, `http://127.0.0.1:${next}`);
  await fetch(`${url}/api/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approved" }),
  });
  const r = await proc.done;
  assert.equal(r.status, 0, r.stderr);
});

test("F078: a missing page is a usage error, before any session opens", (t) => {
  const f = fixture(t);
  assert.equal(f.runSync("--title", "Plan", ".factory/plans/none.md").status, 2);
  assert.equal(f.runSync("--title", "Plan").status, 2);
});

test("F078 F112: AGENTS.md points directly to ./factory review (Plannotator) and CLI help documents review + diagram", () => {
  const agreement = read(TEMPLATES, "basic/AGENTS.md");
  assert.match(agreement, /Review in Interrogator: `\.\/factory review`/);
  const reviewHelp = spawnSync(process.execPath, [CLI, "help", "review"], { encoding: "utf8" }).stdout;
  const diagramHelp = spawnSync(process.execPath, [CLI, "help", "diagram"], { encoding: "utf8" }).stdout;
  assert.match(reviewHelp, /4390/);
  assert.match(diagramHelp, /\.factory\/tools\/architecture-diagrams\/scripts\/generate\.py/);
});

test("F078: the architecture-diagrams tool is embedded without its Python environment", () => {
  for (const rel of ["SKILL.md", "requirements.txt", "scripts/generate.py", "scripts/setup.sh", "src/templates/basic-template.py",
    "src/examples/aws-architecture.py", "docs/icon-reference.md", "docs/icons/aws.md"]) {
    assert.ok(fs.existsSync(path.join(DIAGRAMS, rel)), rel);
  }
  assert.ok(!fs.existsSync(path.join(DIAGRAMS, ".venv")), "no .venv is shipped");
  const reference = read(DIAGRAMS, "SKILL.md");
  assert.ok(reference.includes(".factory/state/architecture-diagrams/.venv"));
  assert.ok(reference.includes(".factory/tools/architecture-diagrams/scripts/generate.py"));
  assert.doesNotMatch(reference, /~\/\.claude\/skills\/architecture-diagrams/, "no path to a global copy");
  for (const script of ["scripts/generate.py", "scripts/setup.sh"]) {
    assert.ok(read(DIAGRAMS, script).includes("architecture-diagrams"), script);
    assert.doesNotMatch(read(DIAGRAMS, script), /SKILL_DIR[^\n]*\.venv/, `${script} makes no environment in the skill folder`);
  }
});

test("F078: a new project carries the embedded tool, and git ignores its Python environment", (t) => {
  const dir = path.join(tmp(t), "app");
  const r = spawnSync(process.execPath, [CLI, "create", dir, "--json"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(dir, ".factory/tools/architecture-diagrams/scripts/generate.py")));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  const ignored = spawnSync("git", ["check-ignore", "-q", ".factory/state/architecture-diagrams/.venv/bin/python"], { cwd: dir });
  assert.equal(ignored.status, 0, "the environment is inside .factory/state/, which git ignores");
});

test("F078: without Graphviz the diagram command names the install command and the fallback", (t) => {
  const python = spawnSync("which", ["python3"], { encoding: "utf8" }).stdout.trim();
  if (!python) return t.skip("python3 is not on this machine");
  const dir = tmp(t);
  fs.mkdirSync(path.join(dir, ".factory"));
  fs.writeFileSync(path.join(dir, "diagram.py"), "raise SystemExit('the diagram script must not run')\n");
  const r = spawnSync(python, [path.join(DIAGRAMS, "scripts/generate.py"), "diagram.py", "--outformat", "svg"], {
    cwd: dir, encoding: "utf8", env: { PATH: path.join(dir, "no-tools"), HOME: dir },
  });
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /brew install graphviz/);
  assert.match(r.stdout, /visual-explainer/);
  assert.ok(!fs.existsSync(path.join(dir, ".factory/state")), "no environment is made");
});

test("review says that the page is open only when a viewer took the hand-off, so an agent does not open a second tab", async (t) => {
  const f = fixture(t);
  if ((await firstFree()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const approve = (url) => fetch(`${url}/api/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approved" }),
  });
  const OPENED = /Opened: the Harness app shows this page\. Do not open it again\./;

  // A viewer reads the file and deletes it, as the Harness app does.
  const taken = f.start(".factory/plans/plan.md");
  const takenUrl = await taken.ready;
  fs.rmSync(path.join(f.root, ".factory/state/browser.url"), { force: true });
  await new Promise((r) => setTimeout(r, 400));
  await approve(takenUrl);
  const takenRes = await taken.done;
  assert.equal(takenRes.status, 0, takenRes.stderr);
  assert.match(takenRes.stderr, OPENED);
  assert.equal(takenRes.stderr.match(new RegExp(OPENED, "g")).length, 1, "said once");

  // With no viewer the file stays, and the command claims nothing.
  const alone = f.start(".factory/plans/plan.md");
  const aloneUrl = await alone.ready;
  await new Promise((r) => setTimeout(r, 400));
  await approve(aloneUrl);
  const aloneRes = await alone.done;
  assert.equal(aloneRes.status, 0, aloneRes.stderr);
  assert.doesNotMatch(aloneRes.stderr, OPENED);
});

test("B068 F112: two reviews in a row get different ports, and the port is recorded for the user", async (t) => {
  const f = fixture(t);
  if ((await firstFree()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");

  const runOne = async (title) => {
    const proc = f.start("--title", title, ".factory/plans/plan.md");
    const url = await proc.ready;
    const port = Number(new URL(url).port);
    await fetch(`${url}/api/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approved" }),
    });
    const res = await proc.done;
    assert.equal(res.status, 0, res.stderr);
    return { port, url, stderr: res.stderr };
  };

  const first = await runOne("One");
  const second = await runOne("Two");
  assert.notEqual(first.port, second.port, "the second review does not reuse the port of the first");
  assert.ok(second.port >= 4390 && second.port <= 4399);
  assert.equal(read(f.record).trim(), String(second.port));
  assert.equal(read(f.root, ".factory/state/browser.url").trim(), `http://127.0.0.1:${second.port}`);
  assert.match(second.stderr, new RegExp(`Review: http://127\\.0\\.0\\.1:${second.port}`));

  // After the last port of the range, the next review wraps around to 4390 if free.
  fs.writeFileSync(f.record, "4399\n");
  const wrap = await runOne("Three");
  if (await free(4390)) assert.equal(wrap.port, 4390);
});

test("review uses installed plannotator binary with PLANNOTATOR_NO_DISMISS=1, fixed port, and result-file sync", async (t) => {
  const f = fixture(t);
  const port = await firstFree();
  if (port === null) return t.skip("each port from 4390 to 4399 is busy on this machine");

  const stub = path.join(path.dirname(f.root), "fake-plannotator.mjs");
  const seenFile = path.join(path.dirname(f.root), "seen.json");
  fs.writeFileSync(
    stub,
    [
      "#!/usr/bin/env node",
      'import fs from "node:fs";',
      'import http from "node:http";',
      "const args = process.argv.slice(2);",
      "const rf = args[args.indexOf('--result-file') + 1];",
      "const port = Number(process.env.PLANNOTATOR_PORT);",
      `fs.writeFileSync(${JSON.stringify(seenFile)}, JSON.stringify({ args, env: { port: process.env.PLANNOTATOR_PORT, share: process.env.PLANNOTATOR_SHARE, browser: process.env.PLANNOTATOR_BROWSER, noDismiss: process.env.PLANNOTATOR_NO_DISMISS } }));`,
      "const server = http.createServer((req, res) => {",
      "  if (req.url === '/api/plan') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true })); return; }",
      "  if (req.url === '/api/approve' && req.method === 'POST') {",
      "    const rec = { decision: 'approved', feedback: 'Looks great' };",
      "    fs.writeFileSync(rf, JSON.stringify(rec));",
      "    res.writeHead(200, { 'Content-Type': 'application/json' });",
      "    res.end(JSON.stringify({ ok: true }));",
      "    server.close(() => { process.stdout.write(JSON.stringify(rec) + '\\n'); process.exit(0); });",
      "    return;",
      "  }",
      "  res.writeHead(404); res.end();",
      "});",
      "server.listen(port, '127.0.0.1');",
    ].join("\n"),
    { mode: 0o755 },
  );

  const env = {
    ...process.env,
    FACTORY_REVIEW_PORT_FILE: f.record,
    FACTORY_REVIEW_NO_CLOSE_TAB: "1",
    FACTORY_PLANNOTATOR_BIN: stub,
  };
  delete env.FACTORY_REVIEW_BUILTIN;

  // The chat form of the grilling skill is not an answer card too. A line on a quarter is no question.
  fs.appendFileSync(path.join(f.root, ".factory/plans/plan.md"), "\n❓ **Q2** - **Date**: Is there a fixed date?\n\nQ3 2027 is the target quarter.\n");
  const child = spawn(process.execPath, [CLI, "review", ".factory/plans/plan.md", "--title", "Checkout plan", "--port", String(port)], {
    cwd: f.root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => { try { child.kill("SIGTERM"); } catch {} });

  let stdout = "";
  let stderr = "";
  const url = await new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => {
      stderr += d.toString("utf8");
      const m = stderr.match(/Review:\s+(http:\/\/127\.0\.0\.1:\d+)/);
      if (m) resolve(m[1]);
    });
    child.once("exit", (code) => reject(new Error(`exited ${code}: ${stderr}`)));
  });

  assert.equal(url, `http://127.0.0.1:${port}`);
  // The plan has a "### Q1:" heading and no :::question block: Plannotator shows no answer card.
  assert.match(stderr, /Warning: 2 question heading\(s\) such as "### Q1:" are not answer cards\./);
  assert.match(stderr, /a line ":::question"/);
  assert.ok(stderr.indexOf("Warning:") < stderr.indexOf("Review:"), "the warning comes before the address");
  const live = JSON.parse(read(f.root, ".factory/state/review.json"));
  assert.equal(live.engine, "plannotator");
  assert.equal(live.url, url);

  const approve = await fetch(`${url}/api/approve`, { method: "POST" });
  assert.equal(approve.status, 200);

  const code = await new Promise((resolve) => child.on("close", resolve));
  assert.equal(code, 0, stderr);
  const out = JSON.parse(stdout.trim().split("\n")[0]);
  assert.equal(out.decision, "approved");
  assert.equal(out.feedback, "Looks great");
  assert.equal(out.plan, ".factory/plans/plan.md");
  assert.ok(!fs.existsSync(path.join(f.root, ".factory/state/review.json")), "state review.json cleaned up");

  const seen = JSON.parse(fs.readFileSync(seenFile, "utf8"));
  assert.equal(seen.env.port, String(port));
  assert.equal(seen.env.share, "disabled");
  assert.equal(seen.env.browser, "none");
  assert.equal(seen.env.noDismiss, "1");
  assert.ok(seen.args.includes("--gate") && seen.args.includes("--json") && seen.args.includes("--result-file"));
  // F122: this engine records the start and the answer of the review too.
  const lines = read(f.root, ".factory/state/attention.jsonl").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((e) => [e.event, e.kind, e.id]), [["asked", "review", ".factory/plans/plan.md"], ["answered", "review", ".factory/plans/plan.md"]]);
  assert.equal(lines[1].at, out.at);
});

test("F122: a review records when it starts and when the user answers, and marks each answer that is the recommendation", async (t) => {
  const f = fixture(t);
  if ((await firstFree()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const attention = () => read(f.root, ".factory/state/attention.jsonl").trim().split("\n").map((l) => JSON.parse(l));
  const status = () => JSON.parse(spawnSync(process.execPath, [CLI, "status", "--json"], { cwd: f.root, encoding: "utf8" }).stdout).attention;

  // A review that stops with no answer closes its wait.
  const stopped = f.start(".factory/plans/plan.md");
  await stopped.ready;
  stopped.child.kill("SIGTERM");
  // B081: exit code 0 shows that the review caught the stop. A null code is the default kill.
  const stoppedRes = await stopped.done;
  assert.equal(stoppedRes.status, 0, `the review did not catch SIGTERM: ${stoppedRes.stderr}`);
  assert.deepEqual(attention().map((e) => [e.event, e.kind, e.id]), [["asked", "review", ".factory/plans/plan.md"], ["closed", "review", ".factory/plans/plan.md"]]);

  const proc = f.start(".factory/plans/plan.md");
  const url = await proc.ready;
  const feedback = [
    "# File Feedback", "", "## Answers to your questions", "", "3 of 3 questions answered.", "",
    "### Q1. Scope: Which changes go in? (line 30)", "Answer: Only the small slice (your recommendation)", "",
    "### Q2. Name: Do we change the name? (line 40)", "Answer: The full name", "",
    "### Q3. Next step: What do I do after this page? (line 50)", "Answer: Build the slice now (your recommendation)", "",
    "## 1. (line 62) Feedback on: \"a line\"", "> Answer: this is a comment, not an answer",
  ].join("\n");
  const submit = await fetch(`${url}/api/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "annotated", choices: {}, comments: [], feedback }) });
  assert.equal(submit.status, 200);
  const r = await proc.done;
  assert.equal(r.status, 0, r.stderr);

  const [, , asked, answered] = attention();
  assert.equal(asked.event, "asked");
  assert.equal(asked.text, "Checkout plan");
  assert.ok(Number.isFinite(Date.parse(asked.at)));
  assert.equal(answered.event, "answered");
  assert.equal(answered.at, JSON.parse(r.stdout.split("\n")[0]).at);
  assert.deepEqual(answered.questions, [
    { text: "Scope: Which changes go in?", usedDefault: true },
    { text: "Name: Do we change the name?", usedDefault: false },
    { text: "Next step: What do I do after this page?", usedDefault: true },
  ]);
  // The closed review is 1 question with no answer. The second has 3 answers, 2 with the default.
  const a = status();
  assert.equal(a.questions, 4);
  assert.equal(a.answered, 3);
  assert.equal(a.defaultAnswers, 2);
  assert.equal(a.comparedAnswers, 3);
  assert.equal(a.defaultShare, 0.67);
});
