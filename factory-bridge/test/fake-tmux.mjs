#!/usr/bin/env node
// A fake tmux: records every call as one JSON line in $FAKE_TMUX_LOG and answers
// `capture-pane` with $FAKE_TMUX_PANE.
import fs from "node:fs";

const args = process.argv.slice(2);
fs.appendFileSync(process.env.FAKE_TMUX_LOG, JSON.stringify(args) + "\n");
if (args[0] === "capture-pane") process.stdout.write(process.env.FAKE_TMUX_PANE || "");
