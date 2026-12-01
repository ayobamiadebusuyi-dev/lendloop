"use client";

import { useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { SignInButton } from "@clerk/nextjs";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  CONDITION_LABELS,
  CONDITION_OPTIONS,
  type Category,
  type Condition,
} from "@/lib/constants";
import { getErrorMessage } from "@/lib/errors";
import BorrowForm from "@/components/BorrowForm";

const inputClass = "w-full rounded-lg border bg-transparent px-3 py-2";

export default function ToolsPage() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me);

  let content;
  if (isLoading) {
    content = <p className="text-neutral-500">Loading…</p>;
  } else if (!isAuthenticated) {
    content = (
      <div className="text-center">
        <p className="mb-4 text-neutral-500">Please sign in to lend or borrow tools.</p>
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
    content = <ToolsBoard />;
  }

  return <main className="mx-auto max-w-3xl px-6 py-10">{content}</main>;
}

function ToolsBoard() {
  const [category, setCategory] = useState<Category | "">("");
  const tools = useQuery(api.tools.listAll, category ? { category } : {});
  const mine = useQuery(api.tools.listMine);
  const removeTool = useMutation(api.tools.remove);

  async function handleDelete(toolId: Id<"tools">) {
    if (!confirm("Delete this listing?")) return;
    try {
      await removeTool({ toolId });
    } catch (e) {
      alert(getErrorMessage(e));
    }
  }

  return (
    <div className="space-y-12">
      <section>
        <h2 className="mb-4 text-xl font-semibold">List a tool</h2>
        <CreateToolForm />
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">All tools</h2>
          <select
            className="rounded-lg border bg-transparent px-3 py-2"
            value={category}
            onChange={(e) => setCategory(e.target.value as Category | "")}
          >
            <option value="">All categories</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {tools === undefined && <p className="text-neutral-500">Loading…</p>}
        {tools && tools.length === 0 && (
          <p className="rounded-lg border border-dashed p-6 text-center text-neutral-500">
            No tools in this category yet.
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {tools?.map((t) => (
            <li key={t._id} className="rounded-lg border p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{t.name}</p>
                {t.isMine && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">
                    Your tool
                  </span>
                )}
              </div>
              <p className="text-sm text-neutral-500">
                {CATEGORY_LABELS[t.category]} · {CONDITION_LABELS[t.condition]}
              </p>
              <p className="mt-2 text-sm">{t.description}</p>
              <p
                className={`mt-2 text-xs font-medium ${t.isOnLoan ? "text-amber-600" : "text-emerald-600"}`}
              >
                {t.isOnLoan ? "Currently lent out" : "Available"}
              </p>
              {!t.isMine && <BorrowForm toolId={t._id} />}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">My listings</h2>
        {mine === undefined && <p className="text-neutral-500">Loading…</p>}
        {mine && mine.length === 0 && (
          <p className="text-neutral-500">You haven&apos;t listed any tools yet.</p>
        )}
        <ul className="space-y-3">
          {mine?.map((t) => (
            <li key={t._id} className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <p className="font-medium">{t.name}</p>
                <p className="text-sm text-neutral-500">
                  {CATEGORY_LABELS[t.category]} · {CONDITION_LABELS[t.condition]}
                </p>
              </div>
              <button
                onClick={() => handleDelete(t._id)}
                className="rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function CreateToolForm() {
  const createTool = useMutation(api.tools.create);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("power-tools");
  const [condition, setCondition] = useState<Condition>("good");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await createTool({ name, category, condition, description });
      setName("");
      setDescription("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border p-4">
      <input
        className={inputClass}
        placeholder="Tool name (e.g. Cordless drill)"
        value={name}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <select
          className={inputClass}
          value={category}
          onChange={(e) => setCategory(e.target.value as Category)}
        >
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          className={inputClass}
          value={condition}
          onChange={(e) => setCondition(e.target.value as Condition)}
        >
          {CONDITION_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <textarea
        className={inputClass}
        placeholder="Short description"
        rows={2}
        value={description}
        maxLength={300}
        onChange={(e) => setDescription(e.target.value)}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-emerald-600 px-5 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {saving ? "Saving…" : "List tool"}
      </button>
    </form>
  );
}