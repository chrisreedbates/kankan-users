# Directory checklist: what each directory needs vs what we have

Updated 2026-12-09. Source: KanKan `docs/research/CONNECTOR-DIRECTORIES.md`.
Legend: [x] have, [ ] missing, [~] partly / to check.

## Blocks every directory

- [ ] **Users can get the connector.** Today it works only in the KanKan connector TestFlight build (internal testing). A public listing sends users to a feature they cannot turn on. List after the App Store version ships the connector, or ask each directory whether a listing can point to a beta.
- [ ] **Privacy policy covers the connector.** `privacy.html` (2026-11-16) says assistants "cannot connect from your iPhone or from the internet" and that Agent Access "sends nothing to DECEMBER CAPITAL or to any server". The relay contradicts both. Add a connector section (data categories, purposes, recipients incl. Hetzner, retention, user controls) before any submission. Claude and ChatGPT both reject an incomplete policy.
- [x] Terms of service: `terms.html` (this PR, needs Chris's legal review).
- [x] Public setup docs: `connect.html` (this PR).

## Claude (claude.ai/directory/manage)

- [x] Paid Claude plan to submit (Chris's account)
- [x] Remote HTTPS server, OAuth 2.1 + PKCE S256, DCR and CIMD
- [x] Redirect `https://claude.ai/api/mcp/auth_callback` on the relay allowlist (`deploy/relay.env.example`)
- [ ] Claude Code loopback redirects (`http://localhost/callback`, `http://127.0.0.1/callback`): not supported by the relay (README "Not supported"). Optional; say so in the listing if asked.
- [x] Tool titles and `readOnlyHint` / `destructiveHint` on every tool; names <= 64 chars; read and write separate
- [~] Tool descriptions free of injection-like wording: review once more before submission
- [x] Listing copy: `listing.md` (name, one-liner 161/200, description 1413/2000, category, use cases, data handling)
- [x] Icon: `logo/kankan-logo-1024.png` (no size given by Anthropic)
- [x] Docs URL, privacy URL, support contact
- [ ] "Test & launch" step: run every tool once on a test account and tick it in the portal
- [ ] 7 policy acknowledgments in the portal (Chris)
- [~] Test account only if Anthropic escalates to Verified (they ask by email)

## ChatGPT (OpenAI Platform)

- [ ] OpenAI Platform organization with **identity verification** for the publishing name (DECEMBER CAPITAL as business, or Chris as individual). Start early; it can block.
- [ ] Global project (not EU data residency)
- [ ] Domain verification file `https://relay.getkankan.com/.well-known/openai-apps-challenge` (on the relay host, not on this site)
- [x] Redirect `https://chatgpt.com/connector_platform_oauth_redirect` on the allowlist; RFC 9207 `iss` advertised
- [~] `iss` on every auth response including errors; `securitySchemes` per tool and `_meta["mcp/www_authenticate"]`: check (relay-auth-audit)
- [x] `readOnlyHint`, `destructiveHint`, `openWorldHint` explicit on every tool
- [x] displayName 6/30, shortDescription 28/30, longDescription 1752/4000, developerName 16/80, 3 starter prompts
- [x] Logo (square PNG, >= 48 px): `logo/kankan-logo-512.png` or `-1024`
- [x] Four URLs: website, support, privacy, terms
- [x] 5 positive + 3 negative test cases: `test-cases.md` (not run yet)
- [ ] **Reviewer demo account**: no MFA, no email/SMS code, no sign-up, sample boards, works for weeks. Sign in with Apple only cannot meet this (Apple blocks test accounts). Needs a relay-side demo login for reviewers, and OpenAI's OK for it.
- [ ] Video walkthrough URL (`demo_recording_url`)
- [x] No pricing words, no "MCP" in the name (`check_lengths.py` checks)

## Gemini

- [ ] **Gemini's OAuth redirect URI is not on the relay allowlist** (`KANKAN_RELAY_ALLOWED_REDIRECT_URIS` lists Claude, Grok and ChatGPT only). Find Google's redirect URI and add it, or custom apps in Gemini cannot connect.
- [ ] Sign up for the Connected Apps preview (developers.google.com/connected-apps)
- [x] User how-to in `connect.html` (US only, personal accounts, 18+)

## Grok

- [x] Redirects `https://grok.com/connectors-oauth-exchange-code/` and `https://console.x.ai/connectors-oauth-exchange-code/` on the allowlist
- [x] User how-to in `connect.html`
- [ ] Ask xAI how a third party gets into the connector catalog

## Tested end to end (connect + read)

- [x] Claude (claude.ai), 2026-12-05
- [ ] ChatGPT
- [ ] Gemini
- [ ] Grok

When one passes, change its "Status" line in `connect.html`.
