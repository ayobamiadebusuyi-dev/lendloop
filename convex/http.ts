import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const http = httpRouter();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Compares in constant time so the secret can't be guessed by timing.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Returns a Response if the request must be rejected, or null if allowed.
function checkSecret(request: Request): Response | null {
  const expected = process.env.N8N_CALLBACK_SECRET;
  if (!expected) return json({ error: "Callback secret not configured" }, 500);
  const provided = request.headers.get("x-lendloop-secret") ?? "";
  if (!safeEqual(provided, expected)) {
    return json({ error: "Unauthorized" }, 401);
  }
  return null;
}

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const denied = checkSecret(request);
    if (denied) return denied;

    const today = new Date().toISOString().slice(0, 10); // UTC date
    const loans = await ctx.runQuery(internal.reminders.listOverdue, {
      today,
    });
    return json({ today, loans });
  }),
});

http.route({
  path: "/n8n/mark-reminded",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const denied = checkSecret(request);
    if (denied) return denied;

    let body: { loanId?: unknown; date?: unknown };
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    if (
      typeof body.loanId !== "string" ||
      typeof body.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.date)
    ) {
      return json({ error: "loanId and date (YYYY-MM-DD) required" }, 400);
    }

    try {
      const result = await ctx.runMutation(internal.reminders.markReminded, {
        loanId: body.loanId as Id<"loans">,
        date: body.date,
      });
      return json(result);
    } catch {
      return json({ error: "Invalid loanId" }, 400);
    }
  }),
});

export default http;