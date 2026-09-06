# B015 runtime recovery

The user approved the install and the affected server restart. Harness closed before the old bundle moved. The installed replacement passes `codesign --verify --deep --strict /Applications/Harness.app` with exit 0.

The rollback app is at `/Users/alihussain/Library/Caches/Harness-recovery/B015/Harness.app`.

The affected Claude session ID came from its PID record. The Codex session ID came from its open root transcript metadata. Both IDs and the original panes are saved in B015-recovery.json. No conversation text or credentials were copied.

Only the Agentic-lab server was stopped. Its old server PID and agent PIDs were absent before installation. Other project servers stayed running.

The installed app opened Agentic-lab through its own UI and started the replacement server. `node /tmp/B015-probe.cjs` ran in a separate tab under that server. The tab printed B015_PASS. Eight checks passed: four project file reads, a write/read-back, two hook executions, and Chromium launch/page/close. See B015-probe-result.json. The temporary tab was closed.

The first probe command used a pane ID from the prior run and returned pane_not_found. It ran no test. The corrected command used the newly returned pane ID and passed.

Claude resumed bbd18b6f-77cc-4478-a6b2-2c2c7610f4f5 and is idle in the Batelco conversation. Codex resumed 01a06ff9-2239-77b1-b8d1-5c6f76f10d1a with its original session store. Its hook review remains open for the user. No trust was granted. The shell pane remains available.

The temporary diagnostic app instance closed after UI verification. Harness reopened without its diagnostic port. The file and browser result is verified under the same persistent server that now holds the resumed agents.

The source probe needs no new product test. C009 already passed the build, type check, 68 unit tests, and 14 package checks. This ticket changes installation and session state only. No Agentic-lab staging state changed.

Root reviewed all four Done when lines against the process records, installed signature, and probe results. All hold. Codex hook trust remains a human action under AGENTS.md and is separate from the verified Bash hook executions.
