// B079: compaction 6KB cap, tunnel/server stop-hook handling, cloud-guard heredocs and
// false-positive fix, and Codex single-pass transcript scan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const HOOKS = path.resolve(HERE, "../templates/basic/.factory/hooks");
const FIXTURES = path.join(HERE, "fixtures");

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) {
    if (!(k in extra)) delete env[k];
  }
  return env;
}

function json(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args, "--json"], { cwd: opts.cwd, encoding: "utf8", env: cleanEnv(opts.env) });
  return { code: r.status, data: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
}

function project(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "b079-test-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, "app");
  assert.equal(json(["create", dir, "--hosts", "codex"]).code, 0);
  return dir;
}

const WORK_LINE = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next --json" } }] } });
const HANDOFF_LINE = JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "Grilling done. Moving to implementing." }] } });

function transcriptOf(t, ...lines) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "b079-transcript-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const p = path.join(base, "t.jsonl");
  fs.writeFileSync(p, lines.join("\n") + "\n");
  return p;
}

function claudeHook(t, dir, input = {}) {
  const transcript_path = input.transcript_path ?? transcriptOf(t, WORK_LINE);
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path, ...input }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  return r.trim() ? JSON.parse(r) : null;
}

function backdate(dir, session, ms) {
  const file = path.join(dir, `.factory/state/keep-going-jobs-${session}`);
  const clock = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const id of Object.keys(clock)) clock[id] -= ms;
  fs.writeFileSync(file, JSON.stringify(clock));
}

function bashGuard(dir, command, transcript_path) {
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/cloud-guard.mjs")], {
    cwd: dir,
    encoding: "utf8",
    env: cleanEnv(),
    input: JSON.stringify({
      session_id: "test",
      cwd: dir,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command },
      ...(transcript_path ? { transcript_path } : {}),
    }),
  });
  return r.trim() ? JSON.parse(r).hookSpecificOutput : null;
}

// ─────────────────────────────────────────── 1. context-recovery.mjs 6 KB cap

test("B079-1: context-recovery caps a 300-decision memory index under 6,000 bytes and keeps board, newest 20 decisions, and Next hint", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Build billing"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "sess-cap" } });
  json(["ticket", "checks", "F001", "npm test"], { cwd: dir });

  const indexLines = [];
  const entryLines = [];
  for (let i = 1; i <= 300; i++) {
    const id = `D${String(i).padStart(3, "0")}`;
    indexLines.push(`- ${id} 2026-11-01 - Product decision number ${i} with enough description text to match real projects`);
    entryLines.push(`### ${id} - 2026-11-01 - Product decision number ${i}\n\nDetails for ${id}.\n`);
  }
  fs.writeFileSync(
    path.join(dir, ".factory/memory.md"),
    `# Memory\n\n## Index\n\n${indexLines.join("\n")}\n\n## Entries\n\n${entryLines.join("\n")}\n`,
  );

  const raw = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    input: JSON.stringify({ source: "compact", cwd: dir, session_id: "sess-cap" }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  assert.ok(Buffer.byteLength(raw, "utf8") < 6000, `raw payload must be < 6000 bytes, got ${Buffer.byteLength(raw, "utf8")}`);
  const text = JSON.parse(raw).hookSpecificOutput.additionalContext;
  assert.ok(Buffer.byteLength(text, "utf8") < 6000, `additionalContext must be < 6000 bytes, got ${Buffer.byteLength(text, "utf8")}`);
  assert.match(text, /The board:/);
  assert.match(text, /in-progress\s+F001/);
  assert.match(text, /npm test/);
  assert.match(text, /\+280 older decisions; run \.\/factory memory list/);
  assert.match(text, /D281 2026-11-01/);
  assert.match(text, /D300 2026-11-01/);
  assert.doesNotMatch(text, /D001 2026-11-01/, "oldest decisions are omitted");
  assert.doesNotMatch(text, /D280 2026-11-01/, "only newest 20 decisions are included");
  assert.match(text, /^Next: /m);
});

test("B079-1: context-recovery stays strictly under 6,000 bytes even with many huge in-flight agent briefs", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Build billing"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "sess-cap" } });
  json(["ticket", "checks", "F001", "npm test"], { cwd: dir });
  const now = new Date().toISOString();
  fs.mkdirSync(path.join(dir, ".factory/agents"), { recursive: true });
  for (let i = 1; i <= 40; i++) {
    fs.writeFileSync(
      path.join(dir, `.factory/agents/agent-${String(i).padStart(2, "0")}.md`),
      `---\nagent: agent-${i}\nticket: F001\nstarted: ${now}\nfinished:\n---\n\n## Brief\n\n${"Investigate and implement a very long brief description ".repeat(12)}\n`,
    );
  }
  const indexLines = Array.from({ length: 50 }, (_, i) => `- D${String(i + 1).padStart(3, "0")} 2026-11-01 - Decision ${i + 1} with extra detail text`);
  fs.writeFileSync(path.join(dir, ".factory/memory.md"), `# Memory\n\n## Index\n\n${indexLines.join("\n")}\n\n## Entries\n`);

  const raw = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/context-recovery.mjs")], {
    input: JSON.stringify({ source: "compact", cwd: dir, session_id: "sess-cap" }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  assert.ok(Buffer.byteLength(raw, "utf8") < 6000, `raw payload must be < 6000 bytes, got ${Buffer.byteLength(raw, "utf8")}`);
  const text = JSON.parse(raw).hookSpecificOutput.additionalContext;
  assert.match(text, /The context was compacted/);
  assert.match(text, /in-progress\s+F001/);
  assert.match(text, /npm test/);
  assert.match(text, /^Next: /m);
});

