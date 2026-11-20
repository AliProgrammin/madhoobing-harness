#!/usr/bin/env node
// Run the madhoob-harness test suite in parallel across CPU cores using LPT (longest-first)
// scheduling so heavy files start at t=0 and tiny files fill the tail.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const testDir = path.join(root, "test");

// Heaviest files first so parallel workers stay balanced without a slow tail.
const PRIORITY = [
  "stop-hook-policy.test.mjs",
  "factory-update.test.mjs",
  "heavy.test.mjs",
  "reminders.test.mjs",
  "factory-features.test.mjs",
  "factory-hooks.test.mjs",
  "stop-hook.test.mjs",
  "release.test.mjs",
  "release-flow.test.mjs",
  "review-fixes.test.mjs",
  "factory-core.test.mjs",
  "scope.test.mjs",
  "sessions.test.mjs",
  "factory-board.test.mjs",
  "target.test.mjs",
  "cli-safety.test.mjs",
  "clean.test.mjs",
  "review-round2.test.mjs",
  "guidelines.test.mjs",
  "vnext-f110-f111.test.mjs",
  "hooks-b079.test.mjs",
  "marketing.test.mjs",
  "agreement.test.mjs",
  "lean.test.mjs",
  "proof.test.mjs",
  "review-v48.test.mjs",
  "shipped-agents.test.mjs",
  "vnext-c044-f112.test.mjs",
  "ready.test.mjs",
  "plan-review.test.mjs",
  "judge.test.mjs",
  "instructions.test.mjs",
];

const extraArgs = process.argv.slice(2);
const concurrency = Math.min(8, Math.max(4, Math.floor(os.cpus().length * 0.6)));

// Forward directly to node --test when the caller passes explicit files or filter flags.
if (extraArgs.length > 0) {
  const args = ["--import", "./test/setup.mjs", "--test", `--test-concurrency=${concurrency}`, ...extraArgs];
  const r = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  process.exit(r.status ?? 1);
}

const files = fs
  .readdirSync(testDir)
  .filter((f) => f.endsWith(".test.mjs"))
  .sort((a, b) => {
    const ia = PRIORITY.indexOf(a);
    const ib = PRIORITY.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return a.localeCompare(b);
  });

const t0 = Date.now();
let nextIndex = 0;
let active = 0;
let totalTests = 0;
let totalPass = 0;
let totalFail = 0;
let totalCancelled = 0;
let totalSkipped = 0;
let totalTodo = 0;
let exitCode = 0;
const failedOutputs = [];

function parseCount(text, name) {
  const m = text.match(new RegExp(`^# ${name} (\\d+)$`, "m"));
  return m ? Number(m[1]) : 0;
}

function runNext() {
  while (active < concurrency && nextIndex < files.length) {
    const file = files[nextIndex++];
    active++;
    const started = Date.now();
    const child = spawn(process.execPath, ["--import", "./test/setup.mjs", "--test", path.join("test", file)], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (code) => {
      active--;
      const dt = ((Date.now() - started) / 1000).toFixed(2);
      const tests = parseCount(stdout, "tests");
      const pass = parseCount(stdout, "pass");
      const fail = parseCount(stdout, "fail");
      const cancelled = parseCount(stdout, "cancelled");
      const skipped = parseCount(stdout, "skipped");
      const todo = parseCount(stdout, "todo");
      totalTests += tests;
      totalPass += pass;
      totalFail += fail;
      totalCancelled += cancelled;
      totalSkipped += skipped;
      totalTodo += todo;
      if (code !== 0) {
        exitCode = 1;
        failedOutputs.push({ file, code, stdout, stderr });
        console.log(`FAIL ${file} (${pass}/${tests}, ${dt}s, exit ${code})`);
      } else {
        console.log(`ok   ${file} (${pass}/${tests}${skipped ? `, ${skipped} skipped` : ""}, ${dt}s)`);
      }
      if (nextIndex < files.length) {
        runNext();
      } else if (active === 0) {
        for (const f of failedOutputs) {
          console.error(`\n--- FAILURE OUTPUT: ${f.file} (exit ${f.code}) ---`);
          if (f.stdout) process.stderr.write(f.stdout);
          if (f.stderr) process.stderr.write(f.stderr);
        }
        const durationMs = Date.now() - t0;
        console.log(`# tests ${totalTests}`);
        console.log(`# suites 0`);
        console.log(`# pass ${totalPass}`);
        console.log(`# fail ${totalFail}`);
        console.log(`# cancelled ${totalCancelled}`);
        console.log(`# skipped ${totalSkipped}`);
        console.log(`# todo ${totalTodo}`);
        console.log(`# duration_ms ${durationMs}`);
        process.exit(exitCode);
      }
    });
  }
}

runNext();
