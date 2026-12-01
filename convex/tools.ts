import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { categoryValidator, conditionValidator } from "./validators";

// Server-side validation: never trust the browser.
function cleanText(value: string, label: string, min: number, max: number) {
  const text = value.trim();
  if (text.length < min) throw new ConvexError(`${label} is required`);
  if (text.length > max) {
    throw new ConvexError(`${label} must be at most ${max} characters`);
  }
  return text;
}

// PUBLIC: anyone can call this. Returns ONLY name and category.
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").take(100);
    return tools.map((t) => ({ name: t.name, category: t.category }));
  },
});

// SIGNED-IN: all tools, optionally filtered by category.
// No owner details are returned, only whether the tool is yours
// and whether it is currently lent out.
export const listAll = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const { category } = args;
    const today = new Date().toISOString().slice(0, 10);

    const tools = category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", category))
          .order("desc")
          .take(200)
      : await ctx.db.query("tools").order("desc").take(200);

    return await Promise.all(
      tools.map(async (t) => {
        const loans = await ctx.db
          .query("loans")
          .withIndex("by_tool", (q) => q.eq("toolId", t._id))
          .take(100);
        // Lent out = approved, started, and not yet marked returned.
        const isOnLoan = loans.some(
          (l) => l.status === "approved" && l.startDate <= today,
        );
        return {
          _id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          isMine: t.ownerId === user._id,
          isOnLoan,
        };
      }),
    );
  },
});

// SIGNED-IN: only my own tools.
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(200);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await ctx.db.insert("tools", {
      ownerId: user._id, // always the signed-in user, never from the browser
      name: cleanText(args.name, "Name", 1, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 1, 300),
    });
  },
});

// Owner only.
export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new ConvexError("Tool not found");
    if (tool.ownerId !== user._id) throw new ConvexError("Not allowed");

    await ctx.db.patch(args.toolId, {
      name: cleanText(args.name, "Name", 1, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 1, 300),
    });
  },
});

// Owner, or an admin (admins can remove any listing).
// Open requests are cancelled so nothing is left pointing at a deleted tool.
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new ConvexError("Tool not found");

    const isAdmin = user.role === "admin";
    if (tool.ownerId !== user._id && !isAdmin) {
      throw new ConvexError("Not allowed");
    }

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .take(500);

    const lentOut = loans.some((l) => l.status === "approved");
    if (lentOut && !isAdmin) {
      throw new ConvexError("This tool is lent out. Mark it as returned first.");
    }

    for (const l of loans) {
      if (l.status === "requested" || l.status === "approved") {
        await ctx.db.patch(l._id, { status: "cancelled" });
      }
    }
    await ctx.db.delete(args.toolId);
  },
});