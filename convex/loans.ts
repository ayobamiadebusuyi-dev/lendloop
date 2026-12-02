import { ConvexError, v } from "convex/values";
import { mutation, query, QueryCtx, MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { requireUser } from "./lib/auth";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

// One day of tolerance so users ahead of UTC (like Nigeria) can pick "today".
function earliestAllowedStart() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function isRealDate(s: string) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Two ranges overlap if each starts before the other ends.
async function hasApprovedOverlap(
  ctx: QueryCtx | MutationCtx,
  toolId: Id<"tools">,
  start: string,
  end: string,
  excludeLoanId?: Id<"loans">,
) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .take(500);
  return loans.some(
    (l) =>
      l.status === "approved" &&
      l._id !== excludeLoanId &&
      l.startDate <= end &&
      l.endDate >= start,
  );
}

// BORROWER: ask to borrow a tool for a date range.
export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);

    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new ConvexError("Tool not found");
    if (tool.ownerId === user._id) {
      throw new ConvexError("You can't borrow your own tool");
    }

    if (!isRealDate(args.startDate) || !isRealDate(args.endDate)) {
      throw new ConvexError("Please choose valid dates");
    }
    if (args.endDate < args.startDate) {
      throw new ConvexError("End date must be on or after the start date");
    }
    if (args.startDate < earliestAllowedStart()) {
      throw new ConvexError("Start date can't be in the past");
    }

    if (await hasApprovedOverlap(ctx, tool._id, args.startDate, args.endDate)) {
      throw new ConvexError("Those dates are already booked");
    }

    // No duplicate pending requests by the same person for overlapping dates.
    const existing = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .take(500);
    const duplicate = existing.some(
      (l) =>
        l.borrowerId === user._id &&
        l.status === "requested" &&
        l.startDate <= args.endDate &&
        l.endDate >= args.startDate,
    );
    if (duplicate) {
      throw new ConvexError("You already have a pending request for those dates");
    }

    // Cap open requests per borrower so one account can't flood owners
    // with notification emails.
    const myLoans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(100);
    const openRequests = myLoans.filter((l) => l.status === "requested").length;
    if (openRequests >= 10) {
      throw new ConvexError(
        "You have too many pending requests. Wait for owners to respond or cancel some.",
      );
    }

    // ownerId is copied from the tool on the server, never from the browser.
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      borrowerId: user._id,
      ownerId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "requested",
    });

    // Tell n8n (which emails the owner). Scheduled, so a slow or failing
    // n8n can never make the request itself fail.
      await ctx.scheduler.runAfter(0, internal.notify.sendLoanEvent, {
      loanId,
      eventType: "requested",
      attempt: 0,
    });
    return loanId;
  },
});

// OWNER ONLY: approve or decline a request on their own tool.
export const respond = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new ConvexError("Request not found");
    if (loan.ownerId !== user._id) throw new ConvexError("Not allowed");
    if (loan.status !== "requested") {
      throw new ConvexError("This request has already been handled");
    }

    if (
      args.decision === "approved" &&
      (await hasApprovedOverlap(ctx, loan.toolId, loan.startDate, loan.endDate, loan._id))
    ) {
      throw new ConvexError("Those dates are now booked by another loan");
    }

    await ctx.db.patch(loan._id, { status: args.decision });

    // Tell the borrower the outcome (n8n emails them).
    await ctx.scheduler.runAfter(0, internal.notify.sendLoanEvent, {
      loanId: loan._id,
      eventType: args.decision,
      attempt: 0,
    });
  },
});

// OWNER ONLY: the tool is back.
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new ConvexError("Loan not found");
    if (loan.ownerId !== user._id) throw new ConvexError("Not allowed");
    if (loan.status !== "approved") {
      throw new ConvexError("Only an approved loan can be marked as returned");
    }
    await ctx.db.patch(loan._id, { status: "returned", returnedAt: Date.now() });
  },
});

// BORROWER ONLY: withdraw a pending request.
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new ConvexError("Request not found");
    if (loan.borrowerId !== user._id) throw new ConvexError("Not allowed");
    if (loan.status !== "requested") {
      throw new ConvexError("Only a pending request can be cancelled");
    }
    await ctx.db.patch(loan._id, { status: "cancelled" });
  },
});

// My requests (as a borrower).
export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const today = todayUTC();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(100);

    return await Promise.all(
      loans.map(async (l) => {
        const tool = await ctx.db.get(l.toolId);
        return {
          _id: l._id,
          toolName: tool?.name ?? "(listing removed)",
          startDate: l.startDate,
          endDate: l.endDate,
          status: l.status,
          overdue: l.status === "approved" && l.endDate < today,
        };
      }),
    );
  },
});

// Incoming requests (as an owner). Owners see the borrower's NAME only.
export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const today = todayUTC();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(100);

    return await Promise.all(
      loans.map(async (l) => {
        const tool = await ctx.db.get(l.toolId);
        const borrower = await ctx.db.get(l.borrowerId);
        return {
          _id: l._id,
          toolName: tool?.name ?? "(listing removed)",
          borrowerName: borrower?.name ?? "Unknown",
          startDate: l.startDate,
          endDate: l.endDate,
          status: l.status,
          overdue: l.status === "approved" && l.endDate < today,
        };
      }),
    );
  },
});