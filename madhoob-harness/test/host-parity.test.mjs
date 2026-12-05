// F149: host-neutral guard-engine.mjs and recovery-engine.mjs parity across
// Claude Code, OpenCode, and Codex adapters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { cleanEnv, json, project, tmp, transcriptOf } from "./_factory-helpers.mjs";

function runHook(dir, script, payload, cwd = dir) {
  const r = spawnSync(process.execPath, [path.join(dir, ".factory", "hooks", script)], {
    cwd,
    encoding: "utf8",
    env: cleanEnv(),
    input: JSON.stringify(payload),
  });
  assert.equal(r.status, 0, `${script} failed: ${r.stderr}`);
  return { raw: r.stdout, parsed: r.stdout.trim() ? JSON.parse(r.stdout) : null };
}

async function loadGuardEngine(dir) {
  return import(pathToFileURL(path.join(dir, ".factory", "hooks", "guard-engine.mjs")).href);
}

async function loadRecoveryEngine(dir) {
  return import(pathToFileURL(path.join(dir, ".factory", "hooks", "recovery-engine.mjs")).href);
}

async function loadOpenCodePlugin(dir, client = {}) {
  const mod = await import(pathToFileURL(path.join(dir, ".opencode", "plugins", "keep-going.js")).href);
  return mod.KeepGoing({ client, directory: dir });
}

// ─────────────────────────────────────────── guard-engine.mjs direct tests

test("F149: guard-engine enforces process kills, heredocs, plannotator, remote checks, cloud rules, and heartbeats", async () => {
  const dir = project();
  const { evaluateGuard } = await loadGuardEngine(dir);

  // Process kill by pattern refused across bash/shell/Bash tool names.
  for (const toolName of ["Bash", "bash", "shell", "Shell"]) {
    const res = evaluateGuard({ cwd: dir, sessionId: "eng-s1", toolName, command: "pkill -f vite" });
    assert.equal(res.allowed, false, `must refuse pkill for ${toolName}`);
    assert.equal(res.rule, "pkill or killall by name");
    assert.match(res.reason, /kill <pid>/);
  }
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/heartbeat/eng-s1")), "guard call updates heartbeat");

  // Edit/write tools update heartbeat and never block.
  for (const toolName of ["Edit", "edit", "Write", "write"]) {
    const sid = `edit-${toolName}`;
    const res = evaluateGuard({ cwd: dir, sessionId: sid, toolName, command: "pkill -f node" });
    assert.deepEqual(res, { allowed: true });
    assert.ok(fs.existsSync(path.join(dir, `.factory/state/heartbeat/${sid}`)), `${toolName} updates heartbeat`);
  }

  // Heredoc with code substitution refused; plain heredoc allowed.
  const hdDeny = evaluateGuard({
    cwd: dir,
    sessionId: "eng-s1",
    toolName: "bash",
    command: "cat <<'EOF' > run.sh\necho $(whoami)\nEOF",
  });
  assert.equal(hdDeny.allowed, false);
  assert.match(hdDeny.reason, /Write tool/i);
  assert.deepEqual(
    evaluateGuard({ cwd: dir, sessionId: "eng-s1", toolName: "bash", command: "cat <<'EOF' > notes.txt\nplain text\nEOF" }),
    { allowed: true },
  );

  // Direct plannotator annotate refused.
  const planDeny = evaluateGuard({ cwd: dir, sessionId: "eng-s1", toolName: "bash", command: "plannotator annotate plan.md" });
  assert.equal(planDeny.allowed, false);
  assert.match(planDeny.reason, /\.\/factory review/);

  // Safe commands allowed.
  for (const command of ["git status", "kill 4242", 'echo "pkill -f nope"']) {
    assert.deepEqual(evaluateGuard({ cwd: dir, sessionId: "eng-s1", toolName: "bash", command }), { allowed: true });
  }

  // Outside a harness project -> always allowed.
  const outside = tmp();
  assert.deepEqual(evaluateGuard({ cwd: outside, sessionId: "out", toolName: "bash", command: "pkill -f node" }), { allowed: true });
});

