#!/usr/bin/env node
// Fail-closed build and install for Harness.app.
//
// Runs every build and verification step in madhoobing-harness-ui first. Installs the packaged
// Harness.app into /Applications/Harness.app ONLY when every step exits 0 and the packaged app
// bundle exists. A failed check never leaves a broken build installed.
//
// Usage:
//   node scripts/build-install-app.mjs
//   node scripts/build-install-app.mjs --dry-run
//   node scripts/build-install-app.mjs --target /path/to/Harness.app
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, "..");
export const UI_DIR = path.join(REPO_ROOT, "madhoobing-harness-ui");
export const DEFAULT_TARGET = "/Applications/Harness.app";

export const DEFAULT_STEPS = [
  { name: "sync:harness", cmd: "npm", args: ["run", "sync:harness"] },
  { name: "typecheck", cmd: "npm", args: ["run", "typecheck"] },
  { name: "test", cmd: "npm", args: ["test"] },
  { name: "check (build, e2e and feature checks)", cmd: "npm", args: ["run", "check"] },
  { name: "dist (build, package, signing-check, packaged-check)", cmd: "npm", args: ["run", "dist"] },
];

export function findBuiltApp(uiDir = UI_DIR) {
  const candidates = [
    path.join(uiDir, "dist", "mac-arm64", "Harness.app"),
    path.join(uiDir, "dist", "mac", "Harness.app"),
    path.join(uiDir, "dist", "mac-x64", "Harness.app"),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function defaultExec(step, cwd) {
  const r = spawnSync(step.cmd, step.args, { cwd, stdio: "inherit" });
  return { status: r.status ?? 1, error: r.error };
}

function defaultInstall(builtApp, target) {
  const parent = path.dirname(target);
  const staging = path.join(parent, `.Harness.app.staging-${process.pid}-${Date.now()}`);
  fs.mkdirSync(parent, { recursive: true });
  try {
    // Use ditto on macOS to preserve app bundle code signatures and symlinks; fallback to fs.cpSync.
    if (process.platform === "darwin") {
      const cp = spawnSync("ditto", [builtApp, staging], { stdio: "inherit" });
      if (cp.status !== 0) return { status: cp.status ?? 1, error: new Error("ditto copy failed") };
    } else {
      fs.cpSync(builtApp, staging, { recursive: true, verbatimSymlinks: true });
    }
    const backup = path.join(parent, `.Harness.app.old-${process.pid}-${Date.now()}`);
    const hadOld = fs.existsSync(target);
    if (hadOld) fs.renameSync(target, backup);
    try {
      fs.renameSync(staging, target);
    } catch (err) {
      if (hadOld && fs.existsSync(backup) && !fs.existsSync(target)) fs.renameSync(backup, target);
      throw err;
    }
    if (hadOld && fs.existsSync(backup)) fs.rmSync(backup, { recursive: true, force: true });
    return { status: 0 };
  } catch (err) {
    if (fs.existsSync(staging)) fs.rmSync(staging, { recursive: true, force: true });
    return { status: 1, error: err };
  }
}

export function runBuildAndInstall({
  uiDir = UI_DIR,
  target = DEFAULT_TARGET,
  dryRun = false,
  steps = DEFAULT_STEPS,
  execStep = defaultExec,
  installApp = defaultInstall,
  locateBuiltApp = () => findBuiltApp(uiDir),
  log = (msg) => console.log(msg),
  errLog = (msg) => console.error(msg),
} = {}) {
  if (dryRun) {
    log("dry-run: fail-closed Harness.app build and install plan:");
    for (const s of steps) log(`  step: ${s.name} -> ${s.cmd} ${s.args.join(" ")}`);
    log(`  install (only if all steps exit 0): <built Harness.app> -> ${target}`);
    return { ok: true, code: 0, installed: false, failedStep: null };
  }

  for (const step of steps) {
    log(`running: ${step.name}`);
    const res = execStep(step, uiDir);
    if (res.status !== 0) {
      errLog(`ABORTED: step "${step.name}" failed with exit code ${res.status}. ${target} was NOT modified.`);
      return { ok: false, code: res.status || 1, installed: false, failedStep: step.name };
    }
  }

  const builtApp = locateBuiltApp();
  if (!builtApp) {
    errLog(`ABORTED: packaged Harness.app not found under ${path.join(uiDir, "dist")}. ${target} was NOT modified.`);
    return { ok: false, code: 1, installed: false, failedStep: "locate-built-app" };
  }

  log(`all build and check steps passed. Installing ${builtApp} -> ${target}`);
  const inst = installApp(builtApp, target);
  if (inst.status !== 0) {
    errLog(`ABORTED: install failed (${inst.error?.message || `exit ${inst.status}`}).`);
    return { ok: false, code: inst.status || 1, installed: false, failedStep: "install" };
  }

  log(`installed: ${target}`);
  return { ok: true, code: 0, installed: true, failedStep: null };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const targetIdx = args.indexOf("--target");
  let target = DEFAULT_TARGET;
  if (targetIdx !== -1) {
    const val = args[targetIdx + 1];
    if (!val || val.startsWith("-")) {
      console.error("refused: --target requires a path value");
      process.exit(2);
    }
    target = path.resolve(val);
  }
  const result = runBuildAndInstall({ dryRun, target });
  process.exit(result.code);
}
