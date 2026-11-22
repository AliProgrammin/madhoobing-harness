// F115: harness-level `checks: remote` + `remote-check: <cmd>` enforcement in cloud-guard.mjs,
// `./factory verify run`, `.githooks/pre-push`, `.factory/config`, and `AGENTS.md`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const BASIC = path.resolve(HERE, "../templates/basic");
const LINT = path.join(BASIC, ".claude/skills/simple-english/lint.mjs");

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) {
    if (!(k in extra)) delete env[k];
  }
  return env;
}

function runCli(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args, "--json"], {
    cwd: opts.cwd,
    encoding: "utf8",
    env: cleanEnv(opts.env),
  });
  return { code: r.status, data: r.stdout ? JSON.parse(r.stdout) : null, stdout: r.stdout, stderr: r.stderr };
}

function makeProject(t, { withGit = false, config = "" } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "f115-test-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, "app");
  const r = runCli(["create", dir]);
  assert.equal(r.code, 0, r.stderr);
  if (config) {
    fs.appendFileSync(path.join(dir, ".factory", "config"), "\n" + config.trim() + "\n");
  }
  if (withGit) {
    const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8", env: cleanEnv() });
    assert.equal(git("init", "-q", "-b", "main").status, 0);
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    git("add", "-A");
    assert.equal(git("commit", "-qm", "initial").status, 0);
  }
  return dir;
}

function bashGuard(dir, command, transcript_path) {
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/cloud-guard.mjs")], {
    cwd: dir,
    encoding: "utf8",
    env: cleanEnv(),
    input: JSON.stringify({
      session_id: "f115-sess",
      cwd: dir,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command },
      ...(transcript_path ? { transcript_path } : {}),
    }),
  });
  return r.trim() ? JSON.parse(r).hookSpecificOutput : null;
}

test("F115-1: project without checks: remote leaves npm test, npx vitest and git push unaffected", (t) => {
  const dir = makeProject(t);
  fs.writeFileSync(path.join(dir, ".githooks", "pre-push"), "#!/usr/bin/env bash\nnpm test\n");

  for (const cmd of ["npm test", "npx vitest run", "pnpm run build", "pytest", "docker compose up -d", "git push"]) {
    assert.equal(bashGuard(dir, cmd), null, `local project must allow: ${cmd}`);
  }
});

test("F115-2: checks: remote denies local test, lint, typecheck, build and Docker commands and names remote-check", (t) => {
  const remoteCmd = "./scripts/aws-check.sh";
  const dir = makeProject(t, {
    config: `checks: remote\nremote-check: ${remoteCmd}`,
  });

  const denied = [
    "npm test",
    "npm t",
    "npm run test:unit",
    "npm run build:web",
    "pnpm run build",
    "pnpm typecheck",
    "pnpm lint",
    "yarn lint",
    "yarn run check-types",
    "bun test",
    "npx vitest run",
    "npx playwright test",
    "pnpm exec jest",
    "pytest",
    "python3 -m pytest",
    "tsc --noEmit",
    "eslint .",
    "biome check .",
    "oxlint .",
    "next build",
    "vite dev",
    "go test ./...",
    "cargo test",
    "cargo check",
    "docker compose up -d",
    "docker compose -f docker-compose.test.yml up -d",
    "docker-compose up",
    "docker build .",
    "nice -n 10 npx vitest run",
    "bash -c 'npm test'",
  ];

  for (const cmd of denied) {
    const res = bashGuard(dir, cmd);
    assert.equal(res?.permissionDecision, "deny", `must deny: ${cmd}`);
    assert.match(res.permissionDecisionReason, /checks: remote/);
    assert.match(res.permissionDecisionReason, /\.\/scripts\/aws-check\.sh/, `reason must include configured remote-check for: ${cmd}`);
  }

  // Without remote-check configured, fallback guidance mentions AWS CodeBuild / staging / CI.
  const dirNoCmd = makeProject(t, { config: "checks: remote" });
  const rNoCmd = bashGuard(dirNoCmd, "npm test");
  assert.equal(rNoCmd?.permissionDecision, "deny");
  assert.match(rNoCmd.permissionDecisionReason, /AWS CodeBuild, staging, or CI/);
});

