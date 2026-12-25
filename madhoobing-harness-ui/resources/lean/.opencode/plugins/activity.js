import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const { record } = await import(new URL(".harness/activity.mjs", root).href).catch(() => ({}));
function emit(session, event, tool, step, args) {
  record?.(fileURLToPath(root), {
    host: "opencode", session, event, tool, args,
    costUsd: step?.cost, inputTokens: step?.tokens?.input, outputTokens: step?.tokens?.output,
  });
}

const lifecycle = new Map([
  ["session.created", "session-start"], ["session.execution.succeeded", "turn-end"],
  ["session.execution.interrupted", "turn-interrupted"], ["session.execution.failed", "turn-failed"],
  ["session.compaction.ended", "compact"], ["session.step.ended", "usage"],
]);

export default {
  id: "project-activity",

  // OpenCode V2. Subscribe only to the selected events for this plugin's location.
  async setup(ctx) {
    if (!record) return;
    const controller = new AbortController();
    // OpenCode can omit location on execution events. Only accept known local turns.
    const active = new Set();
    function remember(id) {
      active.add(id);
      if (active.size > 512) active.delete(active.values().next().value);
    }
    try {
      await ctx.session.hook("prompt", (e) => { remember(e.sessionID); emit(e.sessionID, "prompt"); });
      await ctx.tool.hook("execute.after", (e) => emit(e.sessionID, e.status === "error" ? "tool-failed" : "tool-complete", e.tool, null, e.args));
      const stream = ctx.event.subscribe({ types: [...lifecycle.keys()], signal: controller.signal });
      void (async () => {
        for await (const e of stream) {
          if (controller.signal.aborted) break;
          const id = e.data?.sessionID;
          if (!id) continue;
          const event = lifecycle.get(e.type);
          if (!event) continue;
          if (e.location ? e.location.directory !== ctx.location.directory : !active.has(id)) continue;
          if (event === "usage") remember(id);
          if (event.startsWith("turn-")) active.delete(id);
          emit(id, event, undefined, event === "usage" ? e.data : null);
        }
      })().catch(() => {});
    } catch {}
    return () => controller.abort();
  },

  // OpenCode V1. A step can be published more than once as the message is updated.
  async server() {
    const seen = new Set();
    return {
      "chat.message": async (e) => emit(e.sessionID, "prompt"),
      "tool.execute.after": async (e) => emit(e.sessionID, "tool-complete", e.tool, null, e.args),
      async event({ event: { type, properties: p } }) {
        if (type === "session.created") emit(p.info.id, "session-start");
        if (type === "session.idle") emit(p.sessionID, "turn-end");
        if (type === "session.compacted") emit(p.sessionID, "compact");
        const part = p?.part;
        if (type !== "message.part.updated" || part?.type !== "step-finish" || seen.has(part.id)) return;
        seen.add(part.id);
        if (seen.size > 256) seen.delete(seen.values().next().value);
        emit(part.sessionID, "usage", undefined, part);
      },
    };
  },
};
