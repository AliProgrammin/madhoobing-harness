import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { lavishWaits, lavishDecision } from "../templates/basic/.factory/hooks/codex-lavish.mjs";
import { decide } from "../templates/basic/.factory/hooks/engine.mjs";

const hooks = fileURLToPath(new URL("../templates/basic/.factory/hooks/", import.meta.url));
const OWNER = "codex-review-owner";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codex-lavish-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, "home");
  const stateFile = path.join(home, ".lavish-axi/state.json");
  const transcript = path.join(root, "rollout.jsonl");
  const file = path.join(root, "review with spaces.html");
  const boardCall = path.join(root, "board-was-called");
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.mkdirSync(path.join(root, ".factory/tickets/todo"), { recursive: true });
  fs.mkdirSync(path.join(root, ".factory/state"), { recursive: true });
  // A board lookup leaves evidence. No factory command or live review runs here.
  fs.writeFileSync(path.join(root, ".factory/cli.mjs"),
    `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(boardCall)}, 'called');\n` +
    `console.log(JSON.stringify({ action: 'stop' }));\n`);
  fs.writeFileSync(file, "<html><body>Review fixture</body></html>\n");
  const entries = [{ type: "session_meta", payload: { id: OWNER, cwd: root } }];
  function append(...items) {
    for (const item of items) entries.push({ timestamp: `2026-09-08T00:00:${String(entries.length).padStart(2, "0")}.000Z`, ...item });
    fs.writeFileSync(transcript, entries.map((entry) => JSON.stringify(entry)).join("\n") + "\n");
  }
  function state(status = "open", reviewFile = file) {
    fs.writeFileSync(stateFile, JSON.stringify({ sessions: { review: { file: reviewFile, status } } }));
  }
  function receipt(result, name = "exec", callId = `call-${entries.length}`) {
    const input = name.endsWith("write_stdin")
      ? 'text(await tools.write_stdin({session_id:77079,chars:"",yield_time_ms:1000}));'
      : `text(await tools.exec_command({cmd:${JSON.stringify(`lavish-axi poll '${file}'`)},workdir:${JSON.stringify(root)},yield_time_ms:1000}));`;
    append(
      { type: "response_item", payload: { type: "custom_tool_call", name: name.endsWith("write_stdin") ? "functions.exec" : name, call_id: callId, input } },
      { type: "response_item", payload: { type: "custom_tool_call_output", call_id: callId,
        output: [{ type: "input_text", text: JSON.stringify(result) }] } },
    );
  }
  function nativeReceipt(args, output, name = "exec_command") {
    const callId = `native-${entries.length}`;
    append(
      { type: "response_item", payload: { type: "function_call", name, call_id: callId, arguments: JSON.stringify(args) } },
      { type: "response_item", payload: { type: "function_call_output", call_id: callId, output } },
    );
  }
  function codeReceipt(input, result) {
    const callId = `code-${entries.length}`;
    append(
      { type: "response_item", payload: { type: "custom_tool_call", name: "exec", input, call_id: callId } },
      { type: "response_item", payload: { type: "custom_tool_call_output", call_id: callId,
        output: Array.isArray(result) ? result : [{ type: "input_text", text: JSON.stringify(result) }] } },
    );
  }
  const marker = (reviewFile = file) => `[lavish-axi] Long-polling for user feedback on ${reviewFile}. This stays silent until feedback arrives.`;
  const poll = (handle = 77079) => receipt({ output: marker(), session_id: handle }, "functions.exec");
  const input = { hook_event_name: "Stop", session_id: OWNER, transcript_path: transcript, cwd: root };
  const owned = (overrides = {}) => lavishDecision({ ...input, ...overrides }, root, stateFile);
  const engine = (ownedWait, overrides = {}) => decide({
    cwd: root, sessionId: OWNER, tookWork: false, inContinuation: true,
    backgroundBusy: false, ownedWait, ...overrides,
  });
  function adapter(host = "codex", overrides = {}) {
    const run = spawnSync(process.execPath, [path.join(hooks, `${host}.mjs`)], {
      cwd: root, env: { ...process.env, LAVISH_AXI_STATE_DIR: path.dirname(stateFile) },
      input: JSON.stringify({ ...input, stop_hook_active: true, ...overrides }),
      encoding: "utf8", timeout: 10_000, stdio: ["pipe", "pipe", "pipe"],
    });
    assert.ifError(run.error);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stderr, "");
    return run.stdout.trim() ? JSON.parse(run.stdout) : null;
  }
  append();
  state();
  return { root, file, transcript, stateFile, boardCall, append, state, receipt, nativeReceipt, codeReceipt, marker, poll, owned, engine, adapter };
}

