"use client";

import { useSession } from "@/components/session";

export default function MePage() {
  const { user, loading } = useSession();
  if (loading) {
    return (
      <div className="viewport-page tray mx-auto flex max-w-3xl flex-col justify-center gap-4 p-5" aria-busy="true" aria-label="Loading standing">
        <span className="skel h-8 w-40" />
        <div className="flex gap-6">
          <span className="skel skel-round h-24 w-24" />
          <span className="skel skel-round h-24 w-24" />
          <span className="skel skel-round h-24 w-24" />
        </div>
      </div>
    );
  }
  if (!user) return <p className="viewport-page">Sign in with Pi to see your standing.</p>;
  return (
    <article className="viewport-page tray mx-auto flex max-w-3xl flex-col justify-center gap-6 p-5">
      <div>
        <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">Standing</p>
        <h1 className="text-3xl">{user.piUsername}</h1>
        <p className="mt-1 text-sm">Roles {user.role.join(", ")}</p>
      </div>
      <div className="flex flex-wrap gap-6">
        <Gauge label="Level" value={user.level} max={3} />
        <Gauge label="Reputation" value={user.reputation} max={30} />
        <Gauge label="Streak" value={user.streak} max={7} suffix={user.streak === 1 ? "day" : "days"} />
      </div>
      <p className="max-w-xl text-sm leading-6">
        Level 1 takes quests up to 0.5 Pi. Level 2 goes to 2 Pi. Level 3 has no reward cap. A streak grows when an
        approval lands on the next UTC day, and it clears after a missed day.
      </p>
    </article>
  );
}

function Gauge({ label, value, max, suffix }: { label: string; value: number; max: number; suffix?: string }) {
  const p = Math.max(0, Math.min(1, value / max));
  return (
    <div className="grid justify-items-center gap-2">
      <div className="gauge" style={{ ["--p" as string]: String(p) }} role="img" aria-label={`${label} ${value}`}>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-lg font-semibold">{value}</span>
      </div>
      <p className="text-xs font-semibold tracking-wide uppercase">
        {label}
        {suffix ? ` · ${suffix}` : ""}
      </p>
    </div>
  );
}
