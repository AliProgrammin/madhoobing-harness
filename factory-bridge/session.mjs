// The tmux side. A session is typed into with `send-keys -l` (literal text) and then `Enter`,
// the same trick the Harness app's terminal uses. The pane is read with `capture-pane -p`.
import { execFileSync } from "node:child_process";

export function createTmux(bin = "tmux") {
  const run = (args) => execFileSync(bin, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return {
    type(session, text) {
      run(["send-keys", "-t", session, "-l", text]);
      run(["send-keys", "-t", session, "Enter"]);
    },
    capture(session) {
      return run(["capture-pane", "-p", "-t", session]);
    },
    // The pane's last non-empty line, trailing whitespace removed.
    lastLine(session) {
      return paneLines(this.capture(session)).at(-1) || "";
    },
  };
}

export function paneLines(text) {
  return text
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(Boolean);
}

// A prompt that waits for input ends in `>`, `❯` or `$`. OpenCode's TUI shows no prompt
// character; its idle screen ends with the status bar, whose last word is `/status`.
export function isIdlePrompt(line) {
  return /[>❯$]\s*$/.test(line) || /\/status\s*$/.test(line);
}

// One `send-keys -l` is one line: a newline byte would submit the prompt early.
export function oneLine(text) {
  return text.replace(/\s+/g, " ").trim();
}
