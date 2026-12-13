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
    <article className="viewport-page space-y-4">
      <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">Public health</p>
      <h1 className="text-3xl">{card.app.name}</h1>
      <p className="gauge text-2xl" style={{ ["--p" as string]: String(Math.max(0, Math.min(1, card.app.healthScore / 100))) }}>
        <span className="grid h-14 w-14 place-items-center rounded-full bg-white">{card.app.healthScore.toFixed(0)}</span>
      </p>
      <p className="text-sm">
        {card.questCount} quests · <a className="underline" href={card.app.url}>{card.app.url}</a>
      </p>
      <ul className="space-y-2">
        {card.themes.length === 0 ? <li className="text-sm">No themes published yet.</li> : null}
        {card.themes.map((theme) => (
          <li key={theme.issue} className="tray p-3 text-sm">
            {theme.issue} · {theme.severity} · {theme.frequency}
          </li>
        ))}
      </ul>
    </article>
  );
}
