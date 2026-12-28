# Harness

You say what you want. AI agents such as Claude Code and Codex build it, and they ask you everything at one time before they start.

This repository has two parts:

- **The harness**: the rules, skills and small programs that make agents finish work. They live inside each project, in one folder. A person who clones the project has all of it.
- **The app**: a Mac window on all your projects. It shows what waits for you, the work, the files and the changes. The harness works without it.

## Put the harness in a project

You need Node.js 22.14 or newer and Git.

```sh
npx github:AliProgrammin/madhoobing-harness my-shop
```

This makes a new project. Start your agent in the folder and say what you want to build.

**For a project that you have**, commit your work and run the command in its folder:

```sh
npx github:AliProgrammin/madhoobing-harness .
```

Your code, your rules and your hooks stay. Then start a new chat with your agent there and say: "Adopt this project: put my old notes in order." It shows you a plan with before and after. Nothing moves before you say yes, and the old files stay in a backup.

The same command brings the harness of a project up to date.

**A clone, or the command?**

| You want | Do this |
| --- | --- |
| Continue a project that has the harness | Clone that project. The rules, skills, hooks, memory and open work come with it. |
| Start a new project, or add the harness to one | Run the command above. |
| Change the harness or the app itself | Clone this repository. It is the source, not a start for your own project. |

```
my-shop/
  AGENTS.md            the rules that each agent reads
  docs/
    PRODUCT.md         who uses the product, and what we do not build
    MEMORY.md          the decisions that agents must not forget
  .harness/
    slices/            the work: one short file for each piece
    skills/            how to do things that repeat: ask, check, design, write
    README.md          the full guide
```

[The guide](madhoobing-harness-ui/resources/lean/.harness/README.md) says how a piece of work goes from your sentence to a checked result.

## Run the app

```sh
cd madhoobing-harness-ui
npm install
npm run dev
```

[The page of the app](madhoobing-harness-ui/README.md) shows how to use it, build it and check it.

## What is where

| Folder | What it is |
| --- | --- |
| `madhoobing-harness-ui/` | The app, for the desktop and for a browser |
| `madhoobing-harness-ui/resources/lean/` | The harness that a new project gets |
| `plannotator/` | Interrogator, the page where you review a plan and answer questions. It is a private repository, and the app and the harness work without it: the questions then come in the chat. With access, get it with `git submodule update --init --checkout plannotator`. |
| `docs/`, `.harness/`, `AGENTS.md` | This project uses the harness too |

Has your project the first version of the harness, with a `.factory/` folder? The command above moves it to this one.

## Commands

- Types: `npm --prefix madhoobing-harness-ui run typecheck`
- Unit tests: `npm --prefix madhoobing-harness-ui test`
- The built app, used as a person does: `npm --prefix madhoobing-harness-ui run check`
- The harness of this project: `node --test .harness/test/harness.test.mjs`
