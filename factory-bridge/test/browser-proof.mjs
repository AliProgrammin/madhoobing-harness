// Real Chromium against a local fixture of Orbit's existing attachment controls.
// Run after npm ci --prefix factory-bridge. Set EVIDENCE_TEST_CHROMIUM if needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createBrowserUploader } from "../evidence-browser.mjs";

test("real file chooser uploads bytes, verifies READY, preserves browser, and reports rejection", async () => {
  const rows = [];
  let uploads = 0;
  let account = "factory@orbit.app";
  const server = http.createServer(async (req, res) => {
    if (req.url === "/api/auth/get-session") {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify(account ? { user: { email: account } } : null));
    }
    if (req.url === "/upload") {
      uploads++;
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      const name = req.headers["x-name"];
      res.setHeader("content-type", "application/json");
      if (name.endsWith(".mp4")) return res.end(JSON.stringify({ error: "File type video/mp4 is not allowed." }));
      rows.push({ id: `a${uploads}`, status: "READY", filename: name, size: bytes.length, bytes });
      return res.end(JSON.stringify({ ok: true }));
    }
    res.setHeader("content-type", "text/html");
    res.end(`<h3>Attachments</h3><input hidden type="file" id="file"><button onclick="document.querySelector('input').click()">Attach file</button><div id="toast"></div>
<script>document.querySelector('input').onchange=async(e)=>{const f=e.target.files[0];const r=await fetch('/upload',{method:'POST',headers:{'x-name':f.name},body:await f.arrayBuffer()});const j=await r.json();const t=document.getElementById('toast');t.setAttribute('data-sonner-toast','');t.textContent=j.error||'Uploaded '+f.name;};</script>`);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "browser-proof-"));
  const chrome = process.env.EVIDENCE_TEST_CHROMIUM || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined);
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, { executablePath: chrome, headless: true, args: ["--remote-debugging-port=0"] });
    const port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
    const upload = createBrowserUploader({ endpoint: `http://127.0.0.1:${port}`, email: "factory@orbit.app", orbitUrl: origin, orbit: { attachments: async () => rows } });
    const file = { name: "F001-proof-hash.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") };
    const result = await upload("AI-1", file);
    assert.equal(result.status, "READY");
    assert.deepEqual(rows[0].bytes, file.buffer);
    assert.equal(context.pages().length, 1, "the login browser remains open");
    assert.equal((await upload("AI-1", file)).id, result.id);
    assert.equal(uploads, 1);
    await assert.rejects(upload("AI-1", { ...file, name: "video.mp4", mimeType: "video/mp4" }), /not allowed/);
    assert.equal(rows.length, 1);
    account = null;
    await assert.rejects(upload("AI-1", { ...file, name: "another.png" }), /Sign in/);
    assert.equal(uploads, 2, "expired login performs no upload");
  } finally {
    await context?.close();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(profile, { recursive: true, force: true });
  }
});
