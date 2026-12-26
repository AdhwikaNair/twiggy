import { userFromRequest } from "@/lib/auth";
import { usualOrder } from "@/lib/commerce";

export async function GET(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ usual: await usualOrder(user) });
}
