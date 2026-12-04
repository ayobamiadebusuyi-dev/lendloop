"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { BadgeCheck, CalendarDays, Trash2 } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/errors";

const STATUS_LABEL: Record<string, string> = {
  requested: "Pending",
  approved: "Approved",
  declined: "Declined",
  returned: "Returned",
  cancelled: "Cancelled",
};

const STATUS_STYLE: Record<string, string> = {
  requested: "bg-amber-100 text-amber-800",
  approved: "bg-primary/15 text-primary",
  declined: "bg-red-100 text-red-800",
  returned: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

// "2026-12-18" -> "18 Dec 2026"
function formatDate(s: string) {
  const d = new Date(s + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Count({ n }: { n: number | undefined }) {
  if (n === undefined) return null;
  return (
    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      {n}
    </span>
  );
}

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

  if (me === undefined) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <p className="text-muted-foreground">Loading…</p>
      </main>
    );
  }
  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
          This page is for admins only.
        </div>
      </main>
    );
  }

  async function run(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  const card = "rounded-xl border bg-card p-4 transition-shadow hover:shadow-sm";

  return (
    <main className="mx-auto max-w-3xl space-y-12 px-6 py-10">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Admin</h1>
        <p className="mt-1 text-muted-foreground">
          Moderate listings, loans and users.
        </p>
      </header>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          All listings <Count n={tools?.length} />
        </h2>
        {tools === undefined && <p className="text-muted-foreground">Loading…</p>}
        {tools?.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-8 text-center text-muted-foreground">
            No listings yet.
          </div>
        )}
        {tools?.map((t) => (
          <div key={t._id} className={`${card} flex items-center justify-between gap-3`}>
            <div>
              <p className="font-semibold">{t.name}</p>
              <p className="text-sm text-muted-foreground">
                {t.category} · owner: {t.ownerName}
              </p>
            </div>
            <button
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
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
              <Trash2 className="h-4 w-4" />
              Remove
            </button>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          All loans <Count n={loans?.length} />
        </h2>
        {loans === undefined && <p className="text-muted-foreground">Loading…</p>}
        {loans?.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-8 text-center text-muted-foreground">
            No loans yet.
          </div>
        )}
        {loans?.map((l) => (
          <div key={l._id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{l.toolName}</p>
                <p className="text-sm text-muted-foreground">
                  {l.borrowerName} borrowing from {l.ownerName}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {formatDate(l.startDate)} – {formatDate(l.endDate)}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[l.status] ?? ""}`}
              >
                {STATUS_LABEL[l.status] ?? l.status}
              </span>
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          Users <Count n={users?.length} />
        </h2>
        {users === undefined && <p className="text-muted-foreground">Loading…</p>}
        {users?.map((u) => (
          <div key={u._id} className={`${card} flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary">
                {(u.name || "?").charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="flex items-center gap-2 font-semibold">
                  {u.name}
                  {u.trustedLender && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      Trusted
                    </span>
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  {u.email} · {u.role}
                </p>
              </div>
            </div>
            <button
              className="shrink-0 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted"
              onClick={() =>
                run(() => setTrusted({ userId: u._id, trusted: !u.trustedLender }))
              }
            >
              {u.trustedLender ? "Remove trusted" : "Mark trusted"}
            </button>
          </div>
        ))}
      </section>
    </main>
  );
}