// Keep a Codex-owned Lavish wait attached to the same conversation. This reads only
// host tool receipts. It never polls Lavish, executes transcript text, or types into a TUI.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import readline from "node:readline";
import { createHash } from "node:crypto";

export function reviewKey(wait) {
  return JSON.stringify([wait.stateFile || path.join(process.env.LAVISH_AXI_STATE_DIR || path.join(os.homedir(), ".lavish-axi"), "state.json"), wait.port || process.env.LAVISH_AXI_PORT || "4387", wait.file]);
}


// Parse only a single literal command. Shell expansions and command lists are not
// evidence of a poll, so reject them rather than attempting to interpret a shell.
function literalWords(command) {
  const words = [];
  let word = "", quote = "", escaped = false;
  for (const c of command) {
    if (escaped) { word += c; escaped = false; continue; }
    if (c === "\\" && quote !== "'") { escaped = true; continue; }
    if (quote) {
      if (c === quote) quote = "";
      else if (quote === '"' && (c === "$" || c === "`")) return [];
      else word += c;
    } else if (c === "'" || c === '"') quote = c;
    else if (";|&<>$`()\n\r".includes(c)) return [];
    else if (c === " " || c === "\t") { if (word) words.push(word); word = ""; }
    else word += c;
  }
  if (quote || escaped) return [];
  if (word) words.push(word);
  return words;
}

function nativeCall(p, cwd) {
  try {
    const args = JSON.parse(p.arguments);
    if (p.name.endsWith("write_stdin")) return { handle: args.session_id };
    if (!p.name.endsWith("exec_command") || typeof args.cmd !== "string") return {};
    let words = literalWords(args.cmd);
    let stateDir, port;
    while (/^LAVISH_AXI_(STATE_DIR|PORT|NO_OPEN)=/.test(words[0] || "")) {
      const assignment = words.shift();
      if (assignment.startsWith("LAVISH_AXI_STATE_DIR=")) stateDir = assignment.slice(21);
      if (assignment.startsWith("LAVISH_AXI_PORT=")) port = assignment.slice(16);
    }
    if (path.basename(words[0] || "") === "npx") {
      words.shift();
      if (["-y", "--yes"].includes(words[0])) words.shift();
    }
    const bin = path.basename(words[0] || "");
    if (bin !== "lavish-axi") return {};
    const action = ["poll", "end"].includes(words[1]) ? words[1] : "open";
    const file = words[action === "open" ? 1 : 2];
    if (!file || file.startsWith("-") || !file.endsWith(".html")) return {};
    // Relative paths use the command cwd or the host's recorded thread cwd.
    const base = args.workdir || cwd;
    if (!path.isAbsolute(file) && !path.isAbsolute(base || "")) return {};
    return { file: path.resolve(base || "/", file), action,
      ...(/^\d+$/.test(port || "") ? { port } : {}),
      ...(stateDir ? { stateFile: path.resolve(base || "/", stateDir, "state.json") } : {}) };
  } catch { return {}; }
}

function nativeResult(text) {
  const lines = text.split("\n");
  const outputAt = lines.indexOf("Output:");
  if (outputAt < 0) return null;
  const header = lines.slice(0, outputAt);
  const running = header.find((l) => l.startsWith("Process running with session ID "));
  const exited = header.find((l) => l.startsWith("Process exited with code "));
  return {
    output: lines.slice(outputAt + 1).join("\n"),
    ...(running ? { session_id: Number(running.slice("Process running with session ID ".length)) } : {}),
    ...(exited ? { exit_code: Number(exited.slice("Process exited with code ".length)) } : {}),
  };
}

