/** Code-level gate for Genie: an order needs a preview in the previous reply and a clear yes after it. */
type Part = { type: string; text?: string; toolName?: string; output?: unknown };
export type ChatMessage = { role: string; parts: Part[] };

const YES = /^\s*(yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|go ahead|place (it|the order)|do it|haan|ha ji)\b/i;
const BUT = /\b(no|not|don'?t|wait|but|instead|change|remove|add|swap|make|cancel|nahi)\b|\?/i;

export function isClearYes(text: string): boolean {
  return YES.test(text) && !BUT.test(text);
}

export function userApproved(messages: ChatMessage[], confirmationId: string): boolean {
  const last = messages.at(-1);
  if (last?.role !== "user") return false;
  const text = last.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ");
  if (!isClearYes(text)) return false;
  const previous = messages.slice(0, -1).findLast((m) => m.role === "assistant");
  return !!previous?.parts.some((p) => {
    const out = p.output as { structuredContent?: { confirmation_id?: string } } | undefined;
    return p.toolName === "preview_order" && out?.structuredContent?.confirmation_id === confirmationId;
  });
}