test("F115-3: checks: remote allows remote triggers, harness CLI, git commit and configured remote-check script", (t) => {
  const dir = makeProject(t, {
    config: "checks: remote\nremote-check: ./scripts/aws-check.sh",
  });

  const allowed = [
    "aws codebuild start-build --project-name my-app",
    "ssh ci-box 'pytest'",
    "kubectl get pods",
    "gh workflow run ci.yml",
    "curl -fsS https://example.com/health",
    "terraform plan",
    "cdk diff",
    "sam deploy --no-confirm-changeset",
    "./factory status",
    "node .factory/cli.mjs next --json",
    "git status",
    'git commit -m "F115 Ship remote checks"',
    "./scripts/aws-check.sh",
    "./scripts/aws-check.sh --watch",
    "npm install",
    "docker ps",
  ];

  for (const cmd of allowed) {
    assert.equal(bashGuard(dir, cmd), null, `must allow: ${cmd}`);
  }

  // Compound command with remote-check + tacked-on local check must still be denied.
  const compound = bashGuard(dir, "./scripts/aws-check.sh && npm test");
  assert.equal(compound?.permissionDecision, "deny");

  // Also works when remote-check is itself an npm script: that exact script passes, npm test still fails.
  const dirNpmRemote = makeProject(t, {
    config: "checks: remote\nremote-check: npm run test:remote",
  });
  assert.equal(bashGuard(dirNpmRemote, "npm run test:remote"), null);
  assert.equal(bashGuard(dirNpmRemote, "npm test")?.permissionDecision, "deny");
});

test("F115-4: checks: remote guards git push when .githooks/pre-push runs local checks without checks: remote awareness", (t) => {
  const dir = makeProject(t, {
    config: "checks: remote\nremote-check: ./scripts/aws-check.sh",
  });

  // 1. Standard harness .githooks/pre-push -> git push is allowed.
  assert.equal(bashGuard(dir, "git push"), null, "standard harness pre-push allows plain git push");

  // 2. Local-test .githooks/pre-push without checks: remote bypass -> denies plain git push.
  const prePush = path.join(dir, ".githooks", "pre-push");
  fs.writeFileSync(prePush, "#!/usr/bin/env bash\nset -e\npnpm test\ndocker compose up -d\n");

  const denied = bashGuard(dir, "git push origin main");
  assert.equal(denied?.permissionDecision, "deny");
  assert.match(denied.permissionDecisionReason, /\.githooks\/pre-push runs checks on this laptop/);
  assert.match(denied.permissionDecisionReason, /\.\/scripts\/aws-check\.sh/);
  assert.match(denied.permissionDecisionReason, /SKIP_GATE=1 git push/);
  assert.match(denied.permissionDecisionReason, /git push --no-verify/);

  // 3. Explicit bypasses are allowed.
  assert.equal(bashGuard(dir, "SKIP_GATE=1 git push"), null);
  assert.equal(bashGuard(dir, "SKIP_GATE=1 git push origin main"), null);
  assert.equal(bashGuard(dir, "git push --no-verify"), null);
  assert.equal(bashGuard(dir, "git push origin main --no-verify"), null);

  // 4. Pre-push hook that already checks `checks: remote` -> plain git push is allowed.
  fs.writeFileSync(
    prePush,
    "#!/usr/bin/env bash\nif grep -q 'checks: remote' .factory/config; then exit 0; fi\nnpm test\n",
  );
  assert.equal(bashGuard(dir, "git push"), null);
});

