// F125: the harness ships 2 lint skills from other authors with no change to their text, and
// its own skill lint-practices that says when to use them.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { json, project, tmp } from "./_factory-helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASIC = path.resolve(HERE, "../templates/basic");
const SKILLS = path.join(BASIC, ".claude/skills");
const MANIFEST = JSON.parse(fs.readFileSync(path.join(BASIC, ".factory/vendor-skills.json"), "utf8"));
// The sha256 of each upstream file at the fixed commit, and of the LICENSE at the root of the
// repository. Written one time from a clone, so the test needs no clone and no network.
const UPSTREAM = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/f125-vendor-hashes.json"), "utf8"));
const THREE = ["install-anti-slop", "lint-practices", "migrate-oxlint-config"];

const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function filesOf(dir, prefix = "") {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    return e.isDirectory() ? filesOf(path.join(dir, e.name), rel) : [rel];
  });
}

test("F125: the list of skills from other authors has 4 entries, with the 2 lint skills fixed to a commit", () => {
  assert.equal(Object.keys(MANIFEST.skills).length, 4);
  assert.deepEqual(MANIFEST.skills["install-anti-slop"], {
    repository: "https://github.com/dmmulroy/anti-slop",
    commit: "63dbb09f73438e550a6991dc6d778f979ffbf183",
    path: "skills/install-anti-slop",
    license: "MIT",
    stage: "quality",
  });
  assert.deepEqual(MANIFEST.skills["migrate-oxlint-config"], {
    repository: "https://github.com/cloudflare/oxlint-config",
    commit: "4dd1bb82e63eac925f31917f22d09a8650b26bd5",
    path: "skills/migrate-oxlint-config",
    license: "Apache-2.0",
    stage: "quality",
  });
  for (const [name, entry] of Object.entries(MANIFEST.skills)) {
    assert.match(entry.commit, /^[0-9a-f]{40}$/, `${name} is fixed to a full commit`);
    assert.ok(fs.existsSync(path.join(SKILLS, name, "SKILL.md")), `${name} has its folder`);
  }
});

test("F125: each file of the 2 lint skills equals the upstream file, and the license text ships beside it", () => {
  for (const name of ["install-anti-slop", "migrate-oxlint-config"]) {
    const want = UPSTREAM[name];
    assert.equal(want.commit, MANIFEST.skills[name].commit, `${name}: the hashes are of the commit in the list`);
    assert.deepEqual(filesOf(path.join(SKILLS, name)).sort(), [...Object.keys(want.upstream), "LICENSE"].sort(), `${name}: the upstream files plus LICENSE, and no other file`);
    for (const [rel, digest] of Object.entries(want.upstream)) {
      assert.equal(sha(path.join(SKILLS, name, rel)), digest, `${name}/${rel} has a change`);
    }
    assert.equal(sha(path.join(SKILLS, name, "LICENSE")), want.license, `${name}/LICENSE is not the upstream text`);
  }
  assert.match(fs.readFileSync(path.join(SKILLS, "install-anti-slop/LICENSE"), "utf8"), /^MIT License\n\nCopyright \(c\) 2026 Dillon Mulroy/);
  assert.match(fs.readFileSync(path.join(SKILLS, "migrate-oxlint-config/LICENSE"), "utf8"), /Apache License\s+Version 2\.0, January 2004/);
  const nested = "install-anti-slop/assets/anti-slop/vendor/eslint-stylistic";
  assert.ok(fs.existsSync(path.join(SKILLS, nested, "LICENSE")), "the license of the nested rule stays");
  assert.ok(fs.existsSync(path.join(SKILLS, nested, "UPSTREAM.md")), "the source record of the nested rule stays");
  assert.ok(fs.existsSync(path.join(SKILLS, "install-anti-slop/scripts/install.mjs")));
});

