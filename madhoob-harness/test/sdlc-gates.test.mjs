// F148: One-page architecture check in grilling and one-page release-readiness skill.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { json, project } from "./_factory-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASIC = path.resolve(HERE, "../templates/basic");
const SKILLS = path.join(BASIC, ".claude/skills");
const LINT = path.join(SKILLS, "simple-english/lint.mjs");
const MODEL = /\b(?:opus|sonnet|haiku|gpt-?\d[\w.-]*|gemini|claude-(?:\d|opus|sonnet|haiku)[\w.-]*)\b/i;

test("F148: grilling/SKILL.md includes a gated 1-page Architecture check with all 5 items", () => {
  const text = fs.readFileSync(path.join(SKILLS, "grilling/SKILL.md"), "utf8");
  const start = text.indexOf("## One-page architecture check");
  assert.notEqual(start, -1, "grilling/SKILL.md has ## One-page architecture check");
  const nextHeading = text.indexOf("\n## ", start + 1);
  const section = nextHeading === -1 ? text.slice(start) : text.slice(start, nextHeading);

  assert.match(section, /new projects, new services, or major architecture changes/i);
  assert.match(section, /skip it for small features and bug fixes/i);
  assert.match(section, /`## Architecture`/);
  assert.match(section, /Interrogator plan/);
  assert.match(section, /Grilling done\. Moving to implementing\./);

  assert.match(section, /Data model and storage ownership/i);
  assert.match(section, /Auth, roles, and tenant boundaries/i);
  assert.match(section, /API and event contracts/i);
  assert.match(section, /Failure modes and recovery/i);
  assert.match(section, /Scale, latency, and cost limits/i);

  assert.doesNotMatch(section, MODEL, "no model names in architecture check (D109)");

  const lintRun = spawnSync(process.execPath, [LINT, "--json", "-"], {
    input: section,
    encoding: "utf8",
  });
  assert.equal(lintRun.status, 0, lintRun.stdout + lintRun.stderr);
  const parsed = JSON.parse(lintRun.stdout);
  assert.equal(parsed.total, 0, `expected 0 lint issues in architecture section, got ${JSON.stringify(parsed.counts)}`);
});

test("F148: release-readiness/SKILL.md exists, is harness-owned, gated, covers all 4 checks, and passes simple-english lint", () => {
  const file = path.join(SKILLS, "release-readiness/SKILL.md");
  assert.ok(fs.existsSync(file), "release-readiness/SKILL.md exists");
  const text = fs.readFileSync(file, "utf8");

  assert.match(text, /^name: release-readiness$/m);
  assert.match(text, /^harness: true$/m);
  assert.match(text, /^order: 9$/m);
  assert.match(text, /^menu: \S/m);
  assert.doesNotMatch(text, /^optional:/m, "release-readiness is installed by default");

  const desc = (text.match(/^description:[ \t]*(.*)$/m) || [])[1]?.trim() || "";
  assert.ok(desc.length > 0 && desc.length <= 350, `description length ${desc.length} is within 350`);

  assert.match(text, /production deploy/i);
  assert.match(text, /high-risk release/i);
  assert.match(text, /skip it for normal tickets/i);

  assert.match(text, /Environment variables and secrets/i);
  assert.match(text, /Migration and rollback safety/i);
  assert.match(text, /Health check and smoke path/i);
  assert.match(text, /Error logging and alerts/i);

  assert.doesNotMatch(text, MODEL, "no model names in release-readiness (D109)");

  const lintRun = spawnSync(process.execPath, [LINT, "--json", file], { encoding: "utf8" });
  assert.equal(lintRun.status, 0, lintRun.stdout + lintRun.stderr);
  const parsed = JSON.parse(lintRun.stdout);
  assert.equal(parsed.total, 0, `expected 0 lint issues in release-readiness, got ${JSON.stringify(parsed.counts)}`);
});

test("F148: factory create installs release-readiness and lists it in AGENTS.md under ## Skills", () => {
  const dir = project();
  const skillFile = path.join(dir, ".claude/skills/release-readiness/SKILL.md");
  assert.ok(fs.existsSync(skillFile), "factory create installs release-readiness/SKILL.md");

  const agreement = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  const skillsIdx = agreement.indexOf("## Skills");
  assert.notEqual(skillsIdx, -1, "AGENTS.md has ## Skills");
  const skillsRegion = agreement.slice(skillsIdx);
  assert.match(
    skillsRegion,
    /^- `release-readiness` - one-page check of env vars, rollback, health check and error logging before a production deploy$/m,
    "AGENTS.md lists release-readiness under ## Skills",
  );

  const listed = json(["skills", "list", "--project", dir]).data.skills;
  const entry = listed.find((s) => s.name === "release-readiness");
  assert.ok(entry, "release-readiness appears in skills list");
  assert.equal(entry.installed, true, "release-readiness is installed");
  assert.equal(entry.optional, false, "release-readiness is a default core skill");
});
