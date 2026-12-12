"use client";

import { useSession } from "@/components/session";

export default function MePage() {
  const { user, loading } = useSession();
  if (loading) return <p>Loading…</p>;
  if (!user) return <p>Sign in with Pi to see your standing.</p>;
  return (
    <article className="space-y-3">
      <h1 className="text-4xl">{user.piUsername}</h1>
      <p className="text-sm">
        Level {user.level} · reputation {user.reputation} · streak {user.streak} day{user.streak === 1 ? "" : "s"}
      </p>
      <p className="max-w-lg text-sm leading-6">
        Level 1 can take quests up to 0.5 Pi. Level 2 goes to 2 Pi. Level 3 has no reward cap. A streak grows when an
        approved submission lands on the next UTC day, and it clears after a missed day.
      </p>
      <p className="text-sm">Roles: {user.role.join(", ")}</p>
    </article>
  );
}
