"use client";

import { useQuery } from "convex/react";
import { Show, SignInButton } from "@clerk/nextjs";
import { api } from "../../convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/constants";

export default function Home() {
  const tools = useQuery(api.tools.listPublic);

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <section className="text-center">
        <h1 className="text-4xl font-bold tracking-tight">LendLoop</h1>
        <p className="mt-3 text-lg text-neutral-500">
          Borrow what you need. Lend what you don&apos;t.
        </p>

        <div className="mt-6">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="rounded-lg bg-emerald-600 px-5 py-2.5 font-medium text-white hover:bg-emerald-700">
                Sign in to lend or borrow
              </button>
            </SignInButton>
          </Show>
          <Show when="signed-in">
            <p className="text-neutral-500">
              You&apos;re signed in. Listing and borrowing tools is coming next.
            </p>
          </Show>
        </div>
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
              <li key={i} className="rounded-lg border p-4">
                <p className="font-medium">{tool.name}</p>
                <p className="text-sm text-neutral-500">
                  {CATEGORY_LABELS[tool.category] ?? tool.category}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}