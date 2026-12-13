"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { QuestView } from "@piprobe/shared";
import { QUEST_CATEGORIES } from "@piprobe/shared/models";
import { ProbeArc } from "@/components/probe-arc";
import { api } from "@/lib/api";

export default function HomePage() {
  const [category, setCategory] = useState("all");
  const [quests, setQuests] = useState<QuestView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = category === "all" ? "" : `?category=${category}`;
    setLoading(true);
    api<{ quests: QuestView[] }>(`/api/quests${query}`)
      .then((data) => {
        setQuests(data.quests);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load quests"))
      .finally(() => setLoading(false));
  }, [category]);

  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
      <ProbeArc />
      <section className="tray flex min-h-0 flex-col p-3">
        <div className="flex flex-wrap gap-2">
          <Filter current={category} value="all" onChange={setCategory} />
          {QUEST_CATEGORIES.map((value) => (
            <Filter key={value} current={category} value={value} onChange={setCategory} />
          ))}
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-auto" aria-busy={loading}>
          {loading ? (
            <ul className="grid gap-2 md:grid-cols-2" aria-label="Loading quests">
              {["a", "b", "c", "d"].map((id) => (
                <li key={id} className="skel h-[4.25rem]" />
              ))}
            </ul>
          ) : null}
          {error ? <p className="text-sm text-copper">{error}</p> : null}
          {!loading && !error && quests.length === 0 ? <p className="text-sm">No open quests yet.</p> : null}
          {!loading ? (
          <ul className="grid gap-2 md:grid-cols-2">
            {quests.map((quest) => (
              <li key={quest.id}>
                <Link href={`/quests/${quest.id}`} className="quest-card block rounded-2xl border-2 border-ink bg-white px-3 py-2 shadow-[0_4px_0_#0c3f3a]">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="serif text-lg">{quest.title}</span>
                    <span className="text-xs">
                      {quest.rewardPerSlot} Pi · {quest.slotsTaken}/{quest.slots}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs text-moss">
                    {quest.appName} · {quest.category}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function Filter({ current, value, onChange }: { current: string; value: string; onChange: (value: string) => void }) {
  return (
    <button className="chip" aria-pressed={current === value} onClick={() => onChange(value)} type="button">
      {value}
    </button>
  );
}
