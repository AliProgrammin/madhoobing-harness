import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evidenceFile, createEvidenceSync, ticketEvidence } from "../evidence.mjs";
import { createBrowserUploader } from "../evidence-browser.mjs";

const dirs = [];
function fixture() {
  const checkout = fs.mkdtempSync(path.join(os.tmpdir(), "evidence-"));
  dirs.push(checkout);
  fs.mkdirSync(path.join(checkout, ".factory/artifacts"), { recursive: true });
  fs.mkdirSync(path.join(checkout, ".factory/tickets/todo"), { recursive: true });
  const relative = ".factory/artifacts/F001-shot.png";
  fs.writeFileSync(path.join(checkout, relative), Buffer.from("89504e470d0a1a0a", "hex"));
  return { checkout, relative, ticket: "F001", key: "AI-1" };
}
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });

test("only selected artifact files are read; traversal, symlink escape, directories and huge files fail", () => {
  const f = fixture();
  const file = evidenceFile(f.checkout, f.ticket, f.relative);
  assert.equal(file.mimeType, "image/png");
  assert.match(file.name, /^F001-F001-shot-[0-9a-f]{24}\.png$/);
  assert.throws(() => evidenceFile(f.checkout, f.ticket, "../../outside.png"), /inside/);
  const outside = path.join(f.checkout, "private.png");
  fs.writeFileSync(outside, "PRIVATE");
  const link = ".factory/artifacts/link.png";
  fs.symlinkSync(outside, path.join(f.checkout, link));
  assert.throws(() => evidenceFile(f.checkout, f.ticket, link), /outside/);
  fs.mkdirSync(path.join(f.checkout, ".factory/artifacts/dir.png"));
  assert.throws(() => evidenceFile(f.checkout, f.ticket, ".factory/artifacts/dir.png"), /nonempty file/);
  fs.writeFileSync(path.join(f.checkout, f.relative), "");
  assert.throws(() => evidenceFile(f.checkout, f.ticket, f.relative), /nonempty/);
  fs.truncateSync(path.join(f.checkout, f.relative), 25 * 1024 * 1024 + 1);
  assert.throws(() => evidenceFile(f.checkout, f.ticket, f.relative), /25 MB/);
});

test("an artifact root symlink is rejected", () => {
  const f = fixture();
  const other = fs.mkdtempSync(path.join(os.tmpdir(), "elsewhere-"));
  dirs.push(other);
  fs.rmSync(path.join(f.checkout, ".factory/artifacts"), { recursive: true });
  fs.symlinkSync(other, path.join(f.checkout, ".factory/artifacts"));
  assert.throws(() => evidenceFile(f.checkout, f.ticket, f.relative), /symlink/);
});

test("a parent directory swapped to an outside symlink is rejected before reading", () => {
  const f = fixture();
  const root = fs.realpathSync(f.checkout);
  const sub = path.join(root, ".factory/artifacts/sub");
  const outside = path.join(root, "outside");
  fs.mkdirSync(sub);
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(sub, "proof.txt"), "safe artifact");
  fs.writeFileSync(path.join(outside, "proof.txt"), "outside content");
  const realpath = fs.realpathSync;
  const read = fs.readSync;
  let swapped = false;
  fs.realpathSync = (file, ...args) => {
    const result = realpath(file, ...args);
    if (!swapped && file === path.join(sub, "proof.txt")) {
      swapped = true;
      fs.renameSync(sub, `${sub}-original`);
      fs.symlinkSync(outside, sub);
    }
    return result;
  };
  fs.readSync = () => assert.fail("must reject the outside file before reading");
  try {
    assert.throws(() => evidenceFile(root, f.ticket, ".factory/artifacts/sub/proof.txt"), /outside/);
    assert.ok(swapped);
  } finally {
    fs.realpathSync = realpath;
    fs.readSync = read;
  }
});

test("the installed CLI supplies the evidence including its local-only marker", () => {
  const f = fixture();
  f.relative = ".factory/artifacts/proof report.pdf";
  fs.copyFileSync(new URL("../../madhoob-harness/bin/factory.mjs", import.meta.url), path.join(f.checkout, ".factory/cli.mjs"));
  fs.mkdirSync(path.join(f.checkout, ".factory/tickets/done"), { recursive: true });
  fs.writeFileSync(path.join(f.checkout, ".factory/tickets/done/F001-proof.md"), `---\nid: F001\ntitle: AI-1 proof\n---\n\n## Evidence\n\n- 2026-09-05 ${f.relative} - proof (local only)\n`);
  assert.deepEqual(ticketEvidence(f.checkout, f.ticket), [{ date: "2026-09-05", path: f.relative, note: "proof", local: true }]);
});

test("failed error comments do not stop later selected files", async () => {
  const f = fixture();
  const state = {};
  let uploads = 0;
  await createEvidenceSync({ state, save() {},
    read: () => [{ path: ".factory/artifacts/missing.png" }, { path: f.relative }],
    upload: async () => { uploads++; return { id: "ready", status: "READY" }; },
    comment: async () => { throw new Error("comments forbidden"); },
  })(f);
  assert.equal(uploads, 1);
  assert.equal(Object.keys(state.evidence).length, 2);
  assert.equal(Object.values(state.evidence)[1].attachmentId, "ready");
});

