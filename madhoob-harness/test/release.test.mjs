// F079 (audit R6, M5): release checks (part 1 - shipped files, src/build-cli, locks, mirror, hooks).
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
  node,
  release,
  git,
  read,
  write,
  append,
  versionIn,
  hashTree,
  shippedHash,
  cleanCopy,
  markBundleDirty,
  fails,
  manualSteps,
} from "./_release-helpers.mjs";

test("npm test runs the check: this repository has no half release", () => {
  const r = release(REPO, "--check");
  assert.equal(r.code, 0, r.out);
});

test("the check is green after a release, and it changes nothing", () => {
  const dir = cleanCopy();
  const before = hashTree(dir);
  const r = release(dir, "--check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /release check: ok/);
  assert.equal(hashTree(dir), before);
  assert.equal(git(dir, "status", "--porcelain"), "");
});

test("check: a shipped template file changed with VERSION unchanged, after each manual step", () => {
  const dir = cleanCopy();
  append(dir, `${TEMPLATE}/${HOOK}`);
  manualSteps(dir);
  const found = fails(dir, new RegExp(`a shipped file changed and VERSION is still ${versionIn(dir)}`));
  assert.equal(found.length, 1, "each mirror is in step, so only the version is wrong: " + found.join("\n"));
});

test("check: a change of CLI behavior with VERSION unchanged, mirrored by hand", () => {
  const dir = cleanCopy();
  markBundleDirty();
  append(dir, "madhoob-harness/src/16-cli-dispatch.mjs");
  assert.equal(node(dir, "madhoob-harness/scripts/build-cli.mjs").code, 0);
  fs.copyFileSync(path.join(dir, CLI), path.join(dir, ".factory/cli.mjs"));
  fs.copyFileSync(path.join(dir, CLI), path.join(dir, BUNDLE, "bin/factory.mjs"));
  const found = fails(dir, /a shipped file changed and VERSION is still/);
  assert.equal(found.length, 1, found.join("\n"));
});

test("check: stale bin/factory.mjs vs src/ and oversize src/ module", () => {
  const dir = cleanCopy();
  append(dir, "madhoob-harness/src/16-cli-dispatch.mjs");
  assert.equal(node(dir, "madhoob-harness/scripts/build-cli.mjs", "--check").code, 1);
  fails(dir, /bin\/factory\.mjs is stale vs madhoob-harness\/src\//);
  append(dir, "madhoob-harness/src/16-cli-dispatch.mjs", "\n// line\n".repeat(800));
  const checkRes = node(dir, "madhoob-harness/scripts/build-cli.mjs", "--check");
  assert.equal(checkRes.code, 1);
  assert.match(checkRes.out, /16-cli-dispatch\.mjs has \d+ lines \(limit 1500\)/);
  fails(dir, /16-cli-dispatch\.mjs has \d+ lines \(limit 1500\)/);
});

test("--sync-bundle recreates the app bundle when missing", () => {
  const dir = cleanCopy();
  markBundleDirty();
  fs.rmSync(path.join(dir, BUNDLE), { recursive: true, force: true });
  assert.equal(release(dir, "--check").code, 1);
  const synced = release(dir, "--sync-bundle");
  assert.equal(synced.code, 0, synced.out);
  assert.equal(release(dir, "--check").code, 0);
});

test("check: the release lock rewritten by hand at the same version", () => {
  const dir = cleanCopy();
  append(dir, `${TEMPLATE}/${HOOK}`);
  manualSteps(dir);
  write(dir, LEDGER, read(dir, LEDGER).replace(new RegExp(`^${versionIn(dir)} .*$`, "m"), `${versionIn(dir)} ${shippedHash(dir)}`));
  const found = fails(dir, /a shipped file changed after version \d+ was committed/);
  assert.equal(found.length, 1, found.join("\n"));
});

test("check: a stale CLI mirror", () => {
  const dir = cleanCopy();
  append(dir, ".factory/cli.mjs");
  const found = fails(dir, /the CLI mirror \.factory\/cli\.mjs is not equal/);
  assert.equal(found.length, 1, found.join("\n"));
  write(dir, ".factory/version", "1\n");
  fails(dir, /\.factory\/version is not \d+/);
});

test("check: stale root hooks", () => {
  const dir = cleanCopy();
  // An older harness copy, which update replaces.
  const older = git(dir, "log", "--format=%H", "-n", "2", "--", `${TEMPLATE}/.githooks/commit-msg`).trim().split("\n").pop();
  write(dir, ".githooks/commit-msg", git(dir, "show", `${older}:${TEMPLATE}/.githooks/commit-msg`));
  assert.notEqual(read(dir, ".githooks/commit-msg"), read(dir, `${TEMPLATE}/.githooks/commit-msg`));
  // A hand edit, which update keeps.
  append(dir, HOOK);
  fs.rmSync(path.join(dir, ".factory/hooks/claude.mjs"));
  const found = fails(dir, /stale in this repository.*\.githooks\/commit-msg/);
  assert.match(found.join("\n"), /update keeps it as an edited file: \.factory\/hooks\/engine\.mjs/);
  assert.match(found.join("\n"), /stale in this repository.*\.factory\/hooks\/claude\.mjs/);
  assert.equal(found.length, 3, found.join("\n"));
});
