import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { db } from "@/db";
import { restaurants, users } from "@/db/schema";
import { normalizeAllergens } from "./guardrails";

export type User = typeof users.$inferSelect;

export const profileSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string(),
  budget: z.number().int().positive().default(500),
  address: z.string().max(300).optional(),
});

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
}

export function issueToken(userId: string) {
  return new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject(userId)
    .setIssuedAt().setExpirationTime("7d").sign(secret());
}

export async function userFromRequest(req: Request): Promise<User | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  const key = secret();
  let id: string;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    id = payload.sub!;
  } catch {
    return null;
  }
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user ?? null;
}

export async function createUser(email: string, password: string, input: z.infer<typeof profileSchema>) {
  const allergens = normalizeAllergens(input.allergens);
  const all = await db.select().from(restaurants);
  const inCity = all.filter((r) => r.city.toLowerCase() === input.city.trim().toLowerCase());
  if (!inCity.length) throw new Error(`We don't deliver in ${input.city}`);
  const mean = (k: "lat" | "lng") => inCity.reduce((sum, r) => sum + r[k], 0) / inCity.length;
  const [user] = await db.insert(users).values({
    email: email.toLowerCase(),
    passwordHash: await bcrypt.hash(password, 10),
    diet: input.diet, allergens, budget: input.budget,
    city: inCity[0].city,
    address: input.address || `Default address, ${inCity[0].city}`,
    lat: mean("lat"), lng: mean("lng"),
  }).returning();
  return user;
}

export async function checkLogin(email: string, password: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
  return user && (await bcrypt.compare(password, user.passwordHash)) ? user : null;
}
