// Host-neutral compaction and session-start recovery engine.
// A compaction throws the transcript away and hands the agent a summary, so everything the
// session held about the work in flight is gone: which agents are running and on what brief,
// which checks were green, where the board stood. The Stop hook already re-derives "what next"
// from the folders every turn, so that part survives; this puts the rest back.
//
// It decides nothing. It reads the files the harness writes and returns recovery text.
// Host adapters wrap the returned text in their host's envelope or context array.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { findRoot, jsRuntime } from "./engine.mjs";

// blocked is open work waiting on something outside the board, so a recovering session has to
// see it. cancelled is not: it is a record of a decision, not work in flight.
export const STATUSES = ["in-progress", "in-review", "blocked", "todo"];

// Enough todo ids to orient without pasting a twenty-line board into every recovery.
export const TODO_SHOWN = 8;

// Keep the full JSON payload strictly under 6,000 bytes so Claude Code never drops
// compaction recovery with `<persisted-output> Output too large`.
export const MAX_BYTES = 5999;

// Show at most the newest 20 decisions from memory.md; older ones stay one CLI call away.
export const MEMORY_SHOWN = 20;

// Where the user reads a plan, a question or the state. Each session gets these lines at its
// start, not only a grilling round: an agent that made its own HTML page for a plan and opened
// it took the attention of the user.
export const PAGE_RULES = [
  "A plan, a question for the user, or a status is never a new HTML page. A plan is a file in .factory/plans/ that the user reads on the review page: ./factory review <plan>.",
  "When the user asks where to see a plan or the state, give the path or the review link, and the 3 first lines of ./factory status: ./factory review --list prints both. Make no new page for it.",
  "Open a browser window only when the user asks for it, or when you start a review page for the user's answers. A mock or a diagram goes inside the plan.",
];

function sessionStartEnvelopeBytes(text) {
  return Buffer.byteLength(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text },
    }) + "\n",
    "utf8",
  );
}

