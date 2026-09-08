import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const adapter = fileURLToPath(new URL("../../scripts/codex-lavish-global.mjs", import.meta.url));
test("personal hooks handle open, prompt replacement, interrupts, and newer ownership without a project board", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "lavish-personal-"));
  t.after(() => fs.rmSync(root, {recursive:true,force:true}));
  const file = path.join(root, "review.html");
  const state = path.join(root, "state");
  fs.mkdirSync(state);
  fs.writeFileSync(path.join(state, "state.json"), JSON.stringify({sessions:{review:{file,status:"open"}}}));
  function transcript(id, timestamp) {
    const p = path.join(root, `${id}.jsonl`);
    fs.writeFileSync(p, [
      {type:"session_meta",payload:{id,cwd:root}},
      {type:"response_item",payload:{type:"function_call",name:"exec_command",call_id:"open",arguments:JSON.stringify({cmd:`lavish-axi '${file}' --no-open`})}},
      {type:"response_item",ordinal:14,timestamp,payload:{type:"function_call_output",call_id:"open",output:`Chunk ID: abc\nProcess exited with code 0\nOutput:\nsession:\n  file: ${file}\n  status: opened\n`}},
    ].map(JSON.stringify).join("\n"));
    return p;
  }
  const old = transcript("old", "2026-01-01T00:00:00Z");
  const newer = transcript("new", "2026-01-02T00:00:00Z");
  function run(id, p, event="Stop") {
    const r = spawnSync(process.execPath, [adapter], {input:JSON.stringify({session_id:id,turn_id:`turn-${id}`,cwd:root,transcript_path:p,hook_event_name:event}),encoding:"utf8",env:{...process.env,LAVISH_AXI_STATE_DIR:state,HARNESS_LAVISH_STATE_DIR:path.join(root,"personal")}});
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout) : null;
  }
  assert.equal(run("old", old).decision, "block");
  assert.equal(run("new", newer).decision, "block");
  assert.equal(run("old", old), null, "an older observed owner cannot reclaim the review");
  assert.equal(run("new", newer, "UserPromptSubmit"), null);
  assert.equal(run("new", newer), null, "a new user request releases the old review");
  const interrupted = transcript("interrupted", "2026-01-03T00:00:00Z");
  assert.equal(run("interrupted", interrupted).decision, "block");
  assert.equal(run("interrupted", interrupted, "Interrupt"), null);
  assert.equal(run("interrupted", interrupted), null);
  const future = transcript("fresh", "2099-01-01T00:00:00Z");
  assert.equal(run("fresh", future).decision, "block");
  assert.equal(run("fresh", future).decision, "block");
  assert.equal(run("fresh", future).decision, "block");
  assert.equal(run("fresh", future), null, "failure retries are finite");
  assert.equal(fs.existsSync(path.join(root,".factory")), false);
});
