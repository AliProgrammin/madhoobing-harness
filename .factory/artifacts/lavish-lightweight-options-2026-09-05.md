# A lighter local review tool

Checked on 2026-09-05. This is a read-only check of the cached Lavish package. No tool was built, installed, changed, or started.

We can build a much smaller tool for the local review loop. We cannot yet promise an exact Lavish replacement that uses one tenth of the disk, RAM, or time. Those are separate goals. The first decision is which features must stay.

## Measured baseline

The inspected package is `lavish-axi` version `0.1.53`. Its cached location is `/Users/alihussain/.npm/_npx/1be68cb99ce3a4fa/node_modules/lavish-axi`.

| Cached item | Allocated disk, from `du -sk` | Regular file contents, from file sizes |
| --- | ---: | ---: |
| Lavish package | 14,892 KiB / 14.54 MiB | 15,163,805 bytes |
| Full node_modules tree, including Lavish | 24,404 KiB / 23.83 MiB | 21,505,760 bytes |
| Whole npx cache directory | 24,452 KiB / 23.88 MiB | 21,547,242 bytes |

The regular file totals exclude symbolic links. Allocated disk use includes filesystem allocation effects. These numbers do not include the Node runtime or browser. They are not package download sizes, process memory, or browser memory. They also do not describe every other npx cache directory on the machine.

Largest parts inside the package:

| Item | Allocated disk |
| --- | ---: |
| Whiteboard assets | 8,180 KiB |
| Whiteboard JavaScript, included above | 7,472 KiB |
| Marketing GIF | 4,816 KiB |
| Design assets | 1,256 KiB |
| Server and CLI bundle | 460 KiB |
| Browser UI JavaScript | 84 KiB |

Whiteboard assets and the GIF account for about 87% of the package's allocated disk. Removing those bytes alone does not give a tenfold reduction of the full dependency tree. It also removes whiteboard support. The GIF is documentation media, so its disk cost must not be treated as running process cost.

## What the package contains

The package declares eight runtime dependencies: `@tailwindcss/browser`, `axi-sdk-js`, `chokidar`, `cross-spawn`, `daisyui`, `express`, `open`, and `parse5`. It requires Node 22 or later. React, Excalidraw, and Mermaid are listed as development dependencies. The published package still contains the built whiteboard assets. Reading only the runtime dependency list would miss those bytes. [Installed package manifest](/Users/alihussain/.npm/_npx/1be68cb99ce3a4fa/node_modules/lavish-axi/package.json)

The README describes element and text annotations, queued feedback, agent replies and presence, live reload, saved sessions, image attachments, layout diagnostics, editable Mermaid whiteboards, exports, optional hosted sharing, design guidance, and setup commands for agent hosts. The compiled code has the corresponding session, poll, prompt, reload event, whiteboard, export, and sharing routes. These are substantial features beyond a local HTML server. [Installed README](/Users/alihussain/.npm/_npx/1be68cb99ce3a4fa/node_modules/lavish-axi/README.md) [Compiled server and CLI](/Users/alihussain/.npm/_npx/1be68cb99ce3a4fa/node_modules/lavish-axi/dist/cli.mjs:4495)

## Options

Latest user clarification: the harness must remain fully usable from a cloned repo without the
app. This supersedes the app-first proposal. Assess a small standalone review tool as the base;
the app can provide an optional interface to the same project files and operations. Standalone
use must support annotations, feedback, revisions, approval, and recovery, not just file viewing.
A temporary loopback server during review is a proposed tradeoff; no permanent service is needed.
The existing desktop IPC can support an optional app interface, but must not be required.

| Option | What it keeps | What it costs |
| --- | --- | --- |
| Keep cached Lavish and call its local CLI | Current review behavior | Lowest maintenance. No proven RAM or speed gain. Avoids relying on a fresh npx resolution, but direct invocation alone does not make the server lighter. |
| Build a small review tool inside this project | The core plan, comment, revise, approve loop | A narrower feature set and new tests. A tenfold disk target is plausible, but unproved until measured. |
| Build full feature parity | All annotation, whiteboard, attachment, export, diagnostic, and host integration behavior | Much larger scope. No sound basis for promising tenfold savings now. |

Recommendation: use the second option only if the user wants to own this review tool. First keep the current Lavish workflow for this plan, as the project requires. Changing the required review tool is a separate product decision.

## Proposed small version

Keep these visible behaviors:

- Open a generated plan in a local browser page.
- Select an element or a text range and add a comment. Include the selected text, a target identifier, and the document revision in the feedback.
- Queue several comments and send them as one batch.
- Store feedback locally. Return it through one CLI wait command that the agent can resume.
- Show the agent's reply and reload a revised plan. Preserve unsent comments and basic review position.
- Let the user end the review. Record approval explicitly against a revision. Ending a session or an empty queue must not mean approval.

A possible implementation uses the existing Node runtime, its built-in HTTP and filesystem APIs, plain browser JavaScript, CSS, local JSON state, and one event stream. No React, Tailwind, Excalidraw, AXI SDK, database, or new agent framework is required for that narrow scope. This is a design proposal, not running code.

Omit from the first version: editable diagram whiteboards, image uploads, automatic layout diagnostics, bundled design libraries and fonts, automatic local-asset export, hosted sharing, global hook installers, plugin registration, and a self-updater. Ordinary HTML, images, and diagrams in the plan can still render through their own local assets. Omitted review features must be named in the approval plan.

Keep local file access limited to the chosen artifact directory. Bind to loopback. Validate Host and mutation origin, bound request sizes, and use a session token. Validate target paths and store feedback atomically. Do not remove access or persistence controls to win a size target. The current compiled server already includes Host checks and request limits. [Existing checks](/Users/alihussain/.npm/_npx/1be68cb99ce3a4fa/node_modules/lavish-axi/dist/cli.mjs:8448)

## Make "10x lighter" testable

For a disk target, define it as at most one tenth of the current full installed dependency tree: 2,440.4 KiB allocated disk, measured on this machine. Count all code and required dependencies of the replacement. Exclude the already installed Node runtime, browser, and user plan assets from both sides. Also report logical bytes to avoid hiding allocation effects.

Measure startup separately: process launch to a ready local endpoint, with the same Node version and repeated warm starts. Measure cold install or package resolution separately if that delay matters. Measure server RSS after idle and after a full review. Measure browser memory separately with the same plan and viewport. Do not claim tenfold improvement in any of these until the comparison passes.

The acceptance test must complete the actual loop: open, annotate element and text, send, receive in CLI, revise, reload, approve the current revision, and end. Test restart recovery, preserved queued feedback, duplicate send handling, and rejection of an approval for an old revision. A small server that merely displays HTML is not a replacement for this loop.

## Check record

- `du -sk` on the package, dependency tree, and cache directory: exit 0.
- `du -ak` on the package: exit 0.
- Python regular-file size count: exit 0.
- Manifest, README, and compiled source inspection: completed.
- Startup, server RAM, browser RAM, replacement size, and feature parity: not measured.
