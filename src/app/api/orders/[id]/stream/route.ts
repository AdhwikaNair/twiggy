import { userFromRequest } from "@/lib/auth";
import { CommerceError, trackOrder } from "@/lib/commerce";

const INTERVAL_MS = 5000;

/** Server-sent events: pushes the order status each time it changes. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  let first;
  try {
    first = await trackOrder(user, id); // only the owner can find the order
  } catch (e) {
    if (e instanceof CommerceError) return new Response(e.message, { status: 404 });
    throw e;
  }

  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      let order = first;
      let sent = "";
      try {
        // Bounded, so a serverless function never runs forever.
        for (let i = 0; i < 55 && !closed && !req.signal.aborted; i++) {
          if (order.status !== sent) {
            sent = order.status;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: sent })}\n\n`));
          }
          if (sent === "DELIVERED" || sent === "CANCELLED") break;
          await new Promise((r) => setTimeout(r, INTERVAL_MS));
          order = await trackOrder(user, id);
        }
        if (!closed) controller.close();
      } catch (e) {
        if (!closed) controller.error(e);
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
}
