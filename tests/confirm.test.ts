import { describe, expect, it } from "vitest";
import { userApproved } from "../src/lib/confirm";

const preview = {
  role: "assistant",
  parts: [{ type: "dynamic-tool", toolName: "preview_order", output: { structuredContent: { confirmation_id: "abc" } } }],
};
const say = (text: string) => ({ role: "user", parts: [{ type: "text", text }] });

describe("confirmation gate", () => {
  it("allows a clear yes right after the preview", () => {
    expect(userApproved([say("order dosa"), preview, say("Yes, place it")], "abc")).toBe(true);
  });
  it("blocks ordering in the same turn as the request", () => {
    expect(userApproved([say("yes order dosa now")], "abc")).toBe(false);
  });
  it("understands a Hindi yes and no", () => {
    expect(userApproved([preview, say("हाँ")], "abc")).toBe(true);
    expect(userApproved([preview, say("हाँ लेकिन दो कर दो")], "abc")).toBe(false);
  });
  it("blocks edits, refusals and other ids", () => {
    expect(userApproved([preview, say("yes but make it two")], "abc")).toBe(false);
    expect(userApproved([preview, say("no")], "abc")).toBe(false);
    expect(userApproved([preview, say("yes")], "other")).toBe(false);
  });
});