// ─────────────────────────────────────────── 2. engine.mjs persistent services + in-progress push

test("B079-2a: persistent tunnel/server/watch background shells never block in-progress or todo pushing and never spam bg_timeout", (t) => {
  const services = [
    { id: "s1", description: "staging db", command: "aws ssm start-session --target i-123456" },
    { id: "s2", description: "k8s proxy", command: "kubectl port-forward svc/api 8080:80" },
    { id: "s3", description: "frontend", command: "npx vite --port 5173" },
    { id: "s4", description: "ssh jump", command: "ssh -N -L 5432:localhost:5432 bastion" },
    { id: "s5", description: "static files", command: "python3 -m http.server 8000" },
    { id: "s6", description: "web app", command: "npx next dev" },
    { id: "s7", description: "typecheck", command: "tsc --watch" },
  ];

  for (const svc of services) {
    const dir = project(t);
    json(["ticket", "new", "Ship feature"], { cwd: dir });
    const started = JSON.stringify({
      message: { content: [{ type: "tool_use", name: "Bash", input: { command: svc.command, run_in_background: true, timeout: 60_000 } }] },
    });
    const transcript_path = transcriptOf(t, WORK_LINE, started);
    const bg = { transcript_path, background_tasks: [{ ...svc, type: "shell", status: "running" }] };

    // Todo ticket is pushed immediately (not blocked on service).
    const rTodo = claudeHook(t, dir, bg);
    assert.equal(rTodo?.decision, "block", `${svc.command}: todo ticket pushed`);
    assert.match(rTodo.reason, /The board still has unblocked work: F001/, svc.command);

    // Move F001 to in-progress: still pushed (not paused on service).
    json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "test" } });
    const rInProg = claudeHook(t, dir, bg);
    assert.equal(rInProg?.decision, "block", `${svc.command}: in-progress ticket pushed`);
    assert.match(rInProg.reason, /The board still has unblocked work: F001/, svc.command);

    // Backdate far past timeout: never spams bg_timeout.
    backdate(dir, "test", 120 * 60_000);
    const rLater = claudeHook(t, dir, bg);
    assert.equal(rLater?.decision, "block", `${svc.command}: still pushes board, not timeout`);
    assert.doesNotMatch(rLater.reason, /has run past its timeout/, `${svc.command}: no bg_timeout spam`);
    assert.match(rLater.reason, /The board still has unblocked work: F001/, svc.command);
  }
});

test("B079-2b: a non-service shell job kept after 1 timeout check becomes a service (SERVICE_CHECKS = 1)", (t) => {
  const dir = project(t);
  json(["ticket", "new", "Mine"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "test" } });
  const started = JSON.stringify({
    message: { content: [{ type: "tool_use", name: "Bash", input: { command: "node scripts/long-sync.mjs", run_in_background: true, timeout: 600_000 } }] },
  });
  const transcript_path = transcriptOf(t, WORK_LINE, started);
  const job = { id: "j1", type: "shell", status: "running", description: "long sync", command: "node scripts/long-sync.mjs" };
  const bg = { transcript_path, background_tasks: [job] };

  // Before timeout: treated as active working job -> pause.
  assert.match(claudeHook(t, dir, bg)?.systemMessage || "", /^Waiting on background work: long sync/);

  // Past 10 min timeout: 1st check asks agent to inspect it.
  backdate(dir, "test", 11 * 60_000);
  const check1 = claudeHook(t, dir, bg);
  assert.equal(check1?.decision, "block");
  assert.match(check1.reason, /Background job long sync has run past its timeout/);

  // Agent kept it running after 1 check -> now promoted to a service: pushes open in-progress work!
  const after1 = claudeHook(t, dir, bg);
  assert.equal(after1?.decision, "block");
  assert.match(after1.reason, /The board still has unblocked work: F001/);

  // Even 120 minutes later, no further bg_timeout spam.
  backdate(dir, "test", 120 * 60_000);
  const later = claudeHook(t, dir, bg);
  assert.equal(later?.decision, "block");
  assert.doesNotMatch(later.reason, /has run past its timeout/);
  assert.match(later.reason, /The board still has unblocked work: F001/);
});