export function buildRecoveryText({ cwd, source, sessionId, maxBytes = MAX_BYTES } = {}) {
  const root = findRoot(cwd);
  if (!root) return "";

  // A session that starts, resumes or clears gets the page rules only. A compaction gets the work
  // in flight too, read from the files.
  if (source && source !== "compact") return PAGE_RULES.join("\n");

  const limit = Number.isFinite(maxBytes) ? maxBytes : MAX_BYTES;

  function ticketsIn(status) {
    try {
      return fs
        .readdirSync(path.join(root, ".factory", "tickets", status))
        .filter((f) => f.endsWith(".md"))
        .sort();
    } catch {
      return [];
    }
  }

  function idOf(file) {
    return file.split("-")[0];
  }

  // ── the board
  const board = [];
  for (const status of STATUSES) {
    const files = ticketsIn(status);
    if (!files.length) continue;
    const ids = files.map(idOf);
    const shown = status === "todo" ? ids.slice(0, TODO_SHOWN) : ids;
    const more = ids.length - shown.length;
    board.push(`  ${status.padEnd(12)} ${shown.join(", ")}${more > 0 ? ` (+${more} more)` : ""}`);
  }
  const done = ticketsIn("done").length;
  board.push(`  ${"done".padEnd(12)} ${done}`);

  // ── the agents still in flight
  // A brief with no `finished:` value is an agent nobody recorded a report from. The
  // working agreement says to respawn a stalled agent with the same brief, and this is
  // the only place that brief still exists after a compaction.
  const inFlight = [];
  const agentsDir = path.join(root, ".factory", "agents");
  try {
    for (const file of fs.readdirSync(agentsDir).sort()) {
      if (!file.endsWith(".md")) continue;
      const text = fs.readFileSync(path.join(agentsDir, file), "utf8");
      const field = (key) => (text.match(new RegExp(`^${key}:[ \\t]*(.*)$`, "m"))?.[1] || "").trim();
      if (field("finished")) continue;
      // A record older than 24 hours is expired/stale and no longer in flight.
      if (Date.now() - Date.parse(field("started")) > 24 * 60 * 60_000) continue;
      const brief = (text.split(/^## Brief[ \t]*$/m)[1] || "").trim().split("\n")[0];
      inFlight.push({
        name: file.replace(/\.md$/, ""),
        ticket: field("ticket") || "-",
        started: field("started") || "?",
        brief,
        file,
      });
    }
  } catch {
    // No agents folder means nothing was ever spawned through the CLI.
  }

  // ── the last recorded green check run
  // Written into the ticket by `factory ticket checks`, so it survives the transcript and
  // a delete of everything untracked.
  let lastChecks = null;
  for (const status of [...STATUSES, "done"]) {
    for (const file of ticketsIn(status)) {
      let text;
      try {
        text = fs.readFileSync(path.join(root, ".factory", "tickets", status, file), "utf8");
      } catch {
        continue;
      }
      const section = text.split(/^## Checks[ \t]*$/m)[1];
      if (!section) continue;
      for (const line of section.split(/^## /m)[0].split(/\r\n?|\n/)) {
        const m = line.match(/^-\s*(\d{4}-\d{2}-\d{2})\s+green:\s*(.+)$/);
        if (!m) continue;
        if (!lastChecks || m[1] >= lastChecks.date) {
          lastChecks = { date: m[1], commands: m[2].trim(), ticket: idOf(file) };
        }
      }
    }
  }

  // ── the memory index
  // The Index is the part of memory.md a session reads; the entries below it are opened by id
  // when a ticket touches one. Only the newest MEMORY_SHOWN lines go back in, never the file.
  const memoryIndex = [];
  try {
    const text = fs.readFileSync(path.join(root, ".factory", "memory.md"), "utf8");
    const section = text.split(/^## Index\s*$/m)[1];
    if (section) {
      for (const line of section.split(/^## /m)[0].split(/\r\n?|\n/)) {
        if (/^- D\d{3,} /.test(line)) memoryIndex.push("  " + line.slice(2));
      }
    }
  } catch {
    // no memory file, or the shape before version 14: nothing to inject
  }

  // ── what to do next, from the CLI rather than guessed at here
  let hint = "";
  const cli = path.join(root, ".factory", "cli.mjs");
  if (fs.existsSync(cli)) {
    // The next step of this session, not of the one that holds the first ticket (audit HOOK-M8).
    const session = /^[\w.:-]+$/.test(String(sessionId || "")) ? ["--session", String(sessionId)] : [];
    const run = spawnSync(jsRuntime(), [cli, "next", "--json", "--peek", ...session], {
      cwd: root,
      encoding: "utf8",
      timeout: 10_000,
    });
    if (run.status === 0 && run.stdout) {
      try {
        const next = JSON.parse(run.stdout);
        hint = next.hint || "";
      } catch {
        // A CLI that answered something unparseable is not worth failing a recovery over.
      }
    }
  }

  // ── fresh-session nudge: track compactions and harness version changes per session
  const sessionKey =
    /^[\w.:-]+$/.test(String(sessionId || "")) && !String(sessionId || "").includes("..")
      ? String(sessionId)
      : "session";
  const compactionsFile = path.join(root, ".factory", "state", `compactions-${sessionKey}`);
  let currentVersion = "";
  try {
    currentVersion = fs.readFileSync(path.join(root, ".factory", "version"), "utf8").trim();
  } catch {}
  let compactionCount = 0;
  let startVersion = currentVersion;
  try {
    const raw = fs.readFileSync(compactionsFile, "utf8").trim();
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw);
      compactionCount = Number(parsed.count) || 0;
      startVersion = String(parsed.startVersion || currentVersion);
    } else {
      compactionCount = Number(raw) || 0;
    }
  } catch {}
  compactionCount += 1;
  try {
    fs.mkdirSync(path.dirname(compactionsFile), { recursive: true });
    fs.writeFileSync(compactionsFile, JSON.stringify({ count: compactionCount, startVersion }) + "\n");
  } catch {}
  const versionChanged = Boolean(startVersion && currentVersion && startVersion !== currentVersion);
  const freshSessionNudge =
    compactionCount >= 3 || versionChanged
      ? `Note: this session compacted ${compactionCount} times${versionChanged ? ` and .factory/version changed (${startVersion} -> ${currentVersion})` : ""}. Consider starting a fresh session - the board on disk keeps all state.`
      : "";

  const clip = (s, max) => (Number.isFinite(max) && s.length > max ? s.slice(0, Math.max(0, max - 3)).trimEnd() + "..." : s);
  const fits = (text) => sessionStartEnvelopeBytes(text) <= limit;

  const state = {
    nudgeText: freshSessionNudge,
    boardLines: [...board],
    agents: [...inFlight],
    omittedAgents: 0,
    briefCap: Infinity,
    checksText: lastChecks
      ? `Last recorded green check run: ${lastChecks.date} on ${lastChecks.ticket} - ${lastChecks.commands}`
      : "No green check run is recorded on any ticket. Treat every check as red until you run it and watch it exit 0.",
    memory: memoryIndex.slice(-MEMORY_SHOWN),
    omittedMemory: Math.max(0, memoryIndex.length - MEMORY_SHOWN),
    hintText: hint,
  };

  function render() {
    const hasAgents = state.agents.length > 0 || state.omittedAgents > 0;
    const agentLines = state.agents.map(
      (a) =>
        `  ${a.name}  ticket ${a.ticket}  started ${a.started}` +
        `\n    ${clip(a.brief, state.briefCap)}` +
        `\n    brief: .factory/agents/${a.file}`,
    );
    if (state.omittedAgents > 0) {
      agentLines.push(`  ... +${state.omittedAgents} more agents in .factory/agents/`);
    }
    const hasMemory = state.memory.length > 0 || state.omittedMemory > 0;
    const memoryLines = [];
    if (hasMemory) {
      memoryLines.push("The memory index - open an entry with ./factory memory show <id> when a ticket touches it:");
      if (state.omittedMemory > 0) {
        memoryLines.push(`  ... +${state.omittedMemory} older decisions; run ./factory memory list`);
      }
      memoryLines.push(...state.memory);
    }
    return [
      state.nudgeText,
      "The context was compacted. What the transcript held about the work in flight is gone, so here it is again, read from the files.",
      "",
      "The board:",
      ...state.boardLines,
      "",
      hasAgents ? "Agents still in flight - no report recorded, so each is either running or lost:" : "No agent is in flight.",
      ...agentLines,
      hasAgents
        ? "  Message one to resume it, or respawn it once with the brief above. After the second loss, do that work yourself and say so."
        : "",
      "",
      state.checksText,
      "",
      "Nothing above is proof that a check is green now. Re-run what your change can reach.",
      "",
      ...memoryLines,
      "",
      ...PAGE_RULES,
      "",
      state.hintText ? `Next: ${state.hintText}` : "",
    ]
      .join("\n")
      // A conditional line that came out empty leaves a double blank; one blank is enough.
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  let output = render();
  for (const cap of [160, 80]) {
    if (fits(output)) break;
    state.briefCap = cap;
    output = render();
  }
  while (!fits(output) && state.memory.length > 0) {
    state.memory.shift();
    state.omittedMemory += 1;
    output = render();
  }
  while (!fits(output) && state.agents.length > 0) {
    state.agents.pop();
    state.omittedAgents += 1;
    output = render();
  }
  if (!fits(output) && state.omittedMemory > 0) {
    state.omittedMemory = 0;
    output = render();
  }
  if (!fits(output)) {
    state.checksText = clip(state.checksText, 240);
    state.boardLines = state.boardLines.map((l) => clip(l, 240));
    state.hintText = clip(state.hintText, 400);
    output = render();
  }
  while (!fits(output) && output.length > 0) {
    if (output.length <= 3) {
      output = "";
      break;
    }
    const nextLen = Math.max(0, output.length - 100);
    output = nextLen > 0 ? output.slice(0, nextLen).trimEnd() + "..." : "";
  }

  return output;
}