const nativeRunning = "Chunk ID: abc\nWall time: 1 seconds\nProcess running with session ID 123\nOriginal token count: 0\nOutput:\n";
const nativeExited = "Chunk ID: def\nWall time: 1 seconds\nProcess exited with code 0\nOriginal token count: 0\nOutput:\n";

test("a bound Code Mode unknown-process error retires the expired handle", async (t) => {
  const f = fixture(t);
  f.poll();
  f.codeReceipt('text(await tools.write_stdin({session_id:77079,chars:"",yield_time_ms:1000}));', [
    {type:"input_text",text:"Script error:\nwrite_stdin failed: Unknown process id 77079"},
  ]);
  assert.equal(await f.owned(), null);
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
});

test("opening or reopening without a poll requires a listener, including a custom state directory", async (t) => {
  const f = fixture(t);
  const cmd = `LAVISH_AXI_STATE_DIR='${path.dirname(f.stateFile)}' LAVISH_AXI_PORT=4391 npx -y lavish-axi '${f.file}' --no-open`;
  f.nativeReceipt({cmd}, nativeExited + `session:\n  file: ${f.file}\n  url: "http://127.0.0.1:4391/session/test"\n  status: opened\n`);
  const decision = await lavishDecision({hook_event_name:"Stop",session_id:OWNER,transcript_path:f.transcript,cwd:f.root}, f.root, "/missing-state.json");
  assert.match(decision.reason, /no poll is attached/);
  assert.match(decision.reason, /LAVISH_AXI_STATE_DIR=/);
  assert.match(decision.reason, /LAVISH_AXI_PORT=4391/);
  f.nativeReceipt({cmd: `lavish-axi end '${f.file}'`}, nativeExited + `session:\n  file: ${f.file}\n  status: ended\n`);
  assert.ok(await f.owned(), "another namespace cannot end this review");
  f.nativeReceipt({cmd: `LAVISH_AXI_STATE_DIR='${path.dirname(f.stateFile)}' LAVISH_AXI_PORT=4391 lavish-axi end '${f.file}'`}, nativeExited + `session:\n  file: ${f.file}\n  status: ended\n`);
  assert.equal(await f.owned(), null);
});

test("a personal adapter can hold an owned review outside a Harness project without board calls", async (t) => {
  const f = fixture(t);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "lavish-outside-"));
  t.after(() => fs.rmSync(outside, {recursive:true,force:true}));
  const options = {cwd:outside,sessionId:OWNER,tookWork:false,waitStateDir:path.join(f.root,"personal-state"),ownedWait:{signature:"opened",reason:"poll"}};
  assert.equal(decide(options).kind, "push");
  assert.equal(decide(options).kind, "push");
  assert.equal(decide(options).kind, "push");
  assert.equal(decide(options).kind, "allow");
  assert.equal(decide({...options,ownedWait:null}).kind, "allow");
  assert.equal(fs.existsSync(f.boardCall), false);
});

