# Pi is one more agent in the chat

**Status** needs you - You can start a chat with Pi beside Claude and Codex, in the app that you have

**Outcome** You click New chat, pick Pi, and it works in the project with your ChatGPT plan. T3 Code stays the chat, so Claude and Codex keep what they have now.

## What I found (2026-12-27)

- T3 Code 0.1.16, the version in your app, has Pi as an agent. Our app does not show it, because our list has only Claude, Codex, OpenCode and Cursor (`src/shared/t3.ts`).
- Pi 1.10.0 is on this Mac. It has a ChatGPT sign-in and an older Claude sign-in. I read only the names, not the keys.
- Pi reads `AGENTS.md` and `.agents/skills`, so the rules and the skills of a harness project work. It does not run the hooks of Claude Code and Codex, so the plan gate does not hold it.

## Plan

1. **I try it first in a hidden copy:** one real task with Pi on your ChatGPT plan. If T3 Code runs Pi badly, I stop there and tell you.
2. **Pi gets its place** in New chat, with its own icon. The list, "Needs you" and the captain's board show its chats like the others.
3. **The plan gate also holds Pi.** Pi has its own kind of hook, a small file in the project. I add it to the harness template, and it goes to all projects.
4. **I compare them:** the same small task with Pi and with Codex, both on your ChatGPT plan. You get the time, the use and the result side by side, so that you can decide if Pi is worth more.
5. **Clean-up:** the reading notes and the test copies go away.

**Decided without you:** T3 Code stays. A change of the chat to a Pi window would take Claude Code and Codex out of the app, and the captain, "Needs you" and the board are built on T3 Code.

**Costs money or cannot be undone:** I buy nothing. The tries use a little of your ChatGPT plan. Everything goes back with Git.

## Questions

:::question
Which account may Pi use?

Your ChatGPT plan works in Pi, and Pi lists it as a supported plan. Your Claude plan is not in that list. Pi itself warns that Claude use there is billed per token and not from your plan. Anthropic's help page says that it still comes from your plan. So the cost is not clear, and Anthropic's rules name only its own programs for that sign-in.

- [ ] A. Only ChatGPT - No surprise bill, and no risk for your Claude account. Claude stays in Claude Code
- [ ] B. ChatGPT and Claude - You can try Claude in Pi too, with a possible bill and some risk for the account

Recommended: A. Only ChatGPT
:::
