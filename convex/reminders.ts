import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

function daysBetween(fromDate: string, toDate: string): number {
  const a = Date.parse(`${fromDate}T00:00:00Z`);
  const b = Date.parse(`${toDate}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

// Approved loans whose endDate is before today and which have not been
// reminded today. Uses the by_status_and_end index (no table scan).
export const listOverdue = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end", (q) =>
        q.eq("status", "approved").lt("endDate", today),
      )
      .take(200);

    const result = [];
    for (const loan of loans) {
      if (loan.lastReminderOn === today) continue;

      const [tool, borrower, owner] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
        ctx.db.get(loan.ownerId),
      ]);
      if (!tool || !borrower || !owner) continue;

      result.push({
        loanId: loan._id,
        toolName: tool.name,
        ownerName: owner.name,
        borrowerName: borrower.name,
        borrowerEmail: borrower.email,
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
      });
    }
    return result;
  },
});

// Idempotent: safe to call twice with the same arguments.
export const markReminded = internalMutation({
  args: { loanId: v.id("loans"), date: v.string() },
  handler: async (ctx, { loanId, date }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return { updated: false, reason: "not_found" };
    if (loan.status !== "approved") {
      return { updated: false, reason: "not_approved" };
    }
    if (loan.lastReminderOn === date) {
      return { updated: false, reason: "already_marked" };
    }
    await ctx.db.patch(loanId, { lastReminderOn: date });
    return { updated: true };
  },
});