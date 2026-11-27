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
const SKILL = path.join(TEMPLATES, "basic/.claude/skills/plan-review");
const REVIEW = path.join(SKILL, "review.mjs");
const DIAGRAMS = path.join(SKILL, "architecture-diagrams");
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
  const env = { ...process.env, FACTORY_REVIEW_PORT_FILE: record, FACTORY_REVIEW_NO_CLOSE_TAB: "1" };
  const runSync = (...args) => spawnSync(process.execPath, [REVIEW, ...args], { cwd: root, encoding: "utf8", env });
  const start = (...args) => {
    const child = spawn(process.execPath, [REVIEW, ...args], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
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
  const got = JSON.parse(r.stdout);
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

test("F078: a missing page or a missing title is a usage error, before any session opens", (t) => {
  const f = fixture(t);
  assert.equal(f.runSync("--title", "Plan", ".factory/plans/none.md").status, 2);
  assert.equal(f.runSync(".factory/plans/plan.md").status, 2);
  assert.equal(f.runSync("--title", "Plan").status, 2);
});

test("F078 F112: the skill names ./factory review, ./factory diagram, its rules and its routes", () => {
  const skill = read(SKILL, "SKILL.md");
  for (const text of [
    "./factory review",
    "./factory diagram",
    "4390",
    "4399",
    "/tmp/factory-review-port-<uid>",
    "visual-explainer",
    "architecture-diagrams",
    "`approved`",
    "`annotated`",
    "Claude Code",
    "Codex",
    "10 seconds",
    "brew install graphviz",
    ".factory/state/architecture-diagrams/.venv",
    "review.json",
  ]) {
    assert.ok(skill.includes(text), `the skill names ${text}`);
  }
  assert.match(skill, /no Inbox/i);
  assert.match(skill, /no plugin/i);
  assert.match(skill, /no hook/i);
  assert.match(skill, /Do not open a second review/);
  assert.ok(skill.split("\n").length <= 105, "the skill stays short");
});

test("F078: the architecture-diagrams tool is embedded without its Python environment", () => {
  for (const rel of ["SKILL.md", "requirements.txt", "scripts/generate.py", "scripts/setup.sh", "src/templates/basic-template.py",
    "src/examples/aws-architecture.py", "docs/icon-reference.md", "docs/icons/aws.md"]) {
    assert.ok(fs.existsSync(path.join(DIAGRAMS, rel)), rel);
  }
  assert.ok(!fs.existsSync(path.join(DIAGRAMS, ".venv")), "no .venv is shipped");
  const reference = read(DIAGRAMS, "SKILL.md");
  assert.ok(reference.includes(".factory/state/architecture-diagrams/.venv"));
  assert.ok(reference.includes(".claude/skills/plan-review/architecture-diagrams/scripts/generate.py"));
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
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/plan-review/review.mjs")));
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/plan-review/architecture-diagrams/scripts/generate.py")));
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
