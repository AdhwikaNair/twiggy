import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { cartItems, confirmations, dishes, orders, restaurants } from "@/db/schema";
import type { User } from "./auth";
import { etaMinutes, isOpenNow, orderStatus } from "./delivery";
import { cartHash, HIGH_VALUE_LIMIT, isValidQuantity, violations } from "./guardrails";

/** An expected refusal whose message is safe to show to the user or model. */
export class CommerceError extends Error {}
const fail = (message: string): never => { throw new CommerceError(message); };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONFIRMATION_TTL_MS = 5 * 60_000;

type Dish = typeof dishes.$inferSelect;
type Restaurant = typeof restaurants.$inferSelect;

const sameCity = (user: User, r: Restaurant) => r.city === user.city;

function publicDish(user: User, d: Dish, r: Restaurant) {
  return {
    dish_id: d.id, name: d.name, price: d.price, veg_type: d.vegType,
    jain_friendly: d.jainFriendly, spice_level: d.spiceLevel, allergens: d.allergens,
    rating: d.rating, eta_minutes: etaMinutes(d.prepMinutes, r, user),
  };
}

export type SearchFilters = {
  query?: string; cuisine?: string; veg_only?: boolean; max_price?: number;
  min_rating?: number; max_eta_minutes?: number; min_spice?: number; max_spice?: number;
};

export async function searchRestaurants(user: User, f: SearchFilters) {
  const rows = await db.select().from(restaurants)
    .innerJoin(dishes, eq(dishes.restaurantId, restaurants.id))
    .where(eq(restaurants.city, user.city));
  const words = f.query?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const found = new Map<string, { r: Restaurant; matches: ReturnType<typeof publicDish>[] }>();

  for (const { restaurants: r, dishes: d } of rows) {
    if (!isOpenNow(r) || violations(user, d).length) continue;
    if (f.cuisine && r.cuisine.toLowerCase() !== f.cuisine.toLowerCase()) continue;
    if (f.min_rating != null && r.rating < f.min_rating) continue;
    if (f.veg_only && d.vegType !== "veg") continue;
    if (f.max_price != null && d.price > f.max_price) continue;
    if (f.min_spice != null && d.spiceLevel < f.min_spice) continue;
    if (f.max_spice != null && d.spiceLevel > f.max_spice) continue;
    if (!words.every((w) => `${d.name} ${r.name}`.toLowerCase().includes(w))) continue;
    const dish = publicDish(user, d, r);
    if (f.max_eta_minutes != null && dish.eta_minutes > f.max_eta_minutes) continue;
    const entry = found.get(r.id) ?? { r, matches: [] };
    entry.matches.push(dish);
    found.set(r.id, entry);
  }

  return {
    restaurants: [...found.values()].sort((a, b) => b.r.rating - a.r.rating).slice(0, 5)
      .map(({ r, matches }) => ({
        restaurant_id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating,
        dishes: matches.sort((a, b) => b.rating - a.rating).slice(0, 3),
      })),
  };
}

export async function getMenu(user: User, restaurantId: string) {
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!r) fail("Restaurant not found");
  const list = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id));
  return {
    restaurant_id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating,
    is_open: isOpenNow(r), delivers_to_you: sameCity(user, r),
    dishes: list.map((d) => ({ ...publicDish(user, d, r), blocked_reasons: violations(user, d) })),
  };
}

function loadCart(user: User) {
  return db.select().from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, user.id));
}

function summarize(user: User, rows: Awaited<ReturnType<typeof loadCart>>) {
  const items = rows.map((x) => ({
    dish_id: x.dishes.id, name: x.dishes.name, quantity: x.cart_items.quantity,
    price: x.dishes.price, line_total: x.dishes.price * x.cart_items.quantity,
  }));
  const total = items.reduce((sum, i) => sum + i.line_total, 0);
  const warnings: string[] = [];
  if (total > user.budget) warnings.push(`Total ₹${total} is above your usual budget of ₹${user.budget}`);
  if (total > HIGH_VALUE_LIMIT) warnings.push(`Total ₹${total} is above ₹${HIGH_VALUE_LIMIT}: ask the user to confirm the amount again`);
  return { restaurant_id: rows[0]?.restaurants.id ?? null, restaurant_name: rows[0]?.restaurants.name ?? null, items, total, warnings };
}

export async function viewCart(user: User) {
  return summarize(user, await loadCart(user));
}

export async function addToCart(
  user: User,
  input: { dish_id: string; quantity: number; set_quantity?: boolean; clear_cart?: boolean },
) {
  const { dish_id, quantity, set_quantity, clear_cart } = input;
  const mine = and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dish_id));
  if (set_quantity && quantity === 0) {
    await db.delete(cartItems).where(mine);
    return viewCart(user);
  }
  const [row] = await db.select().from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dish_id));
  if (!row) fail("Dish not found");
  const { dishes: d, restaurants: r } = row;
  const problems = violations(user, d);
  if (problems.length) fail(`Cannot add ${d.name}: ${problems.join("; ")}`);
  if (!sameCity(user, r)) fail(`${r.name} does not deliver to ${user.city}`);
  if (!isOpenNow(r)) fail(`${r.name} is closed`);

  const cart = await loadCart(user);
  const other = cart.some((x) => x.restaurants.id !== r.id);
  if (other && !clear_cart) fail("Cart has items from another restaurant. Ask the user, then retry with clear_cart true");
  const current = other ? 0 : cart.find((x) => x.dishes.id === dish_id)?.cart_items.quantity ?? 0;
  const next = set_quantity ? quantity : current + quantity;
  if (!isValidQuantity(next)) fail("Quantity must be a whole number from 1 to 50");

  if (other) await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  await db.insert(cartItems).values({ userId: user.id, dishId: dish_id, quantity: next })
    .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity: next } });
  return viewCart(user);
}

