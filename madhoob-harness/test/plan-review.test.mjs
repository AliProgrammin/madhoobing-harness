// F078: the plan-review skill shows each review in Plannotator, all pages at one address, and
// carries the architecture-diagrams tool. No test here
// opens a browser: the review command runs against a fake `plannotator` that prints what it got.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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

/** A project folder with two pages, and a bin folder with a fake plannotator that prints its
 *  arguments and its environment as the one JSON object on stdout. */
function fixture(t, { binary = true } = {}) {
  const dir = tmp(t);
  const bin = path.join(dir, "bin");
  const home = path.join(dir, "home");
  const root = path.join(dir, "project");
  fs.mkdirSync(bin);
  fs.mkdirSync(home);
  fs.mkdirSync(path.join(root, ".factory/plans"), { recursive: true });
  fs.writeFileSync(path.join(root, ".factory/plans/plan.md"), "# Plan\n");
  fs.writeFileSync(path.join(root, ".factory/plans/how.html"), "<h1>How</h1>\n");
  if (binary) {
    fs.writeFileSync(path.join(bin, "plannotator"),
      `#!${process.execPath}\nconsole.log(JSON.stringify({ decision: "approved", args: process.argv.slice(2), ` +
      `port: process.env.PLANNOTATOR_PORT, share: process.env.PLANNOTATOR_SHARE }));\n`, { mode: 0o755 });
  }
  const run = (...args) => spawnSync(process.execPath, [REVIEW, ...args], {
    cwd: root, encoding: "utf8", env: { PATH: bin, HOME: home, FACTORY_REVIEW_PORT_FILE: path.join(dir, "review-port") },
  });
  return { root, run, record: path.join(dir, "review-port") };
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

test("F078: one command opens every page as one Plannotator review at the first free fixed port", async (t) => {
  const f = fixture(t);
  const port = await firstFree();
  if (port === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const r = f.run("--title", "Checkout plan", ".factory/plans/plan.md", ".factory/plans/how.html");
  assert.equal(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  assert.deepEqual(got.args, ["annotate", path.join(f.root, ".factory/plans/plan.md"), path.join(f.root, ".factory/plans/how.html"),
    "--title", "Checkout plan", "--gate", "--json", "--browser", "none"], "one session with every page, and no browser window");
  assert.equal(got.port, String(port));
  assert.equal(got.share, "disabled");
  assert.equal(got.decision, "approved", "the JSON result of Plannotator is the stdout of the command");
  assert.equal(read(f.root, ".factory/state/browser.url").trim(), `http://localhost:${port}`, "the url is handed over as the browser skill says");
  assert.match(r.stderr, new RegExp(`http://localhost:${port}`));
});

test("F078: a busy port moves the review to the next port of the fixed range", async (t) => {
  const f = fixture(t);
  const port = await firstFree();
  if (port === null || port === 4399) return t.skip("no two free ports from 4390 to 4399 on this machine");
  const holder = net.createServer();
  await new Promise((resolve) => holder.listen(port, "127.0.0.1", resolve));
  t.after(() => holder.close());
  let next = null;
  for (const p of PORTS.filter((p) => p > port)) if (await free(p)) { next = p; break; }
  if (next === null) return t.skip("no second free port from 4390 to 4399 on this machine");
  const r = f.run("--title", "Plan", ".factory/plans/plan.md");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).port, String(next));
});

test("F078: without the plannotator binary the command names the install command and the pages, and installs nothing", (t) => {
  const f = fixture(t, { binary: false });
  const r = f.run("--title", "Plan", ".factory/plans/plan.md");
  assert.equal(r.status, 3);
  assert.equal(r.stdout, "");
  assert.ok(r.stderr.includes("curl -fsSL https://plannotator.ai/install.sh | bash -s -- --minimal"), r.stderr);
  assert.ok(r.stderr.includes(path.join(f.root, ".factory/plans/plan.md")), "the file path is handed over");
});

test("F078: a missing page or a missing title is a usage error, before any session opens", (t) => {
  const f = fixture(t);
  assert.equal(f.run("--title", "Plan", ".factory/plans/none.md").status, 2);
  assert.equal(f.run(".factory/plans/plan.md").status, 2);
  assert.equal(f.run("--title", "Plan").status, 2);
});

test("F078: the skill names Plannotator, its rules and its three routes", () => {
  const skill = read(SKILL, "SKILL.md");
  for (const text of ["plannotator annotate", "--gate --json", "PLANNOTATOR_PORT", "4390", "4399", "PLANNOTATOR_SHARE=disabled",
    "curl -fsSL https://plannotator.ai/install.sh | bash -s -- --minimal", "visual-explainer", "architecture-diagrams",
    "`approved`", "`annotated`", "Claude Code", "Codex", "10 seconds", "brew install graphviz",
    ".factory/state/architecture-diagrams/.venv"]) {
    assert.ok(skill.includes(text), `the skill names ${text}`);
  }
  assert.match(skill, /no Inbox/i);
  assert.match(skill, /no plugin/i);
  assert.match(skill, /no hook/i);
  assert.ok(skill.split("\n").length <= 130, "the skill stays short");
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

test("B068: two reviews in a row get different ports, and the port is recorded for the user", async (t) => {
  const f = fixture(t);
  if (await firstFree() === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const first = f.run("--title", "One", ".factory/plans/plan.md");
  const second = f.run("--title", "Two", ".factory/plans/plan.md");
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  const [a, b] = [first, second].map((r) => Number(JSON.parse(r.stdout).port));
  assert.notEqual(a, b, "the second review does not reuse the port of the first");
  assert.ok(b >= 4390 && b <= 4399);
  assert.equal(read(f.record).trim(), String(b));
  assert.equal(read(f.root, ".factory/state/browser.url").trim(), `http://localhost:${b}`);
  assert.match(second.stderr, new RegExp(`Review: http://localhost:${b}`));
  // After the last port of the range, the next review starts at the first again.
  fs.writeFileSync(f.record, "4399\n");
  const wrap = f.run("--title", "Three", ".factory/plans/plan.md");
  if (await free(4390)) assert.equal(JSON.parse(wrap.stdout).port, "4390");
});

test("B068: the plan-review skill names the port range and the record", () => {
  const text = read(SKILL, "SKILL.md").replace(/\s+/g, " ");
  assert.match(text, /in the range 4390 to 4399\. Each review takes the next free port after the port of the last review/);
  assert.match(text, /\/tmp\/factory-review-port-<uid>/);
});

/** A fake plannotator that counts its runs in `runs`. Run 1 answers "dismissed" after `ms`.
 *  Run 2 answers "approved" and reports the review.json that it saw. */
function closing(t, ms) {
  const f = fixture(t);
  const bin = path.join(path.dirname(f.root), "bin", "plannotator");
  const runs = path.join(path.dirname(f.root), "runs");
  fs.writeFileSync(bin, `#!${process.execPath}
const fs = require("node:fs");
const n = (fs.existsSync(${JSON.stringify(runs)}) ? Number(fs.readFileSync(${JSON.stringify(runs)}, "utf8")) : 0) + 1;
fs.writeFileSync(${JSON.stringify(runs)}, String(n));
const waits = JSON.parse(fs.readFileSync(".factory/state/review.json", "utf8"));
if (n === 1) setTimeout(() => console.log(JSON.stringify({ decision: "dismissed" })), ${ms});
else console.log(JSON.stringify({ decision: "approved", port: process.env.PLANNOTATOR_PORT, waits }));
`, { mode: 0o755 });
  return { ...f, runs };
}

test("B073: a review that Plannotator dismissed opens again at the same address, and review.json says that it waits", async (t) => {
  if ((await firstFree()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const f = closing(t, 5200);
  const r = f.run("--title", "Checkout plan", ".factory/plans/plan.md");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(f.runs, "utf8"), "2", "the review started a second time");
  const got = JSON.parse(r.stdout);
  assert.equal(got.decision, "approved", "only the answer of the user is the result");
  assert.match(r.stderr, new RegExp(`open again: http://localhost:${got.port}`), "the same port, and the agent reads why");
  assert.equal(got.waits.url, `http://localhost:${got.port}`);
  assert.equal(got.waits.title, "Checkout plan");
  assert.deepEqual(got.waits.pages, [path.join(f.root, ".factory/plans/plan.md")]);
  assert.equal(typeof got.waits.pid, "number");
  assert.ok(!fs.existsSync(path.join(f.root, ".factory/state/review.json")), "no review waits after the answer");
});

test("B073: a review that ends as dismissed at once does not start again", async (t) => {
  if ((await firstFree()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const f = closing(t, 0);
  const r = f.run("--title", "Checkout plan", ".factory/plans/plan.md");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(f.runs, "utf8"), "1");
  assert.equal(JSON.parse(r.stdout).decision, "dismissed");
  assert.ok(!fs.existsSync(path.join(f.root, ".factory/state/review.json")));
});

test("B073: the skill names the dismissed result and where a waiting plan is", () => {
  const skill = read(SKILL, "SKILL.md");
  assert.match(skill, /`dismissed` - /);
  assert.match(skill, /review\.json/);
  assert.match(skill, /Do not open a second review/);
});
