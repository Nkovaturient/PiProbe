"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { maxRewardForLevel, type SubStatus } from "@piprobe/shared";
import { StatusMark } from "@/components/status-mark";
import { useSession } from "@/components/session";
import { api } from "@/lib/api";
import { httpUrl } from "@/lib/http-url";

type Mine = {
  id: string;
  status: SubStatus;
  createdAt: string;
  questId: string;
  questTitle: string;
  rewardPerSlot: string;
  appName: string;
  appUrl: string;
};

export default function MePage() {
  const { user, loading } = useSession();
  const [submissions, setSubmissions] = useState<Mine[] | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ submissions: Mine[] }>("/api/submissions/mine")
      .then((body) => setSubmissions(body.submissions))
      .catch((err: unknown) => setSubmissionError(err instanceof Error ? err.message : "Could not load submissions"));
  }, [user]);

  if (loading) {
    return (
      <div className="viewport-page tray mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-5" aria-busy="true" aria-label="Loading standing">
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
    <article className="viewport-page tray mx-auto flex max-w-3xl flex-col gap-6 p-4 sm:p-5">
      <header>
        <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">Standing</p>
        <h1 className="text-2xl break-words sm:text-3xl">{user.piUsername}</h1>
      </header>
      <div className="grid grid-cols-3 gap-2 sm:gap-6">
        <Gauge label="Level" value={user.level} max={3} hint={cap ? `up to ${cap} Pi` : "no cap"} />
        <Gauge label="Reputation" value={user.reputation} max={30} />
        <Gauge label="Streak" value={user.streak} max={7} hint={user.streak === 1 ? "day" : "days"} />
      </div>
      <section className="grid gap-3" aria-labelledby="my-submissions">
        <h2 id="my-submissions" className="text-xl">
          Submissions
        </h2>
        {submissionError ? <p className="text-sm text-copper">{submissionError}</p> : null}
        {submissions && submissions.length === 0 ? <p className="text-sm">No submissions yet.</p> : null}
        <ul className="grid gap-3">
          {submissions?.map((row) => {
            const href = httpUrl(row.appUrl);
            return (
              <li key={row.id} className="rounded-2xl border-2 border-ink bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link className="min-w-0 font-semibold break-words" href={`/quests/${row.questId}`}>
                    {row.questTitle}
                  </Link>
                  <StatusMark status={row.status} />
                </div>
                <p className="mt-2 text-sm">
                  {row.appName} · {row.rewardPerSlot} Pi · {new Date(row.createdAt).toLocaleDateString()}
                </p>
                {href ? (
                  <a className="mt-1 block text-sm break-all text-moss underline" href={href} target="_blank" rel="noopener noreferrer">
                    {row.appUrl}
                  </a>
                ) : (
                  <p className="mt-1 text-sm break-all">{row.appUrl}</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>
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
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-base font-semibold sm:h-12 sm:w-12 sm:text-lg">{value}</span>
      </div>
      <p className="text-center text-xs font-semibold tracking-wide uppercase">
        {label}
        {hint ? <span className="mt-0.5 block font-normal normal-case tracking-normal">{hint}</span> : null}
      </p>
    </div>
  );
}
