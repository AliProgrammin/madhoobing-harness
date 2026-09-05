// OpenCode's adapter for the stop decision. OpenCode has no Stop hook: a turn that ends raises
// `session.idle`, and a plugin may answer it by sending the session a new prompt. So on this
// host a push is a new turn rather than a blocked stop - the agent starts fresh with the
// engine's reason as its instruction. Everything about the board lives in
// .factory/hooks/engine.mjs; this file only reads OpenCode's events and writes its prompts.
//
// OpenCode caps nothing here, so the engine's continuation budget is the only guard between
// a working loop and an agent that never hands control back.
import path from "node:path";
import { pathToFileURL } from "node:url";

const MAX_CONTINUATIONS = 6;

// Did this session run `next` or move a ticket? OpenCode keeps a session's messages, and a
// command the agent ran is a tool part with the command in its input. Only those count -
// never message text, which quotes the same words.
const WORK = /(?:factory|cli)(?:\.mjs)?["']? +(next|ticket +move)/;

export const KeepGoing = async ({ client, directory }) => {
  const { decide } = await import(pathToFileURL(path.join(directory, ".factory", "hooks", "engine.mjs")).href);
  // Sessions this plugin has prompted and not yet seen idle again: the next idle of such a
  // session is the continuation the engine asked for. That idle arrives before the prompt
  // call itself returns, so nothing here waits on the call - the event is the signal.
  const pushed = new Set();

  return {
    event: async ({ event }) => {
      if (event.type !== "session.idle") return;
      const id = event.properties?.sessionID;
      if (!id) return;

      // Never hold a subagent open: a child session has a parent, and its parent is the one
      // that answers for the board.
      const session = await client.session.get({ path: { id } });
      if (!session?.data || session.data.parentID) return;

      const messages = (await client.session.messages({ path: { id } }))?.data || [];
      const tookWork = messages.some((m) =>
        (m.parts || []).some((p) => p.type === "tool" && WORK.test(String(p.state?.input?.command || ""))),
      );

      const inContinuation = pushed.delete(id);
      const decision = decide({
        inContinuation,
        isSubagent: false,
        sessionId: id,
        cwd: session.data.directory || directory,
        tookWork,
        // OpenCode reports no background jobs to a plugin, so the engine never sees one here.
        backgroundBusy: false,
        maxContinuations: MAX_CONTINUATIONS,
      });
      if (decision.kind === "allow") return;

      pushed.add(id);
      await client.session.prompt({
        path: { id },
        body: { parts: [{ type: "text", text: decision.kind === "push" ? decision.reason : decision.text }] },
      });
    },
  };
};
