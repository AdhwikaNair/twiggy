import { z } from "zod";
import { checkLogin, issueToken } from "@/lib/auth";

const schema = z.object({ email: z.string(), password: z.string() });

export async function POST(req: Request) {
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Email and password required" }, { status: 400 });
  const user = await checkLogin(body.data.email, body.data.password);
  if (!user) return Response.json({ error: "Wrong email or password" }, { status: 401 });
  return Response.json({ token: await issueToken(user.id) });
}
