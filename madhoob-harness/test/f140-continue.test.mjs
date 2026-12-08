// F140: the agent continues by itself when the user sends a plan or the question page. review and
// questions --open print one last line, and write .factory/state/answered.json for the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLI, cleanEnv, json, project } from "./_stop-hook-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(HERE, "../templates/basic/.claude/skills");
const SENT = "The user sent the page. Read the answers above and continue.";

const freePort = async () => {
  for (let port = 4390; port <= 4399; port++) {
    const ok = await new Promise((resolve) => {
      const probe = net.createServer();
      probe.once("error", () => resolve(false));
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
    });
    if (ok) return port;
  }
  return null;
};

/** Start a review command, send the page, and return its exit code and output. */
async function sendPage(t, dir, args, body) {
  const env = cleanEnv({ FACTORY_REVIEW_BUILTIN: "1", FACTORY_REVIEW_NO_CLOSE_TAB: "1", FACTORY_REVIEW_PORT_FILE: path.join(dir, ".factory/state/review-port"), FACTORY_SESSION: "s9" });
  const child = spawn(process.execPath, [CLI, ...args, "--no-open"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => {
    try {
      child.kill("SIGTERM");
    } catch {}
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (d) => (stdout += d));
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no review address: ${stderr}`)), 15_000);
    child.stderr.on("data", (d) => {
      stderr += d;
      const m = stderr.match(/Review:\s+(http:\/\/127\.0\.0\.1:\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });
  const done = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  const sent = await fetch(`${url}/api/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  assert.equal(sent.status, 200);
  return { code: await done, stdout, stderr };
}

test("F140: a sent plan review ends with the line that wakes the session, and writes answered.json", async (t) => {
  if ((await freePort()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const dir = project();
  fs.writeFileSync(path.join(dir, ".factory/plans/checkout.md"), "# Checkout plan\n\nThe plan.\n");
  const r = await sendPage(t, dir, ["review", ".factory/plans/checkout.md", "--title", "Checkout plan"], { decision: "approved", choices: {}, comments: [], feedback: "Ship it" });
  assert.equal(r.code, 0, r.stderr);
  const lines = r.stdout.trim().split("\n");
  assert.equal(lines.at(-1), SENT);
  assert.equal(JSON.parse(lines[0]).decision, "approved");
  const answered = JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/answered.json"), "utf8"));
  assert.deepEqual({ ...answered, at: "x" }, { at: "x", kind: "plan", title: "Checkout plan", file: ".factory/plans/checkout.md", session: "s9" });
  assert.ok(Number.isFinite(Date.parse(answered.at)));
});

test("F140: a sent question page ends the same way, with kind questions", async (t) => {
  if ((await freePort()) === null) return t.skip("each port from 4390 to 4399 is busy on this machine");
  const dir = project();
  json(["ticket", "new", "Billing page"], { cwd: dir });
  json(["ticket", "wait", "F001", "May I buy the plan? - default: no plan", "--needs", "money", "--recommend", "yes - the test recommends this choice", "--yes", "I buy it", "--context", "billing - The test needs a context of twelve words or more, so this line gives it.", "--tried", "the free tier"], { cwd: dir });
  const r = await sendPage(t, dir, ["questions", "--open", "--title", "Questions"], { decision: "annotated", choices: {}, comments: [], feedback: "# File Feedback\n\nNo answers.\n" });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stdout.trim().split("\n").at(-1), SENT);
  const answered = JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/answered.json"), "utf8"));
  assert.equal(answered.kind, "questions");
  assert.equal(answered.title, "Questions");
  assert.equal(answered.file, ".factory/plans/questions.md");
  assert.equal(answered.session, "s9");
});

test("F140: the skills start review and questions --open as a background job of the host with a time limit", () => {
  const grilling = fs.readFileSync(path.join(SKILLS, "grilling/SKILL.md"), "utf8");
  assert.match(grilling, /as a background job of your host, with a time limit/);
  assert.match(grilling, /Never start it in a detached shell/);
  assert.match(grilling, /Start `\.\/factory questions --open` the same way\./);
  const cli = fs.readFileSync(path.join(SKILLS, "harness-cli/SKILL.md"), "utf8");
  assert.match(cli, /Start `\.\/factory review` and `\.\/factory questions --open` as a background job of your host/);
  assert.ok(cli.includes(SENT.replace("above and continue.", "above\nand continue.")));
});
