const SPEED_KMH = 20;
export type Point = { lat: number; lng: number };

export function distanceKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function etaMinutes(prepMinutes: number, from: Point, to: Point): number {
  return Math.ceil(prepMinutes + (distanceKm(from, to) / SPEED_KMH) * 60);
}

export function isOpenNow(
  r: { isOpen: boolean; openHours: string },
  now = new Date(),
  enforceHours = process.env.ENFORCE_OPEN_HOURS === "true",
): boolean {
  if (!r.isOpen) return false;
  if (!enforceHours) return true;
  const [start, end] = r.openHours.split("-").map((t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  });
  const ist = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  return start <= end ? ist >= start && ist < end : ist >= start || ist < end;
}

export const ORDER_STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
const STAGE_STARTS_SECONDS = [0, 30, 60, 150, 240]; // compressed for demos

export function orderStatus(createdAt: Date, cancelledAt: Date | null, now = new Date()) {
  if (cancelledAt) return "CANCELLED" as const;
  const age = (now.getTime() - createdAt.getTime()) / 1000;
  return ORDER_STAGES[Math.max(0, STAGE_STARTS_SECONDS.findLastIndex((s) => age >= s))];
}