// ─────────────────────────────────────────── 3. cloud-guard.mjs false positives + safe-heredoc guard

test("B079-3a: cloud-guard skips heredoc bodies and python3/node string scripts so pkill mentions are not falsely blocked", (t) => {
  const dir = project(t);
  const allowed = [
    `python3 -c 'print("pkill -f foo")'`,
    `python3 -c "s = 'pkill -f foo'; print(s)"`,
    `node -e "console.log('pkill -f foo')"`,
    `node -e 'const s = "killall node"; console.log(s)'`,
    "cat <<'EOF' > notes.md\npkill -f node\nkillall Chrome\nEOF",
    "python3 - <<'EOF'\n# avoid pkill -f\nprint('pkill -f foo')\nEOF",
    'cat <<-"EOF"\n\tpkill -f foo\n\tEOF',
  ];
  for (const cmd of allowed) {
    assert.equal(bashGuard(dir, cmd), null, `must pass: ${cmd}`);
  }
});

test("B079-3b: cloud-guard still blocks real pkill/killall commands, including after a heredoc", (t) => {
  const dir = project(t);
  const blocked = [
    "pkill -f foo",
    "killall node",
    "cat <<'EOF' > notes.md\nhello\nEOF\npkill -f foo",
  ];
  for (const cmd of blocked) {
    const r = bashGuard(dir, cmd);
    assert.equal(r?.permissionDecision, "deny", `must deny: ${cmd}`);
    assert.match(r.permissionDecisionReason, /kill <pid>/);
  }
});

test("B079-3c: cloud-guard denies Bash heredocs containing backticks, $( or ${ with Write-tool hint, and allows plain text heredocs", (t) => {
  const dir = project(t);
  const after = transcriptOf(t, WORK_LINE, HANDOFF_LINE);
  const denied = [
    "cat <<EOF > script.sh\necho $(whoami)\nEOF",
    "cat <<'EOF' > script.sh\necho $(whoami)\nEOF",
    'cat <<"EOF" > script.js\nconst s = `hello`;\nEOF',
    "cat <<-'EOF' > script.sh\n\techo ${HOME}\n\tEOF",
    "python3 - <<'EOF'\nprint(f'${var}')\nEOF",
  ];
  for (const cmd of denied) {
    for (const transcript of [undefined, after]) {
      const r = bashGuard(dir, cmd, transcript);
      assert.equal(r?.permissionDecision, "deny", `must deny: ${cmd}`);
      assert.match(r.permissionDecisionReason, /Write tool/i);
    }
  }
  const plain = [
    "cat <<'EOF' > notes.txt\nHello world\nNo substitutions here\nEOF",
    "cat <<EOF > notes.txt\nPlain text only\nEOF",
  ];
  for (const cmd of plain) {
    assert.equal(bashGuard(dir, cmd), null, `plain heredoc must pass: ${cmd}`);
  }
});

// ─────────────────────────────────────────── 4. codex.mjs single-pass transcript scan

test("B079-4: codex.mjs scans the transcript in a single pass for both tookWork and rate_limits", (t) => {
  const source = fs.readFileSync(path.join(HOOKS, "codex.mjs"), "utf8");
  const calls = source.match(/\bscanLines\s*\(/g) || [];
  assert.equal(calls.length, 1, `codex.mjs must call scanLines once, found ${calls.length}`);

  const dir = project(t);
  json(["ticket", "new", "Parser"], { cwd: dir });
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, env: { FACTORY_SESSION: "cx-one" } });
  const codexWork = JSON.stringify({
    type: "event_msg",
    payload: { type: "item_completed", item: { type: "CommandExecution", command: ["/bin/zsh", "-lc", "./factory next"] } },
  });
  const codexLimit = fs.readFileSync(path.join(FIXTURES, "codex-rate-limit.jsonl"), "utf8").trim().split("\n");
  const stop = (transcript) => {
    const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/codex.mjs")], {
      cwd: dir,
      encoding: "utf8",
      env: cleanEnv(),
      input: JSON.stringify({
        session_id: "cx-one",
        cwd: dir,
        hook_event_name: "Stop",
        transcript_path: transcript,
        last_assistant_message: "Next: finish parser",
      }),
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim() ? JSON.parse(r.stdout) : null;
  };

  // Early work + below-limit token_count -> pushes open work.
  assert.equal(stop(transcriptOf(t, codexWork, codexLimit[0]))?.decision, "block");
  // Early work + at-limit token_count -> frees ticket and allows stop.
  assert.equal(stop(transcriptOf(t, codexWork, ...codexLimit)), null);
  const ticketFile = fs
    .readdirSync(path.join(dir, ".factory/tickets/in-progress"))
    .find((f) => f.startsWith("F001-"));
  const text = fs.readFileSync(path.join(dir, ".factory/tickets/in-progress", ticketFile), "utf8");
  assert.match(text, /^session:\s*$/m);
  assert.match(text, /Next: finish parser/);
});
