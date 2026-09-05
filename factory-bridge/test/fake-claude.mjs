#!/usr/bin/env node
// A fake `claude -p`: answers with $FAKE_CLAUDE_OUT, or sleeps when $FAKE_CLAUDE_SLEEP_MS is set.
const ms = Number(process.env.FAKE_CLAUDE_SLEEP_MS || 0);
setTimeout(() => {
  if (process.env.FAKE_CLAUDE_EXIT) process.exit(Number(process.env.FAKE_CLAUDE_EXIT));
  process.stdout.write(process.env.FAKE_CLAUDE_OUT || "");
}, ms);
