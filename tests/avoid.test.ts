import { describe, expect, it } from "vitest";
import { statedAllergens } from "../src/lib/avoid";

describe("allergens stated in chat", () => {
  it("reads English and Hinglish phrasings", () => {
    expect(statedAllergens(["spicy, no peanuts please"])).toEqual(["peanut"]);
    expect(statedAllergens(["I am allergic to soy"])).toEqual(["soy"]);
    expect(statedAllergens(["gluten-free food"])).toEqual(["gluten"]);
    expect(statedAllergens(["without dairy or eggs"])).toEqual(["dairy", "egg"]);
    expect(statedAllergens(["peanut nahi chahiye"])).toEqual(["peanut"]);
    expect(statedAllergens(["no nuts"])).toEqual(["peanut", "tree_nut"]);
  });
  it("reads Devanagari from voice input", () => {
    expect(statedAllergens(["मूंगफली नहीं चाहिए"])).toEqual(["peanut"]);
    expect(statedAllergens(["मुझे दूध से एलर्जी है"])).toEqual(["dairy"]);
    expect(statedAllergens(["बिना सोया"])).toEqual(["soy"]);
  });
  it("ignores ordinary requests", () => {
    expect(statedAllergens(["egg fried rice please", "a milkshake"])).toEqual([]);
  });
});
