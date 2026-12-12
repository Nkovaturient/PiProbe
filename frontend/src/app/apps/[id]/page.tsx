"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Scorecard } from "@piprobe/shared";
import { api } from "@/lib/api";

export default function ScorecardPage() {
  const params = useParams<{ id: string }>();
  const [card, setCard] = useState<Scorecard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Scorecard>(`/api/apps/${params.id}`)
      .then(setCard)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Scorecard unavailable"));
  }, [params.id]);

  if (error) return <p className="text-copper">{error}</p>;
  if (!card) return <p>Loading scorecard…</p>;
  return (
    <article className="space-y-4">
      <p className="text-xs uppercase tracking-[0.2em] text-moss">Public health</p>
      <h1 className="text-4xl">{card.app.name}</h1>
      <p className="text-5xl">{card.app.healthScore.toFixed(1)}</p>
      <p className="text-sm">
        {card.questCount} quests · <a className="underline" href={card.app.url}>{card.app.url}</a>
      </p>
      <ul className="space-y-2">
        {card.themes.length === 0 ? <li className="text-sm">No themes published yet.</li> : null}
        {card.themes.map((theme) => (
          <li key={theme.issue} className="border border-line bg-card p-3 text-sm">
            {theme.issue} · {theme.severity} · {theme.frequency}
          </li>
        ))}
      </ul>
    </article>
  );
}
