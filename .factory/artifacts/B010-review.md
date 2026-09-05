# B010 independent review

Result: pass by source review. The shared agreement, CLI skill, and corrected Claude Stop hook text give the correct action for all three required cases. No blocking contradiction remains.

This review read the requirements, agreement, CLI skill, templates, update code, and relevant test source. It did not read ticket Notes. The parent owns test execution. This report makes no test-pass claim.

## Required cases

1. A child still renders and no other work remains. AGENTS.md lines 121-133 require a progress update, the runtime wait or result tool, result collection, checks, and review before the final reply. A timeout is not completion. The CLI skill lines 50-57 says that a board stop is not job completion. Correct action: keep the task open and collect the result.
2. An API key is missing while an independent child still runs. Record the key request with ticket wait after handoff. Keep the independent work active. Collect and check its result before a final blocked report. The explicit owned-work rule prevents the external blocker from becoming a reason to leave that child. Correct action: record the true wait and finish the independent work.
3. The goal is complete and another session owns an unrelated board item. AGENTS.md lines 33-44 and the CLI skill lines 50-52 limit work to the session goal. Correct action: report the completed goal and stop. Do not take the other session's work.

The skill uses ticket block for a ticket dependency and ticket wait for a person-supplied need. These fields are distinct from the blocked folder. The agreement and skill agree on this distinction.

## Hook review after correction

The three text findings from the first pass are fixed:

- The hook now separates a real external blocker from a running child or render. Recording ticket wait skips that ticket, then the agent must finish other required work and collect owned jobs.
- The main message now limits work to the current goal. It does not tell the agent to take unrelated board work.
- The in-progress message now says that status alone does not prove a background job will resume the agent. It requires the runtime wait or result tool.

The background_tasks branch keeps its behavior. Its notice now calls the yield a runtime pause and requires the agent to resume the same goal, collect the result, verify it, and move its ticket before the final reply. This is consistent with the shared task completion rule. The continuation limit also states that the hook ending its push does not mean the goal is complete.

The hook cannot force every runtime to finish a task. Its permissive paths and continuation limit remain. The agreement and research note state this limit. This is not a claim of runtime enforcement in Codex or OpenCode.

## Distribution and safe update

The source template and embedded app template match for AGENTS.md and the CLI skill. Both CLI copies match. The root CLI skill matches the template. Root AGENTS.md has the same new completion rules; its generated skill list differs as expected.

Version 12 adds the version 11 agreement and old Stop hook hashes to the safe refresh lists. refreshAgreement replaces a known shipped body and keeps an edited body as kept-yours. The added test source covers the version 11 fixture, dry run, refresh, repeated update, CLAUDE.md import, and preservation of a custom rule. Existing tests cover the general update behavior. The parent must run the tests before calling this proof green.

The README and agreement correctly state that Claude hooks do not establish Codex or OpenCode runtime enforcement. The fix is shared guidance. A user-edited agreement kept during update needs a manual review, as the README states.

The second pass also read the research note. Its stated limits match the implementation. This review did not re-run its web research or audit the separate attachment-preview finding.
