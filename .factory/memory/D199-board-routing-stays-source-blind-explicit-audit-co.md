### D199 - 2026-11-25 - Board routing stays source-blind; explicit audit commands inspect on demand

Board routing (./factory next) never hardcodes project judgement or inspects source code; the agent judges. Explicit inspection commands (./factory scout, ./factory size --waste, ./factory verify ids) scan tracked files deterministically when called. Narrows D012 after v59 scout.

Supersedes: D012
