# Claude integration (MCP)

Carrot Tracker is an [MCP](https://modelcontextprotocol.io) server, so Claude
can read and manage a tracker directly: "What did I spend on food in
November?", "Add 23,40 € Billa from today", "Cancel my Spotify subscription
from January", "Turn this Netflix payment into a monthly subscription".

## Connect

Settings → **Integrations** → **Connect Claude (MCP)** → name a token → **Create
token**. The secret is shown once, with ready-to-paste setup for:

- **Claude Code**

  ```
  claude mcp add --transport http carrot-tracker https://<domain>/api/mcp \
    --header "Authorization: Bearer ct_..."
  ```

- **claude.ai / Claude Desktop** → Settings → Connectors → _Add custom
  connector_, URL `https://<domain>/api/mcp/ct_...`. That URL contains the
  token, so treat it like a password.

A token acts as you, in the tracker that was active when you created it.
Revoke it from the same screen; it stops working immediately.

## Tools

| Tool                       | What it does                                                      |
| -------------------------- | ----------------------------------------------------------------- |
| `get_overview`             | Income, expenses, balance, transfers and top categories           |
| `get_spending_by_category` | Expenses per category with share of total                         |
| `get_category_details`     | One category's bookings largest first, top accounts and merchants |
| `list_transactions`        | Search by date, type, category, account, text                     |
| `add_transaction`          | Record an expense or income; category picked automatically        |
| `update_transaction`       | Edit; for recurring rows `scope` = single / future / all          |
| `delete_transaction`       | Delete (with the same scopes)                                     |
| `list_categories`          | The tracker's categories                                          |
| `create_category`          | Add a custom category                                             |
| `list_accounts`            | The tracker's accounts                                            |
| `list_recurring`           | Subscriptions and recurring payments, plus approx. monthly cost   |
| `create_recurring`         | New subscription / recurring income                               |
| `update_recurring`         | Edit or cancel (set `endDate`) a series and its occurrences       |
| `delete_recurring`         | Remove a series (keeps its past transactions by default)          |
| `convert_to_recurring`     | Turn a payment into a series and attach earlier look-alikes       |
| `list_trips`               | Trips                                                             |
| `assign_to_trip`           | Add or remove transactions on a trip                              |
| `list_budgets`             | Budgets with what is spent and left in the current period         |
| `get_budget_details`       | One budget and the transactions that count for it                 |
| `create_budget`            | New monthly, yearly or date range budget                          |
| `update_budget`            | Edit a budget                                                     |
| `delete_budget`            | Delete a budget (keeps its transactions)                          |
| `assign_to_budget`         | Count transactions in a budget or take them out                   |
| `list_bank_connections`    | Connected banks, consent expiry, which account each imports into  |
| `sync_bank_accounts`       | Pull new bookings from the banks now                              |

Every tool runs through the same services as the web UI, so totals match the
dashboard (transfers between own accounts excluded) and recurring edits split,
prune and re-materialize series exactly as they do there.

## How it works

- `src/server/mcp/protocol.ts` is a small, stateless implementation of the
  Streamable HTTP transport: each POST carries a JSON-RPC message and gets a
  JSON answer. Carrot Tracker only offers tools, so sessions and event streams
  are not needed, and the official SDK (which brings Express and Hono) is not
  either.
- `src/server/mcp/endpoint.ts` authenticates the token. Only its SHA-256 is
  stored (`api_tokens.token_hash`). A valid token yields a PocketBase client
  impersonating its owner, so collection rules apply as for their own
  requests, and membership of the token's tracker is re-checked every call.
- Tool definitions live in `src/server/mcp/tools.ts` and `bankTools.ts`, with
  zod schemas that double as the JSON Schema clients see.
