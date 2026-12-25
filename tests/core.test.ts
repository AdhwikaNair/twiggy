import { describe, expect, it } from "vitest";
import { isOpenNow, orderStatus } from "../src/lib/delivery";
import { cartHash, normalizeAllergens, violations } from "../src/lib/guardrails";

const dish = { vegType: "veg" as const, jainFriendly: false, allergens: ["peanut"] };

describe("guardrails", () => {
  it("blocks allergens and diet breaks", () => {
    expect(violations({ diet: "veg", allergens: ["peanut"] }, dish)).toEqual(["Contains peanut"]);
    expect(violations({ diet: "jain", allergens: [] }, dish)).toHaveLength(1);
  });
  it("maps synonyms and rejects unknown allergens", () => {
    expect(normalizeAllergens(["Nuts", "milk"])).toEqual(["dairy", "peanut", "tree_nut"]);
    expect(() => normalizeAllergens(["kiwi"])).toThrow();
  });
  it("changes the hash when the cart or address changes", () => {
    const line = { dishId: "D0001", quantity: 1, price: 100 };
    const base = cartHash([line], "a");
    expect(cartHash([{ ...line, quantity: 2 }], "a")).not.toBe(base);
    expect(cartHash([line], "b")).not.toBe(base);
  });
});

describe("delivery", () => {
  it("handles closed flags and overnight hours", () => {
    const late = { isOpen: true, openHours: "18:00-02:00" };
    const oneAmIst = new Date("2026-12-25T19:30:00Z");
    expect(isOpenNow(late, oneAmIst, true)).toBe(true);
    expect(isOpenNow({ ...late, isOpen: false }, oneAmIst, false)).toBe(false);
  });
  it("derives status from age", () => {
    const t = new Date(0);
    expect(orderStatus(t, null, new Date(0))).toBe("PLACED");
    expect(orderStatus(t, null, new Date(999_000))).toBe("DELIVERED");
    expect(orderStatus(t, t)).toBe("CANCELLED");
  });
});
