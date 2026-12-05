// F145: 128-case board-state matrix, 20 seeded random boards, guard-change release check,
// and fail-closed Harness.app build-and-install verification.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { CLI, INPUT, cleanEnv, engine, project } from "./_stop-hook-helpers.mjs";
import { DEFAULT_STEPS, runBuildAndInstall } from "../../scripts/build-install-app.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "../..");
const RELEASE_SCRIPT = path.resolve(here, "../scripts/release.mjs");

function writeTicket(dir, status, id, fields = {}) {
  const fm = [
    "---",
    `id: ${id}`,
    `title: Ticket ${id}`,
    ...(fields.milestone ? [`milestone: ${fields.milestone}`] : []),
    `blocked-by: [${(fields.blockedBy || []).join(", ")}]`,
    `waiting-on:${fields.waitingOn ? ` ${fields.waitingOn}` : ""}`,
    ...(fields.needs ? [`waiting-needs: ${fields.needs}`] : []),
    ...(fields.waitingSince ? [`waiting-since: ${fields.waitingSince}`] : []),
    ...(fields.askedBy ? [`asked-by: ${fields.askedBy}`] : []),
    ...(fields.login ? [`login: ${fields.login}`] : []),
    ...(fields.reviewWaits ? [`review-waits: ${fields.reviewWaits}`] : []),
    ...(fields.reviewWhy ? [`review-why: ${fields.reviewWhy}`] : []),
    ...(fields.session ? [`session: ${fields.session}`] : []),
    ...(fields.later ? [`later: ${fields.later}`, `later-why: ${fields.laterWhy || "parked"}`] : []),
    `owner: ${fields.owner || "agent"}`,
    "made: 95",
    "---",
    "",
    "## Goal",
    `Goal for ${id}.`,
    "",
    "## For whom and why",
    "The maintainer, to test guard invariants.",
    "",
    "## How to try it",
    "1. Run the check.",
    "",
    "## Done when",
    "- [ ] Check passes",
    "",
  ].join("\n");
  const folder = path.join(dir, ".factory", "tickets", status);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${id}-ticket.md`), fm);
}

function writeMilestone(dir, id) {
  const folder = path.join(dir, ".factory", "milestones");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(
    path.join(folder, `${id}-ms.md`),
    `---\nid: ${id}\ntitle: Milestone ${id}\nrequires: []\n---\n\nRuns end to end: true\n\n## Goal\nTest ${id}.\n\n## Ships when\n- [ ] done\n`,
  );
}

function configureAccessLogin(dir, name = "aws") {
  const projPath = path.join(dir, ".factory", "project.md");
  fs.writeFileSync(
    projPath,
    `# Project rules\n\n## Access\n\n- ${name}: expired, renews by aws sso login, check: \`exit 1\`\n`,
  );
  const statePath = path.join(dir, ".factory", "state", "access.json");
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(
    statePath,
    JSON.stringify({ [name]: { state: "expired", checked: new Date().toISOString() } }),
  );
}

function resetBoard(dir) {
  for (const lane of ["todo", "in-progress", "in-review", "done", "blocked", "cancelled"]) {
    const p = path.join(dir, ".factory", "tickets", lane);
    fs.rmSync(p, { recursive: true, force: true });
    fs.mkdirSync(p, { recursive: true });
  }
  const msDir = path.join(dir, ".factory", "milestones");
  fs.rmSync(msDir, { recursive: true, force: true });
  fs.mkdirSync(msDir, { recursive: true });
  const stateDir = path.join(dir, ".factory", "state");
  fs.rmSync(stateDir, { recursive: true, force: true });
  fs.mkdirSync(stateDir, { recursive: true });
}

function runNext(dir, sessionId, timeoutMs = 4000) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [CLI, "next", "--json"], {
    cwd: dir,
    encoding: "utf8",
    timeout: timeoutMs,
    env: cleanEnv(sessionId ? { FACTORY_SESSION: sessionId } : {}),
  });
  const ms = Date.now() - started;
  assert.equal(r.signal, null, `next hung/killed after ${ms}ms (signal ${r.signal})`);
  assert.equal(r.status, 0, `next exited ${r.status}: ${r.stderr || r.stdout}`);
  return { data: JSON.parse(r.stdout), ms };
}

