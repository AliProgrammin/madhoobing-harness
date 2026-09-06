# Independent network permission check

Checked on 2026-09-06, about 20:20 to 20:22 Bahrain time. Read-only inspection. No app or server was stopped. No permission was changed. No credential file was read.

## Result

The current installed app has a valid signature. That does not prove that existing sessions have stable privacy access.

The network volume prompt in the observed log is a real code requirement mismatch. It is not just a first request for a separate permission. Network volume access is a separate service from Documents access, and its saved record still rejected the old responsible app. The log shows two queries for the same request. It does not prove two separate completed user approvals.

The requesting work came from an old session under herdr PID 98405. At inspection time, its accessing process was named bfs. Its working directory was Agentic-lab. A broad file search is consistent with the group of permission requests, but the exact command and target path were not captured before the process ended. Do not call the search scope proven.

## Direct evidence

`codesign --verify --deep --strict --verbose=2 /Applications/Harness.app` exited 0:

- `/Applications/Harness.app: valid on disk`
- `/Applications/Harness.app: satisfies its Designated Requirement`

`codesign -d -r- --verbose=4 /Applications/Harness.app` exited 0:

- Identifier: `dev.madhoob.harness`
- Authority: `RecordBox Dev Signing`
- CDHash: `8454089aaf89fbcd9042f00de96b3046acc03b30`
- Signed time: 6 Sep 2026 at 20:03:53
- Requirement: identifier plus certificate leaf `71c6d779ab20622894e4659d72ab96c30ee33a1c`, or exact legacy hashes `b5102e471f7fb958dc626bb1f5f3deaff22678e0` and `e935b3e5e06e2c462e4de5a843e45ab56a52d7f2`.

TCC log, request `41664.3090`:

- 20:19:02.516: `service=kTCCServiceSystemPolicyNetworkVolumes`, `query=1`.
- 20:19:02.517: responsible path `/Users/alihussain/Library/Caches/Harness-recovery/F037/Harness.app/Contents/MacOS/Harness`.
- Accessing PID 98088. TCC accessing identifier `com.anthropic.claude-code`, binary `/Users/alihussain/.local/share/claude/versions/2.1.263`.
- 20:19:02.518: `Failed to match existing code requirement for subject dev.madhoob.harness and service kTCCServiceSystemPolicyNetworkVolumes`.
- The mismatch prints hashes `233bded3262b0853b5e68fc749e8a4ed9af3f6ed` and `b5102e471f7fb958dc626bb1f5f3deaff22678e0`.
- 20:19:02.518: `AUTHREQ_PROMPTING`.
- 20:19:54.058: same request, `query=2`.
- 20:19:54.059: same mismatch, then `AUTHREQ_PROMPTING`.

The same PID caused Downloads and Desktop prompts at 20:19:02.506, MediaLibrary at 20:19:02.545, and AppData at 20:19:54.237. These services have distinct access decisions.

`codesign -d -r- --verbose=4` on the recovery app exited 0. It is ad hoc signed. Its CDHash and designated requirement are `b5102e471f7fb958dc626bb1f5f3deaff22678e0`. This matches the second hash in the network volume mismatch. The saved first hash was not assigned to an app during this check.

Process snapshot:

```text
98088 98086 bfs
98086 98069 /bin/zsh
98069 724 /bin/zsh
724 98406 claude
98406 98405 -zsh
98405 1 /opt/homebrew/bin/herdr
```

`lsof -a -p 98088 -d cwd -Fn` exited 0. It reported `/Users/alihussain/Documents/Projects/Agentic-lab`. A later argv query returned no process rows. The process had ended before that capture. The orchestrator later reported that it stopped only PID 98088 after recording the argv. The difference between the TCC binary and current process name must not be hidden: TCC attributes the privacy request to Claude Code while ps observed bfs in that PID.

Mounted file systems showed only the `auto_home` autofs entry among smb, nfs, webdav and autofs types. This does not identify the protected path or prove that network access was needed.

Observed herdr PIDs: 228, 628, 25680, 26699, 28505, 29082, 49276, 67512, 70231, 74533, 84648, 90029, 98405, 91247, 69530. This check sent no signal to them.

## Required end-to-end proof

1. Capture the actual command and protected target path in the affected session. Confirm that the task needs that path. Avoid a whole-home scan as a test.
2. Repeat the affected operation in a separate probe pane under the existing affected herdr server. Keep the user panes and server PID intact.
3. Record start time, accessing PID, responsible path, operation result, and TCC request outcome. A green codesign check is not a substitute.
4. If access to the protected service is needed and granted, alternate harmless reads through the old and current app ancestries. Repeat each read. Confirm no new requirement mismatch or repeated prompt for that service.
5. If the fix prevents an unwanted scan, repeat the real user workflow. Prove that it no longer touches the protected scope, while the requested project operation completes.
6. Compare the server PID set before and after. Confirm existing sessions remain usable. A permission popup still pending is an incomplete test, not success.

No end-to-end fix is verified by this report.

## Follow-up evidence

The orchestrator independently captured the command before stopping PID 98088:

```text
bfs -S dfs -regextype findutils-default / -maxdepth 6 -type d -name media-use -not -path */node_modules/*
```

This identifies a root file system scan for a skill directory. It was not limited to the Agentic-lab working directory. This command was supplied by the orchestrator after the independent inspection. Its evidence is recorded separately in `B017-network-trigger.md`.

A fresh TCC query from 20:21:00 to about 20:23 found no new NetworkVolumes access request or AUTHREQ_PROMPTING line. It found a service record Create event at 20:22:28.871. That event alone does not prove that the permission migration is stable or that access succeeded. `ps -p 724,98405 -o pid=,ppid=,comm=` exited 0 and confirmed Claude PID 724 and herdr PID 98405 were still alive. The short quiet window supports that stopping the root scan stopped its requests. It does not replace the repeat-operation proof above.

At 20:23:35, a broader check for all AUTHREQ_PROMPTING entries since 20:22:00 found two queued requests from the stopped PID 98088: MediaLibrary request 41664.3091 at 20:22:28.874 and AppData request 41664.3117 at 20:22:30.387. Both request IDs already existed before the scan stopped. There was no new NetworkVolumes prompt in this window. Thus, do not claim that all permission prompts stopped immediately. Claude PID 724 and herdr PID 98405 remained alive. This is a finite observation window, not a guarantee about future work.

## Final bounded verdict at 20:26:06

The orchestrator reported a dedicated probe pane on the existing old server. Its shell read of Agentic-lab/AGENTS.md returned 22765 bytes. A separate Python child read the same file. This verifier independently read `/tmp/B017-old-read-result.txt` and confirmed its exact content is `22765`. The verifier did not run that probe or independently establish the file creator ancestry.

`ps -p 724,98405 -o pid=,ppid=,comm=` exited 0 and still showed Claude PID 724 and herdr PID 98405. A read-only System Events query of static text in UserNotificationCenter windows exited 0 and returned empty text. No visible permission text was reported by that query.

The TCC query from 20:23:35 through about 20:26:06 exited 0 and returned only its table header. It found no AUTHREQ_PROMPTING entry and no failed code requirement match in that interval.

PASS for the bounded recovery check: the probe result exists, the affected agent and server survive, and the observed interval has no new prompt or identity mismatch. The earlier queued prompts do not appear in this later window. The active workflow can continue without an app replacement or server restart.

This does not prove a complete privacy migration for every service or both app ancestries. It does not guarantee that an arbitrary file system scan will avoid other permission classes. Keep skill discovery within known skill roots. Repeat the actual intended operation if another permission class is needed.
