# Directory kit: KanKan connector listings

Listing assets for AI assistant directories (Claude, ChatGPT, later Gemini and Grok).
This folder is **not part of the website**: `_config.yml` excludes it from GitHub Pages, and no page links to it.

Source for the directory rules: KanKan repo `docs/research/CONNECTOR-DIRECTORIES.md` (researched 2026-12-09).
Source for tool names: kankan-connector `Sources/KanKanConnector/ToolSurface.swift` (`RemoteTool.all`).

| File | What |
|---|---|
| `listing.md` | Name, short and long descriptions for Claude and ChatGPT (character counts checked), categories, starter prompts, URLs, portal answers |
| `tools.md` | Tool list summary (40 tools: 8 read, 26 change, 6 ask-first) |
| `test-cases.md` | ChatGPT review evidence: 5 positive and 3 negative test cases |
| `checklist.md` | What each directory needs vs what we have |
| `logo/` | Logo set from the existing app icon (`KanKan/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png`). No new art. |

## Logo files

| File | Size | Notes |
|---|---|---|
| `logo/kankan-logo-1024.png` | 1024 x 1024 | Square, full bleed, no transparency. Exact copy of AppIcon-1024. Use this by default. |
| `logo/kankan-logo-512.png` | 512 x 512 | Same, scaled. |
| `logo/kankan-logo-256.png`, `-128`, `-64`, `-48` | as named | Same, scaled. 48 is the ChatGPT minimum. |
| `logo/kankan-logo-rounded-1024.png`, `-512` | as named | Same icon with the iOS-style corner mask (superellipse n = 5, as `kankan-users-media/source/icon_card.py`), transparent corners. Use only where the directory does not round icons itself. |

Dark variant: the icon already has a dark teal background, so the same file works on light and dark pages. There is no separate dark art, and we made none.

## Keep in sync

- If the tool list in the relay changes, update `tools.md` and `test-cases.md`.
- If the connector ships in the App Store version, update `checklist.md` and the availability line in `connect.html`.
- Character limits: run `python3 directory-kit/check_lengths.py` after an edit to `listing.md`.
