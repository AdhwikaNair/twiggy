import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { dishes, restaurants } from "../src/db/schema";
import rawRestaurants from "../data/restaurants.json";
import rawDishes from "../data/dishes.json";

config({ path: ".env.local" });

async function main() {
  const db = drizzle(neon(process.env.DATABASE_URL!));

  await db.insert(restaurants).values(rawRestaurants.map((r) => ({
    id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, description: r.description,
    lat: r.lat, lng: r.lng, rating: r.rating, openHours: r.open_hours,
    isOpen: r.is_open, priceBand: r.price_band,
  }))).onConflictDoNothing();

  const rows = rawDishes.map((d) => ({
    id: d.id, restaurantId: d.restaurant_id, name: d.name,
    vegType: d.veg_type as "veg" | "egg" | "nonveg", jainFriendly: d.jain_friendly,
    spiceLevel: d.spice_level, allergens: d.allergens, price: d.price,
    prepMinutes: d.prep_minutes, rating: d.rating,
  }));
  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(dishes).values(rows.slice(i, i + 500)).onConflictDoNothing();
  }
  console.log(`Seeded ${rawRestaurants.length} restaurants and ${rows.length} dishes`);
}

main().catch((e) => { console.error(e); process.exit(1); });