test("a native poll with empty output holds the wait until its handle exits", async (t) => {
  const f = fixture(t);
  const bin = path.join(f.root, "bin/lavish-axi");
  f.nativeReceipt({ cmd: `'${bin}' poll '${f.file}'`, workdir: f.root }, nativeRunning);
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), [{
    file: f.file, handle: 123, receipt: "2026-09-08T00:00:02.000Z",
  }]);
  assert.match(f.adapter().reason, /session_id 123, empty chars/);
  f.nativeReceipt({ session_id: 123, chars: "", yield_time_ms: 1000 }, nativeRunning, "write_stdin");
  assert.ok(await f.owned(), "an empty wait receipt does not release the poll");
  f.nativeReceipt({ session_id: 123, chars: "", yield_time_ms: 1000 }, nativeRunning + f.marker(), "write_stdin");
  assert.ok(await f.owned(), "the marker can arrive on a later wait");
  f.state("ended");
  assert.equal(f.adapter().decision, "block");
  f.nativeReceipt({ session_id: 456, chars: "" }, nativeExited, "write_stdin");
  assert.ok(await f.owned(), "another handle cannot release the wait");
  f.nativeReceipt({ session_id: 123, chars: "" }, nativeExited, "functions.write_stdin");
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(f.adapter(), null);
  assert.equal(fs.existsSync(f.boardCall), false);
});

test("native polls support quoted paths, npx -y, and relative artifacts with a workdir", async (t) => {
  const commands = [
    (f) => `'${path.join(f.root, "bin with spaces/lavish-axi")}' poll '${f.file}'`,
    (f) => `"${path.join(f.root, "bin with spaces/lavish-axi")}" poll "${f.file}"`,
    (f) => `npx -y lavish-axi poll '${f.file}'`,
    () => 'npx -y lavish-axi poll "review with spaces.html"',
  ];
  for (const [index, command] of commands.entries()) {
    await t.test(`literal command ${index + 1}`, async (t) => {
      const f = fixture(t);
      f.nativeReceipt({ cmd: command(f), workdir: f.root }, nativeRunning, "functions.exec_command");
      const waits = await lavishWaits(f.transcript, OWNER);
      assert.equal(waits.length, 1);
      assert.equal(waits[0].file, f.file);
      assert.equal(waits[0].handle, 123);
      assert.ok(await f.owned());
    });
  }
});

test("native polls reject shell operators and substitutions", async (t) => {
  const suffixes = ["; echo ignored", " && echo ignored", " || echo ignored", " | cat", " &", " > result", " < input", "\necho ignored", " $(pwd)", " `pwd`", " $ARTIFACT", ' "$(pwd)"', ' "$ARTIFACT"', ' "`pwd`"'];
  for (const suffix of suffixes) {
    await t.test(JSON.stringify(suffix), async (t) => {
      const f = fixture(t);
      f.nativeReceipt({ cmd: `lavish-axi poll '${f.file}'${suffix}`, workdir: f.root }, nativeRunning);
      assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
      assert.equal(await f.owned(), null);
    });
  }
});

test("native receipts need a literal poll, a valid wrapper, and a running process", async (t) => {
  const cases = [
    { cmd: 'lavish-axi poll "review with spaces.html"', workdir: "relative" },
    { cmd: 'echo lavish-axi poll "/review.html"' },
    { cmd: 'lavish-axi poll "/review.html' },
    { cmd: 'lavish-axi poll /review.html', output: nativeExited },
    { cmd: 'lavish-axi poll /review.html', output: nativeRunning.replace("Output:\n", "") },
  ];
  for (const [index, { output = nativeRunning, ...args }] of cases.entries()) {
    await t.test(`invalid receipt ${index + 1}`, async (t) => {
      const f = fixture(t);
      f.nativeReceipt(args, output);
      assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
    });
  }
});

test("a relative native poll uses the recorded thread cwd when workdir is omitted", async (t) => {
  const f = fixture(t);
  f.nativeReceipt({ cmd: 'lavish-axi poll "review with spaces.html"' }, nativeRunning);
  assert.equal((await lavishWaits(f.transcript, OWNER))[0].file, f.file);
});

