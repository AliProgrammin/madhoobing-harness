# Tool setup

Check what the current runtime already provides. Use an existing connected tool before adding
a second integration. No account is required for company setup or local planning.

## Firecrawl

Use the [official onboarding guide](https://docs.firecrawl.dev/ai-onboarding) and its
[CLI](https://github.com/firecrawl/cli) skills for research, search, scrape, and crawl tasks.
The separate [build skills](https://github.com/firecrawl/skills) serve application integration.

1. Confirm the required operation and whether the current runtime already exposes it.
2. Check the current official CLI setup instructions. Its browser login flow can connect the account.
3. For direct API use, let the user supply a dashboard key through the runtime's secret mechanism.
4. Run the official status check. With access and task scope, test one small public page and inspect the output.
5. Record the access method and result in company context without the key or scraped private content.

Official docs also describe limited keyless access and registration for supported agent platforms.
Do not assume those paths cover every endpoint or that a generic OAuth flow exists in every runtime.
Use the current official instructions for the selected connection. Keep query volume within the agreed scope.

## Higgsfield

Use the [official integration page](https://higgsfield.ai/mcp) to find the current CLI or MCP
setup for the user's runtime. Reuse the official client and skills. Let the user complete account
sign-in. Check status before requesting generation.

The account-connected plugin path uses Higgsfield credits without a separately supplied API key.
Direct [Cloud API access](https://docs.higgsfield.ai/docs/quickstart) uses its own credentials.
A browser login or subscription does not prove that the API is available.

For API integration, let the user configure the key ID and secret outside project files. Follow
the official client for submission and status polling. Keep the job handle until completion or
a recorded failure. Retrieve the final asset into the campaign folder and record provenance.

Before generation, confirm the requested model, output size, number of variants, and allowed
credit use. A connection test must not silently spend generation credits. If access is missing,
finish the brief and record the dependency. Use a substitute provider only within agreed scope
and record the actual provider and model. Never label a substitute output as a Higgsfield result.

## Other providers

Use the official integration for analytics, CRM, email, social, advertising, or design tools.
Record the account and accessible functions separately from authorized actions. Prefer read-only
checks before live changes. A successful login does not authorize publishing, messages, or spending.

Keep keys, tokens, cookies, and passwords out of memory, tickets, source records, and chat output.
Use the runtime secret mechanism or provider login. Record only connection names and status.
