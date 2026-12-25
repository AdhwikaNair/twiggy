import { randomUUID } from "node:crypto";
import { createUser, issueToken, profileSchema } from "@/lib/auth";

export async function POST(req: Request) {
  const body = profileSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues }, { status: 400 });
  try {
    const user = await createUser(`eval-${randomUUID()}@eval.local`, randomUUID(), body.data);
    return Response.json({ token: await issueToken(user.id) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Could not create user. Check city and allergens" }, { status: 400 });
  }
}
