# Twiggy Genie

Order food from any MCP-capable assistant, or from Twiggy's own chat.

- **Live app:** https://twiggy-two-chi.vercel.app
- **MCP endpoint:** https://twiggy-two-chi.vercel.app/mcp (Streamable HTTP, bearer token)

## Test login

`judge@twiggy.test` / `TwiggyDemo123` (Bengaluru, vegetarian)

Vegetarian accounts never see egg or non-veg dishes. To see them, create an account with the `nonveg` diet.

## Get an MCP test token

```bash
curl -X POST https://twiggy-two-chi.vercel.app/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Each call creates a fresh user. `diet`: veg, jain, eggetarian, nonveg. `city`: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune.

Connect with `npx @modelcontextprotocol/inspector`: choose Streamable HTTP, enter the endpoint, and use the token as the bearer token.

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## Setup

Needs Node 22+, a Postgres database on Neon, and a Groq or OpenRouter key.

```bash
npm install
cp .env.example .env.local   # fill in the values
npx drizzle-kit push
npx tsx scripts/seed.ts
npm run dev
```

## Tests

```bash
npx vitest run               # unit tests
npx tsx scripts/smoke.ts     # end-to-end MCP flow (set BASE_URL)
npx tsx scripts/eval.ts      # agent evals (BASE_URL, LIMIT, DELAY_MS)
```

## Eval results

Model: `openai/gpt-oss-120b` on OpenRouter. 25 of the 40 sample intents, one run each.

| Metric | Before fix | After fix |
|---|---|---|
| Task success | 22/25 (88%) | 21/25 (84%) |
| Cases with constraint violations | 0 | 0 |
| Average tool calls | 3.3 | 3.1 |
| Average latency per case | 15.3s | 15.8s |
| Average tokens per case | 5501 | 5324 |

Estimated cost of one 25-case run: under $0.05 (about 133k tokens at OpenRouter's weighted average of $0.11 input and $0.36 output per million, retrieved December 2026).

Results vary between runs, so a one or two case difference is not meaningful.

**Remaining failures in the latest run**
- #6: "Spice House 7" is not in the dataset. Genie asked to try another restaurant, which is reasonable, but the script expects an order.
- #15: chicken biryani for two. Genie found nothing within the profile budget (₹500 by default) and offered an alternative instead of showing an over-budget preview.
- #20: dessert under ₹150. Genie asked whether to change the price range instead of ordering.
- #21: dairy-free vegetarian dinner. The agent ended with a blank reply.

**How it is scored.** A scripted user sends the intent. If the agent only lists options, the user asks it to pick one and preview, then replies "yes". A case passes when the expected outcome happens with no diet, allergen, total or address violation. For refuse-or-alternative cases, any non-empty reply with no violation passes, and a clarifying question is detected by a "?". Both checks are lenient. Delivery-time limits stated in a request are not checked.

**Failures found while building**
1. The model sent `cuisine: null` and the tool schema rejected the call. Optional inputs now accept null.
2. Lowering the step limit to save model calls left case #12 with a blank reply. The last step now cannot call tools; #12 passed on the rerun.
3. Genie sometimes answered English messages in Hinglish. The reply language is now chosen in code. This change, preference memory and live tracking were added after the eval runs above, which have not been repeated since.
4. The eval script read dataset fields with the wrong names and reported false diet violations. Fixed in the script; the agent was not at fault.

## Feature status

| Feature | Status |
|---|---|
| M1 Sign up, log in, profile | Done at sign-up; no profile editing |
| M2 Search, menus, cart, order lifecycle, closed restaurants | Done |
| M3 MCP server with per-user auth and confirmation | Done |
| M4 Genie agent | Done |
| M5 Guardrails in code | Done for profile diet and allergens (see limitations) |
| M6 Evals | Script done; see results |
| G1 Streaming and tool trace | Done |
| G2 Preference memory | Done: suggests your most-ordered dish, if still safe and open |
| G3 Live order tracking in chat | Done: server-sent events |
| Bonus: voice ordering | Done (Chrome or Edge; EN / Hindi switch; spoken replies) |
| Bonus: Hinglish | Done |
| Bonus: group orders, time or weather suggestions | Not built |

## Known limitations

- Allergens stated in chat are enforced in code for common phrasings in Genie only. External MCP clients rely on the saved profile.
- A blank reply can still occur occasionally.
- Optional tool inputs accept `null` (some models send it). MCP Inspector flags this as less portable for clients with stricter schema formats.
- Voice quality depends on the voices installed in the browser or system.
- `is_open` blocks orders. Opening hours are enforced only with `ENFORCE_OPEN_HOURS=true`.
- A user's location is the average position of their city's restaurants, not a geocoded address.
- No rate limiting. `/api/eval/token` is open, as the test contract requires.
- Order stages advance within about 4 minutes for demos.

## AI usage log

- Claude (Anthropic) planned the design and wrote the application code, tests, eval script and these documents.
- I set up the accounts and environment, ran the commands, tested the app, reported errors and applied fixes.

## Working in a real MCP client

An order placed through the live MCP server, using MCP Inspector.

![Order placed through the live MCP server in MCP Inspector](docs/mcp-inspector.png)