test("Codex continues the same wait without board work or terminal input", async (t) => {
  const f = fixture(t);
  f.poll();
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), [{
    file: f.file, handle: 77079, receipt: "2026-09-08T00:00:02.000Z",
  }]);
  const before = fs.readFileSync(f.stateFile, "utf8");
  const transcriptBefore = fs.readFileSync(f.transcript, "utf8");
  const result = f.adapter();
  assert.equal(result.decision, "block");
  assert.match(result.reason, /write_stdin with session_id 77079, empty chars, and yield_time_ms at most 60000/);
  assert.match(result.reason, /Do not start a second poll/);
  assert.match(result.reason, /--agent-reply/);
  assert.equal(fs.existsSync(f.boardCall), false);
  assert.equal(fs.readFileSync(f.stateFile, "utf8"), before, "the hook does not consume feedback");
  assert.equal(fs.readFileSync(f.transcript, "utf8"), transcriptBefore);
});

test("each new poll receipt resets a finite fuse, even with the same handle", async (t) => {
  const f = fixture(t);
  f.poll();
  const first = await f.owned();
  for (let i = 0; i < 3; i++) assert.equal(f.engine(first).kind, "push");
  for (let i = 0; i < 2; i++) assert.equal(f.engine(first).kind, "allow");
  f.receipt({ output: JSON.stringify({ session: { file: f.file, status: "feedback" }, feedback: ["First reply"] }), exit_code: 0 }, "write_stdin");
  assert.match((await f.owned()).reason, /review is open/);
  f.poll();
  const second = await f.owned();
  assert.notEqual(second.signature, first.signature);
  for (let i = 0; i < 3; i++) assert.equal(f.engine(second).kind, "push");
  assert.equal(f.engine(second).kind, "allow");
  f.receipt({ output: `session:\n  file: ${f.file}\n  status: feedback\nfeedback: Second reply\n`, exit_code: 0 }, "functions.write_stdin");
  assert.match((await f.owned()).reason, /review is open/);
  f.state("ended");
  const betweenPolls = await f.owned();
  assert.equal(JSON.parse(betweenPolls.signature).handle, null);
  assert.equal(f.engine(betweenPolls).kind, "push");
  f.receipt({ output: JSON.stringify({ session: { file: f.file, status: "feedback", session_ended: true } }), exit_code: 0 });
  assert.equal(await f.owned(), null);
  assert.equal(f.engine(null).kind, "allow");
  assert.equal(fs.existsSync(f.boardCall), false);
});

test("Code Mode tracks an empty initial result and clears its failed handle", async (t) => {
  const f = fixture(t);
  const cmd = `lavish-axi poll '${f.file}'`;
  f.codeReceipt(`text(await tools.exec_command({cmd:${JSON.stringify(cmd)},yield_time_ms:1000}));`, { session_id: 54321, output: "" });
  assert.match((await f.owned()).reason, /session_id 54321/);
  f.codeReceipt('text(await tools.write_stdin({session_id:54321,chars:"",yield_time_ms:1000}));', { exit_code: 1, output: "server error" });
  assert.equal(await f.owned(), null);
});

test("immediate feedback keeps the review active, and the final feedback releases it", async (t) => {
  const f = fixture(t);
  const call = `text(await tools.exec_command({cmd:${JSON.stringify(`lavish-axi poll '${f.file}'`)},yield_time_ms:1000}));`;
  const output = `session:\n  file: ${f.file}\n  status: feedback\n`;
  f.codeReceipt(call, { exit_code: 0, output });
  assert.match((await f.owned()).reason, /review is open/);
  f.codeReceipt(call, { session_id: 54321, output: "" });
  f.state("ended");
  assert.match((await f.owned()).reason, /session_id 54321/);
  f.codeReceipt('text(await tools.write_stdin({session_id:54321,chars:""}));', { exit_code: 0, output: output + "  session_ended: true\n" });
  assert.equal(await f.owned(), null);
});

test("Code Mode does not evaluate expressions", async (t) => {
  const f = fixture(t);
  for (const input of [
    `text(await tools.exec_command({cmd:process.exit()}));`,
    'text(await tools.exec_command({cmd:`lavish-axi poll file`}));',
  ]) f.codeReceipt(input, { session_id: 54321, output: "" });
  assert.equal(await f.owned(), null);
});