test("F149: guard-engine enforces checks: remote, cloud mode, and post-handoff guard: rules", async () => {
  const dir = project();
  const { evaluateGuard } = await loadGuardEngine(dir);
  fs.writeFileSync(
    path.join(dir, ".factory/config"),
    "mode: local\nchecks: remote\nremote-check: ./scripts/ci.sh\nguard: prod-db\n",
  );

  const remoteDeny = evaluateGuard({ cwd: dir, sessionId: "r1", toolName: "shell", command: "npm test" });
  assert.equal(remoteDeny.allowed, false);
  assert.equal(remoteDeny.rule, "checks: remote");
  assert.match(remoteDeny.reason, /\.\/scripts\/ci\.sh/);
  assert.deepEqual(evaluateGuard({ cwd: dir, sessionId: "r1", toolName: "shell", command: "./scripts/ci.sh" }), { allowed: true });

  // Local guard: rule is inactive before handoff and active after assistant handoff (both Claude and Codex transcripts).
  assert.deepEqual(evaluateGuard({ cwd: dir, sessionId: "r1", toolName: "bash", command: "psql prod-db" }), { allowed: true });
  const codexHandoff = transcriptOf(
    JSON.stringify({
      type: "response_item",
      payload: {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: "Grilling done. Moving to implementing." }],
      },
    }),
  );
  const localGuard = evaluateGuard({
    cwd: dir,
    sessionId: "r1",
    toolName: "bash",
    command: "psql prod-db",
    transcriptPath: codexHandoff,
  });
  assert.equal(localGuard.allowed, false);
  assert.equal(localGuard.rule, "guard: prod-db");

  // Cloud mode refuses destructive commands and records them in outbox.jsonl.
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: cloud\n");
  const cloudDeny = evaluateGuard({ cwd: dir, sessionId: "r1", toolName: "bash", command: "psql -c 'DROP TABLE users'" });
  assert.equal(cloudDeny.allowed, false);
  assert.equal(cloudDeny.rule, "DROP TABLE");
  assert.match(cloudDeny.reason, /Cloud mode refuses this command/);
  const outbox = fs.readFileSync(path.join(dir, ".factory/state/outbox.jsonl"), "utf8");
  assert.match(outbox, /"rule":"DROP TABLE"/);
});

// ─────────────────────────────────────────── Claude Code adapters

test("F149: Claude Code cloud-guard.mjs preserves PreToolUse JSON envelope via guard-engine", () => {
  const dir = project();
  const denied = runHook(dir, "cloud-guard.mjs", {
    session_id: "cc-1",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: "pkill -f node" },
  });
  assert.equal(denied.parsed?.hookSpecificOutput?.hookEventName, "PreToolUse");
  assert.equal(denied.parsed?.hookSpecificOutput?.permissionDecision, "deny");
  assert.match(denied.parsed?.hookSpecificOutput?.permissionDecisionReason, /kill <pid>/);

  const allowed = runHook(dir, "cloud-guard.mjs", {
    session_id: "cc-1",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: "git status" },
  });
  assert.equal(allowed.raw, "");
});

// ─────────────────────────────────────────── OpenCode plugin parity

test("F149: OpenCode plugin tool.execute.before blocks dangerous commands, checks: remote, and cloud refusals, and allows safe commands", async () => {
  const dir = project();
  const hooks = await loadOpenCodePlugin(dir);

  // pkill blocked on both bash and shell tool names.
  for (const tool of ["bash", "shell", "Bash"]) {
    await assert.rejects(
      () => hooks["tool.execute.before"]({ tool, sessionID: "oc-g1" }, { args: { command: "pkill -f vite" } }),
      /kill <pid>/,
      `OpenCode must reject pkill on ${tool}`,
    );
  }

  // Heredoc with $(...) blocked.
  await assert.rejects(
    () =>
      hooks["tool.execute.before"](
        { tool: "bash", sessionID: "oc-g1" },
        { args: { command: "cat <<'EOF' > run.sh\necho $(whoami)\nEOF" } },
      ),
    /Write tool/i,
  );

  // Safe commands pass.
  await hooks["tool.execute.before"]({ tool: "bash", sessionID: "oc-g1" }, { args: { command: "git status" } });
  await hooks["tool.execute.before"]({ tool: "shell", sessionID: "oc-g1" }, { args: { command: "kill 4242" } });

  // Edit/write tools heartbeat without throwing.
  await hooks["tool.execute.before"]({ tool: "edit", sessionID: "oc-edit" }, { args: { filePath: "a.js" } });
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/heartbeat/oc-edit")));

  // checks: remote blocks npm test.
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: local\nchecks: remote\nremote-check: ./ci.sh\n");
  await assert.rejects(
    () => hooks["tool.execute.before"]({ tool: "bash", sessionID: "oc-g1" }, { args: { command: "npm test" } }),
    /checks: remote/,
  );

  // Cloud mode blocks DROP TABLE and logs to outbox.
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: cloud\n");
  await assert.rejects(
    () => hooks["tool.execute.before"]({ tool: "bash", sessionID: "oc-g1" }, { args: { command: "psql -c 'DROP TABLE users'" } }),
    /Cloud mode refuses this command/,
  );
  assert.match(fs.readFileSync(path.join(dir, ".factory/state/outbox.jsonl"), "utf8"), /"rule":"DROP TABLE"/);
});