/** Re-checks every rule against current data. Used by both preview and place. */
async function checkout(user: User) {
  const rows = await loadCart(user);
  if (!rows.length) fail("Cart is empty");
  const r = rows[0].restaurants;
  if (rows.some((x) => x.restaurants.id !== r.id)) fail("Cart mixes restaurants");
  if (!sameCity(user, r)) fail(`${r.name} does not deliver to ${user.city}`);
  if (!isOpenNow(r)) fail(`${r.name} is closed`);
  for (const { dishes: d } of rows) {
    const problems = violations(user, d);
    if (problems.length) fail(`Cannot order ${d.name}: ${problems.join("; ")}`);
  }
  const summary = summarize(user, rows);
  const eta = etaMinutes(Math.max(...rows.map((x) => x.dishes.prepMinutes)), r, user);
  const hash = cartHash(summary.items.map((i) => ({ dishId: i.dish_id, quantity: i.quantity, price: i.price })), user.address);
  return { summary, restaurant: r, eta, hash };
}

export async function previewOrder(user: User, maxTotal?: number) {
  const { summary, eta, hash } = await checkout(user);
  if (maxTotal != null && summary.total > maxTotal) fail(`Total ₹${summary.total} exceeds the limit of ₹${maxTotal}`);
  const [c] = await db.insert(confirmations).values({
    userId: user.id, cartHash: hash, expiresAt: new Date(Date.now() + CONFIRMATION_TTL_MS),
  }).returning();
  return {
    ...summary, address: user.address, eta_minutes: eta,
    requires_high_value_ack: summary.total > HIGH_VALUE_LIMIT,
    confirmation_id: c.id, expires_at: c.expiresAt.toISOString(),
  };
}

export async function placeOrder(user: User, confirmationId: string, ackHighValue = false) {
  const invalid = "Invalid, expired or already used confirmation_id. Call preview_order again";
  if (!UUID.test(confirmationId)) fail(invalid);
  const usable = and(
    eq(confirmations.id, confirmationId), eq(confirmations.userId, user.id),
    isNull(confirmations.usedAt), gt(confirmations.expiresAt, new Date()),
  );
  const [c] = await db.select().from(confirmations).where(usable);
  if (!c) fail(invalid);
  const { summary, restaurant, eta, hash } = await checkout(user);
  if (hash !== c.cartHash) fail("Cart changed since the preview. Call preview_order again");
  if (summary.total > HIGH_VALUE_LIMIT && !ackHighValue) {
    fail(`Total is above ₹${HIGH_VALUE_LIMIT}. Ask the user to confirm the amount, then retry with acknowledge_high_value true`);
  }
  // Single conditional update, so two concurrent calls cannot both succeed.
  const claimed = await db.update(confirmations).set({ usedAt: new Date() }).where(usable).returning();
  if (!claimed.length) fail(invalid);
  const [order] = await db.insert(orders).values({
    userId: user.id, restaurantId: restaurant.id, confirmationId,
    items: summary.items.map((i) => ({ dishId: i.dish_id, name: i.name, quantity: i.quantity, price: i.price })),
    total: summary.total, address: user.address, etaMinutes: eta,
  }).returning();
  await db.delete(cartItems).where(and(eq(cartItems.userId, user.id), inArray(cartItems.dishId, summary.items.map((i) => i.dish_id))));
  return toOrder(order);
}

function toOrder(o: typeof orders.$inferSelect) {
  return {
    order_id: o.id, status: orderStatus(o.createdAt, o.cancelledAt), total: o.total,
    eta_minutes: o.etaMinutes, address: o.address, placed_at: o.createdAt.toISOString(),
    items: o.items.map((i) => ({ dish_id: i.dishId, name: i.name, quantity: i.quantity, price: i.price })),
  };
}

async function findOrder(user: User, orderId: string) {
  if (!UUID.test(orderId)) fail("Order not found");
  const [o] = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, user.id)));
  return o ?? fail("Order not found");
}

export async function trackOrder(user: User, orderId: string) {
  return toOrder(await findOrder(user, orderId));
}

export async function cancelOrder(user: User, orderId: string) {
  const order = await findOrder(user, orderId);
  const status = orderStatus(order.createdAt, order.cancelledAt);
  if (status !== "PLACED" && status !== "ACCEPTED") fail(`Cannot cancel an order that is ${status}`);
  const [updated] = await db.update(orders).set({ cancelledAt: new Date() }).where(eq(orders.id, order.id)).returning();
  return toOrder(updated);
}

/** The dish this user orders most, if it is still safe and available. Cancelled orders don't count. */
export async function usualOrder(user: User) {
  const past = await db.select().from(orders).where(and(eq(orders.userId, user.id), isNull(orders.cancelledAt)));
  const counts = new Map<string, number>();
  for (const line of past.flatMap((o) => o.items)) counts.set(line.dishId, (counts.get(line.dishId) ?? 0) + 1);
  for (const [dishId, times] of [...counts].sort((a, b) => b[1] - a[1])) {
    const [row] = await db.select().from(dishes)
      .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
      .where(eq(dishes.id, dishId));
    if (!row) continue;
    const { dishes: d, restaurants: r } = row;
    if (violations(user, d).length || !sameCity(user, r) || !isOpenNow(r)) continue;
    return { dish_id: d.id, name: d.name, restaurant_name: r.name, price: d.price, times };
  }
  return null;
}
