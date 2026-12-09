# KanKan connector: listing copy

Status: draft, 2026-12-09. Not submitted anywhere.
Rules applied (both directories): no pricing, no plans, no subscription words, no competitor comparison, no "MCP" in the name, general audience.
Each field below is one `text` block under a heading that states its limit. `check_lengths.py` checks every block against the limit in its heading.

## Shared facts

- Connector URL: `https://relay.getkankan.com/mcp`
- Auth: OAuth 2.1 + PKCE S256, DCR and CIMD; the user signs in with their Apple Account on Apple's page. Scopes `read`, `readwrite`.
- Developer / company: DECEMBER CAPITAL (France). Contact: support@getkankan.com
- Website: https://getkankan.com/
- Docs (setup guide): https://getkankan.com/connect.html
- Privacy policy: https://getkankan.com/privacy.html
- Terms of service: https://getkankan.com/terms.html
- Support: https://getkankan.com/support.html and support@getkankan.com
- Logo: `logo/kankan-logo-1024.png` (square) or `logo/kankan-logo-512.png`

## Claude directory (claude.ai/directory/manage)

### Claude name (max 100)

```text
KanKan
```

### Claude one-liner (max 200)

```text
Read and update your KanKan boards: see what is due today, add and move cards, tick checklists and log progress. Asks you before it deletes or archives anything.
```

### Claude description (max 2000)

```text
KanKan is a personal project manager for iPhone and Mac. Every card can hold its own board, and every card keeps a dated activity log, so you can pick up unfinished work exactly where you left off.

With this connector, Claude works on your real KanKan boards:

- Ask "What do I have to do today?" and get your overdue, due-today, forgotten and coming-up work.
- Find cards, read their notes, checklists and activity log, and see what changed recently.
- Add, edit, move, archive and restore cards. Set due dates and reminders. Tick checklist items and add new ones.
- Add a dated line to a card's activity log, for example "Sent the quote to Anna."
- Arrange boards, columns and tags the way you would in the app.

You stay in control:

- You choose "Read my boards" or "Read and change my boards" when you connect.
- "Ask before deleting or archiving" is on by default. KanKan refuses to delete or archive anything, clear a card's notes, change a board's Done column or finish more than 10 cards at once until Claude confirms the exact effect it showed you. Claude must ask you in the chat first.
- Every change shows in the card's activity log with the assistant's name. Assistants cannot edit or delete log lines, and cannot change your settings.
- You sign in with your Apple Account on Apple's own page. Your boards stay in your own private iCloud. The connector does not save a copy of them.

Setup guide: https://getkankan.com/connect.html
```

### Claude categories (1 to 5)

```text
Productivity
```

Second choice if the portal offers it: "Project management". Pick from the portal's list; do not invent a category.

### Claude use cases (portal free text)

```text
1. Daily planning: "What do I have to do today?" reads overdue, due-today and forgotten work.
2. Capture: "Add a card Call the plumber to my Home board, due Friday 9:00."
3. Progress logging: "Log on the Kitchen card that I ordered the tiles."
4. Review: "What did I finish last week on the Website board?"
5. Clean-up with consent: "Archive the cards in Done on my Home board" (Claude asks first).
```

### Claude data handling (portal answers)

- Data the connector touches: the user's own KanKan content (boards, cards, notes, checklists, tags, due dates, activity log) plus the device's time zone, language, region and 12/24-hour setting.
- First-party data only. No health data, no payment data, no sponsored content, no advertising.
- Read and write. Writes are applied by the user's own device with the app's rules. Destructive actions need the user's yes in the chat by default.
- The relay saves no board content in files or in a database. It handles board content in memory to answer a request; with "Let assistants use iCloud directly" on, it can keep a working copy in memory for up to 30 minutes after the last read. It stores connection records, hashes of tokens and the sealed iCloud web token, and technical logs with masked identifiers (no board content, no tokens). See the privacy policy.

## ChatGPT directory (OpenAI Platform)

### ChatGPT displayName (max 30)

```text
KanKan
```

### ChatGPT shortDescription (max 30)

```text
Your personal project boards
```

### ChatGPT developerName (max 80)

```text
DECEMBER CAPITAL
```

### ChatGPT longDescription (max 4000)

```text
KanKan is a personal project manager for iPhone and Mac. Every card can hold its own board, and every card keeps a dated activity log, so you can pick up unfinished work exactly where you left off.

Connect KanKan to ChatGPT to work on your real boards in plain words.

What you can ask:
- "What do I have to do today?" ChatGPT reads your overdue, due-today, forgotten and coming-up work.
- "Find my dentist card and tell me when it is due."
- "Add a card Buy paint to the To Do column of my Home board."
- "Move Buy paint to Doing and add the checklist items Primer and Brushes."
- "Log on the Kitchen card that I ordered the tiles."
- "What changed on my Website board this week?"

What ChatGPT can do with your permission:
- Read boards, cards, notes, checklists, tags, due dates and activity logs.
- Add, edit, move, archive and restore cards; set due dates and reminders; tick and add checklist items.
- Add dated lines to a card's activity log.
- Arrange boards, columns and tags as you would in the app.

How you stay in control:
- When you connect, you choose "Read my boards" or "Read and change my boards".
- "Ask before deleting or archiving" is on by default. KanKan refuses to delete or archive anything, clear or replace a card's notes, change a board's Done column or finish more than 10 cards at once until ChatGPT confirms the exact effect it showed you. ChatGPT must ask you in the chat first.
- Every change shows in the card's activity log with the assistant's name. Assistants cannot edit or delete log lines and cannot change your KanKan settings.
- You sign in with your Apple Account on Apple's own page. Your boards stay on your devices and in your own private iCloud. The connector does not save a copy of them.

Setup guide: https://getkankan.com/connect.html
```

### ChatGPT starter prompt 1 (max 128)

```text
What do I have to do today in KanKan?
```

### ChatGPT starter prompt 2 (max 128)

```text
Add a card "Call the plumber" to my Home board in KanKan, due Friday at 9:00.
```

### ChatGPT starter prompt 3 (max 128)

```text
What did I log on my KanKan cards this week?
```

### ChatGPT category

Productivity (pick from the portal list).

### ChatGPT URLs

- Website: https://getkankan.com/
- Support: https://getkankan.com/support.html
- Privacy policy: https://getkankan.com/privacy.html
- Terms of service: https://getkankan.com/terms.html
- Demo recording (`demo_recording_url`): **missing**, see `checklist.md`.

## Gemini and Grok

No listing copy needed yet: Gemini's Connected Apps platform is a preview with sign-up, and Grok has no public third-party submission. Reuse the Claude text if a form appears.
