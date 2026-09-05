// The router: which codebase an inbox ticket belongs to. It asks headless Claude on this machine
// (`claude -p`, on the machine's own login) for one JSON answer. Anything but a confident, known
// codebase comes back as null, and the bridge asks the person instead.
import os from "node:os";
import { spawn } from "node:child_process";

export const CONFIDENT = 0.7;

export function routerPrompt(issue, codebases) {
  return [
    "Pick the codebase this ticket belongs to. Answer with one JSON object and nothing else:",
    '{"codebase": "<name or null>", "confidence": <0 to 1>, "reason": "<one sentence>"}',
    "Use null when the ticket could belong to more than one codebase, or to none of them.",
    "",
    "Codebases:",
    ...codebases.map((c) => `- ${c.name}: ${c.describe}`),
    "",
    `Ticket ${issue.key}: ${issue.title}`,
    "",
    issue.description || "",
  ].join("\n");
}

// The JSON object in Claude's answer. `claude -p --output-format json` wraps the text in
// { result }; a bare answer is read the same way.
export function parseAnswer(stdout) {
  let text = stdout;
  try {
    const wrapped = JSON.parse(stdout);
    if (typeof wrapped.result === "string") text = wrapped.result;
  } catch {
    // not wrapped
  }
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const a = JSON.parse(m[0]);
    return { codebase: a.codebase ?? null, confidence: Number(a.confidence) || 0, reason: String(a.reason || "") };
  } catch {
    return null;
  }
}

export function createRouter({ claude = "claude", cwd = os.homedir(), timeoutMs = 120000 } = {}) {
  return async function route(issue, codebases) {
    if (codebases.length === 1) return { codebase: codebases[0].name, confidence: 1, reason: "the only codebase" };
    let stdout;
    try {
      stdout = await run(claude, ["-p", routerPrompt(issue, codebases), "--output-format", "json"], { cwd, timeoutMs });
    } catch (err) {
      return { codebase: null, confidence: 0, reason: `the router failed: ${err.message}` };
    }
    const answer = parseAnswer(stdout);
    if (!answer) return { codebase: null, confidence: 0, reason: "the router answered with no JSON" };
    if (!codebases.some((c) => c.name === answer.codebase)) return { ...answer, codebase: null };
    if (answer.confidence < CONFIDENT) return { ...answer, codebase: null };
    return answer;
  };
}

function run(cmd, args, { cwd, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`no answer in ${timeoutMs / 1000} s`));
    }, timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`exit ${code}: ${err.trim().slice(0, 200)}`));
    });
  });
}
