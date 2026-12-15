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

  if (error) return <p className="viewport-page text-center text-copper">{error}</p>;
  if (!card) return <p className="viewport-page text-center">Loading scorecard…</p>;

  const host = (() => {
    try {
      return new URL(card.app.url).host;
    } catch {
      return card.app.url;
    }
  })();

  return (
    <article className="viewport-page tray mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-4 text-center sm:p-5">
      <header className="flex w-full flex-col items-center gap-3">
        <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">Public health</p>
        <h1 className="text-2xl break-words sm:text-3xl">{card.app.name}</h1>
        <p
          className="gauge text-2xl"
          style={{ ["--p" as string]: String(Math.max(0, Math.min(1, card.app.healthScore / 100))) }}
          role="img"
          aria-label={`Health ${card.app.healthScore.toFixed(0)}`}
        >
          <span className="grid h-14 w-14 place-items-center rounded-full bg-white">{card.app.healthScore.toFixed(0)}</span>
        </p>
        <p className="text-sm">
          {card.questCount} live {card.questCount === 1 ? "quest" : "quests"} ·{" "}
          <a className="underline" href={card.app.url}>
            {host}
          </a>
        </p>
      </header>
      <section className="w-full text-left" aria-labelledby="app-features">
        <h2 id="app-features" className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">
          Features to test
        </h2>
        {card.features.length === 0 ? <p className="mt-2 text-sm">No features listed yet.</p> : null}
        <ul className="mt-3 grid gap-3">
          {card.features.map((feature) => (
            <li key={feature.title}>
              <p className="text-sm font-semibold">{feature.title}</p>
              <ul className="mt-1 grid gap-1">
                {feature.lines.map((line) => (
                  <li key={line} className="text-sm leading-6">
                    {line}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>
      {card.themes.length > 0 ? (
        <section className="w-full text-left" aria-labelledby="app-findings">
          <h2 id="app-findings" className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">
            Findings
          </h2>
          <ul className="mt-2 grid gap-2">
            {card.themes.map((theme) => (
              <li key={theme.issue} className="text-sm">
                {theme.issue} · {theme.severity} · {theme.frequency}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
