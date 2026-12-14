"use client";

import Link from "next/link";
import { maxRewardForLevel } from "@piprobe/shared";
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

  const cap = maxRewardForLevel(user.level);

  return (
    <article className="viewport-page tray mx-auto flex max-w-3xl flex-col justify-center gap-6 p-5">
      <header>
        <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">Standing</p>
        <h1 className="text-3xl">{user.piUsername}</h1>
      </header>
      <div className="flex flex-wrap gap-6">
        <Gauge label="Level" value={user.level} max={3} hint={cap ? `up to ${cap} Pi` : "no cap"} />
        <Gauge label="Reputation" value={user.reputation} max={30} />
        <Gauge label="Streak" value={user.streak} max={7} hint={user.streak === 1 ? "day" : "days"} />
      </div>
      <Link className="nav-pill w-fit px-4 py-2 text-sm" href="/#drafts">
        Draft quests
      </Link>
    </article>
  );
}

function Gauge({ label, value, max, hint }: { label: string; value: number; max: number; hint?: string }) {
  const p = Math.max(0, Math.min(1, value / max));
  return (
    <div className="grid justify-items-center gap-2">
      <div className="gauge" style={{ ["--p" as string]: String(p) }} role="img" aria-label={`${label} ${value}`}>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-lg font-semibold">{value}</span>
      </div>
      <p className="text-center text-xs font-semibold tracking-wide uppercase">
        {label}
        {hint ? <span className="mt-0.5 block font-normal normal-case tracking-normal">{hint}</span> : null}
      </p>
    </div>
  );
}
