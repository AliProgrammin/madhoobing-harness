import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SKILLS_MARKER = "<!-- factory:skills -->";
export const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../bin/factory.mjs");
// The harness version this CLI carries. Read from the file, so a bump does not break tests.
export const VERSION = fs.readFileSync(CLI, "utf8").match(/^const VERSION = "(\d+)";/m)[1];

const createdTmps = [];
process.on("exit", () => {
  for (const d of createdTmps) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // best effort cleanup
    }
  }
});

// The suite may itself run inside an agent session, and the CLI reads the session id from
// the environment. A test's session is the one it names, never the terminal's.
export function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) {
    if (!(k in extra)) delete env[k];
  }
  return env;
}

export function run(args, opts = {}) {
  try {
    const stdout = execFileSync(process.execPath, [CLI, ...args], {
      encoding: "utf8",
      cwd: opts.cwd,
      env: cleanEnv(opts.env),
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout };
  } catch (e) {
    return { code: e.status, stdout: e.stdout || "", stderr: e.stderr || "" };
  }
}

export function json(args, opts) {
  const r = run([...args, "--json"], opts);
  return { ...r, data: JSON.parse(r.stdout) };
}

export function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-test-"));
  createdTmps.push(dir);
  return dir;
}

// Each host is wired, whatever this machine has on its PATH (C038).
// Cache one golden created project per worker process and clone it per test (~2ms vs ~90ms).
let goldenProject = null;
export function project() {
  if (!goldenProject) {
    const base = path.join(tmp(), "golden-app");
    const r = json(["create", base, "--hosts", "codex,cursor,opencode"]);
    assert.equal(r.code, 0);
    goldenProject = base;
  }
  const dir = path.join(tmp(), "app");
  fs.cpSync(goldenProject, dir, { recursive: true, verbatimSymlinks: true });
  return dir;
}

/** Turn a directory into a git repository with everything in it staged, under an identity
 *  that does not depend on whoever runs the suite. */
export function gitRepo(dir) {
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", "-A");
  return dir;
}

let cachedAgreementV11 = null;
/** The agreement as version 11 shipped it, read from the history of the template. */
export function agreementV11() {
  if (cachedAgreementV11 === null) {
    cachedAgreementV11 = execFileSync("git", ["show", "ade1418674b7dbd9b105c1adc7e868247df66b24:madhoob-harness/templates/basic/AGENTS.md"], {
      cwd: path.dirname(CLI),
      encoding: "utf8",
    });
  }
  return cachedAgreementV11;
}

export function hashTree(dir) {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      // A link, such as .agents/skills, is its target and not the files behind it.
      else if (e.isSymbolicLink()) files.push(path.relative(dir, full) + "->" + fs.readlinkSync(full));
      else files.push(path.relative(dir, full) + ":" + crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex"));
    }
  };
  walk(dir);
  return files.join("\n");
}

export function vendored(dir, args) {
  try {
    return {
      code: 0,
      stdout: execFileSync(process.execPath, [path.join(dir, ".factory/cli.mjs"), ...args], {
        encoding: "utf8",
        cwd: dir,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    };
  } catch (e) {
    return { code: e.status, stdout: e.stdout || "", stderr: e.stderr || "" };
  }
}

const shippedV44Cache = new Map();
/** A template file as version 44 shipped it: a drifted copy is an old shipped version. An edit
 *  the harness never shipped is the project's, and update keeps it (B070, audit UPD-C4). */
export function shippedV44(rel) {
  if (!shippedV44Cache.has(rel)) {
    shippedV44Cache.set(
      rel,
      execFileSync("git", ["show", `940b888:madhoob-harness/templates/basic/${rel}`], { cwd: path.dirname(CLI), encoding: "utf8" })
    );
  }
  return shippedV44Cache.get(rel);
}

export function hooksPath(dir) {
  const r = spawnSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: dir, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

export const PROSE_LINE = JSON.stringify({
  message: { content: [{ type: "text", text: "carry it to done: ticket move and factory next live in the loop." }] },
});
export const WORK_LINE = JSON.stringify({
  message: { content: [{ type: "tool_use", input: { command: "./factory next --json" } }] },
});

export function transcriptOf(...lines) {
  const p = path.join(tmp(), "transcript.jsonl");
  fs.writeFileSync(p, lines.join("\n") + "\n");
  return p;
}

export function hook(dir, input) {
  // The default caller is a session that took work: that is the case every pre-existing
  // test means, and the question-session tests pass their own transcript instead.
  const transcript_path = input?.transcript_path ?? transcriptOf(PROSE_LINE, WORK_LINE);
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path, ...input }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  return r.trim() ? JSON.parse(r) : null;
}

export const OLD_MEMORY = `# Product Decisions

Durable choices only: things that stay true after the task that produced them is finished.

- YYYY-MM-DD: <decision> - <why>

- 2026-08-19: **The CLI never gates.** It reports state and hands back a hint - the judging is the agent's.
  A second line of the same bullet, kept.
- 2026-08-20: Keep the board in git so a lost terminal costs nothing. Because files survive.

## 2026-09-05 - Harness repair: scope and guard rails

- Never touch the user's live projects.
- Every proof runs in a scratch folder.

# Try it yourself

- Staging: https://staging.example.test

## 2026-09-06 - Appended after the person's section

- A decision that landed in the wrong place.
`;