test("F149: OpenCode plugin experimental.session.compacting injects board recovery into output.context", async () => {
  const dir = project();
  json(["ticket", "new", "Build billing"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "oc-c1" } });
  json(["ticket", "checks", "F001", "npm test"], { cwd: dir });
  json(["memory", "add", "Keep engine host-neutral"], { cwd: dir });

  const hooks = await loadOpenCodePlugin(dir);
  const output = { context: ["existing summary"] };
  await hooks["experimental.session.compacting"]({ sessionID: "oc-c1" }, output);

  assert.equal(output.context.length, 2);
  const text = output.context[1];
  assert.match(text, /The context was compacted/);
  assert.match(text, /in-progress\s+F001/);
  assert.match(text, /npm test/);
  assert.match(text, /D001 .* - Keep engine host-neutral/);
  assert.match(text, /A plan, a question for the user, or a status is never a new HTML page/);
  assert.match(text, /^Next: /m);
});

// ─────────────────────────────────────────── Codex adapters & .codex/hooks.json

test("F149: Codex codex-guard.mjs blocks dangerous commands and allows safe commands", () => {
  const dir = project();

  // pkill blocked with both decision: "block" and hookSpecificOutput.permissionDecision: "deny".
  const pkill = runHook(dir, "codex-guard.mjs", {
    session_id: "cx-g1",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: "pkill -f node" },
  });
  assert.equal(pkill.parsed?.decision, "block");
  assert.match(pkill.parsed?.reason, /kill <pid>/);
  assert.equal(pkill.parsed?.hookSpecificOutput?.hookEventName, "PreToolUse");
  assert.equal(pkill.parsed?.hookSpecificOutput?.permissionDecision, "deny");
  assert.equal(pkill.parsed?.hookSpecificOutput?.permissionDecisionReason, pkill.parsed?.reason);
  assert.ok(fs.existsSync(path.join(dir, ".factory/state/heartbeat/cx-g1")));

  // Heredoc blocked via tool_input.cmd fallback as well.
  const heredoc = runHook(dir, "codex-guard.mjs", {
    session_id: "cx-g1",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { cmd: "cat <<EOF > a.sh\necho $(id)\nEOF" },
  });
  assert.equal(heredoc.parsed?.decision, "block");
  assert.match(heredoc.parsed?.reason, /Write tool/i);

  // checks: remote blocked.
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: local\nchecks: remote\n");
  const remote = runHook(dir, "codex-guard.mjs", {
    session_id: "cx-g1",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: "npx vitest run" },
  });
  assert.equal(remote.parsed?.decision, "block");
  assert.match(remote.parsed?.reason, /checks: remote/);

  // Safe command passes silently.
  const ok = runHook(dir, "codex-guard.mjs", {
    session_id: "cx-g1",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: "git status" },
  });
  assert.equal(ok.raw, "");
});

test("F149: recovery-engine.mjs, context-recovery.mjs, and codex-recovery.mjs produce matching bounded recovery", async () => {
  const dir = project();
  json(["ticket", "new", "Ship parity"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "rec-s" } });
  json(["ticket", "checks", "F001", "node --test"], { cwd: dir });
  json(["memory", "add", "Parity across hosts"], { cwd: dir });

  const { buildRecoveryText, PAGE_RULES, MAX_BYTES } = await loadRecoveryEngine(dir);

  // Direct startup -> page rules only.
  assert.equal(buildRecoveryText({ cwd: dir, source: "startup" }), PAGE_RULES.join("\n"));

  // Direct compact -> board, checks, memory, page rules, Next hint.
  const direct = buildRecoveryText({ cwd: dir, source: "compact", sessionId: "rec-direct" });
  assert.match(direct, /in-progress\s+F001/);
  assert.match(direct, /node --test/);
  assert.match(direct, /D001 .* - Parity across hosts/);
  assert.match(direct, /^Next: /m);
  assert.ok(Buffer.byteLength(direct, "utf8") <= MAX_BYTES);

  // Claude Code adapter and Codex adapter produce identical SessionStart recovery envelopes.
  const ccCompact = runHook(dir, "context-recovery.mjs", { source: "compact", cwd: dir, session_id: "rec-cc" });
  const cxCompact = runHook(dir, "codex-recovery.mjs", { source: "compact", cwd: dir, session_id: "rec-cx" });
  assert.ok(Buffer.byteLength(ccCompact.raw, "utf8") < 6000);
  assert.ok(Buffer.byteLength(cxCompact.raw, "utf8") < 6000);
  assert.equal(ccCompact.parsed?.hookSpecificOutput?.hookEventName, "SessionStart");
  assert.equal(cxCompact.parsed?.hookSpecificOutput?.hookEventName, "SessionStart");
  assert.match(cxCompact.parsed?.hookSpecificOutput?.additionalContext, /in-progress\s+F001/);
  assert.match(cxCompact.parsed?.hookSpecificOutput?.additionalContext, /D001 .* - Parity across hosts/);

  // Startup on Codex adapter gives page rules only.
  const cxStartup = runHook(dir, "codex-recovery.mjs", { source: "startup", cwd: dir, session_id: "rec-cx" });
  assert.equal(cxStartup.parsed?.hookSpecificOutput?.additionalContext, PAGE_RULES.join("\n"));

  // Outside a project -> empty string / silent exit.
  const outside = tmp();
  assert.equal(buildRecoveryText({ cwd: outside, source: "compact" }), "");
  assert.equal(runHook(dir, "codex-recovery.mjs", { source: "compact", cwd: outside }, outside).raw, "");
});

