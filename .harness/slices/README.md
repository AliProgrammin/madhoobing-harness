# Slices

Keep one Markdown file here for each feature, also when one session finishes it. Name the file in 1 to 3 words for the thing, as the user would say it, for example `lead-status.md`. The sentence goes in the title. When the plan becomes a different thing, rename the file. If the work stops, the file says where to continue. Edit or delete a file that is no longer true. Git keeps the old text.

```md
# A salesperson qualifies a lead

**Status** ready - The page exists. The save does not.

**Outcome** A salesperson marks a lead as qualified, and it stays qualified the next day.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Click Mark as qualified | The lead shows Qualified | Not shown yet |
| Open the lead in a new session | It is still Qualified | Not shown yet |
| Qualify the same lead again | The second request is refused | Not shown yet |

## How to try it

1. Run `npm start` and open http://localhost:3000/leads.
2. Open a lead and click **Mark as qualified**.

## Next

Save the new stage through the API.
```

Below the status line, a feature has two more lines when they are true:

- `**Plan** approved by the user on 2026-12-23`: what the user agreed to before the work. The review tool writes it after **Approve** or **Start**, and not after answers alone. For a small change, write `**Plan** not needed - <the reason>`. In Claude Code and Codex, a hook refuses code edits without this line.
- `**User test** passed on 2026-12-24 - Codex, 4 journeys, nothing open`: who used the finished features like a real person.

The status line starts with one word. The Harness app reads the same words.

| Word | Meaning | In the app |
| --- | --- | --- |
| `ready` | An agent can start now | To do |
| `working` | An agent works on it | In progress |
| `needs you` | A plan waits for the owner. Write its result after the word, the steps under `## Plan` and all open choices under `## Questions`. Never one question alone. | In progress, and under Needs you |
| `later` | Not now. Write the reason after the word. | Later |
| `done` | It works, and the file says how it was checked | Done |
