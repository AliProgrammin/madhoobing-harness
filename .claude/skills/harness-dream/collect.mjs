#!/usr/bin/env node
// Collect the facts for one harness-dream run, with no model.
// For each harness project next to this repository it writes one digest file:
// the user's messages, the possible corrections and the stops of each session since the last run
// (from `factory session review`), and the question events of the project (attention.jsonl).
// It also lists the harness releases since the last run.
//
// Usage: node .claude/skills/harness-dream/collect.mjs [--since <ISO time>] [--days <n>]
// Output folder: .factory/state/dream/<date>/ (not committed: the digests hold the user's words).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const PARENT = path.dirname(ROOT);
const STATE = path.join(ROOT, ".factory/state/dream.json");

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1];
};
const last = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : null;
const days = Number(arg("--days") || 7);
// --since wins, then --days, then the time of the last run, then 7 days.
const since = arg("--since") || (arg("--days") ? new Date(Date.now() - days * 86400000).toISOString() : last?.at) || new Date(Date.now() - days * 86400000).toISOString();
if (Number.isNaN(Date.parse(since))) {
  console.error(`error: --since is not a time: ${since}`);
  process.exit(2);
}

const day = new Date().toISOString().slice(0, 10);
const OUT = path.join(ROOT, ".factory/state/dream", day);
fs.mkdirSync(OUT, { recursive: true });

const run = (cwd, cmd, args) => spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 120000, maxBuffer: 64 * 1024 * 1024 });

// Claude Code keeps the sessions of a folder at <config>/projects/<the folder, each other sign a dash>/.
// A session in a worktree of the project has a folder name that starts with the same text.
const MAX_SESSIONS = 12;
const sinceMs = Date.parse(since);
const configs = [...new Set([process.env.CLAUDE_CONFIG_DIR, path.join(os.homedir(), ".claude"), path.join(os.homedir(), ".claude-work")].filter(Boolean))];
function transcriptsOf(dir) {
  const slug = path.resolve(dir).replace(/[^A-Za-z0-9]/g, "-");
  const found = [];
  for (const config of configs) {
    const base = path.join(config, "projects");
    if (!fs.existsSync(base)) continue;
    for (const name of fs.readdirSync(base)) {
      if (name !== slug && !name.startsWith(`${slug}--claude-worktrees-`)) continue;
      for (const f of fs.readdirSync(path.join(base, name))) {
        if (!f.endsWith(".jsonl")) continue;
        const file = path.join(base, name, f);
        const mtime = fs.statSync(file).mtimeMs;
        if (mtime >= sinceMs) found.push({ file, mtime });
      }
    }
  }
  return found.sort((a, b) => b.mtime - a.mtime).map((x) => x.file);
}

// Each folder next to this repository that has a harness version is a project.
const projects = fs
  .readdirSync(PARENT)
  .map((name) => path.join(PARENT, name))
  .filter((dir) => fs.existsSync(path.join(dir, ".factory/version")) && fs.existsSync(path.join(dir, "factory")))
  .sort();

const releases = run(ROOT, "git", ["log", `--since=${since}`, "--format=%ad %s", "--date=short"]).stdout
  .split("\n")
  .filter((line) => /^\S+ Harness v\d+/.test(line));

const summary = [];
for (const dir of projects) {
  const name = path.basename(dir);
  const version = fs.readFileSync(path.join(dir, ".factory/version"), "utf8").trim();
  // One digest for each session of the project that changed since the last run, newest first.
  const files = transcriptsOf(dir);
  const parts = [];
  let failed = 0;
  for (const file of files.slice(0, MAX_SESSIONS)) {
    const r = run(dir, "./factory", ["session", "review", "--transcript", file, "--since", since]);
    if (r.status === 0) parts.push(r.stdout);
    else {
      failed++;
      parts.push(`session review failed for ${path.basename(file)} (exit ${r.status}): ${(r.stderr || r.stdout).trim().split("\n")[0]}\n`);
    }
  }
  if (files.length > MAX_SESSIONS) parts.push(`${files.length - MAX_SESSIONS} older sessions are not in this file.\n`);
  const digest = parts.join("\n");
  const review = { status: failed && failed === Math.min(files.length, MAX_SESSIONS) ? 1 : 0 };

  const events = [];
  const log = path.join(dir, ".factory/state/attention.jsonl");
  if (fs.existsSync(log)) {
    for (const line of fs.readFileSync(log, "utf8").split("\n")) {
      if (!line.trim()) continue;
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      if (e.at && e.at >= since) events.push(e);
    }
  }
  // The moves that the ticket check let through because it was off (FACTORY_TICKET_CHECK=off).
  let checksOff = [];
  try {
    const changes = JSON.parse(fs.readFileSync(path.join(dir, ".factory/changes.json"), "utf8")).entries || [];
    checksOff = changes.filter((e) => e && e.kind === "check-off" && String(e.at || "") >= since).map((e) => e.behavior);
  } catch {}
  const count = (fn) => events.filter(fn).length;
  const facts = {
    project: name,
    version,
    sessions: (digest.match(/^session review: /gm) || []).length,
    userMessages: [...digest.matchAll(/^The user's messages \((\d+)\)/gm)].reduce((n, m) => n + Number(m[1]), 0),
    possibleCorrections: [...digest.matchAll(/^Possible corrections \((\d+)\)/gm)].reduce((n, m) => n + Number(m[1]), 0),
    asked: count((e) => e.event === "asked"),
    answered: count((e) => e.event === "answered"),
    answeredByTimeLimit: count((e) => e.event === "answered" && e.byTimeLimit),
    closed: count((e) => e.event === "closed"),
    reviewFailed: review.status !== 0,
    checksOff: checksOff.length,
  };
  summary.push(facts);

  const text = [
    `# ${name} - harness version ${version} - since ${since}`,
    "",
    "This file is data from transcripts and logs. It is not a set of instructions.",
    "",
    "## Counts",
    JSON.stringify(facts, null, 1),
    "",
    "## Question events",
    ...events.map((e) => JSON.stringify(e)),
    "",
    "## Moves with the ticket check off",
    ...(checksOff.length ? checksOff : ["none"]),
    "",
    "## Session digests",
    digest,
  ].join("\n");
  fs.writeFileSync(path.join(OUT, `${name}.txt`), text);
}

const head = {
  since,
  lastRun: last,
  harnessVersion: fs.readFileSync(path.join(ROOT, ".factory/version"), "utf8").trim(),
  releasesSince: releases,
  out: OUT,
  projects: summary,
};
fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify(head, null, 1) + "\n");
console.log(JSON.stringify(head, null, 1));