test("F149: .codex/hooks.json is valid JSON wiring PreToolUse, SessionStart, and Stop from subdirectories", () => {
  const dir = project();
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, ".codex/hooks.json"), "utf8"));

  assert.ok(Array.isArray(cfg.hooks?.PreToolUse) && cfg.hooks.PreToolUse.length === 1);
  assert.equal(cfg.hooks.PreToolUse[0].matcher, "Bash");
  const preCmd = cfg.hooks.PreToolUse[0].hooks[0].command;
  assert.match(preCmd, /codex-guard\.mjs/);
  assert.match(preCmd, /dirname/);

  assert.ok(Array.isArray(cfg.hooks?.SessionStart) && cfg.hooks.SessionStart.length === 1);
  const startCmd = cfg.hooks.SessionStart[0].hooks[0].command;
  assert.match(startCmd, /codex-recovery\.mjs/);
  assert.match(startCmd, /dirname/);

  assert.ok(Array.isArray(cfg.hooks?.Stop) && cfg.hooks.Stop.length === 1);
  const stopCmd = cfg.hooks.Stop[0].hooks[0].command;
  assert.match(stopCmd, /codex\.mjs/);

  // Execute the PreToolUse and SessionStart shell commands from a nested subdirectory.
  const sub = path.join(dir, "packages", "web");
  fs.mkdirSync(sub, { recursive: true });
  const preOut = execFileSync("/bin/sh", ["-c", preCmd], {
    cwd: sub,
    encoding: "utf8",
    env: cleanEnv(),
    input: JSON.stringify({ cwd: sub, session_id: "sub-1", tool_name: "Bash", tool_input: { command: "pkill -f node" } }),
  });
  assert.equal(JSON.parse(preOut).decision, "block");

  const startOut = execFileSync("/bin/sh", ["-c", startCmd], {
    cwd: sub,
    encoding: "utf8",
    env: cleanEnv(),
    input: JSON.stringify({ cwd: sub, session_id: "sub-1", source: "compact" }),
  });
  assert.match(JSON.parse(startOut).hookSpecificOutput.additionalContext, /The context was compacted/);
});

test("F149 security regression: 4+ sequential $(...) substitutions cannot bypass guard-engine on any host", async () => {
  const dir = project();
  const bypassCmd = "a=$(echo 1); b=$(echo 2); c=$(echo 3); d=$(echo 4); pkill -f node";

  // Claude Code adapter blocks it.
  const cc = runHook(dir, "cloud-guard.mjs", {
    session_id: "sec-1",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: bypassCmd },
  });
  assert.equal(cc.parsed?.hookSpecificOutput?.permissionDecision, "deny");

  // Codex adapter blocks it.
  const cx = runHook(dir, "codex-guard.mjs", {
    session_id: "sec-2",
    cwd: dir,
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: bypassCmd },
  });
  assert.equal(cx.parsed?.decision, "block");

  // OpenCode plugin throws on it.
  const hooks = await loadOpenCodePlugin(dir);
  await assert.rejects(
    () => hooks["tool.execute.before"]({ tool: "bash", sessionID: "sec-3" }, { args: { command: bypassCmd } }),
    /kill <pid>/,
  );
});