test("receipts survive restarts, changed bytes upload again, and projects and issues stay separate", async () => {
  const f = fixture();
  let state = {};
  let saved;
  const uploads = [];
  const comments = [];
  const options = () => ({ state, save: () => { saved = JSON.stringify(state); }, read: () => [{ path: f.relative }],
    upload: async (key, file) => { uploads.push([key, file.name]); return { id: String(uploads.length), status: "READY" }; },
    comment: async (key, text) => comments.push([key, text]),
  });
  await createEvidenceSync(options())(f);
  state = JSON.parse(saved);
  await createEvidenceSync(options())(f);
  assert.equal(uploads.length, 1);
  assert.equal(comments.length, 1);
  fs.appendFileSync(path.join(f.checkout, f.relative), "new version");
  await createEvidenceSync(options())(f);
  assert.equal(uploads.length, 2);
  assert.notEqual(uploads[0][1], uploads[1][1]);
  await createEvidenceSync(options())({ ...f, key: "AI-2" });
  const other = fixture();
  await createEvidenceSync({ ...options(), read: () => [{ path: other.relative }] })(other);
  assert.equal(uploads.length, 4);
});

test("a failed comment retries without uploading again", async () => {
  const f = fixture();
  let count = 0;
  let comments = 0;
  let clock = new Date("2026-09-05T00:00:00Z");
  const sync = createEvidenceSync({ state: {}, save() {}, now: () => clock, read: () => [{ path: f.relative }],
    upload: async () => { count++; return { id: "a1", status: "READY" }; },
    comment: async () => { if (++comments === 1) throw new Error("temporary failure"); },
  });
  await sync(f);
  clock = new Date(+clock + 600001);
  await sync(f);
  assert.equal(count, 1);
  assert.equal(comments, 3);
});

test("missing files and failed uploads are reported once and retry after backoff", async () => {
  const f = fixture();
  let clock = new Date("2026-09-05T00:00:00Z");
  let count = 0;
  const comments = [];
  const sync = createEvidenceSync({ state: {}, save() {}, now: () => clock, read: () => [{ path: f.relative }],
    upload: async () => { if (++count <= 2) throw new Error("Sign in as Factory."); return { id: "a1", status: "READY" }; },
    comment: async (_, text) => comments.push(text),
  });
  await sync(f);
  await sync(f);
  assert.equal(count, 1);
  clock = new Date(+clock + 600001);
  await sync(f);
  assert.equal(comments.length, 1);
  clock = new Date(+clock + 600001);
  await sync(f);
  assert.equal(comments.length, 2);
  assert.match(comments[1], /Evidence attached/);
  fs.unlinkSync(path.join(f.checkout, f.relative));
  await sync(f);
  assert.match(comments.at(-1), /Evidence not attached/);
});

test("unsupported files do not reach the uploader", async () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.checkout, ".factory/artifacts/secret.env"), "SECRET");
  const comments = [];
  await createEvidenceSync({ state: {}, save() {}, read: () => [{ path: ".factory/artifacts/secret.env" }],
    upload: async () => assert.fail("must not upload"), comment: async (_, text) => comments.push(text),
  })(f);
  assert.match(comments[0], /Unsupported/);
  assert.ok(!comments[0].includes("SECRET"));
});

const browserOptions = (orbit) => ({ endpoint: "http://127.0.0.1:9333", email: "factory@orbit.app", orbitUrl: "https://orbit.example", orbit });

test("browser recovery recognizes a ready attachment before opening another upload", async () => {
  const file = evidenceFile(...(() => { const f = fixture(); return [f.checkout, f.ticket, f.relative]; })());
  const ready = { id: "a1", filename: file.name, size: file.buffer.length, status: "READY" };
  const upload = createBrowserUploader({ ...browserOptions({ attachments: async () => [ready] }), connect: async () => assert.fail("no browser needed") });
  assert.equal((await upload("AI-1", file)).id, "a1");
  ready.status = "PENDING";
  await assert.rejects(upload("AI-1", file), /earlier upload/);
});

test("browser rejects a remote control endpoint and refuses the wrong signed-in account", async () => {
  assert.throws(() => createBrowserUploader({ ...browserOptions({}), endpoint: "http://example.com:9333" }), /loopback/);
  let closed = false;
  const upload = createBrowserUploader({ ...browserOptions({ attachments: async () => [] }), connect: async () => ({
    contexts: () => [{ request: { get: async () => ({ ok: () => true, json: async () => ({ user: { email: "admin@example.com" } }) }) } }],
    close: async () => { closed = true; },
  }) });
  await assert.rejects(upload("AI-1", { name: "proof.png", buffer: Buffer.from("a") }), /Sign in as factory/);
  assert.ok(closed);
});
