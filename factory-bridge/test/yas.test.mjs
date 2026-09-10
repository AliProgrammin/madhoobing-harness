import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const launcher = fileURLToPath(new URL("../yas", import.meta.url));

function fixture(t, command = launcher) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "yas-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, "home with spaces");
  const bin = path.join(root, "bin");
  fs.mkdirSync(home);
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "claude"), `#!${process.execPath}
console.log(JSON.stringify({ args: process.argv.slice(2), env: process.env, cwd: process.cwd() }));
process.exit(Number(process.env.FAKE_CLAUDE_EXIT || 0));
`, { mode: 0o755 });
  const env = {
    HOME: home,
    PATH: `${bin}:/usr/bin:/bin`,
    CLAUDE_CONFIG_DIR: path.join(home, ".claude-work"),
    CLAUDE_CODE_OAUTH_TOKEN: "test-oauth",
    ANTHROPIC_API_KEY: "test-api",
    ANTHROPIC_AUTH_TOKEN: "test-auth",
  };
  const run = (args = [], extra = {}) => spawnSync("/bin/sh", [command, ...args], {
    cwd: root, env: { ...env, ...extra }, encoding: "utf8",
  });
  return { root, home, env, run };
}

test("yas forwards arguments and selects a private account without token overrides", (t) => {
  const { root, home, env, run } = fixture(t);
  const args = ["--print", "a prompt with spaces\nand a newline", "", "$(echo literal)"];
  const result = run(args);
  assert.equal(result.status, 0, result.stderr);
  const received = JSON.parse(result.stdout);
  assert.deepEqual(received.args, ["--dangerously-skip-permissions", ...args]);
  assert.equal(received.cwd, fs.realpathSync(root));
  assert.equal(received.env.CLAUDE_CONFIG_DIR, path.join(home, ".claude-yas"));
  for (const key of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]) {
    assert.equal(received.env[key], undefined);
    assert.ok(env[key]);
  }
  assert.equal(fs.statSync(path.join(home, ".claude-yas")).mode & 0o777, 0o700);
});

test("yas keeps existing profiles and forwards Claude's exit code", (t) => {
  const { home, run } = fixture(t);
  for (const name of [".claude", ".claude-work", ".claude-yas"]) {
    fs.mkdirSync(path.join(home, name), { mode: 0o755 });
    fs.writeFileSync(path.join(home, name, "marker"), name);
  }
  const result = run(["auth", "status"], { FAKE_CLAUDE_EXIT: "37" });
  assert.equal(result.status, 37, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).args, ["--dangerously-skip-permissions", "auth", "status"]);
  for (const name of [".claude", ".claude-work", ".claude-yas"]) {
    assert.equal(fs.readFileSync(path.join(home, name, "marker"), "utf8"), name);
  }
  assert.equal(fs.statSync(path.join(home, ".claude-yas")).mode & 0o777, 0o700);
});

test("yas does not launch Claude when the profile directory cannot be created", (t) => {
  const { home, run } = fixture(t);
  fs.writeFileSync(path.join(home, ".claude-yas"), "existing file");
  const result = run();
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(fs.readFileSync(path.join(home, ".claude-yas"), "utf8"), "existing file");
});

for (const name of ["ccw", "ccp", "yas"]) {
  test(`${name} starts in bypass mode and preserves profile and argument behavior`, (t) => {
    const command = fileURLToPath(new URL(`../${name}`, import.meta.url));
    const { home, root, env, run } = fixture(t, command);
    for (const args of [[], ["--resume", "session with spaces"], ["auth", "status"], ["--help"]]) {
      const result = run(args);
      assert.equal(result.status, 0, result.stderr);
      const received = JSON.parse(result.stdout);
      assert.deepEqual(received.args, ["--dangerously-skip-permissions", ...args]);
      assert.equal(received.cwd, fs.realpathSync(root));
      assert.equal(received.env.CLAUDE_CONFIG_DIR, name === "ccp" ? env.CLAUDE_CONFIG_DIR : path.join(home, name === "ccw" ? ".claude-work" : ".claude-yas"));
      for (const key of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]) {
        assert.equal(received.env[key], name === "ccp" ? env[key] : undefined);
      }
    }
    assert.equal(run([], { FAKE_CLAUDE_EXIT: "37" }).status, 37);
  });
}
