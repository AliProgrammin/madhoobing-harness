# F043 review

Normal-risk self-review after commit 5e4c9ce, against the six Done when lines.

- The selector includes milestone files and ticket-only IDs, with numeric ID order and named options.
- Every column uses the same filtered ticket list. Blocker checks still use all tickets, so hidden dependencies remain correct.
- The description uses the existing Markdown sanitizer and native keyboard-accessible details element.
- The shared reader handles legacy names, empty bodies, and missing files without ticket changes.
- The store keeps one selection per project. Tests cover project switches and component remounts.
- All 93 tests, type checks, desktop and web builds, and the real browser journey pass.

The full description stays within a scrollable panel. Desktop and narrow screenshots show readable labels and no filter overflow.
The project header still shows project-wide attention and next work. The filtered column counts and ticket summary show the selected milestone only.
No new agent procedure was needed. No new project skill was written.

The installed app and cloud server are unchanged. Desktop runtime checks remain unavailable because the Electron download failed.
The unrelated terminal startup finding is recorded in M000 and F043-checks.md.
