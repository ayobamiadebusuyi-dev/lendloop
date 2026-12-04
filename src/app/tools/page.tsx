"use client";

import { useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { SignInButton } from "@clerk/nextjs";
import {
  Drill,
  Heart,
  Package,
  PackageOpen,
  Pencil,
  Shovel,
  Tent,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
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

const inputClass =
  "w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary";

const primaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default disabled:opacity-60";

const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition-colors hover:bg-muted";

function CategoryIcon({ category, className }: { category: string; className?: string }) {
  const c = category.toLowerCase();
  if (c.includes("power")) return <Drill className={className} strokeWidth={1.5} aria-hidden="true" />;
  if (c.includes("garden")) return <Shovel className={className} strokeWidth={1.5} aria-hidden="true" />;
  if (c.includes("kitchen")) return <UtensilsCrossed className={className} strokeWidth={1.5} aria-hidden="true" />;
  if (c.includes("camp")) return <Tent className={className} strokeWidth={1.5} aria-hidden="true" />;
  return <Package className={className} strokeWidth={1.5} aria-hidden="true" />;
}

export default function ToolsPage() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me);

  let content;
  if (isLoading) {
    content = <p className="text-muted-foreground">Loading…</p>;
  } else if (!isAuthenticated) {
    content = (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-card px-6 py-12 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-muted text-primary">
          <PackageOpen className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-xl font-bold">Borrow a little closer.</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Please sign in to lend or borrow tools.
        </p>
        <div className="mt-5">
          <SignInButton mode="modal">
            <button type="button" className={primaryButton}>
              Sign in
            </button>
          </SignInButton>
        </div>
      </div>
    );
  } else if (!me) {
    content = <p className="text-muted-foreground">Setting up your account…</p>;
  } else {
    content = <ToolsBoard />;
  }

  return <main className="mx-auto max-w-6xl px-5 pb-16 pt-9 sm:px-8 sm:pt-12">{content}</main>;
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

  const pillBase =
    "shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  const pillActive = "bg-primary text-primary-foreground";
  const pillIdle =
    "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground";

  return (
    <div className="space-y-12">
      <section aria-labelledby="page-title">
        <div className="flex items-center gap-2 text-sm font-medium text-primary">
          <span className="size-2 rounded-full bg-primary" /> Good things are closer than you think
        </div>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 id="page-title" className="text-3xl font-bold tracking-tight sm:text-4xl">
              Borrow a little closer.
            </h1>
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">
              Useful tools, shared by the people right around you.
            </p>
          </div>
          {tools !== undefined && (
            <p className="text-sm font-medium text-muted-foreground">
              {tools.length} {tools.length === 1 ? "tool" : "tools"} nearby
            </p>
          )}
        </div>

        <nav className="mt-8 flex gap-2 overflow-x-auto pb-2" aria-label="Filter tools by category">
          <button
            type="button"
            aria-pressed={category === ""}
            onClick={() => setCategory("")}
            className={`${pillBase} ${category === "" ? pillActive : pillIdle}`}
          >
            All
          </button>
          {CATEGORY_OPTIONS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={category === c.value}
              onClick={() => setCategory(c.value as Category)}
              className={`${pillBase} ${category === c.value ? pillActive : pillIdle}`}
            >
              {c.label}
            </button>
          ))}
        </nav>

        {tools === undefined && <p className="mt-5 text-muted-foreground">Loading…</p>}

        {tools && tools.length === 0 && (
          <div
            className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center"
            aria-live="polite"
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-muted text-primary">
              <PackageOpen className="size-7" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-bold">No tools in this corner yet</h2>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Try another category. Your neighbors might have just the thing you need.
            </p>
            {category !== "" && (
              <button type="button" onClick={() => setCategory("")} className={`mt-5 ${primaryButton}`}>
                <Heart className="size-4" aria-hidden="true" /> Browse all tools
              </button>
            )}
          </div>
        )}

        {tools && tools.length > 0 && (
          <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((t) => (
              <li
                key={t._id}
                className="flex flex-col rounded-2xl border border-border bg-card p-4 transition-shadow hover:shadow-md sm:p-5"
              >
                <div className="relative flex h-32 items-center justify-center rounded-xl bg-secondary">
                  <CategoryIcon category={t.category} className="size-14 text-primary" />
                  {t.isMine && (
                    <span className="absolute right-2.5 top-2.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold">
                      Your tool
                    </span>
                  )}
                </div>
                <div className="mt-4 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      {CATEGORY_LABELS[t.category]}
                    </p>
                    <h2 className="mt-1 text-base font-bold">{t.name}</h2>
                  </div>
                  <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                    {CONDITION_LABELS[t.condition]}
                  </span>
                </div>
                {t.description && (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.description}</p>
                )}
                <p
                  className={`mt-3 inline-flex items-center gap-1.5 text-xs font-semibold ${t.isOnLoan ? "text-amber-600" : "text-primary"}`}
                >
                  <span
                    className={`size-2 rounded-full ${t.isOnLoan ? "bg-amber-500" : "bg-primary"}`}
                  />
                  {t.isOnLoan ? "Currently lent out" : "Available"}
                </p>
                {!t.isMine && (
                  <div className="mt-3 border-t border-border pt-3">
                    <BorrowForm toolId={t._id} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-4 text-xl font-bold tracking-tight">List a tool</h2>
          <CreateToolForm />
        </section>

        <section>
          <h2 className="mb-4 text-xl font-bold tracking-tight">My listings</h2>
          {mine === undefined && <p className="text-muted-foreground">Loading…</p>}
          {mine && mine.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
              You haven&apos;t listed any tools yet.
            </p>
          )}
          <ul className="space-y-3">
            {mine?.map((t) => (
              <MyListingRow key={t._id} tool={t} onDelete={handleDelete} />
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

type MyTool = {
  _id: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description?: string;
};

function MyListingRow({
  tool,
  onDelete,
}: {
  tool: MyTool;
  onDelete: (toolId: Id<"tools">) => void;
}) {
  const updateTool = useMutation(api.tools.update);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tool.name);
  const [category, setCategory] = useState<Category>(tool.category);
  const [condition, setCondition] = useState<Condition>(tool.condition);
  const [description, setDescription] = useState(tool.description ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function startEditing() {
    // Always start from the latest saved values.
    setName(tool.name);
    setCategory(tool.category);
    setCondition(tool.condition);
    setDescription(tool.description ?? "");
    setError("");
    setEditing(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Please give the tool a name");
      return;
    }
    setSaving(true);
    try {
      await updateTool({
        toolId: tool._id,
        name: name.trim(),
        category,
        condition,
        description,
      });
      setEditing(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <li className="rounded-2xl border border-primary bg-card p-4">
        <form onSubmit={handleSave} className="space-y-3">
          <input
            className={inputClass}
            value={name}
            maxLength={80}
            placeholder="Tool name"
            onChange={(e) => setName(e.target.value)}
            autoFocus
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
            rows={2}
            value={description}
            maxLength={300}
            placeholder="Short description"
            onChange={(e) => setDescription(e.target.value)}
          />
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className={primaryButton}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className={secondaryButton}
            >
              Cancel
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary">
          <CategoryIcon category={tool.category} className="size-6 text-primary" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-bold">{tool.name}</p>
          <p className="text-sm text-muted-foreground">
            {CATEGORY_LABELS[tool.category]} · {CONDITION_LABELS[tool.condition]}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <button type="button" onClick={startEditing} className={secondaryButton}>
          <Pencil className="size-4" aria-hidden="true" /> Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(tool._id)}
          className="inline-flex items-center gap-1.5 rounded-full border border-red-300 px-3.5 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
        >
          <Trash2 className="size-4" aria-hidden="true" /> Delete
        </button>
      </div>
    </li>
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
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-border bg-card p-5">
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
      <button type="submit" disabled={saving} className={primaryButton}>
        {saving ? "Saving…" : "List tool"}
      </button>
    </form>
  );
}