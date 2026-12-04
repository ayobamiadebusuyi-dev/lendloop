"use client";

import { useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { SignInButton } from "@clerk/nextjs";
import { CalendarDays, Check, PackageCheck, X } from "lucide-react";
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

function StatusBadge({ status, overdue }: { status: string; overdue: boolean }) {
  return (
    <span className="flex shrink-0 gap-2">
      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[status] ?? ""}`}
      >
        {STATUS_LABEL[status] ?? status}
      </span>
      {overdue && (
        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">
          Overdue
        </span>
      )}
    </span>
  );
}

function DateRange({ start, end }: { start: string; end: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <CalendarDays className="h-3.5 w-3.5" />
      {formatDate(start)} – {formatDate(end)}
    </span>
  );
}

export default function RequestsPage() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me);

  let content;
  if (isLoading) {
    content = <p className="text-muted-foreground">Loading…</p>;
  } else if (!isAuthenticated) {
    content = (
      <div className="rounded-xl border bg-card p-10 text-center">
        <p className="mb-4 text-muted-foreground">
          Please sign in to see your requests.
        </p>
        <SignInButton mode="modal">
          <button className="rounded-lg bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:bg-primary/90">
            Sign in
          </button>
        </SignInButton>
      </div>
    );
  } else if (!me) {
    content = <p className="text-muted-foreground">Setting up your account…</p>;
  } else {
    content = <RequestsBoard />;
  }

  return <main className="mx-auto max-w-3xl px-6 py-10">{content}</main>;
}

function RequestsBoard() {
  const incoming = useQuery(api.loans.incoming);
  const mine = useQuery(api.loans.myRequests);
  const respond = useMutation(api.loans.respond);
  const markReturned = useMutation(api.loans.markReturned);
  const cancel = useMutation(api.loans.cancel);
  const [error, setError] = useState("");

  async function run(action: () => Promise<unknown>) {
    setError("");
    try {
      await action();
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }

  const btn =
    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors";

  return (
    <div className="space-y-12">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Requests</h1>
        <p className="mt-1 text-muted-foreground">
          Approve requests for your tools, and track the ones you have made.
        </p>
      </header>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          Incoming requests
          {incoming && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {incoming.length}
            </span>
          )}
        </h2>
        {incoming === undefined && (
          <p className="text-muted-foreground">Loading…</p>
        )}
        {incoming && incoming.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-8 text-center text-muted-foreground">
            Nobody has asked to borrow your tools yet.
          </div>
        )}
        <ul className="space-y-3">
          {incoming?.map((l) => (
            <li
              key={l._id}
              className="rounded-xl border bg-card p-4 transition-shadow hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary">
                    {l.borrowerName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold">{l.toolName}</p>
                    <p className="text-sm text-muted-foreground">
                      Requested by {l.borrowerName}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <DateRange start={l.startDate} end={l.endDate} />
                    </p>
                  </div>
                </div>
                <StatusBadge status={l.status} overdue={l.overdue} />
              </div>

              {(l.status === "requested" || l.status === "approved") && (
                <div className="mt-4 flex gap-2">
                  {l.status === "requested" && (
                    <>
                      <button
                        className={`${btn} border-primary bg-primary text-primary-foreground hover:bg-primary/90`}
                        onClick={() =>
                          run(() =>
                            respond({
                              loanId: l._id as Id<"loans">,
                              decision: "approved",
                            }),
                          )
                        }
                      >
                        <Check className="h-4 w-4" />
                        Approve
                      </button>
                      <button
                        className={`${btn} border-red-300 text-red-600 hover:bg-red-50`}
                        onClick={() =>
                          run(() =>
                            respond({
                              loanId: l._id as Id<"loans">,
                              decision: "declined",
                            }),
                          )
                        }
                      >
                        <X className="h-4 w-4" />
                        Decline
                      </button>
                    </>
                  )}
                  {l.status === "approved" && (
                    <button
                      className={`${btn} hover:bg-muted`}
                      onClick={() =>
                        run(() => markReturned({ loanId: l._id as Id<"loans"> }))
                      }
                    >
                      <PackageCheck className="h-4 w-4" />
                      Mark as returned
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          My requests
          {mine && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {mine.length}
            </span>
          )}
        </h2>
        {mine === undefined && <p className="text-muted-foreground">Loading…</p>}
        {mine && mine.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-8 text-center text-muted-foreground">
            You haven&apos;t requested any tools yet.
          </div>
        )}
        <ul className="space-y-3">
          {mine?.map((l) => (
            <li
              key={l._id}
              className="rounded-xl border bg-card p-4 transition-shadow hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{l.toolName}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <DateRange start={l.startDate} end={l.endDate} />
                  </p>
                </div>
                <StatusBadge status={l.status} overdue={l.overdue} />
              </div>
              {l.status === "requested" && (
                <button
                  className={`${btn} mt-4 hover:bg-muted`}
                  onClick={() =>
                    run(() => cancel({ loanId: l._id as Id<"loans"> }))
                  }
                >
                  Cancel request
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}