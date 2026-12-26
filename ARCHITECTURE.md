# Architecture

One Next.js app on Vercel, with Postgres on Neon.

```mermaid
flowchart LR
  U[Browser] --> G["/api/chat (Genie)"]
  G --> L[LLM: Groq or OpenRouter]
  G -->|MCP client, user token| M["/mcp"]
  X[Claude, Cursor, Inspector] --> M
  M --> S[Commerce service]
  U --> C["/api/cart, /api/usual"] --> S
  U --> T["/api/orders/:id/stream (SSE)"] --> S
  S --> R[Guardrails]
  S --> D[(Postgres)]
```

The commerce API is a service layer (`src/lib/commerce.ts`) exposed through MCP, plus HTTP routes for auth, the cart, the usual order and live status. Genie places orders only through MCP.

## Data model

```mermaid
erDiagram
  users ||--o{ cart_items : has
  users ||--o{ confirmations : requests
  users ||--o{ orders : places
  restaurants ||--o{ dishes : serves
  dishes ||--o{ cart_items : in
  restaurants ||--o{ orders : receives
  confirmations ||--o| orders : authorises
```

## Safety design

- **Diet and allergens** are checked in code on search, add to cart, preview and place.
- **Confirmation id**: stored server-side, tied to one user and to a hash of items, prices and address. It expires in 5 minutes and is claimed with a single conditional update, so it works once.
- **Genie "yes" gate**: `place_order` is blocked unless the previous reply previewed that id and the latest user message is a clear yes. External MCP clients are responsible for asking their own user.
- **Allergens stated in chat**: Genie extracts common English, Hinglish and Hindi phrasings in code and sends them to `/mcp` in a header. The header can only add restrictions.
- **Above ₹2,000**: `place_order` also needs `acknowledge_high_value`.
- **Injected text**: restaurant descriptions are never returned by any tool. The delivery address comes only from the profile; no tool accepts one.

## Saving model calls

- A clear "yes" to a preview below ₹2,000 places the order through MCP with no model call.
- A successful preview ends the turn; the UI draws the preview card.
- At most 5 model steps per message, and the last one cannot call tools.
- Old tool results are dropped from the history.

## Extras

- **Preference memory**: the most-ordered dish from non-cancelled orders, offered only if it is still safe and open. No separate table.
- **Live tracking**: server-sent events push each status change to the chat.
- **Voice and Hinglish**: the browser's speech APIs, with an EN / Hindi switch. The reply language is chosen in code.

## Ask or act

The agent asks one question when there is no dish, cuisine or meal to act on, or an edit has nothing to apply to. Otherwise it searches. It always asks before ordering.

## Trade-offs

| Choice | Why | Cost |
|---|---|---|
| One app, not separate services | One deployment in two days | API, MCP and UI scale together |
| Stateless MCP | Fits serverless; nothing shared between users | No server push |
| Status derived from timestamps | No background worker | Simulated only |
| Neon HTTP driver, no interactive transaction | Simple on serverless | If saving an order fails, the confirmation is used up and the user previews again |
| Small search results | Saves tokens | Fewer options per search |
| Chat history sent by the browser | No chat tables | A user could edit their own history; the server still validates the confirmation id |