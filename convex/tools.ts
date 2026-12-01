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
// No owner details are returned, only whether the tool is yours.
export const listAll = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const { category } = args;

    const tools = category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", category))
          .order("desc")
          .take(200)
      : await ctx.db.query("tools").order("desc").take(200);

    return tools.map((t) => ({
      _id: t._id,
      name: t.name,
      category: t.category,
      condition: t.condition,
      description: t.description,
      isMine: t.ownerId === user._id,
    }));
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
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId !== user._id) throw new Error("Not allowed");

    await ctx.db.patch(args.toolId, {
      name: cleanText(args.name, "Name", 1, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 1, 300),
    });
  },
});

// Owner, or an admin (admins can remove any listing).
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId !== user._id && user.role !== "admin") {
      throw new Error("Not allowed");
    }
    await ctx.db.delete(args.toolId);
  },
});