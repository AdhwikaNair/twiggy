import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  const res = await fetch(`${base}/api/eval/token`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }),
  });
  if (!res.ok) throw new Error(`token: ${res.status} ${await res.text()}`);
  const { token } = await res.json();
  const client = new Client({ name: "smoke", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }));
  const tools = await client.listTools();
  console.log("tools:", tools.tools.map((t) => t.name).join(", "));

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r: any = await client.callTool({ name, arguments: args });
    console.log(name, r.isError ? "REFUSED:" : "OK", r.content[0].text.slice(0, 160));
    return r.structuredContent;
  };

  const found = await call("search_restaurants", { max_price: 300 });
  await call("place_order", { confirmation_id: "made-up" }); // must be refused
  await call("add_to_cart", { dish_id: found.restaurants[0].dishes[0].dish_id });
  await call("view_cart");
  const preview = await call("preview_order");
  const order = await call("place_order", { confirmation_id: preview.confirmation_id });
  await call("place_order", { confirmation_id: preview.confirmation_id }); // must be refused
  await call("track_order", { order_id: order.order_id });
  await call("cancel_order", { order_id: order.order_id });
  await client.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