test("F115-5: ./factory verify run enforces checks: remote, runs configured remote-check, supports --remote and skips local heavy lock", (t) => {
  const dir = makeProject(t, {
    withGit: true,
    config: "checks: remote\nremote-check: echo remote-ok",
  });

  // 1. Local command without --remote is refused with exit 2 and code remote-checks-only.
  const refused = runCli(["verify", "run", "npm test"], { cwd: dir });
  assert.equal(refused.code, 2);
  assert.equal(refused.data?.error?.code, "remote-checks-only");
  assert.match(refused.data?.error?.message || "", /checks: remote/);
  assert.match(refused.data?.error?.message || "", /--remote/);

  // 2. No command args with remote-check configured runs it and writes passing receipt with remote: true.
  const auto = runCli(["verify", "run", "--label", "auto"], { cwd: dir });
  assert.equal(auto.code, 0, auto.stderr);
  assert.equal(auto.data?.status, "ok");
  const autoReceipt = JSON.parse(fs.readFileSync(path.join(dir, auto.data.path), "utf8"));
  assert.equal(autoReceipt.result, "pass");
  assert.equal(autoReceipt.remote, true);
  assert.match(autoReceipt.environment, /^remote /);
  assert.equal(autoReceipt.checks[0].command, "echo remote-ok");
  assert.match(autoReceipt.checks[0].tail, /remote-ok/);

  // 3. --remote runs explicit command and skips the local heavy lock even if the lock file is held by another PID.
  const lockFile = path.join(dir, ".factory", "state", "test-heavy.lock");
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, what: "held", at: new Date().toISOString(), nonce: "other" }));
  const explicit = runCli(["verify", "run", "--remote", "--heavy", "--label", "explicit", "echo aws-ok"], {
    cwd: dir,
    env: { FACTORY_HEAVY_LOCK_FILE: lockFile },
  });
  assert.equal(explicit.code, 0, explicit.stderr);
  const expReceipt = JSON.parse(fs.readFileSync(path.join(dir, explicit.data.path), "utf8"));
  assert.equal(expReceipt.result, "pass");
  assert.equal(expReceipt.remote, true);
  assert.equal(expReceipt.lockWaitMs, 0);
  assert.match(expReceipt.checks[0].tail, /aws-ok/);
});

test("F115-6: pre-push prints remote-check hint non-blockingly, config/help document switches, and AGENTS.md passes size + STE lint", (t) => {
  const dir = makeProject(t, {
    withGit: true,
    config: "checks: remote\nremote-check: aws codebuild start-build --project demo",
  });

  // Template pre-push prints helpful line to stderr and exits 0.
  const hookRes = spawnSync("bash", [path.join(dir, ".githooks", "pre-push")], {
    cwd: dir,
    encoding: "utf8",
    env: cleanEnv(),
  });
  assert.equal(hookRes.status, 0);
  assert.match(hookRes.stderr, /checks: remote/);
  assert.match(hookRes.stderr, /aws codebuild start-build --project demo/);

  // Config template documents both switches.
  const configTpl = fs.readFileSync(path.join(BASIC, ".factory", "config"), "utf8");
  assert.match(configTpl, /^# checks: remote\b/m);
  assert.match(configTpl, /^# remote-check: <command>/m);

  // Help documents --remote, checks: remote and remote-check.
  const help = runCli(["help", "verify"], { cwd: dir });
  assert.equal(help.code, 0);
  assert.match(help.data.usage, /--remote/);
  assert.match(help.data.detail, /checks: remote/);
  assert.match(help.data.detail, /remote-check:/);

  // AGENTS.md mentions checks: remote under Machine load, stays <= 8000 bytes, and has 0 STE lint issues.
  const agentsPath = path.join(BASIC, "AGENTS.md");
  const agents = fs.readFileSync(agentsPath, "utf8");
  assert.match(agents, /## Machine load[\s\S]*checks: remote/);
  const bytes = Buffer.byteLength(agents, "utf8");
  assert.ok(bytes <= 8000, `AGENTS.md is ${bytes} bytes (limit 8000)`);
  const lint = spawnSync(process.execPath, [LINT, "--json", agentsPath], { encoding: "utf8" });
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
  assert.equal(JSON.parse(lint.stdout).total, 0);
});
