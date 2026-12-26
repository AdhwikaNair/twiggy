import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userFromRequest } from "@/lib/auth";
import { buildServer } from "@/lib/mcp";

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) {
    return Response.json({ error: "Missing or invalid bearer token" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  // Extra restrictions from the caller. They can only narrow what is allowed, never widen it.
  const extra = req.headers.get("x-avoid-allergens")?.split(",").filter(Boolean) ?? [];
  const scoped = { ...user, allergens: [...new Set([...user.allergens, ...extra])] };

  // Stateless: a new server per request, so nothing is shared between users.
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer(scoped).connect(transport);
  return transport.handleRequest(req);
}

const notAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
