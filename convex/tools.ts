import { query } from "./_generated/server";

// PUBLIC: anyone (signed in or not) can call this.
// Data minimisation: we return ONLY name and category.
// No owner, no description, no condition, no ids.
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").take(100);
    return tools.map((t) => ({ name: t.name, category: t.category }));
  },
});

