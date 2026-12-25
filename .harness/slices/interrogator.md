# Interrogator is our own tool

**Status** done - Version 1.0.0 is live on the user's Mac since 2026-12-25, and in its private repository.

**Plan** approved by the user on 2026-12-24 - "Start all three", on the page "Everything that waits for you". This is part 2, "Interrogator becomes ours", of the third plan, "A lighter platform".

**Outcome** You review a plan in a tool that is ours: our icon, no link to the original project, and nothing leaves this Mac by itself.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Open a page and look for the old name, icon or links | None is there | True on a plan, a mock and a code review |
| Watch the network while a plan is open | No request leaves the Mac | True |
| Paste a key into a comment and send it | The saved file and the agent see "key removed" | True, and a message tells the user |
| Leave a page without a tab for 45 seconds, then open it again | The page and its answers stay | True, with no dialog |
| Start it with the old command name | It opens the same page | True |

**Tests** 10,814 pass and 5 fail in 4 files. The same 4 files failed before this work.

## Known limits

- A code review asks the Git server of the project for new commits, without a click.
- A code review ends when its agent is gone and no tab is open for 2 minutes. Its draft stays.
- The next version and the way back are in [interrogator-look](interrogator-look.md).
