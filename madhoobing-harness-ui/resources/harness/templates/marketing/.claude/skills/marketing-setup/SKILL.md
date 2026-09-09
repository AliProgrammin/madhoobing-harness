---
name: marketing-setup
description: Guide initial company setup or revise marketing context through research and grilling. Use before company-specific work when required context is missing.
harness: true
menu: company setup through research and grilling
order: 1
---

# Marketing setup

Start with what exists. Read the memory Index and `.agents/product-marketing.md` if present.
Inspect only the brand documents, plans, website pages, and other material the user puts in scope.
Do not require a plan, brand kit, or account. A conversation is enough to start.

Use the installed `product-marketing` skill as the context model. Use `grill` to research facts
and collect missing decisions. Present a short draft from the evidence, then ask the user
to correct it. Ask only questions that change the requested work. Do not require every field
for a small task or treat an unknown value as zero.

Cover the relevant setup fields:

- Business model, products or services, market, geography, languages, and audience.
- Customer needs, alternatives, positioning, approved claims, and evidence for those claims.
- Brand voice, names, visual rules, asset rights, and language review needs.
- Goals, current measures, measurement sources, and reporting periods.
- Current and planned activities, online and offline channels, team capacity, and suppliers.
- Budget amount, currency, period, tax treatment, spending authority, and existing commitments.
- Owners, review needs, external actions permitted, account access, and stop conditions.

Skip business-model sections that do not apply. Do not infer software subscriptions, venture
funding, a telecom brand, or any channel from the template. Mark unknown facts as unknown and
name the evidence needed. Do not invent targets, testimonials, claims, customers, or metrics.

Save confirmed company context to `.agents/product-marketing.md` using the upstream headings.
Add sections for markets and languages, operations, access, and open questions as needed.
Use `factory memory add` for durable decisions and reasons. Do not create a second
decision log. Store only connection names and status, never keys or logins.

Review the context with the user in chat. Once agreed, use `marketing-work` to select activities
and turn the requested outcome into factory tickets. Do not turn the whole library
into a backlog. For an existing project, retain its confirmed context and revise only affected fields.

Done when the user confirms the context needed for the first outcome, the context is saved,
and the next task has an owner, a deliverable, and an observable check. Unneeded setup can wait.
