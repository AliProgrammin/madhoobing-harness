// Personal Codex adapter. Reuses the harness engine but never selects board work.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { decide, findRoot } from "../madhoob-harness/templates/basic/.factory/hooks/engine.mjs";
import { lavishDecision, reviewKey } from "../madhoob-harness/templates/basic/.factory/hooks/codex-lavish.mjs";

try {
  const input = JSON.parse(fs.readFileSync(0, "utf8"));
  const state = process.env.HARNESS_LAVISH_STATE_DIR || path.join(os.homedir(), ".codex", "lavish-state");
  const sessionKey = createHash("sha256").update(String(input.session_id)).digest("hex");
  if (input.hook_event_name === "UserPromptSubmit" || input.hook_event_name === "Interrupt") {
    fs.mkdirSync(state, {recursive:true});
    fs.writeFileSync(path.join(state, `release-${sessionKey}`), new Date().toISOString());
    if (input.turn_id) fs.writeFileSync(path.join(state, `active-${sessionKey}`), input.turn_id);
  }
  if (input.hook_event_name === "Stop") {
    const root = findRoot(input.cwd) || input.cwd;
    const ownedWait = await lavishDecision(input, root, undefined, true);
    if (ownedWait) {
      fs.mkdirSync(state, {recursive:true});
      // A later observed receipt owns this namespace. Never replace it with an older thread.
      const wait = JSON.parse(ownedWait.signature);
      const key = createHash("sha256").update(reviewKey(wait)).digest("hex");
      const claimFile = path.join(state, `review-${key}.json`);
      const lock = `${claimFile}.lock`;
      try { fs.mkdirSync(lock); } catch { process.exit(0); }
      try {
      let claim = {};
      try { claim = JSON.parse(fs.readFileSync(claimFile, "utf8")); } catch {}
      if (claim.session !== input.session_id && Date.parse(claim.receipt) >= Date.parse(wait.receipt)) throw new Error("A newer review owns this namespace");
      fs.writeFileSync(claimFile, JSON.stringify({session:input.session_id,receipt:wait.receipt}));
      if (input.turn_id) fs.writeFileSync(path.join(state, `handled-${sessionKey}`), input.turn_id);
      } finally { fs.rmdirSync(lock); }
    }
    const result = decide({ cwd: input.cwd, sessionId: input.session_id, tookWork: false,
      ownedWait, waitStateDir: state });
    if (result.kind === "push") process.stdout.write(JSON.stringify({ decision: "block", reason: result.reason }));
  }
} catch {
  // Unknown host input or inaccessible local state must never trap a conversation.
}
