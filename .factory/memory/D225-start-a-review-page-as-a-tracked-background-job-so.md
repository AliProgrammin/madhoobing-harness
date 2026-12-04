### D225 - 2026-12-04 - Start a review page as a tracked background job, so the session wakes when the user sends it

Type: correction

On 2026-12-04 the user had to type 'i finished the plan' 3 times. The cause: the agent started ./factory review in a detached subshell, so the host did not wake the session when the command ended. Start ./factory review and ./factory questions --open with the background option of the host (run_in_background in Claude Code) and a timeout, never with a detached subshell. Then the end of the command wakes the session, and the agent reads the answers with no word from the user.
