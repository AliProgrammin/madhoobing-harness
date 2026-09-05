import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const TYPES = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".pdf": "application/pdf", ".md": "text/markdown", ".txt": "text/plain", ".log": "text/plain",
  ".csv": "text/csv", ".json": "application/json", ".mp4": "video/mp4", ".webm": "video/webm",
};
const inside = (root, file) => file.startsWith(root + path.sep);

export function ticketEvidence(checkout, ticket) {
  // Use the CLI's structured format rather than a second parser for the ticket.
  const run = spawnSync(process.execPath, [".factory/cli.mjs", "ticket", "show", ticket, "--json"], {
    cwd: checkout, encoding: "utf8", timeout: 15000, maxBuffer: 2 * 1024 * 1024,
  });
  if (run.status !== 0) throw new Error(`Cannot read the evidence record for ${ticket}.`);
  return JSON.parse(run.stdout).evidence || [];
}

export function evidenceFile(checkout, ticket, relative) {
  const root = fs.realpathSync(checkout);
  const artifacts = path.join(root, ".factory", "artifacts");
  if (fs.realpathSync(artifacts) !== artifacts) throw new Error("The artifact directory must not be a symlink.");
  const requested = path.resolve(root, relative);
  if (!inside(artifacts, requested)) throw new Error("Evidence must be inside .factory/artifacts.");
  const file = fs.realpathSync(requested);
  if (!inside(artifacts, file)) throw new Error("Evidence points outside .factory/artifacts.");
  const ext = path.extname(relative).toLowerCase();
  const mimeType = TYPES[ext];
  if (!mimeType) throw new Error(`Unsupported evidence format: ${ext || "no extension"}.`);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  let buffer;
  try {
    const stat = fs.fstatSync(fd);
    // O_NOFOLLOW covers only the leaf. Check the opened inode too, in case a
    // parent directory changed after realpath. Linux exposes the actual fd path.
    const opened = fs.realpathSync(process.platform === "linux" ? `/proc/self/fd/${fd}` : file);
    const current = fs.statSync(opened);
    if (!inside(artifacts, opened) || fs.realpathSync(artifacts) !== artifacts || current.dev !== stat.dev || current.ino !== stat.ino) {
      throw new Error("Evidence moved outside its artifact directory. Try again.");
    }
    if (!stat.isFile() || stat.size < 1 || stat.size > 25 * 1024 * 1024) throw new Error("Evidence must be a nonempty file of at most 25 MB.");
    buffer = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < buffer.length) {
      const read = fs.readSync(fd, buffer, offset, buffer.length - offset, offset);
      if (!read) throw new Error("Evidence changed while being read. Try again.");
      offset += read;
    }
  } finally {
    fs.closeSync(fd);
  }
  const hash = createHash("sha256").update(buffer).digest("hex");
  const base = path.basename(relative, path.extname(relative)).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 70);
  return { buffer, mimeType, hash, name: `${ticket}-${base}-${hash.slice(0, 24)}${ext}` };
}

// Persistent receipts belong to the bridge state. Failed uploads retry independently
// of status comments, so a missing browser login does not stop unrelated progress.
export function createEvidenceSync({ state, save, upload, comment, now = () => new Date(), read = ticketEvidence }) {
  state.evidence ??= {};
  return async function sync({ checkout, ticket, key }) {
    let entries;
    try { entries = await read(checkout, ticket); }
    catch (err) { entries = [{ path: "[evidence record]", error: err.message }]; }
    for (const entry of entries) {
      const id = JSON.stringify([checkout, key, ticket, entry.path]);
      const receipt = state.evidence[id] ??= {};
      if (receipt.retryAt && new Date(receipt.retryAt) > now()) continue;
      try {
        if (entry.error) throw new Error(entry.error);
        const file = evidenceFile(checkout, ticket, entry.path);
        if (receipt.hash !== file.hash) {
          const attached = await upload(key, file);
          if (!attached?.id || attached.status !== "READY") throw new Error("The upload did not return a ready attachment.");
          Object.assign(receipt, { hash: file.hash, attachmentId: attached.id, name: file.name, announced: false });
          save();
        }
        if (!receipt.announced) {
          await comment(key, `Evidence attached for ${ticket}: ${receipt.name}`);
          receipt.announced = true;
        }
        delete receipt.error;
        delete receipt.reportedError;
        delete receipt.retryAt;
        receipt.attempts = 0;
        save();
      } catch (err) {
        const message = String(err.message).replace(/https?:\/\/\S+/g, "[URL]").slice(0, 400);
        receipt.error = message;
        receipt.attempts = (receipt.attempts || 0) + 1;
        receipt.retryAt = new Date(+now() + Math.min(600000, 30000 * 2 ** Math.min(receipt.attempts, 5))).toISOString();
        save();
        if (receipt.reportedError !== message) {
          try {
            await comment(key, `Evidence not attached for ${ticket} (${entry.path}): ${message} The bridge will retry.`);
            receipt.reportedError = message;
            save();
          } catch {
            // Keep the saved error and retry. Other selected files must continue.
          }
        }
      }
    }
  };
}
