# Network-volume prompt trigger

At 20:19 macOS requested NetworkVolumes, Desktop, Downloads, MediaLibrary, and AppData for an old Harness descendant.

Root captured these live process facts before stopping the scan:

- PID 98088: `bfs -S dfs -regextype findutils-default / -maxdepth 6 -type d -name media-use -not -path */node_modules/*`
- Parent shell PID 98086: the final pipeline was `find / -maxdepth 6 -type d -name "media-use" -not -path "*/node_modules/*" 2>/dev/null | head -3`.
- Working directory: `/Users/alihussain/Documents/Projects/Agentic-lab`.
- TCC attributed the process to `~/Library/Caches/Harness-recovery/F037/Harness.app`.

Only the offending bfs PID 98088 received SIGTERM. Claude PID724 and herdr PID98405 remained alive. The popup cleared. The existing skill is readable at `~/.claude/skills/media-use/SKILL.md`; no symlink was added because it already existed by the time of the check. Project decision D090 records bounded skill discovery and known skill paths. This is an instruction, not a runtime sandbox or automatic enforcement.

No permission grant, privacy reset, app reinstall, or herdr restart was performed for this network-volume fix. Monitoring and live-read checks are recorded separately below.

## Live checks

The isolated old-server probe ran a shell read and a separate Python child read of Agentic-lab/AGENTS.md. Both returned 22765 bytes. The Python result is `/tmp/B017-old-read-result.txt`. The probe tab was closed and the original working Claude tab restored. This tests actual inherited Documents access, not just signature validity.

The installed Harness window showed the project board and Source Control file list. No app replacement or new permission grant was required in this round.