// Code Mode can yield before the process prints anything. Accept straight-line
// text(await tools.exec_command/write_stdin(...)) calls with literal JSON values.
// Identifier keys are accepted. Expressions and unbound outputs are rejected.
function codeModeCalls(input, cwd) {
  if (typeof input !== "string") return [];
  const tokens = [];
  for (let i = 0; i < input.length;) {
    const c = input[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"') {
      const start = i++;
      while (i < input.length) {
        if (input[i] === "\\") { i += 2; continue; }
        if (input[i++] === '"') break;
      }
      try { JSON.parse(input.slice(start, i)); } catch { return []; }
      tokens.push(input.slice(start, i));
    } else if (/[A-Za-z0-9_]/.test(c)) {
      const start = i++;
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i])) i++;
      tokens.push(input.slice(start, i));
    } else if ("().{},:;-=[]".includes(c)) { tokens.push(c); i++; }
    else return [];
  }
  if (tokens.some((t) => ["if", "for", "while", "switch", "try", "function", "Promise", "eval"].includes(t))) return [];
  const calls = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === "text" && tokens[i + 1] === "(" &&
        (tokens.slice(i + 2, i + 5).join(" ") !== "await tools ." || !["exec_command", "write_stdin"].includes(tokens[i + 5]))) return [];
    if (tokens[i] !== "tools" || tokens[i + 1] !== ".") continue;
    const method = tokens[i + 2];
    if (!["exec_command", "write_stdin"].includes(method)) continue;
    if (tokens.slice(i - 3, i).join(" ") !== "text ( await" || tokens[i + 3] !== "(" || tokens[i + 4] !== "{") return [];
    let end = i + 4, depth = 0;
    do {
      if (tokens[end] === "{") depth++;
      if (tokens[end] === "}") depth--;
      end++;
    } while (end < tokens.length && depth);
    if (depth || tokens[end] !== ")" || tokens[end + 1] !== ")") return [];
    const object = tokens.slice(i + 4, end);
    const json = object.map((token, n) => object[n + 1] === ":" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(token) ? JSON.stringify(token) : token).join("");
    try { calls.push(nativeCall({ name: method, arguments: JSON.stringify(JSON.parse(json)) }, cwd)); }
    catch { return []; }
    i = end + 1;
  }
  return calls;
}

