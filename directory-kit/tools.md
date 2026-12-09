# KanKan connector: tool list summary

Source: kankan-connector `Sources/KanKanConnector/ToolSurface.swift` (`RemoteTool.all`), read 2026-12-09.
40 tools. A "Read my boards" connection sees only the 8 read tools. A "Read and change my boards" connection sees all 40.
Every tool has a `title` and the annotations `readOnlyHint`, `destructiveHint` and `openWorldHint: false`.
Read and write are separate tools; there is no catch-all tool.

## Read (8): change nothing, `readOnlyHint: true`

| Tool | Title |
|---|---|
| `get_today` | What needs attention today |
| `list_boards` | List boards |
| `get_board` | Read a board |
| `get_card` | Read a card |
| `find_cards` | Find cards |
| `list_tags` | List tags |
| `get_recent_log` | Recent activity log |
| `get_command_status` | Change status (result of a queued change) |

## Change (26): done at once

Cards: `add_card`, `edit_card`*, `move_card`, `reorder_card`, `archive_card`*, `restore_card`, `override_done`*, `complete_open_items` (asks first when it would finish more than 10 cards).
Checklists: `add_checklist_item`, `edit_checklist_item`*, `set_checklist_item_checked`, `reorder_checklist_item`, `promote_checklist_item`.
Dates: `set_due_date`, `set_reminders`.
Tags: `add_tag_to_card`, `remove_tag_from_card`, `create_tag`, `rename_tag`, `move_tag`.
Log: `add_log_entry` (append only).
Structure: `add_board`, `rename_board`, `add_column`, `rename_column`, `move_column`.

\* `destructiveHint: true` (overwrites or hides content).
Note: with "Ask before deleting or archiving" on (default), the user's device also asks first for `archive_card` and for an `edit_card` that clears or replaces notes (KanKan DESIGN §13 note 105).

## Ask first (6): need the user's yes in the chat, `destructiveHint: true`

| Tool | Title |
|---|---|
| `delete_card` | Delete card |
| `delete_checklist_item` | Delete checklist item |
| `delete_column` | Delete column |
| `delete_board` | Remove a card's sub-board |
| `delete_tag` | Delete tag |
| `set_done_column` | Set Done column |

The first call changes nothing and returns `needs_confirmation` with the exact effect and an `effect_id`. The assistant shows the effect and asks. Only a second call with `confirm: true` and the same `effect_id` (once, within 10 minutes) runs it.

## No tool (by design)

Settings (including "Ask before deleting or archiving"), iCloud sync, purchases, access and tokens, backups, the audit log, editing or deleting log lines.

## Short form for portals

```text
Read: today's work, boards, cards, tags, search, recent activity log. Change: add, edit, move, archive and restore cards; checklists; due dates and reminders; tags; log lines; boards and columns. Ask first: every permanent delete and changing a board's Done column. No access to settings, purchases or the audit log.
```
