"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { SignInButton } from "@clerk/nextjs";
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
  approved: "bg-emerald-100 text-emerald-800",
  declined: "bg-red-100 text-red-800",
  returned: "bg-neutral-200 text-neutral-700",
  cancelled: "bg-neutral-200 text-neutral-700",
};

function StatusBadge({ status, overdue }: { status: string; overdue: boolean }) {
  return (
    <span className="flex gap-2">
      <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[status]}`}>
        {STATUS_LABEL[status]}
      </span>
      {overdue && (
        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">
          Overdue
        </span>
      )}
    </span>
  );
}

export default function RequestsPage() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me);

  let content;
  if (isLoading) {
    content = <p className="text-neutral-500">Loading…</p>;
  } else if (!isAuthenticated) {
    content = (
      <div className="text-center">
        <p className="mb-4 text-neutral-500">Please sign in to see your requests.</p>
        <SignInButton mode="modal">
          <button className="rounded-lg bg-emerald-600 px-5 py-2.5 font-medium text-white hover:bg-emerald-700">
            Sign in
          </button>
        </SignInButton>
      </div>
    );
  } else if (!me) {
    content = <p className="text-neutral-500">Setting up your account…</p>;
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

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (e) {
      alert(getErrorMessage(e));
    }
  }

  const btn = "rounded-lg border px-3 py-1.5 text-sm";

  return (
    <div className="space-y-12">
      <section>
        <h2 className="mb-4 text-xl font-semibold">Incoming requests</h2>
        {incoming === undefined && <p className="text-neutral-500">Loading…</p>}
        {incoming && incoming.length === 0 && (
          <p className="text-neutral-500">Nobody has asked to borrow your tools yet.</p>
        )}
        <ul className="space-y-3">
          {incoming?.map((l) => (
            <li key={l._id} className="rounded-lg border p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{l.toolName}</p>
                  <p className="text-sm text-neutral-500">
                    {l.borrowerName} · {l.startDate} to {l.endDate}
                  </p>
                </div>
                <StatusBadge status={l.status} overdue={l.overdue} />
              </div>
              <div className="mt-3 flex gap-2">
                {l.status === "requested" && (
                  <>
                    <button
                      className={`${btn} border-emerald-600 text-emerald-700`}
                      onClick={() =>
                        run(() => respond({ loanId: l._id as Id<"loans">, decision: "approved" }))
                      }
                    >
                      Approve
                    </button>
                    <button
                      className={`${btn} border-red-300 text-red-600`}
                      onClick={() =>
                        run(() => respond({ loanId: l._id as Id<"loans">, decision: "declined" }))
                      }
                    >
                      Decline
                    </button>
                  </>
                )}
                {l.status === "approved" && (
                  <button
                    className={btn}
                    onClick={() => run(() => markReturned({ loanId: l._id as Id<"loans"> }))}
                  >
                    Mark as returned
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">My requests</h2>
        {mine === undefined && <p className="text-neutral-500">Loading…</p>}
        {mine && mine.length === 0 && (
          <p className="text-neutral-500">You haven&apos;t requested any tools yet.</p>
        )}
        <ul className="space-y-3">
          {mine?.map((l) => (
            <li key={l._id} className="rounded-lg border p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{l.toolName}</p>
                  <p className="text-sm text-neutral-500">
                    {l.startDate} to {l.endDate}
                  </p>
                </div>
                <StatusBadge status={l.status} overdue={l.overdue} />
              </div>
              {l.status === "requested" && (
                <button
                  className={`${btn} mt-3`}
                  onClick={() => run(() => cancel({ loanId: l._id as Id<"loans"> }))}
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