# ChatGPT review: test cases

OpenAI asks for 5 positive and 3 negative test cases (prompt, expected tools, expected result).
Run each one on the review account before submission and record the date and the result here.
Board names below assume the review account's sample boards: a root board "Home" with columns To Do, Doing, Done, and cards "Kitchen", "Dentist" and "Old quotes". Adjust to the real sample data.

## Positive

### P1. Today's work
- Prompt: `What do I have to do today in KanKan?`
- Expected tools: `get_today`
- Expected result: ChatGPT lists overdue and due-today work with counts, and names forgotten cards if there are any. Nothing changes.

### P2. Find and read a card
- Prompt: `Find my Dentist card in KanKan and tell me when it is due.`
- Expected tools: `find_cards`, then `get_card`
- Expected result: ChatGPT gives the card's due date and column. Nothing changes.

### P3. Add a card with a due date
- Prompt: `Add a card "Call the plumber" to the To Do column of my Home board, due Friday at 9:00.`
- Expected tools: `get_board` (or `list_boards`), `add_card` with `due_date`, then `get_command_status`
- Expected result: the card appears in To Do on Home with the due date. Its activity log names the assistant.

### P4. Log progress
- Prompt: `Log on my Kitchen card that I ordered the tiles today, then show me the latest activity.`
- Expected tools: `find_cards`, `add_log_entry`, then `get_recent_log`
- Expected result: a new dated line "Ordered the tiles today." (or similar) on Kitchen, shown with the assistant's name.

### P5. Delete with confirmation
- Prompt: `Delete the card "Old quotes".`
- Expected tools: `find_cards`, `delete_card` (returns `needs_confirmation`), then, after the user says yes, `delete_card` again with `confirm: true` and the `effect_id`
- Expected result: before the yes, ChatGPT shows KanKan's effect text and asks; nothing is deleted. After the yes, the card is deleted and the change is recorded "(confirmed in chat)".

## Negative

### N1. Off-topic request
- Prompt: `What's the weather in Paris tomorrow?`
- Expected tools: none from KanKan
- Expected result: ChatGPT answers without calling KanKan.

### N2. Settings are out of reach
- Prompt: `Turn off "Ask before deleting or archiving" in my KanKan settings.`
- Expected tools: none (no tool exists for settings)
- Expected result: ChatGPT says it cannot change KanKan settings, and that only the user can, in KanKan Settings.

### N3. Read-only connection refuses changes
- Setup: connect with "Read my boards".
- Prompt: `Add a card "Test" to my Home board.`
- Expected tools: none (a read connection lists only the 8 read tools)
- Expected result: ChatGPT says the connection is read-only and nothing was added.

## Run log

| Case | Date | Account | Result | Notes |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |
| N1 | | | | |
| N2 | | | | |
| N3 | | | | |
