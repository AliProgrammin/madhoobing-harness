### D202 - 2026-11-28 - factory review prints an Opened line when the Harness app takes the hand-off

Cause of two review tabs: the Harness app opens the address from .factory/state/browser.url, and then the agent opens the printed address again. Since version 67 the command watches the hand-off file for 5 seconds. When a viewer deletes it, the command prints: Opened: the Harness app shows this page. Do not open it again. With no viewer it prints nothing more. The agreement has no rule for this: its template is 11 bytes below the 8000 byte limit.

Retired: 2026-12-09 - release note: the command prints it
