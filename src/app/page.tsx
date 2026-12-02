"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { Show, SignInButton } from "@clerk/nextjs";
import { api } from "../../convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/constants";

const STEPS = [
  { title: "List a tool", text: "Add something you own but rarely use." },
  { title: "Request to borrow", text: "Pick dates. Double bookings are blocked." },
  { title: "Approve and return", text: "Owners approve, and mark it returned." },
];

export default function Home() {
  const tools = useQuery(api.tools.listPublic);

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <section className="text-center">
        <h1 className="text-4xl font-bold tracking-tight">LendLoop</h1>
        <p className="mt-3 text-lg text-neutral-500">
          Borrow what you need. Lend what you don&apos;t.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="rounded-lg bg-emerald-600 px-5 py-2.5 font-medium text-white hover:bg-emerald-700">
                Sign in to lend or borrow
              </button>
            </SignInButton>
          </Show>
          <Show when="signed-in">
            <Link
              href="/tools"
              className="rounded-lg bg-emerald-600 px-5 py-2.5 font-medium text-white hover:bg-emerald-700"
            >
              Browse tools
            </Link>
            <Link
              href="/requests"
              className="rounded-lg border px-5 py-2.5 font-medium hover:bg-neutral-50"
            >
              My requests
            </Link>
          </Show>
        </div>
      </section>

      <section className="mt-12">
        <ol className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="rounded-lg border p-4">
              <p className="text-sm font-semibold text-emerald-700">
                Step {i + 1}
              </p>
              <p className="mt-1 font-medium">{step.title}</p>
              <p className="mt-1 text-sm text-neutral-500">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="mb-4 text-xl font-semibold">Available tools</h2>

        {tools === undefined && <p className="text-neutral-500">Loading…</p>}

        {tools && tools.length === 0 && (
          <p className="rounded-lg border border-dashed p-6 text-center text-neutral-500">
            No tools listed yet. Be the first to lend one!
          </p>
        )}

        {tools && tools.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {tools.map((tool, i) => (
              <li
                key={i}
                className="rounded-lg border p-4 transition-colors hover:bg-neutral-50"
              >
                <p className="font-medium">{tool.name}</p>
                <p className="text-sm text-neutral-500">
                  {CATEGORY_LABELS[tool.category] ?? tool.category}
                </p>
              </li>
            ))}
          </ul>
        )}

        <Show when="signed-out">
          <p className="mt-4 text-center text-sm text-neutral-500">
            Sign in to see details and request to borrow.
          </p>
        </Show>
      </section>
    </main>
  );
}