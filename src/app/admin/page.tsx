"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { useState } from "react";

export default function AdminPage() {
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";

  // "skip" stops non-admins from calling the admin queries at all.
  const tools = useQuery(api.admin.listTools, isAdmin ? {} : "skip");
  const loans = useQuery(api.admin.listLoans, isAdmin ? {} : "skip");
  const users = useQuery(api.admin.listUsers, isAdmin ? {} : "skip");

  const removeTool = useMutation(api.admin.removeTool);
  const setTrusted = useMutation(api.admin.setTrusted);
  const [error, setError] = useState("");

  if (me === undefined) return <p className="p-6 text-gray-500">Loading...</p>;
  if (!isAdmin)
    return <p className="p-6 text-gray-600">This page is for admins only.</p>;

  async function run(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-10 p-6">
      <h1 className="text-2xl font-bold">Admin</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All listings</h2>
        {tools?.length === 0 && (
          <p className="text-gray-500">No listings yet.</p>
        )}
        {tools?.map((t) => (
          <div
            key={t._id}
            className="flex items-center justify-between rounded-lg border p-4"
          >
            <div>
              <p>{t.name}</p>
              <p className="text-sm text-gray-500">
                {t.category} · owner: {t.ownerName}
              </p>
            </div>
            <button
              className="rounded border border-red-300 px-3 py-1 text-sm text-red-600"
              onClick={() => {
                if (
                  window.confirm(
                    `Remove "${t.name}"? Any open requests for it will be cancelled.`,
                  )
                ) {
                  run(() => removeTool({ toolId: t._id as Id<"tools"> }));
                }
              }}
            >
              Remove
            </button>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All loans</h2>
        {loans?.length === 0 && (
          <p className="text-gray-500">No loans yet.</p>
        )}
        {loans?.map((l) => (
          <div key={l._id} className="rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <p>{l.toolName}</p>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">
                {l.status}
              </span>
            </div>
            <p className="text-sm text-gray-500">
              {l.borrowerName} borrowing from {l.ownerName} · {l.startDate} to{" "}
              {l.endDate}
            </p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Users</h2>
        {users?.map((u) => (
          <div
            key={u._id}
            className="flex items-center justify-between rounded-lg border p-4"
          >
            <div>
              <p>{u.name}</p>
              <p className="text-sm text-gray-500">
                {u.email} · {u.role}
              </p>
            </div>
            <button
              className="rounded border px-3 py-1 text-sm"
              onClick={() =>
                run(() =>
                  setTrusted({ userId: u._id, trusted: !u.trustedLender }),
                )
              }
            >
              {u.trustedLender ? "Remove Trusted Lender" : "Mark Trusted Lender"}
            </button>
          </div>
        ))}
      </section>
    </main>
  );
}