test("an old handle cannot clear a newer poll for the same file", async (t) => {
  const f = fixture(t);
  f.poll();
  f.receipt({ output: JSON.stringify({ session: { file: f.file, status: "feedback" } }), exit_code: 0 }, "write_stdin");
  assert.equal(JSON.parse((await f.owned()).signature).handle, null);
  f.poll(88080);
  f.receipt({ output: JSON.stringify({ session: { file: f.file, status: "ended" } }), exit_code: 0 }, "write_stdin");
  assert.equal(JSON.parse((await f.owned()).signature).handle, 88080);
});

test("echoing a marker cannot claim a poll", async (t) => {
  const f = fixture(t);
  const cmd = `echo '${f.marker()}'`;
  f.codeReceipt(`text(await tools.exec_command({cmd:${JSON.stringify(cmd)}}));`, { output: f.marker(), session_id: 77079 });
  f.nativeReceipt({ cmd, workdir: f.root }, nativeRunning + f.marker());
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(await f.owned(), null);
});

test("an interrupt clears outstanding calls and ignores their late output", async (t) => {
  const f = fixture(t);
  f.append({ type: "response_item", payload: { type: "function_call", name: "exec_command", call_id: "late-poll",
    arguments: JSON.stringify({ cmd: `lavish-axi poll '${f.file}'`, workdir: f.root }) } });
  f.append({ type: "event_msg", payload: { type: "turn_aborted", reason: "interrupted" } });
  f.append({ type: "response_item", payload: { type: "function_call_output", call_id: "late-poll", output: nativeRunning + f.marker() } });
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(await f.owned(), null);
});

const textBlock = (text) => ({ type: "input_text", text });

test("unbound text before a literal poll cannot supply its handle", async (t) => {
  const f = fixture(t);
  const input = 'text({output:"saved",session_id:999});\n' +
    `text(await tools.exec_command({cmd:${JSON.stringify(`lavish-axi poll '${f.file}'`)},workdir:${JSON.stringify(f.root)}}));`;
  f.codeReceipt(input, [
    textBlock(JSON.stringify({ output: "saved", session_id: 999 })),
    textBlock(JSON.stringify({ output: f.marker(), session_id: 123 })),
  ]);
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), [], "reject the batch with unbound text");
  assert.equal(await f.owned(), null);
  assert.equal(f.adapter(), null);
});

test("a pending Code Mode write_stdin uses its cell until the final response returns", async (t) => {
  const f = fixture(t);
  f.poll(123);
  f.codeReceipt('text(await tools.write_stdin({session_id:123,chars:"",yield_time_ms:1000}));', [
    textBlock("Script running with cell ID cell8"),
  ]);
  const pending = await f.owned();
  assert.equal(JSON.parse(pending.signature).handle, 123);
  assert.equal(JSON.parse(pending.signature).cell, "cell8");
  assert.match(pending.reason, /functions.wait with cell_id "cell8"/);
  assert.doesNotMatch(pending.reason, /Use write_stdin/);
  f.state("ended");
  const blocked = f.adapter();
  assert.equal(blocked.decision, "block");
  assert.match(blocked.reason, /functions.wait with cell_id "cell8"/);
  f.nativeReceipt({ cell_id: "cell8", yield_time_ms: 1000 }, [
    textBlock("Script completed"),
    textBlock(JSON.stringify({ exit_code: 0, output:
      `session:\n  file: ${f.file}\n  status: feedback\n  session_ended: true\nfeedback: Final change\n` })),
  ], "functions.wait");
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(await f.owned(), null);
  assert.equal(f.adapter(), null);
});