async function lavishReviews(transcript, sessionId) {
  const waits = new Map();
  const calls = new Map();
  const cells = new Map();
  let owner = false;
  let cwd;
  const keyFor = reviewKey;
  const lines = readline.createInterface({ input: fs.createReadStream(transcript), crlfDelay: Infinity });
  for await (const line of lines) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const p = entry.payload;
    if (entry.type === "session_meta") {
      owner = p?.id === sessionId;
      if (!owner) return [];
      cwd = p.cwd;
    }
    if (!owner || !p) continue;
    if (entry.type === "turn_context" && path.isAbsolute(p.cwd || "")) cwd = p.cwd;
    if (entry.type === "event_msg" && p.type === "turn_aborted") { waits.clear(); calls.clear(); cells.clear(); }
    if (entry.type !== "response_item") continue;
    // Bind receipts to actual tool calls, not assistant/user prose or quoted logs.
    if ((p.type === "custom_tool_call" || p.type === "function_call") &&
        ["exec", "functions.exec", "exec_command", "functions.exec_command", "write_stdin", "functions.write_stdin"].includes(p.name)) {
      calls.set(p.call_id, { queue: p.type === "function_call" ? [nativeCall(p, cwd)] : codeModeCalls(p.input, cwd), index: 0 });
    }
    if (p.type === "function_call" && ["wait", "functions.wait"].includes(p.name)) {
      try { const cell = cells.get(JSON.parse(p.arguments).cell_id); if (cell) calls.set(p.call_id, cell); } catch {}
    }
    if (!["custom_tool_call_output", "function_call_output"].includes(p.type) || !calls.has(p.call_id)) continue;
    const blocks = typeof p.output === "string" ? [{ type: "input_text", text: p.output }] : p.output;
    for (const block of Array.isArray(blocks) ? blocks : []) {
      if (block.type !== "input_text") continue;
      const meta = calls.get(p.call_id);
      // A failed tool invocation has no normal process-result envelope. Retire only
      // the handle named by this bound write_stdin call, never a number in feedback.
      for (const call of meta.queue.slice(meta.index)) {
        if (call.handle != null && block.text.trim() === `Script error:\nwrite_stdin failed: Unknown process id ${call.handle}`) {
          for (const [key, wait] of waits) if (wait.handle === call.handle) waits.delete(key);
        }
      }
      const cellPrefix = "Script running with cell ID ";
      if (block.text.startsWith(cellPrefix)) {
        const cell = block.text.slice(cellPrefix.length).split("\n", 1)[0].trim();
        if (/^[A-Za-z0-9_-]+$/.test(cell)) {
          cells.set(cell, meta);
          const pending = meta.queue.slice(meta.index).find((c) => c.file || [...waits.values()].some((w) => w.handle != null && w.handle === c.handle));
          const previous = pending?.handle != null ? [...waits.values()].find((w) => w.handle === pending.handle) : null;
          if (pending?.file || previous) {
            const file = pending.file || previous.file;
            waits.set(keyFor(pending.file ? pending : previous), { file, handle: previous?.handle ?? null, cell,
              ...((pending.stateFile || previous?.stateFile) ? {stateFile:pending.stateFile || previous.stateFile} : {}),
              ...((pending.port || previous?.port) ? {port:pending.port || previous.port} : {}),
              receipt: entry.timestamp ?? entry.ordinal });
          }
        }
      }
      if (block.text.startsWith("Script completed") || block.text.startsWith("Script failed")) {
        for (const [file, wait] of waits) if (wait.cell && cells.get(wait.cell) === meta) {
          if (wait.handle === null) waits.delete(file);
          else delete wait.cell;
        }
      }
      let result;
      try { result = JSON.parse(block.text); } catch { result = nativeResult(block.text); }
      if (!result || typeof result.output !== "string") continue;
      const output = result.output;
      if (!Number.isInteger(result.exit_code) && !Number.isSafeInteger(result.session_id)) continue;
      const call = meta.queue[meta.index++] || {};
      if (Number.isSafeInteger(result.session_id) && result.session_id > 0 && !Number.isInteger(result.exit_code) && call.file) {
        waits.set(keyFor(call), { file: call.file, handle: result.session_id, ...(call.stateFile ? { stateFile: call.stateFile } : {}), ...(call.port ? {port:call.port} : {}), receipt: entry.timestamp ?? entry.ordinal });
      }
      // Lavish's default TOON response has this fixed session header. Compare the
      // known filename, rather than interpreting arbitrary feedback or shell code.
      if (Number.isInteger(result.exit_code)) {
        const candidates = [...waits];
        if (call.file && !waits.has(keyFor(call))) candidates.push([keyFor(call), { file: call.file, handle: null }]);
        for (const [key, wait] of candidates) {
          const file = wait.file;
          if (!(call.file && keyFor(call) === key) && !(call.handle != null && call.handle === wait.handle)) continue;
          let status;
          let ended = false;
          const header = `session:\n  file: ${file}\n`;
          const at = output.indexOf(header);
          if (at >= 0) {
            const sessionHeader = output.slice(at + header.length).split("\n");
            for (const line of sessionHeader) {
              if (!line.startsWith("  ")) break;
              if (line.startsWith("  status: ")) status = line.slice(10);
              if (line === "  session_ended: true") ended = true;
            }
          }
          try {
            const body = JSON.parse(output);
            if (body?.session?.file === file) { status = body.session.status; ended = body.session.session_ended === true; }
          } catch {}
          if (["feedback", "opened", "open"].includes(status) && !ended && result.exit_code === 0 && call.action !== "end") {
            waits.set(key, { file, handle: null, ...(call.stateFile || wait.stateFile ? { stateFile: call.stateFile || wait.stateFile } : {}), ...(call.port || wait.port ? {port:call.port || wait.port} : {}), receipt: entry.timestamp ?? entry.ordinal });
          } else if (status || (call.handle != null && call.handle === wait.handle)) waits.delete(key);
        }
      }
    }
  }
  return [...waits.values()];
}

export async function lavishWaits(transcript, sessionId) {
  return (await lavishReviews(transcript, sessionId)).filter((wait) => wait.handle !== null || wait.cell);
}

