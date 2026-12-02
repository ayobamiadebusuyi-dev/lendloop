import { v } from "convex/values";
import { internalAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";

// Wait times before each retry (10 s, 1 min, 5 min). After that we give up.
// Convex actions run at most once and are never retried automatically,
// so the retry loop is ours.
const RETRY_DELAYS_MS = [10_000, 60_000, 300_000];

const eventTypeValidator = v.union(
  v.literal("requested"), // owner is told someone wants their tool
  v.literal("approved"), // borrower is told the owner said yes
  v.literal("declined"), // borrower is told the owner said no
);

// HMAC-SHA256 of the message, as lowercase hex.
async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message),
  );
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Loads only what the notification needs: the RECIPIENT's name and email,
// and the other person's NAME. Nothing else about either user leaves Convex.
export const getLoanForNotification = internalQuery({
  args: { loanId: v.id("loans"), eventType: eventTypeValidator },
  handler: async (ctx, { loanId, eventType }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const tool = await ctx.db.get(loan.toolId);
    const owner = await ctx.db.get(loan.ownerId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (!tool || !owner || !borrower) return null;

    const toOwner = eventType === "requested";
    const recipient = toOwner ? owner : borrower;
    const otherParty = toOwner ? borrower : owner;

    return {
      status: loan.status,
      recipientName: recipient.name,
      recipientEmail: recipient.email,
      otherPartyName: otherParty.name,
      toolName: tool.name,
      startDate: loan.startDate,
      endDate: loan.endDate,
    };
  },
});

// Sends one loan event to n8n, signed with HMAC-SHA256.
export const sendLoanEvent = internalAction({
  args: {
    loanId: v.id("loans"),
    eventType: eventTypeValidator,
    attempt: v.number(),
  },
  handler: async (ctx, { loanId, eventType, attempt }): Promise<void> => {
    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      console.error("n8n webhook not configured; skipping notification");
      return;
    }

    const loan = await ctx.runQuery(internal.notify.getLoanForNotification, {
      loanId,
      eventType,
    });
    if (!loan) return;
    // A new request that was already handled or cancelled before we got to
    // it no longer needs an email to the owner.
    if (eventType === "requested" && loan.status !== "requested") return;
    if (!loan.recipientEmail) return;

    const { status: _status, ...details } = loan;

    // Same eventId on every retry, so n8n can ignore duplicates.
    const payload = {
      eventId: `loan-${eventType}:${loanId}`,
      eventType,
      sentAt: new Date().toISOString(),
      ...details,
    };
    const body = JSON.stringify(payload);

    // Signature covers the timestamp AND the exact body, so a captured
    // request can't be replayed later or edited in transit.
    const timestamp = String(Date.now());
    const signature = await hmacSha256Hex(secret, `${timestamp}.${body}`);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lendloop-timestamp": timestamp,
          "x-lendloop-signature": `sha256=${signature}`,
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`n8n responded with ${res.status}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown error";
      if (attempt < RETRY_DELAYS_MS.length) {
        console.warn(
          `n8n ${eventType} notification failed for ${loanId} (attempt ${attempt + 1}): ${message}. Retrying.`,
        );
        await ctx.scheduler.runAfter(
          RETRY_DELAYS_MS[attempt],
          internal.notify.sendLoanEvent,
          { loanId, eventType, attempt: attempt + 1 },
        );
      } else {
        console.error(
          `n8n ${eventType} notification for ${loanId} failed after ${attempt + 1} attempts: ${message}`,
        );
      }
    }
  },
});