/** Code-level gate for Genie: an order needs a preview in the previous reply and a clear yes after it. */
type Part = { type: string; text?: string; toolName?: string; output?: unknown };
export type ChatMessage = { role: string; parts: Part[] };

const YES = /^\s*(yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|go ahead|place (it|the order)|do it|haan|haa|han ji|ha ji|ji haan|theek hai|order kar do)\b/i;
const BUT = /\b(no|not|don'?t|wait|but|instead|change|remove|add|swap|make|cancel|nahi|mat)\b|\?/i;

const YES_HINDI = /^\s*(हाँ|हां|जी हाँ|जी हां|ठीक है|ऑर्डर कर दो)/;
const BUT_HINDI = /नहीं|मत|रुको|बदल|हटा|लेकिन|पर |\?/;

export function isClearYes(text: string): boolean {
  return (YES.test(text) && !BUT.test(text)) || (YES_HINDI.test(text) && !BUT_HINDI.test(text) && !BUT.test(text));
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
