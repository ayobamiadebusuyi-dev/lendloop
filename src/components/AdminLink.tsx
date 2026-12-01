"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

// Only renders for admins. The /admin page and the Convex functions
// check the role again on their own, so this is just a convenience.
export default function AdminLink() {
  const me = useQuery(api.users.me);
  if (me?.role !== "admin") return null;
  return (
    <Link href="/admin" className="text-sm text-neutral-600 hover:underline">
      Admin
    </Link>
  );
}