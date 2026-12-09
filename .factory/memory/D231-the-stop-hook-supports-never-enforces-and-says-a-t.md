### D231 - 2026-12-09 - The stop hook supports, never enforces, and says a thing once

Type: rule

It reminds an agent that stopped with work left, an agent that continues never hears from it, and a stop from network loss or a closed laptop fires no Stop event (session resume is an app concern). It pushes a session that has its own open work, in-progress included, and no running background job; a running job or subagent is a wait, and the hook then shows the user one line, Waiting on <what>, which the agent does not repeat (F047, B030). Any hook output wakes the agent, so each message is keyed to its situation (ticket plus status) and comes again only when the situation changes or on a later stop of the same kind, the spent-budget message shows once, and the defaults of version 35 are in D149.

Supersedes: D010
