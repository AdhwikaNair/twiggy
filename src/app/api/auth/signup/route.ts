import { z } from "zod";
import { createUser, issueToken, profileSchema } from "@/lib/auth";

const schema = profileSchema.extend({ email: z.email(), password: z.string().min(8).max(72) });

export async function POST(req: Request) {
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues }, { status: 400 });
  const { email, password, ...profile } = body.data;
  try {
    const user = await createUser(email, password, profile);
    return Response.json({ token: await issueToken(user.id) }, { status: 201 });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Could not sign up. The email may be taken, or the city or allergen is unsupported" }, { status: 400 });
  }
}