test("F125: lint-practices is a short harness skill with its key rules", () => {
  const text = fs.readFileSync(path.join(SKILLS, "lint-practices/SKILL.md"), "utf8");
  assert.ok(text.split("\n").length <= 70, "under 70 lines");
  assert.match(text, /^name: lint-practices$/m);
  assert.match(text, /^harness: true$/m);
  assert.match(text, /^menu: \S/m);
  assert.doesNotMatch(text, /^optional:/m, "update brings it to each project");
  assert.equal(MANIFEST.skills["lint-practices"], undefined, "it is the harness's own skill");
  const flat = text.replace(/\s+/g, " ");
  for (const sentence of [
    "a check must push each problem back to the agent before the person sees it",
    "keeps its own tool and its own rules. Run that tool. Do not add a second one.",
    "Use the skill `install-anti-slop`.",
    "Start with a baseline",
    "Old code is not a failure. Only new findings count.",
    "Turn the rule `anti-slop/require-readable-spacing` off at the start.",
    "gave 90% of the findings in a trial",
    "If the Cloudflare rule set needs no beta dependency, prefer the skill `migrate-oxlint-config`.",
    "Check its peer dependencies first",
    "git diff --name-only --diff-filter=d <base>",
    "Fix the new findings.",
    "Name the lint command and its exit code in the report.",
    "If you leave a finding, say which one and why.",
    "Python: `ruff check`.",
    "Go: `go vet`.",
    "skip it and say so in one line of the report",
    "No check fails because a tool is missing.",
    "A mistake that shows up 2 times becomes a lint rule or a test, not a memory line.",
    "A lint rule does not find a bad design. The plan and the result still need a person.",
    "Never turn a rule off to make a check pass.",
    "A rule leaves only with a reason in the commit message.",
  ]) {
    assert.ok(flat.includes(sentence), `lint-practices does not say: ${sentence}`);
  }
});

test("F125: a new project has lint-practices by default, opts in to the 2 vendored lint skills via --with, and the agreement lists only the harness skill", () => {
  const dir = project();
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/lint-practices/SKILL.md")), "lint-practices is installed by default");
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/install-anti-slop")), "install-anti-slop is optional and off by default");
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/migrate-oxlint-config")), "migrate-oxlint-config is optional and off by default");

  const withOpt = path.join(tmp(), "with-lint");
  assert.equal(json(["create", withOpt, "--with", "install-anti-slop,migrate-oxlint-config"]).code, 0);
  for (const name of THREE) assert.ok(fs.existsSync(path.join(withOpt, ".claude/skills", name, "SKILL.md")), `${name} is installed`);
  assert.ok(fs.existsSync(path.join(withOpt, ".claude/skills/install-anti-slop/LICENSE")));
  assert.ok(fs.existsSync(path.join(withOpt, ".claude/skills/migrate-oxlint-config/LICENSE")));
  const agreement = fs.readFileSync(path.join(withOpt, "AGENTS.md"), "utf8");
  assert.match(agreement, /^- `lint-practices` - the lint of the project on the files that you changed, before you say done$/m);
  assert.doesNotMatch(agreement, /^- `(install-anti-slop|migrate-oxlint-config)` - /m, "a skill from another author adds no line to the agreement");
});

test("F125: update restores lint-practices, leaves optional lint skills off until enabled, and skills list shows all 3", () => {
  const dir = project();
  fs.rmSync(path.join(dir, ".claude/skills/lint-practices"), { recursive: true });
  const before = json(["skills", "list", "--project", dir]).data.skills;
  for (const name of THREE) assert.equal(before.find((s) => s.name === name).installed, false, `${name} is off before update`);

  const r = json(["update", dir]);
  assert.equal(r.code, 0, r.stderr);
  assert.ok(r.data.skills.includes("lint-practices"), "update restores required lint-practices");
  assert.ok(!r.data.skills.includes("install-anti-slop"), "update leaves optional install-anti-slop off");
  assert.ok(!r.data.skills.includes("migrate-oxlint-config"), "update leaves optional migrate-oxlint-config off");
  assert.match(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), /^- `lint-practices` - /m);

  for (const name of ["install-anti-slop", "migrate-oxlint-config"]) {
    const en = json(["skills", "enable", name, "--project", dir]);
    assert.equal(en.code, 0, en.stderr);
    for (const [rel, digest] of Object.entries(UPSTREAM[name].upstream)) {
      assert.equal(sha(path.join(dir, ".claude/skills", name, rel)), digest, `${name}/${rel} arrives with no change`);
    }
    assert.equal(sha(path.join(dir, ".claude/skills", name, "LICENSE")), UPSTREAM[name].license);
  }

  const listed = json(["skills", "list", "--project", dir]).data.skills;
  const lp = listed.find((s) => s.name === "lint-practices");
  assert.ok(lp && lp.installed === true && lp.optional === false && lp.summary.length > 0);
  for (const name of ["install-anti-slop", "migrate-oxlint-config"]) {
    const entry = listed.find((s) => s.name === name);
    assert.ok(entry, `${name} is in skills list`);
    assert.equal(entry.installed, true, `${name} is on after enable`);
    assert.equal(entry.optional, true, `${name} is optional`);
    assert.ok(entry.summary.length > 0, `${name} has a summary`);
  }
  assert.match(listed.find((s) => s.name === "install-anti-slop").summary, /dmmulroy\/anti-slop/);
  assert.match(listed.find((s) => s.name === "migrate-oxlint-config").summary, /cloudflare\/oxlint-config/);
  assert.deepEqual(json(["update", dir]).data.skills, [], "a second update changes nothing");
});
