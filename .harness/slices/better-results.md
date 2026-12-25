# The best design skill, a faster browser tool, and results that you are proud of

**Status** needs you - Every project gets the design skill that wins a fair contest, a faster browser tool, and a rule for complete results

**Outcome** Agents in all projects make better screens and finish sooner, and each change is proven before it goes in.

## Plan

You asked for three things on 25 December: a contest of four design skills, a look at the browser tool of Vercel, and a rule that makes an agent aim for a great result. This is one plan for all three. You are needed one time in the middle, for your ranking.

1. **The contest.** Five projects get the same request: build the look and feel of a platform, with no function. Four projects have one design skill each: the one of Anthropic, ui-ux-pro-max, impeccable and taste-skill. The fifth has none, so we see if a skill helps at all. The agent gets no hint. It finds the skill in the `AGENTS.md` of its project, as in real work.
2. **The scores.** Claude and Codex each build with every skill, two times, because one good page can be luck. Then I measure each result: time, tokens, how fast the page loads, contrast, faults in the browser, a small phone, and pages with no data or with an error. Claude and Codex rank all of them without the names.
3. **Your ranking.** You get one page with five designs, A to E, at full size. You click on what you like or not, and put them in order. After that you see the names and all numbers, so that a name does not change your view.
4. **The rule for great results.** An agent with the rules of today and an agent with the new rule do the same tasks. The rule goes in only when its results are better. The text is below.
5. **The browser tool.** On a small shop page it needed 20 seconds and our tool 34, both with the right answer 3 of 3 times. I try the hard cases now: many pages, a sign-in, and Codex. It takes the place of our tool only when it is right as often and faster.
6. **All projects get what won.** The harness, the 12 projects and the app get it together, with one update.
7. **Clean up.** The test projects, the copies of the skills and the tool that lost go. The numbers stay in this file.

**The new rule for all agents:**

> **Make the result something the user is proud to show.** The plan decides how much you build. Inside it, finish the thing. "Minimum" is about code, never about the result.
>
> - **It fits the whole.** Before you build, look at how the product does the nearest thing. Use the same words, places and behavior. If the new part makes an old one strange or double, solve that in the plan.
> - **It is complete.** A person who sees it for the first time reaches the result without help, also with no data, while it loads and when it fails.
> - **Its tests matter.** Write the test that fails when the user would be hurt. One of those is worth more than ten that repeat the code.

"Build the minimum" becomes "Write the minimum code", so that the two rules agree.

**I decided:**

- Steps 4 and 5 run beside the contest, because they do not need you.
- Two of the skills bring their own programs. I read these first. They run only in their test project, and nothing is installed for the whole computer.
- If the winner needs such a program or a check at the end of each turn, your ranking page says what that costs in each project. You decide there.
- Your global rules for Codex say "Use Brave for every browser step". Later you said that tests may not use Brave. I change the line to: "Use Brave for a website where I am signed in. Tests use the browser that Playwright installs."

**Costs money or cannot be undone:** I buy nothing, and no skill may call a paid service. The contest is 20 builds on your Claude and Codex plans. I do one first. If it uses more than 3 dollars of the plan, each skill builds one time and not two. Everything can go back with Git.

## Questions

:::question
What do the agents build in the contest?

- [ ] A made-up platform for boat trips: the public page, the booking and the day of the owner
  Pros: each skill starts free, so you see the largest difference; it has a page that sells and a screen for work
  Cons: we use nothing of it later
- [ ] The Harness itself: its start page and its home screen
  Pros: the best one can become real
  Cons: the dark look is settled, so the results are more alike

Recommended: A made-up platform for boat trips: the public page, the booking and the day of the owner
Why: the winner goes to all your projects, and most of them start with no look.
:::

:::question
How much longer may an agent work when the result is better?

The rule for great results makes an agent do more, for example a page with no data and a page with an error. It counts for each task in every project.

- [ ] Up to a quarter longer - A task of 20 minutes takes 25 at most. If the rule needs more, I make it shorter and test it again.
- [ ] As long as it needs - The best result each time, and you wait for it.

Recommended: Up to a quarter longer
:::

:::question
May a new version of the app go in while a review page is open?

Version 0.10.0 was ready on 25 December and had to wait, because pages of two other projects were open. Since that day a page runs on its own, so it stays open and keeps what you typed.

- [ ] Yes, when no agent works in the app - You get each version at once. The app is away for some seconds, also when you read a page in it at that moment.
- [ ] No, wait until every page is closed - Nothing ever moves while you read. A page can stay open for days, and the new version waits as long.

Recommended: Yes, when no agent works in the app
:::

## Next

After the start: write the request for the agents and one run of the contest. The facts that are known are in [browser-tool](browser-tool.md), [design-contest](design-contest.md) and [proud-result](proud-result.md).
