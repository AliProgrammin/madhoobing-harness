# Project decisions

Only decisions that change future work, one per line with the reason. The limit is 4,000 characters. `AGENTS.md` says how to change it.

- This repository is public (user). Never commit a secret, a company plan or a customer name. GitHub starts with one clean commit of 2026-12-25. The local branches `full-history-2026-12-25` and `public-history-2026-12-25` and the tag `old-harness` have such names: never push them.
- No lock-in (user, 2026-12-24): a clone of a project has the full harness. No feature of the harness may need the app. Nothing is installed for the whole computer. One harness fits each kind of project, because `docs/` grows with it.
- The source of the harness is the template folder `Harness Studies/Harness-Features`, with its own Git. `npm run embed` copies it to `resources/lean`.
- A new harness goes to every project, also while an agent works there (user, 2026-12-24), because only harness files change.
- Replace the installed app only when the user said so for that work, with a backup and while no agent works in it. An open review page is no reason to wait (user, 2026-12-25).
- The app must be clear at once for a person who knows VS Code (user): one place and one plain name for each thing. The five views of Changes stay: list, folder, task, agent, person.
- Look (user): dark only. Projects, chat and tools are three parts that the user moves and folds, and the app never changes a part by itself. Home has "Needs you" on the left and one row for each project on the right. No number on the Dock icon.
- Agents in the chat run with full access and ask nothing before a command (user, 2026-12-22).
- Claude Code designs with `impeccable`, each other agent with `frontend-design` (blind contest, 2026-12-25): each is best for its agent.
- T3 Code is the chat: one fixed version that only moves forward, in the app's own data. `~/.t3` is never touched. Its protocol is not public, so a contract test guards it. A message goes only to the provider that the user picked, also for a title. The app's own chat is the reserve. No Pi, as chat or agent (user, 2026-12-27): too risky for the account.
- The captain gives each project its own order, tells each result at once in few words, and may change the project list with Undo (user, 2026-12-26). Its board shows the rest. A guard holds it, because the rules alone did not hold a small model.
- The Office view is a built copy of the user's own private editor, outside Git.
- The web version serves project files and previews from their own addresses with a token in the path, so a project page cannot act as the app.
- Interrogator is our own copy in a private repository (`plannotator/`). It runs from a built copy in `~/.local/share`, never from the work folder. Never push to the original project.
- A project has one open review page, and new requests join it. Each plan there has its own start. An HTML mock is always its own full page. The agent picks the fields of each question. The page has its own process, so it stays when its tab, chat or app stops. All live streams of a page go through `openSharedEventSource`, because a browser allows six connections for one address.
- Few checks use the built app as a person does: add a step to one first. Never in Brave, and never so that macOS asks for the keychain (user, 2026-12-25): start a test browser with `--use-mock-keychain`.
- The user lets the agent trust the Codex hooks of the harness projects. Run `trust-codex-hooks.mjs --yes` after an update that changes `.codex/hooks.json`, with `CODEX_HOME` not set.
- Never touch `~/Documents/Projects/orbit` of the user.
- Lesson (2026-12-24): a new row or button passed its test but was not visible at the window size of the user. Look at pictures at 1080, 1440, 1720 and, for a page, 415 px before you say that it works.
- Lesson (2026-12-25): I said two times that a window was gone, before I knew which program opened it. Record who does it first, then repair, then see it stay away.
