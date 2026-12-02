import { mutation, query } from "./_generated/server";

// Names are shown to other users (owners see the borrower's name), so they
// must never contain an email address. If Clerk has no usable name, we show
// "Neighbor" instead of falling back to the email.
function displayName(raw: string | null | undefined): string {
  const name = (raw ?? "").trim();
  if (!name || name.includes("@")) return "Neighbor";
  return name.slice(0, 60);
}

// Runs once after sign-in: creates the user row, and keeps
// name/email in sync if they change in Clerk.
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    const name = displayName(identity.name);
    const email = identity.email ?? "";

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (existing) {
      if (existing.name !== name || (email && existing.email !== email)) {
        await ctx.db.patch(existing._id, {
          name,
          ...(email ? { email } : {}),
        });
      }
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      name,
      email,
      role: "user",
      trustedLender: false,
    });
  },
});

// The signed-in user's own row (or null).
export const me = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();
  },
});