test("a yielded Code Mode cell stays owned until wait returns its process result", async (t) => {
  const f = fixture(t);
  const call = `text(await tools.exec_command({cmd:${JSON.stringify(`lavish-axi poll '${f.file}'`)}}));`;
  f.codeReceipt(call, [textBlock("Script running with cell ID abc")]);
  assert.equal(JSON.parse((await f.owned()).signature).cell, "abc");
  assert.match(f.adapter().reason, /functions.wait with cell_id "abc"/);
  f.nativeReceipt({ cell_id: "abc", yield_time_ms: 1000 }, "Script running with cell ID abc", "functions.wait");
  assert.equal(JSON.parse((await f.owned()).signature).cell, "abc");
  f.nativeReceipt({ cell_id: "abc", yield_time_ms: 1000 }, [
    textBlock("Script completed"),
    textBlock(JSON.stringify({ output: "", session_id: 123 })),
  ], "functions.wait");
  const wait = JSON.parse((await f.owned()).signature);
  assert.equal(wait.handle, 123);
  assert.equal(wait.cell, undefined);
  f.nativeReceipt({ session_id: 123, chars: "" }, nativeExited, "write_stdin");
  assert.equal(await f.owned(), null);
});

test("cell completion clears ownership and interrupt prevents a late cell result", async (t) => {
  for (const event of ["complete", "interrupt"]) {
    await t.test(event, async (t) => {
      const f = fixture(t);
      f.codeReceipt(`text(await tools.exec_command({cmd:${JSON.stringify(`lavish-axi poll '${f.file}'`)}}));`, [textBlock("Script running with cell ID abc")]);
      assert.ok(await f.owned());
      if (event === "interrupt") f.append({ type: "event_msg", payload: { type: "turn_aborted" } });
      f.nativeReceipt({ cell_id: "abc" }, event === "complete" ? "Script completed" : JSON.stringify({ output: f.marker(), session_id: 123 }), "functions.wait");
      assert.equal(await f.owned(), null);
    });
  }
});

test("an ended review between polls waits for final SendEnd TOON feedback", async (t) => {
  const f = fixture(t);
  const output = `session:\n  file: ${f.file}\n  status: feedback\n`;
  f.receipt({ output, exit_code: 0 });
  assert.equal(JSON.parse((await f.owned()).signature).handle, null);
  f.state("ended");
  assert.equal(f.adapter().decision, "block");
  f.receipt({ output: output + "  session_ended: true\nfeedback: Final change\n", exit_code: 0 });
  assert.equal(await f.owned(), null);
  assert.equal(f.adapter(), null);
});

test("sequential view_image, write_stdin, and exec results map to their calls in order", async (t) => {
  const f = fixture(t);
  f.poll();
  const input = [
    `const preview = await tools.view_image({path:${JSON.stringify(path.join(f.root, "preview.png"))}});`,
    "image(preview.image_url);",
    'text(await tools.write_stdin({session_id:77079,chars:"",yield_time_ms:1000}));',
    'text(await tools.exec_command({cmd:"echo checked"}));',
    `text(await tools.exec_command({cmd:${JSON.stringify(`lavish-axi poll '${f.file}' --agent-reply 'Updated the review'`)},workdir:${JSON.stringify(f.root)}}));`,
  ].join("\n");
  f.codeReceipt(input, [
    { type: "input_image", image_url: "data:image/png;base64,fixture" },
    textBlock(JSON.stringify({ output: JSON.stringify({ session: { file: f.file, status: "feedback" } }), exit_code: 0 })),
    textBlock(JSON.stringify({ output: "checked\n", exit_code: 0 })),
    textBlock(JSON.stringify({ output: "", session_id: 88080 })),
  ]);
  assert.equal(JSON.parse((await f.owned()).signature).handle, 88080);
  f.nativeReceipt({ session_id: 88080, chars: "" }, nativeExited + `session:\n  file: ${f.file}\n  status: feedback\n  session_ended: true\n`, "write_stdin");
  assert.equal(await f.owned(), null);
});

for (const format of ["TOON", "JSON"]) {
  test(`Send & End waits for the final ${format} receipt before release`, async (t) => {
    const f = fixture(t);
    f.poll();
    f.state("ended");
    assert.equal(f.adapter().decision, "block", "ended state alone does not release the final response");
    const output = format === "TOON"
      ? `session:\n  file: ${f.file}\n  status: ended\nfeedback: Final requested change\n`
      : JSON.stringify({ session: { file: f.file, status: "ended" }, feedback: ["Final requested change"] });
    f.receipt({ output }, "write_stdin");
    assert.ok(await f.owned(), "a response without process completion does not release the wait");
    f.receipt({ output, exit_code: 0 }, "write_stdin");
    assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
    assert.equal(f.adapter(), null);
  });
}

