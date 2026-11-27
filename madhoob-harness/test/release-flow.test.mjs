// F079 (audit R6, M5): release checks and end-to-end release flow (part 2).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  REPO,
  CLI,
  TEMPLATE,
  BUNDLE,
  LEDGER,
  HOOK,
  release,
  read,
  write,
  append,
  versionIn,
  hashTree,
  commit,
  copyOfRepo,
  cleanCopy,
  markBundleDirty,
  fails,
} from "./_release-helpers.mjs";

test("check: a stale harness skill, subagent and agreement in this repository", () => {
  const dir = cleanCopy();
  append(dir, ".claude/skills/verify/SKILL.md", "\nplanted\n");
  fs.rmSync(path.join(dir, ".claude/agents/red-team-reviewer.md"));
  // B070 UPD-C4: an edited harness skill is kept, and the check names the edited file.
  const found = fails(dir, /update keeps it as an edited file: \.claude\/skills\/verify\/SKILL\.md/);
  assert.match(found.join("\n"), /stale in this repository.*\.claude\/agents\/red-team-reviewer\.md/);
  write(dir, "AGENTS.md", read(dir, "AGENTS.md").replace("# Working Agreement\n", "# Working Agreement\n\nA planted rule that the harness never shipped.\n"));
  fails(dir, /update keeps it as an edited file: AGENTS\.md/);
});

test("check: a stale app bundle", () => {
  const dir = cleanCopy();
  markBundleDirty();
  append(dir, `${BUNDLE}/bin/factory.mjs`);
  fs.rmSync(path.join(dir, BUNDLE, "templates/basic/AGENTS.md"));
  write(dir, `${BUNDLE}/templates/basic/extra.md`, "planted\n");
  const found = fails(dir, /the app bundle is stale: .*bin\/factory\.mjs \(differs\)/);
  assert.match(found.join("\n"), /templates\/basic\/AGENTS\.md \(missing\)/);
  assert.match(found.join("\n"), /templates\/basic\/extra\.md \(only in the bundle\)/);
  assert.equal(found.length, 3, found.join("\n"));
});

test("check: a VERSION with no VERSION_NOTES line", () => {
  const dir = cleanCopy();
  const version = versionIn(dir);
  const source = read(dir, CLI);
  const without = source.replace(new RegExp(`^  ${version}: ".*",\\n`, "m"), "");
  assert.notEqual(without, source);
  write(dir, CLI, without);
  fails(dir, new RegExp(`VERSION ${version} has no VERSION_NOTES line`));
});

test("check: a stale template lock", () => {
  const dir = cleanCopy();
  const lock = "madhoob-harness/test/template.lock";
  const right = read(dir, lock);
  write(dir, lock, `${versionIn(dir)} ${"0".repeat(64)}\n`);
  const found = fails(dir, /the template lock madhoob-harness\/test\/template\.lock is stale/);
  assert.equal(found.length, 1, found.join("\n"));
  // The lock of an older version with the right hash is stale too.
  write(dir, lock, right.replace(/^\d+/, "1"));
  fails(dir, /the template lock/);
});

test("the release refuses a version that is not higher, and a missing note, and writes nothing", () => {
  const dir = cleanCopy();
  const version = Number(versionIn(dir));
  const before = hashTree(dir);
  for (const [args, pattern] of [
    [[String(version - 1), "a note"], /not higher than the current version/],
    [[String(version), "another note"], /not higher than the committed version/],
    [[String(version + 1)], /the note is missing/],
    [[String(version + 1), "  "], /the note is missing/],
    [["next", "a note"], /whole number/],
    [[], /whole number/],
  ]) {
    const r = release(dir, ...args);
    assert.equal(r.code, 1, args.join(" "));
    assert.match(r.out, pattern);
  }
  assert.equal(hashTree(dir), before, "refused releases wrote nothing");
  // A committed version with a changed shipped file is refused too, with its own note.
  append(dir, `${TEMPLATE}/${HOOK}`);
  const r = release(dir, String(version), "a release made by the test");
  assert.equal(r.code, 1);
  assert.match(r.out, /not higher than the committed version/);
});

