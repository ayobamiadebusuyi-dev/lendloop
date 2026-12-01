import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin } from "./lib/auth";

// Every listing, with the owner's name.
export const listTools = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").collect();
    return await Promise.all(
      tools.map(async (t) => {
        const owner = await ctx.db.get(t.ownerId);
        return { ...t, ownerName: owner?.name ?? "Unknown" };
      }),
    );
  },
});

// Every loan, with tool, borrower and owner names.
export const listLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").collect();
    return await Promise.all(
      loans.map(async (l) => {
        const tool = await ctx.db.get(l.toolId);
        const borrower = await ctx.db.get(l.borrowerId);
        const owner = await ctx.db.get(l.ownerId);
        return {
          ...l,
          toolName: tool?.name ?? "(removed)",
          borrowerName: borrower?.name ?? "Unknown",
          ownerName: owner?.name ?? "Unknown",
        };
      }),
    );
  },
});

// Every user, so the admin can mark Trusted Lenders.
export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db.query("users").collect();
  },
});

// Remove any listing. Open loans (requested or approved) are cancelled first.
export const removeTool = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found");

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    for (const loan of loans) {
      if (loan.status === "requested" || loan.status === "approved") {
        await ctx.db.patch(loan._id, { status: "cancelled" });
      }
    }
    await ctx.db.delete(toolId);
  },
});

// Mark or unmark a Trusted Lender.
export const setTrusted = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("User not found");
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});