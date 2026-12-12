"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { QuestView } from "@piprobe/shared";
import { QUEST_CATEGORIES } from "@piprobe/shared/models";
import { api } from "@/lib/api";

export default function HomePage() {
  const [category, setCategory] = useState("all");
  const [quests, setQuests] = useState<QuestView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = category === "all" ? "" : `?category=${category}`;
    api<{ quests: QuestView[] }>(`/api/quests${query}`)
      .then((data) => {
        setQuests(data.quests);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load quests"))
      .finally(() => setLoading(false));
  }, [category]);

  return (
    <div className="space-y-8">
      <section className="grid gap-4 border border-ink bg-card p-6 shadow-[6px_6px_0_#1c1712] md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-moss">Testing guild</p>
          <h1 className="mt-2 text-4xl leading-tight">Fund a focused test. Pay Pioneers in Pi.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6">
            Developers escrow a quest. Verified Pioneers submit structured findings. Approval, or 72 hours of silence,
            releases the reward. Closed quests become a public health score.
          </p>
        </div>
        <div className="border border-line bg-paper p-4 text-sm leading-6">
          <p>Sandbox: open this app from the Pi Sandbox, then sign in.</p>
          <a className="mt-2 block text-copper underline" href="https://sandbox.minepi.com/mobile-app-ui/app/piprobe-kjvv">
            Open PiProbe sandbox
          </a>
          <p className="mt-3">A 10% platform fee is included when a quest is funded. Unused rewards return after review.</p>
        </div>
      </section>
      <div className="flex flex-wrap gap-2">
        <Filter current={category} value="all" onChange={setCategory} />
        {QUEST_CATEGORIES.map((value) => (
          <Filter key={value} current={category} value={value} onChange={setCategory} />
        ))}
      </div>
      {loading ? <p className="text-sm">Loading quests…</p> : null}
      {error ? <p className="text-sm text-copper">{error}</p> : null}
      {!loading && !error && quests.length === 0 ? <p className="text-sm">No open quests yet.</p> : null}
      <ul className="grid gap-4">
        {quests.map((quest) => (
          <li key={quest.id} className="border border-line bg-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Link href={`/quests/${quest.id}`} className="serif text-2xl">
                {quest.title}
              </Link>
              <span className="text-sm">
                {quest.rewardPerSlot} Pi · {quest.slotsTaken}/{quest.slots} slots
              </span>
            </div>
            <p className="mt-2 text-sm text-moss">
              {quest.appName} · {quest.category} · due {new Date(quest.deadline).toLocaleString()}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Filter({ current, value, onChange }: { current: string; value: string; onChange: (value: string) => void }) {
  const active = current === value;
  return (
    <button
      className={active ? "bg-ink px-3 py-1 text-sm text-paper" : "border border-line px-3 py-1 text-sm"}
      onClick={() => onChange(value)}
      type="button"
    >
      {value}
    </button>
  );
}
