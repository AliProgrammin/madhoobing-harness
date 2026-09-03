// The harness outbox: `.factory/state/outbox.jsonl`, one JSON object a line, appended and never
// rewritten. The bridge reads from a byte offset it stored last time and only takes whole lines.
import fs from "node:fs";

export function readOutbox(file, offset = 0) {
  if (!fs.existsSync(file)) return { lines: [], offset: 0 };
  const size = fs.statSync(file).size;
  if (size < offset) offset = 0; // the file was truncated: start again, dedupe covers the rest
  if (size === offset) return { lines: [], offset };
  const fd = fs.openSync(file, "r");
  const buf = Buffer.alloc(size - offset);
  try {
    fs.readSync(fd, buf, 0, buf.length, offset);
  } finally {
    fs.closeSync(fd);
  }
  const text = buf.toString("utf8");
  const whole = text.slice(0, text.lastIndexOf("\n") + 1);
  const lines = whole
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
  return { lines, offset: offset + Buffer.byteLength(whole) };
}

// Two lines with the same kind, ticket and text are one event, however often they are written.
export function dedupeKey(line) {
  const text =
    line.text ??
    (line.bullets ? [line.asked || "", ...line.bullets].join("\n") : null) ??
    line.to ??
    line.command ??
    "";
  return `${line.kind}|${line.ticket || ""}|${text}`;
}