function runStopHook(dir, sessionId, timeoutMs = 5000) {
  const hook = path.join(dir, ".factory", "hooks", "stop-runner.mjs");
  // A transcript in which the session ran `./factory next`, as Claude Code writes it.
  const transcript = path.join(dir, ".factory", "state", `transcript-${sessionId}.jsonl`);
  const turn = { message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next" } }] } };
  fs.writeFileSync(transcript, JSON.stringify(turn) + "\n");
  const input = JSON.stringify({ session_id: sessionId, cwd: dir, transcript_path: transcript, hook_event_name: "Stop", stop_hook_active: false });
  const r = spawnSync(process.execPath, [hook], { cwd: dir, input, encoding: "utf8", timeout: timeoutMs, env: cleanEnv() });
  assert.equal(r.signal, null, `stop-runner hung and was killed (signal ${r.signal})`);
  assert.equal(r.status, 0, `stop-runner exited ${r.status}: ${r.stderr}`);
  const line = r.stdout.trim();
  return { stdout: line, out: line ? JSON.parse(line) : null };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("128-case board-state matrix: stop hook never hangs and respects free work vs waits vs pause", async () => {
  const dir = project();
  const decide = await engine(dir);
  const nowIso = new Date().toISOString();

  // 7 bits -> 128 exact combinations:
  // bit 0: free todo
  // bit 1: in-progress owned by this session
  // bit 2: in-review waiting on proof (free agent work)
  // bit 3: in-review waiting on user (owner try)
  // bit 4: todo waiting on user question
  // bit 5: todo waiting on expired login
  // bit 6: hook-pause active
  for (let mask = 0; mask < 128; mask++) {
    resetBoard(dir);
    const hasTodo = Boolean(mask & 1);
    const hasInProgress = Boolean(mask & 2);
    const hasReviewProof = Boolean(mask & 4);
    const hasReviewUser = Boolean(mask & 8);
    const hasWaitingUser = Boolean(mask & 16);
    const hasLoginWait = Boolean(mask & 32);
    const isPaused = Boolean(mask & 64);

    const sessionId = `m${mask}`;
    if (hasLoginWait) configureAccessLogin(dir, "aws");
    if (hasTodo) writeTicket(dir, "todo", "F001");
    if (hasInProgress) writeTicket(dir, "in-progress", "F002", { session: sessionId });
    if (hasReviewProof) writeTicket(dir, "in-review", "F003", { reviewWaits: "proof" });
    if (hasReviewUser) writeTicket(dir, "in-review", "F004", { reviewWaits: "user", reviewWhy: "Only the owner can visually verify the native macOS banner" });
    if (hasWaitingUser) {
      writeTicket(dir, "todo", "F005", {
        waitingOn: "Approve budget? - default: do not spend",
        needs: "money",
        waitingSince: nowIso,
        askedBy: sessionId,
      });
    }
    if (hasLoginWait) writeTicket(dir, "todo", "F006", { login: "aws" });
    if (isPaused) {
      fs.writeFileSync(path.join(dir, ".factory", "state", "hook-pause"), "paused\n");
    }

    // Every 4th case without a login wait also runs the real Stop entry point as a child
    // process, with a hard time limit, so a hang fails one case and not the whole suite.
    // The hook remembers which questions it showed, so the state folder is reset after it,
    // and the in-process call below starts from the same board.
    if (!hasLoginWait && mask % 4 === 0) {
      const hook = runStopHook(dir, `h${mask}`);
      const blocks = hook.out?.decision === "block";
      const freeWork = hasTodo || hasInProgress || hasReviewProof;
      if (isPaused || freeWork) {
        assert.equal(blocks, !isPaused, `mask ${mask}: entry point decision ${hook.stdout}`);
      } else if (blocks) {
        // Questions that another session asked: one push, then the stop is allowed.
        assert.match(hook.out.reason, /questions are old/, `mask ${mask}: entry point decision ${hook.stdout}`);
        const again = runStopHook(dir, `h${mask}`);
        assert.notEqual(again.out?.decision, "block", `mask ${mask}: old-questions push must fire once, got ${again.stdout}`);
      }
      const stateDir = path.join(dir, ".factory", "state");
      fs.rmSync(stateDir, { recursive: true, force: true });
      fs.mkdirSync(stateDir, { recursive: true });
      if (isPaused) fs.writeFileSync(path.join(stateDir, "hook-pause"), "paused\n");
    }

    const started = Date.now();
    const res = decide({ ...INPUT, cwd: dir, sessionId });
    const elapsed = Date.now() - started;

    assert.ok(elapsed < 2500, `mask ${mask}: decide took ${elapsed}ms (limit 2500ms)`);
    assert.ok(["push", "say", "allow"].includes(res.kind), `mask ${mask}: unexpected kind ${res.kind}`);

    const hasFreeAgentWork = hasTodo || hasInProgress || hasReviewProof;
    if (isPaused) {
      assert.equal(res.kind, "allow", `mask ${mask}: paused board must allow stop, got ${JSON.stringify(res)}`);
    } else if (hasFreeAgentWork) {
      assert.equal(res.kind, "push", `mask ${mask}: free agent work must push, got ${JSON.stringify(res)}`);
    } else if (hasLoginWait) {
      // v95 rule: with no free work and a login wait, stop hook asks once to run access check, then allows.
      if (res.kind === "push") {
        assert.match(res.reason || "", /access check/, `mask ${mask}: unexpected push reason ${res.reason}`);
        const second = decide({ ...INPUT, cwd: dir, sessionId });
        assert.notEqual(second.kind, "push", `mask ${mask}: login-wait push must fire only once, got ${JSON.stringify(second)}`);
      }
    } else {
      assert.notEqual(res.kind, "push", `mask ${mask}: no free agent work must not push, got ${JSON.stringify(res)}`);
    }
  }
});

test("20 seeded random boards: next and stop hook stay fast, consistent, and deadlock-free", async () => {
  const dir = project();
  const decide = await engine(dir);
  const rand = mulberry32(20261205);
  const nowIso = new Date().toISOString();

  for (let i = 0; i < 20; i++) {
    resetBoard(dir);
    configureAccessLogin(dir, "aws");
    const msCount = 1 + Math.floor(rand() * 3);
    for (let m = 1; m <= msCount; m++) writeMilestone(dir, `M${m}`);

    // Write a live heartbeat for another session so live-session claims are exercised.
    const hbDir = path.join(dir, ".factory", "state", "heartbeat");
    fs.mkdirSync(hbDir, { recursive: true });
    fs.writeFileSync(path.join(hbDir, "other-live"), nowIso + "\n");

    const ticketCount = 2 + Math.floor(rand() * 8);
    let expectedFree = 0;
    let hasLoginWait = false;
    for (let t = 1; t <= ticketCount; t++) {
      const id = `F${String(t).padStart(3, "0")}`;
      const ms = `M${1 + Math.floor(rand() * msCount)}`;
      const roll = rand();
      if (roll < 0.2) {
        writeTicket(dir, "todo", id, { milestone: ms });
        expectedFree++;
      } else if (roll < 0.35) {
        writeTicket(dir, "in-progress", id, { milestone: ms, session: `rand-${i}` });
        expectedFree++;
      } else if (roll < 0.48) {
        writeTicket(dir, "in-progress", id, { milestone: ms, session: "other-live" });
      } else if (roll < 0.62) {
        writeTicket(dir, "in-review", id, { milestone: ms, reviewWaits: "proof" });
        expectedFree++;
      } else if (roll < 0.74) {
        writeTicket(dir, "in-review", id, { milestone: ms, reviewWaits: "user", reviewWhy: "Only the owner can check this external account" });
      } else if (roll < 0.84) {
        writeTicket(dir, "todo", id, { milestone: ms, login: "aws" });
        hasLoginWait = true;
      } else if (roll < 0.92) {
        writeTicket(dir, "todo", id, { milestone: ms, later: "2026-12-05", laterWhy: "deferred" });
      } else {
        writeTicket(dir, "done", id, { milestone: ms });
      }
    }

    const sessionId = `rand-${i}`;
    const { data: nextData, ms: nextMs } = runNext(dir, sessionId);
    assert.ok(nextMs < 4000, `board ${i}: next took ${nextMs}ms`);
    assert.ok(["implement", "plan", "stop", "ask"].includes(nextData.action), `board ${i}: unexpected action ${nextData.action}`);
    if (expectedFree > 0) {
      assert.equal(nextData.action, "implement", `board ${i}: expected free work (${expectedFree}) to return implement, got ${JSON.stringify(nextData)}`);
    }

    const started = Date.now();
    const stopRes = decide({ ...INPUT, cwd: dir, sessionId });
    const stopMs = Date.now() - started;
    assert.ok(stopMs < 2500, `board ${i}: decide took ${stopMs}ms`);
    if (expectedFree > 0) {
      assert.equal(stopRes.kind, "push", `board ${i}: expected push when ${expectedFree} free items exist, got ${JSON.stringify(stopRes)}`);
    } else if (hasLoginWait && stopRes.kind === "push") {
      assert.match(stopRes.reason || "", /access check/, `board ${i}: unexpected login push ${stopRes.reason}`);
      const second = decide({ ...INPUT, cwd: dir, sessionId });
      assert.notEqual(second.kind, "push", `board ${i}: login push must fire once`);
    } else {
      assert.notEqual(stopRes.kind, "push", `board ${i}: expected no push when 0 free items exist, got ${JSON.stringify(stopRes)}`);
    }
  }
});

test("release.mjs --check-guards reports guard changes clearly", () => {
  // Comparing against an older commit that precedes recent hook/guard edits detects guard files.
  const r = spawnSync(process.execPath, [RELEASE_SCRIPT, "--check-guards", "--base", "HEAD~5"], {
    cwd: REPO,
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /guard check:|guard change: an independent check must pass before the roll-out/);
});

test("build-install-app.mjs is fail-closed: failed check never touches target, all-green installs", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "build-install-test-"));
  try {
    const target = path.join(tmp, "Harness.app");
    const built = path.join(tmp, "built", "Harness.app");
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, "marker.txt"), "old-good-app\n");
    fs.mkdirSync(built, { recursive: true });
    fs.writeFileSync(path.join(built, "marker.txt"), "new-built-app\n");

    // 0. The real step list runs the app's own check (e2e and feature checks) before packaging.
    const names = DEFAULT_STEPS.map((s) => s.args.join(" "));
    assert.ok(names.indexOf("run check") >= 0 && names.indexOf("run check") < names.indexOf("run dist"), names.join(", "));

    // 1. Dry-run touches nothing and exits 0.
    const dryLogs = [];
    const dry = runBuildAndInstall({ dryRun: true, target, log: (m) => dryLogs.push(m) });
    assert.equal(dry.ok, true);
    assert.equal(dry.installed, false);
    assert.equal(fs.readFileSync(path.join(target, "marker.txt"), "utf8"), "old-good-app\n");
    assert.match(dryLogs.join("\n"), /dry-run: fail-closed/);

    // 2. Failing check aborts before install and leaves target untouched.
    let installCalled = false;
    const fail = runBuildAndInstall({
      target,
      steps: [
        { name: "typecheck", cmd: "true", args: [] },
        { name: "dist", cmd: "false", args: [] },
      ],
      execStep: (step) => ({ status: step.name === "dist" ? 1 : 0 }),
      locateBuiltApp: () => built,
      installApp: () => {
        installCalled = true;
        return { status: 0 };
      },
      log: () => {},
      errLog: () => {},
    });
    assert.equal(fail.ok, false);
    assert.equal(fail.code, 1);
    assert.equal(fail.failedStep, "dist");
    assert.equal(fail.installed, false);
    assert.equal(installCalled, false);
    assert.equal(fs.readFileSync(path.join(target, "marker.txt"), "utf8"), "old-good-app\n");

    // 3. All-green steps atomically replace target.
    const pass = runBuildAndInstall({
      target,
      steps: [{ name: "dist", cmd: "true", args: [] }],
      execStep: () => ({ status: 0 }),
      locateBuiltApp: () => built,
      log: () => {},
      errLog: () => {},
    });
    assert.equal(pass.ok, true);
    assert.equal(pass.installed, true);
    assert.equal(fs.readFileSync(path.join(target, "marker.txt"), "utf8"), "new-built-app\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