export async function lavishDecision(input, root, stateFile = path.join(process.env.LAVISH_AXI_STATE_DIR || path.join(os.homedir(), ".lavish-axi"), "state.json"), personal = false) {
  if (!root || input.hook_event_name !== "Stop" || !input.session_id || !input.transcript_path) return null;
  if (fs.existsSync(path.join(root, ".factory/state/hook-pause"))) return null;
  try {
    const personalState = process.env.HARNESS_LAVISH_STATE_DIR || path.join(os.homedir(), ".codex", "lavish-state");
    const key = createHash("sha256").update(String(input.session_id)).digest("hex");
    try {
      if (!personal && input.turn_id && fs.readFileSync(path.join(personalState, `active-${key}`), "utf8") === input.turn_id) return null;
    } catch {}
    try {
      if (!personal && input.turn_id && fs.readFileSync(path.join(personalState, `handled-${key}`), "utf8") === input.turn_id) return null;
    } catch {}
    let release = 0;
    try { release = Date.parse(fs.readFileSync(path.join(personalState, `release-${key}`), "utf8")) || 0; } catch {}
    const waits = (await lavishReviews(input.transcript_path, input.session_id)).filter((w) => !release || Date.parse(w.receipt) > release);
    let ended = false;
    const wait = waits.find((w) => {
      try {
        const claimKey = createHash("sha256").update(reviewKey(w)).digest("hex");
        let claim = {};
        try { claim = JSON.parse(fs.readFileSync(path.join(personalState, `review-${claimKey}.json`), "utf8")); } catch {}
        if (claim.session && claim.session !== input.session_id && Date.parse(claim.receipt) >= Date.parse(w.receipt)) return false;
        const state = JSON.parse(fs.readFileSync(w.stateFile || stateFile, "utf8"));
        const session = Object.values(state.sessions ?? {}).find((s) => s.file === w.file && ["open", "feedback", "ended"].includes(s.status));
        ended = session?.status === "ended";
        return Boolean(session);
      } catch { return false; }
    });
    if (!wait) return null;
    // A review the user ended with no poll attached has one thing left: one poll for its
    // final response. So it is pushed once, not three times, and the hook then stops (P11).
    const once = ended && wait.handle === null && !wait.cell;
    const environment = (wait.stateFile ? ` Use LAVISH_AXI_STATE_DIR=${JSON.stringify(path.dirname(wait.stateFile))} for Lavish commands.` : "") + (wait.port ? ` Use LAVISH_AXI_PORT=${wait.port}.` : "");
    return {
      signature: JSON.stringify(wait),
      ...(once ? { tries: 1 } : {}),
      reason: environment + (wait.cell
        ? `This conversation owns a Lavish call in Code Mode cell ${wait.cell}. Use functions.wait with cell_id ${JSON.stringify(wait.cell)} and yield_time_ms at most 60000 to collect it. Keep waiting until the cell returns. Then collect any returned process handle and answer the feedback. Do not start another poll while that call is live. A user stop or interrupt takes priority.`
        : wait.handle === null
        ? `This conversation opened a Lavish review or received feedback, but no poll is attached. Poll ${JSON.stringify(wait.file)} with --agent-reply and keep collecting its process handle until feedback arrives. Read and answer the full response, then poll again while the review is open. Do not call end merely to release a wait or finish your turn. End only after the user finishes or approves the review. Do not reopen a user-ended session. A user stop, interrupt, or new unrelated request takes priority.`
        : `This conversation still owns Lavish wait handle ${wait.handle}. Use write_stdin with session_id ${wait.handle}, empty chars, and yield_time_ms at most 60000. Keep waiting on that handle until it returns. Do not start a second poll while it is live. Read the full feedback, answer it, then poll again with --agent-reply while the review remains open. If the user ended the review, collect its final response and do not reopen it. If the handle is unavailable, report that fact and stop. Do not end the turn while the wait is running. A user stop or interrupt takes priority.`),
    };
  } catch {
    // Missing state, unknown transcript formats, and unreadable files fail open.
    return null;
  }
}
