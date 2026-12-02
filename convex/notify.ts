import { v } from "convex/values";
import { internalAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";

// Wait times before each retry (10 s, 1 min, 5 min). After that we give up.
// Convex actions run at most once and are never retried automatically,
// so the retry loop is ours.
const RETRY_DELAYS_MS = [10_000, 60_000, 300_000];

// Loads only what the notification needs. Nothing about the borrower
// except their NAME leaves Convex (no email, no id).
export const getLoanForNotification = internalQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const tool = await ctx.db.get(loan.toolId);
    const owner = await ctx.db.get(loan.ownerId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (!tool || !owner || !borrower) return null;
    return {
      status: loan.status,
      toolName: tool.name,
      ownerName: owner.name,
      ownerEmail: owner.email,
      borrowerName: borrower.name,
      startDate: loan.startDate,
      endDate: loan.endDate,
    };
  },
});

// Sends "someone wants to borrow your tool" to n8n.
export const sendLoanRequested = internalAction({
  args: { loanId: v.id("loans"), attempt: v.number() },
  handler: async (ctx, { loanId, attempt }): Promise<void> => {
    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      console.error("n8n webhook not configured; skipping notification");
      return;
    }

    const loan = await ctx.runQuery(internal.notify.getLoanForNotification, {
      loanId,
    });
    // Gone, or already handled/cancelled before we got to it: nothing to send.
    if (!loan || loan.status !== "requested") return;

    // Same id on every retry, so n8n can ignore duplicates.
    const payload = {
      eventId: `loan-requested:${loanId}`,
      sentAt: new Date().toISOString(),
      ...loan,
    };

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lendloop-secret": secret,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`n8n responded with ${res.status}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown error";
      if (attempt < RETRY_DELAYS_MS.length) {
        console.warn(
          `n8n notification failed for ${loanId} (attempt ${attempt + 1}): ${message}. Retrying.`,
        );
        await ctx.scheduler.runAfter(
          RETRY_DELAYS_MS[attempt],
          internal.notify.sendLoanRequested,
          { loanId, attempt: attempt + 1 },
        );
      } else {
        console.error(
          `n8n notification for ${loanId} failed after ${attempt + 1} attempts: ${message}`,
        );
      }
    }
  },
});