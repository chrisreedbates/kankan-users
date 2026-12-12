# ai-1: proof that every visible string matches KanKan 1.1.1 (no-token state)

Image: `img/guide/ai-1.webp`, made from `kankan-users-media/mac-screens/raw/06-agent-access.png` (Oct 2026), crop `[1000, 986, 1880, 1660]`.
Code: tag `v1.1.1-build` (commit 4408f0b76d426527126fe8318339f5af48c8b8ea), read with `git show` (no checkout).
File A = `KanKan/Views/Settings/AgentAccessSection.swift`.

| Visible in the crop | 1.1.1 source | Same? |
|---|---|---|
| Endpoint | A:25 `LabeledContent("Endpoint", …)` | yes |
| http://127.0.0.1:4741/mcp | A:25 → `KanKan/Services/Agents/MCPServer.swift:10` `defaultPort: UInt16 = 4741` and `:15-16` `"http://127.0.0.1:\(port)/mcp"` | yes (default port) |
| › How to connect (collapsed) | A:27 `DisclosureGroup("How to connect")` | yes |
| Name / My assistant | A:34 `TextField("Name", …)`, A:15 `@State private var name = "My assistant"` | yes |
| Scope / Read-only | A:35 `Picker("Scope", …)`, A:36 `Text("Read-only")`, A:16 default `scope = .read` | yes |
| Create Access Token… | A:39 `Button("Create Access Token…")` | yes |
| Evidence log / 0 / 350 | A:92 `LabeledContent("Evidence log", value: evidenceFillText)`, A:133 `"\(fill.used) / \(fill.cap)\(suffix)"` (suffix empty below 80 %), `KanKan/Services/BoardService.swift:3444` `auditProtectedCap = 350` | yes |
| Export & Clear Agent Audit Log… | A:93 `Button("Export & Clear Agent Audit Log…")` | yes |
| Footer "Connect an MCP client on this Mac using the endpoint above and a Bearer token. Keep KanKan running. Choose Read & write to let an assistant add tasks, edit them, and set due dates." | A:109-111 | yes |

Rows that 1.1.1 shows only when a token or a rejection exists, and that are therefore absent in the no-token state (and absent in the capture): the minted token with Copy/Done (A:42-53, only while `mintedToken` is set), the token list with Revoke and "Ask before risky actions" (A:57-77, `ForEach(grants)`), "Last rejected" (A:81-87, only `if let rejection`). Nothing else is between "Create Access Token…" and "Evidence log" in 1.1.1.

Left out of the crop on purpose:
- **Server row** (A:24). The capture says "Not running" (A:120, `.stopped`), because it used a throwaway store. On a real Mac with no token, 1.1.1 says "Idle — no grants yet" (A:121; `KanKan/Services/Agents/AgentServerController.swift:64` `state = usesRealUserStore ? .idleNoGrants : .stopped`). So this row does not match the no-token state of a real user and is cropped off. The crop starts at the Endpoint row.
- **Section header "Agent Access"** (A:107). It is above the Server row, so it is cropped off with it.
- **The old Support section** above the header (capture older than Rate KanKan / Show Welcome Tour). Not in the crop.