test("the update of this repository keeps what the project owns and brings what every project gets", () => {
  const dir = cleanCopy();
  const learned = (text) => text.slice(text.indexOf("## Skills this project learned"));
  assert.ok(learned(read(REPO, "AGENTS.md")).includes("harness-version-change"));
  assert.equal(learned(read(dir, "AGENTS.md")), learned(read(REPO, "AGENTS.md")), "the list of learned skills");
  assert.equal(read(dir, ".factory/project.md"), read(REPO, ".factory/project.md"));
  assert.equal(read(dir, ".factory/memory.md"), read(REPO, ".factory/memory.md"));
  for (const skill of ["harness-version-change", "app-harness-bundle", "harness-rollout", "mac-runtime-access"])
    assert.equal(read(dir, `.claude/skills/${skill}/SKILL.md`), read(REPO, `.claude/skills/${skill}/SKILL.md`), skill);
  for (const rel of [".claude/skills/red-team-review/SKILL.md", ".claude/agents/red-team-reviewer.md", HOOK, ".githooks/pre-push", ".githooks/commit-msg"])
    assert.equal(read(dir, rel), read(dir, `${TEMPLATE}/${rel}`), rel);
});

test("the pre-push hook and the three release skills name the command", () => {
  assert.match(read(REPO, `${TEMPLATE}/.githooks/pre-push`), /madhoob-harness\/scripts\/release\.mjs.*\n.*--check/);
  for (const skill of ["harness-version-change", "app-harness-bundle", "harness-rollout"])
    assert.match(read(REPO, `.claude/skills/${skill}/SKILL.md`), /madhoob-harness\/scripts\/release\.mjs/, skill);
});

test("a release does each step, and a second run of the same release changes nothing", () => {
  const dir = cleanCopy();
  const version = String(Number(versionIn(dir)) + 1);
  append(dir, `${TEMPLATE}/${HOOK}`);
  append(dir, `${TEMPLATE}/.claude/skills/verify/SKILL.md`, "\nplanted\n");
  write(dir, `${BUNDLE}/templates/basic/extra.md`, "planted\n");
  assert.equal(release(dir, "--check").code, 1);

  const first = release(dir, version, 'the planted "release" with $1 in its note');
  assert.equal(first.code, 0, first.out);
  for (const step of ["VERSION and VERSION_NOTES", "shipped hashes", "template lock", "release lock", "update of this repository", "CLI mirror", ".factory/version", "app bundle"])
    assert.match(first.out, new RegExp(`^${step.replaceAll(".", "\\.")}: `, "m"), `prints the step ${step}`);
  assert.equal(versionIn(dir), version);
  assert.ok(read(dir, CLI).includes(`  ${version}: "the planted \\"release\\" with $1 in its note",`));
  assert.equal(read(dir, ".factory/version"), version + "\n");
  assert.equal(read(dir, ".factory/cli.mjs"), read(dir, CLI));
  assert.equal(read(dir, HOOK), read(dir, `${TEMPLATE}/${HOOK}`), "the root hook came from the template");
  assert.equal(read(dir, ".claude/skills/verify/SKILL.md"), read(dir, `${TEMPLATE}/.claude/skills/verify/SKILL.md`));
  assert.equal(read(dir, `${BUNDLE}/${"templates/basic"}/${HOOK}`), read(dir, `${TEMPLATE}/${HOOK}`));
  assert.ok(!fs.existsSync(path.join(dir, BUNDLE, "templates/basic/extra.md")), "a file that is only in the bundle goes");
  assert.match(read(dir, LEDGER), new RegExp(`^${version} [0-9a-f]{64}$`, "m"));
  assert.match(read(dir, "madhoob-harness/test/template.lock"), new RegExp(`^${version} `));
  assert.equal(release(dir, "--check").code, 0);

  const after = hashTree(dir);
  const second = release(dir, version, 'the planted "release" with $1 in its note');
  assert.equal(second.code, 0, second.out);
  assert.equal(hashTree(dir), after, "the second run wrote nothing");
  assert.equal(read(dir, CLI).split(`\n  ${version}: `).length, 2, "one note line");

  // Committed, the same release runs again, and a changed one is refused.
  commit(dir);
  assert.equal(release(dir, version, 'the planted "release" with $1 in its note').code, 0);
  assert.equal(hashTree(dir), after);
});
