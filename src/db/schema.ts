import {
  boolean, doublePrecision, index, integer, jsonb, pgTable,
  primaryKey, text, timestamp, uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  diet: text("diet", { enum: ["veg", "jain", "eggetarian", "nonveg"] }).notNull(),
  allergens: text("allergens").array().notNull(),
  city: text("city").notNull(),
  address: text("address").notNull().default(""),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  budget: integer("budget").notNull(),
  createdAt: createdAt(),
});

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  cuisine: text("cuisine").notNull(),
  description: text("description").notNull(), // untrusted: never sent to the model
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  rating: doublePrecision("rating").notNull(),
  openHours: text("open_hours").notNull(),
  isOpen: boolean("is_open").notNull(),
  priceBand: integer("price_band").notNull(),
}, (t) => [index("restaurants_city_idx").on(t.city)]);

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  name: text("name").notNull(),
  vegType: text("veg_type", { enum: ["veg", "egg", "nonveg"] }).notNull(),
  jainFriendly: boolean("jain_friendly").notNull(),
  spiceLevel: integer("spice_level").notNull(),
  allergens: text("allergens").array().notNull(),
  price: integer("price").notNull(),
  prepMinutes: integer("prep_minutes").notNull(),
  rating: doublePrecision("rating").notNull(),
}, (t) => [index("dishes_restaurant_idx").on(t.restaurantId)]);

// One row per (user, dish). All dishes in a cart come from one restaurant (enforced in the service).
export const cartItems = pgTable("cart_items", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  quantity: integer("quantity").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.dishId] })]);

export const confirmations = pgTable("confirmations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cartHash: text("cart_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export type OrderLine = { dishId: string; name: string; quantity: number; price: number };

// Status is derived from createdAt; only cancellation is stored.
export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  confirmationId: uuid("confirmation_id").notNull().unique().references(() => confirmations.id),
  items: jsonb("items").$type<OrderLine[]>().notNull(),
  total: integer("total").notNull(),
  address: text("address").notNull(),
  etaMinutes: integer("eta_minutes").notNull(),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("orders_user_idx").on(t.userId)]);