test("markers in messages and receipts without a matching tool call are ignored", async (t) => {
  const f = fixture(t);
  for (const role of ["user", "assistant"]) {
    f.append({ type: "response_item", payload: { type: "message", role,
      content: [{ type: "input_text", text: JSON.stringify({ output: f.marker(), session_id: 77079 }) }] } });
  }
  f.append({ type: "response_item", payload: { type: "custom_tool_call_output", call_id: "unbound",
    output: [{ type: "input_text", text: JSON.stringify({ output: f.marker(), session_id: 77079 }) }] } });
  f.receipt({ output: f.marker(), session_id: 77079 }, "unrelated_tool");
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(f.adapter(), null);
});

test("another session and another review file cannot claim the wait", async (t) => {
  const f = fixture(t);
  f.poll();
  assert.deepEqual(await lavishWaits(f.transcript, "other-session"), []);
  assert.equal(f.adapter("codex", { session_id: "other-session" }), null);
  f.state("open", path.join(f.root, "other-review.html"));
  assert.equal(await f.owned(), null);
});

test("a completed poll marker does not create a pending wait", async (t) => {
  const f = fixture(t);
  f.receipt({ output: f.marker(), session_id: 77079, exit_code: 0 });
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(await f.owned(), null);
  assert.equal(f.adapter(), null);
});

test("a negative handle does not create a pending wait", async (t) => {
  const f = fixture(t);
  f.poll(-77079);
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(await f.owned(), null);
  assert.equal(f.adapter(), null);
});

test("invalid handles do not create waits", async (t) => {
  const f = fixture(t);
  for (const handle of ["77079", null, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    f.receipt({ output: f.marker(), session_id: handle });
  }
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(await f.owned(), null);
});

test("missing or unreadable state and transcript data release the stop", async (t) => {
  const f = fixture(t);
  f.poll();
  fs.unlinkSync(f.stateFile);
  assert.equal(f.adapter(), null);
  fs.writeFileSync(f.stateFile, "{invalid JSON");
  assert.equal(await f.owned(), null);
  f.state();
  assert.equal(await f.owned({ transcript_path: path.join(f.root, "missing.jsonl") }), null);
  fs.writeFileSync(f.transcript, "not JSON\n");
  assert.equal(await f.owned(), null);
});

test("a turn interrupt clears the wait and a later poll can start a new wait", async (t) => {
  const f = fixture(t);
  f.poll();
  assert.ok(await f.owned());
  f.append({ type: "event_msg", payload: { type: "turn_aborted", reason: "interrupted" } });
  assert.deepEqual(await lavishWaits(f.transcript, OWNER), []);
  assert.equal(f.adapter(), null);
  f.poll(88080);
  assert.match(f.adapter().reason, /session_id 88080, empty chars/);
});

test("pause releases both the helper and an engine with a saved wait", async (t) => {
  const f = fixture(t);
  f.poll();
  const wait = await f.owned();
  assert.ok(wait);
  fs.writeFileSync(path.join(f.root, ".factory/state/hook-pause"), "paused\n");
  assert.equal(await f.owned(), null);
  assert.equal(f.engine(wait).kind, "allow");
  assert.equal(f.adapter(), null);
});

test("non-Stop events do not claim a review and Claude keeps its own stop behavior", async (t) => {
  const f = fixture(t);
  f.poll();
  assert.equal(await f.owned({ hook_event_name: "SubagentStop" }), null);
  assert.equal(f.adapter("claude"), null);
  assert.equal(f.adapter("codex").decision, "block");
  assert.equal(f.adapter("claude", { background_tasks: [{ id: "background-review" }] }), null);
  assert.equal(fs.existsSync(f.boardCall), false);
});
